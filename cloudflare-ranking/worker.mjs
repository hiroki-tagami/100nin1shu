import { DurableObject } from 'cloudflare:workers';
import {
  karutaKeysPerCard, karutaMultiplier, refreshInputs, scoreOf,
} from './scoring.mjs';

// karuta は競技かるたモード。設定値は並べる札の枚数です。
const limits = { hundred: [30, 60, 90], target: [10, 25, 50, 75, 100], fixed: [30, 60, 150, 300, 600], karuta: [5, 10, 15, 25] };
const modes = ['upper', 'lower', 'full', 'split', 'recall'];
/**
 * 難易度ごとの倍率と、1分あたりの基準枚数・1枚あたりの打数。
 * 点数そのものは scoring.mjs で計算します（src/scoring.ts と同じ式）。
 * ここに持つのは、保存済みの記録から計算の入力を逆算するときに使うためです。
 */
const levels = {
  upper: { multiplier: 0.6, cardsPerMinute: 16, keysPerCard: 30.8 },
  lower: { multiplier: 0.7, cardsPerMinute: 16, keysPerCard: 32.0 },
  full: { multiplier: 1.2, cardsPerMinute: 8, keysPerCard: 62.9 },
  split: { multiplier: 3.0, cardsPerMinute: 8, keysPerCard: 62.9 },
  recall: { multiplier: 6.0, cardsPerMinute: 8, keysPerCard: 62.9 },
};
/** 競技かるたの既定の制限時間（秒）。 */
const karutaDefaultSeconds = 90;
const fields = 'id, competition, mode, setting, name, completed, score, time, peakKpm, averageKpm, mistakes, correct, date, inputs';
// 列名を明示して INSERT する。ALTER TABLE で後から足した列は物理的に末尾へ並ぶため、
// 位置だけに頼ると mistakes / correct と date の順番がずれてデータが壊れる。
const insertColumns = '(id, owner, revision, competition, mode, setting, name, completed, score, time, peakKpm, averageKpm, mistakes, correct, date, inputs)';
const condition = 'competition = ? AND mode = ? AND setting = ?';

/**
 * 順位を分ける条件（WHERE 句）を作ります。
 *
 * 競技かるたモードには難易度の設定がありません（常に下の句を打つため）。
 * それでも mode で分けてしまうと、遊ぶ前に選んでいた難易度によって
 * 記録が別のランキングへ散らばってしまいます。
 * そのため競技かるただけは「競技＋枚数」で分けます。
 */
function boardWhere(group) {
  if (group[0] === 'karuta') {
    return { where: 'competition = ? AND setting = ?', params: [group[0], group[2]] };
  }
  if (group.length === 3) return { where: condition, params: group };
  return { where: 'competition = ? AND mode = ?', params: group };
}
// 結果画面・条件別ランキング用：完走数、タイム、スコア順。
const order = `ORDER BY completed DESC, CASE WHEN competition = 'target' OR
  (competition = 'hundred' AND completed = 100) THEN time ELSE 0 END ASC,
  score DESC, date ASC, id ASC LIMIT 10`;
// 総合ランキング用：スコアのみでソート。
const globalOrder = 'ORDER BY score DESC, completed DESC, date ASC, id ASC LIMIT 1000';
/**
 * 速度ランキング用：速さだけを見る表。
 *
 * スコアは難易度や制限時間で重みが変わりますが、速さは「1分に何打できたか」なので、
 * 競技・難易度をまたいで比べられます。
 * ただし1〜2枚だけ打った記録は、たまたま速い瞬間が出やすいため対象外にします
 * （speedRankingMinCards 枚以上のみ）。
 */
const speedOrder = (column) => `ORDER BY ${column} DESC, completed DESC, date ASC, id ASC LIMIT 1000`;
// 速度ランキングに載せる最低枚数。
const speedRankingMinCards = 5;
// 総合ランキングに載せる最低枚数。
const globalRankingMinCards = 5;
// 1つの条件（競技・難易度・枚数）で残す件数。総合ランキングの表示件数に合わせます。
const keepPerBoard = 1000;
// 参加中の人数を数えるときの有効期間。最後の通信からこの時間を過ぎたら退室とみなす。
const presenceTtlMs = 60_000;

class InputError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function checkBoard(competition, mode, limit, allowAll = false) {
  if (!Object.hasOwn(limits, competition) || !modes.includes(mode)) throw new InputError(400, '競技条件が不正です');
  if (allowAll && competition === 'hundred' && limit === 'all') return [competition, mode];
  if (!limits[competition].includes(limit)) throw new InputError(400, '時間・枚数が不正です');
  return [competition, mode, limit];
}
function checkFilter(value, list) { return value && list.includes(value) ? value : undefined; }
function integer(n, max) { return Number.isSafeInteger(n) && n >= 0 && n <= max; }
/**
 * スコアの計算に使った入力を、保存できる JSON 文字列にします。
 * 形が違うものは保存しません（あとで計算し直せなくなるため）。
 */
/**
 * 保存済みの記録から、スコアの計算に使った入力を逆算します。
 *
 * 制限時間は記録に残っていないため、競技ごとの既定値で補います
 * （かるたは90秒、それ以外は設定値）。
 */
function deriveInputs(row) {
  const karuta = row.competition === 'karuta';
  const fixed = row.competition === 'fixed';
  const target = row.competition === 'target';
  const hundred = row.competition === 'hundred';
  /** 難易度の倍率と基準枚数。かるたは難易度を持たないので専用の倍率を使います。 */
  const level = karuta
    ? { multiplier: karutaMultiplier, cardsPerMinute: row.setting, keysPerCard: karutaKeysPerCard }
    : levels[row.mode];
  if (!level) return null;
  const cards = Number(row.completed) || 0;
  const keys = Number(row.correct) || 0;
  const seconds = Math.max(0.001, Number(row.time) || 0);
  const inputs = {
    cards, keys,
    misses: Number(row.mistakes) || 0,
    seconds,
    multiplier: level.multiplier,
    cardsPerMinute: level.cardsPerMinute,
    /*
     * 1枚あたりの打数。実際の打数から求めると、ミスして打ち直したぶんだけ
     * 打数が増え、ミスが多い人ほど難易度の倍率が高くなってしまいます。
     * 句の長さから決めた理論値を使います。
     */
    keysPerCard: level.keysPerCard,
    /*
     * 時間の厳しさを測る秒数。
     * 競技かるたの setting は「枚数」なので、既定の制限時間を使います。
     * 枚数指定タイムアタックの setting も「枚数」なので、そのまま使うと
     * 制限時間が10秒などになってしまいます（時間の厳しさが上限に張り付く）。
     * 枚数指定は制限時間が設定に無いため、60秒として扱います。
     */
    roundSeconds: karuta ? karutaDefaultSeconds : (target ? 60 : Number(row.setting)),
  };
  if (hundred) { inputs.hundredMode = true; inputs.hundredSeconds = seconds; }
  if (karuta) inputs.boardCards = Number(row.setting);
  if (fixed) inputs.deckCards = 100;
  if (target) inputs.finishRequired = true;
  /*
   * とりかかり（reactionSeconds）は元の記録に残っていないため、
   * プレイ時間から推定して補います。実データを逆算した結果、
   * 競技かるたの旧記録は「プレイ時間の半分を取りかかりに費やした」とみなすと、
   * 固定時間一首の高得点記録と釣り合いました。
   * 新しい記録ではクライアントから正確な値が送られます。
   */
  if (inputs.boardCards != null) {
    inputs.reactionSeconds = seconds * 0.5;
    inputs.reactionCards = cards;
  }
  return inputs;
}

/** 保存されている inputs を、オブジェクトにも JSON 文字列にも対応して読み取ります。 */
function parseInputs(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' ? parsed : null; }
    catch { return null; }
  }
  return typeof value === 'object' ? value : null;
}

function inputsJson(inputs) {
  if (!inputs || typeof inputs !== 'object') return null;
  const numbers = ['cards', 'keys', 'misses', 'seconds', 'multiplier', 'cardsPerMinute', 'keysPerCard', 'roundSeconds'];
  if (!numbers.every(key => Number.isFinite(inputs[key]))) return null;
  const json = JSON.stringify(inputs);
  return json.length > 1000 ? null : json;
}

async function readRecord(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new InputError(415, 'JSONが必要です');
  const reader = request.body?.getReader();
  if (!reader) throw new InputError(400, '記録がありません');
  const chunks = new Uint8Array(4096);
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > chunks.length) {
      await reader.cancel();
      throw new InputError(413, '記録が大きすぎます');
    }
    chunks.set(value, length);
    length += value.length;
  }
  let row;
  try { row = JSON.parse(new TextDecoder().decode(chunks.subarray(0, length))); }
  catch { throw new InputError(400, 'JSONが不正です'); }
  if (!row || typeof row !== 'object') throw new InputError(400, '記録が不正です');
  const group = checkBoard(row.competition, row.mode, row.limit);
  if (typeof row.id !== 'string' || !/^[0-9a-f]{32}$/.test(row.id) ||
      typeof row.token !== 'string' || !/^[0-9a-f]{64}$/.test(row.token) ||
      typeof row.name !== 'string' || !row.name.trim() || row.name.length > 12 || /[\u0000-\u001f\u007f]/u.test(row.name) ||
      !integer(row.revision, 1e6) || !integer(row.mistakes, 1e7) || !integer(row.correct, 1e7) || !integer(row.score, 1e12) ||
      !Number.isFinite(row.time) || row.time <= 0 || !integer(row.completed, row.competition === 'fixed' ? 100000 : 100) ||
      (row.competition === 'target' && row.completed !== row.limit) ||
      !integer(row.peakKpm, 1e7) || !integer(row.averageKpm, 1e7)) throw new InputError(400, '記録が不正です');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(row.token));
  const owner = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  return { row, group, owner };
}

/** 参加中の人数を数えるための通信から、クライアントIDを取り出します。 */
async function readPresence(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    // 本文なしの GET 相当として扱う（名乗りなしで人数だけ知りたい場合）。
    return undefined;
  }
  let body;
  try {
    body = await request.json();
  } catch {
    throw new InputError(400, 'JSONが不正です');
  }
  const client = body?.client;
  if (typeof client !== 'string' || !/^[0-9a-f]{16}$/.test(client)) {
    throw new InputError(400, 'クライアントIDが不正です');
  }
  return client;
}

export class Rankings extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, revision INTEGER NOT NULL, competition TEXT NOT NULL,
      mode TEXT NOT NULL, setting INTEGER NOT NULL, name TEXT NOT NULL, completed INTEGER NOT NULL,
      score INTEGER NOT NULL, time REAL NOT NULL, peakKpm INTEGER NOT NULL, averageKpm INTEGER NOT NULL,
      mistakes INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, date INTEGER NOT NULL,
      inputs TEXT
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS board ON records(competition, mode, setting)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS score_global ON records(score DESC)');
    // いま遊んでいる人を数えるための表。記録とは別に、最後に通信した時刻だけを持ちます。
    this.sql.exec(`CREATE TABLE IF NOT EXISTS presence (
      client TEXT PRIMARY KEY, last_seen INTEGER NOT NULL
    )`);
    this.migrateColumns();
  }
  migrateColumns() {
    // 既存テーブルに mistakes / correct 列がない場合は追加する。
    try {
      const columns = this.sql.exec("SELECT name FROM pragma_table_info('records')").toArray().map(r => r.name);
      if (!columns.includes('mistakes')) this.sql.exec('ALTER TABLE records ADD COLUMN mistakes INTEGER NOT NULL DEFAULT 0');
      if (!columns.includes('correct')) this.sql.exec('ALTER TABLE records ADD COLUMN correct INTEGER NOT NULL DEFAULT 0');
      // スコアの計算に使った入力を保存する列。スコアそのものは保存せず、ここから計算し直せます。
      if (!columns.includes('inputs')) this.sql.exec('ALTER TABLE records ADD COLUMN inputs TEXT');
      this.repairMisplacedColumns();
    } catch {
      // テーブルがまだ存在しない場合など、無視して後続の CREATE TABLE に任せる。
    }
  }
  repairMisplacedColumns() {
    // 以前の版は列名を指定せず INSERT していたため、後から追加した mistakes / correct が
    // 物理的な末尾（date の後ろ）に並び、値が1つずつずれて保存されていた。
    // date の位置に mistakes の値（小さい整数）が入り、correct の位置に日時が入る。
    // その並びになっている行だけ、正しい列へ入れ替える。
    this.sql.exec(`UPDATE records
      SET mistakes = date, correct = mistakes, date = correct
      WHERE correct > 1000000000000 AND date < 1000000`);
  }
  top(group) {
    const { where, params } = boardWhere(group);
    return this.sql.exec(`SELECT ${fields} FROM records WHERE ${where} ${order}`, ...params).toArray();
  }
  global({ competition, mode, limit }) {
    const parts = ['completed >= ?'];
    const params = [globalRankingMinCards];
    if (competition) { parts.push('competition = ?'); params.push(competition); }
    // 競技かるたは難易度を持たないので、難易度では絞り込みません。
    if (mode && competition !== 'karuta') { parts.push('mode = ?'); params.push(mode); }
    if (typeof limit === 'number') { parts.push('setting = ?'); params.push(limit); }
    const where = 'WHERE ' + parts.join(' AND ');
    return this.sql.exec(`SELECT ${fields} FROM records ${where} ${globalOrder}`, ...params).toArray();
  }
  /**
   * 速度ランキング（速さだけで並べた表）。
   *
   * metric は 'average'（1プレイの平均）か 'peak'（直近5秒の最高）。
   * 1〜2枚だけの記録は、たまたま速い瞬間が出やすいので載せません。
   */
  speed({ metric }) {
    const column = metric === 'peak' ? 'peakKpm' : 'averageKpm';
    return this.sql.exec(`SELECT ${fields} FROM records WHERE completed >= ? ${speedOrder(column)}`,
      speedRankingMinCards).toArray();
  }
  /**
   * 「いま遊んでいる」ことを記録し、参加中の人数を返します。
   * 一定時間（presenceTtlMs）通信がない人は退室したものとして数えません。
   */
  presence(client) {
    const now = Date.now();
    this.removeStalePresence(now);
    if (client) {
      // 同じ人の通信は時刻だけ更新します（人数を二重に数えないため）。
      this.sql.exec(`INSERT INTO presence (client, last_seen) VALUES (?, ?)
        ON CONFLICT(client) DO UPDATE SET last_seen = excluded.last_seen`, client, now);
    }
    return this.online();
  }
  /** 有効期間を過ぎた参加者を消します。 */
  removeStalePresence(now) {
    this.sql.exec('DELETE FROM presence WHERE last_seen < ?', now - presenceTtlMs);
  }
  /** 参加中の人数を返します。 */
  online() {
    const rows = this.sql.exec('SELECT COUNT(*) AS online FROM presence').toArray();
    return { online: Number(rows[0]?.online ?? 0) };
  }
  record({row, group, owner}) {
    return this.ctx.storage.transactionSync(() => {
      const old = this.sql.exec('SELECT owner, competition, mode, setting FROM records WHERE id=?', row.id).toArray()[0];
      if (old) {
        // 競技かるたは難易度を持たないので、比較から外します。
        const sameBoard = row.competition === 'karuta'
          ? old.competition === row.competition && old.setting === row.limit
          : old.competition === row.competition && old.mode === row.mode && old.setting === row.limit;
        if (old.owner !== owner || !sameBoard) {
          throw new InputError(409, '記録を変更できません');
        }
        // 再送では加点しない。先に届いた新しい名前も古いリクエストで上書きしない。
        this.sql.exec('UPDATE records SET name=?, revision=? WHERE id=? AND revision < ?',
          row.name.trim(), row.revision, row.id, row.revision);
      } else {
        /*
         * 並べ替えに使う score は、送られてきた値ではなく inputs から計算し直します。
         * クライアントの計算方法とサーバーの式がずれても、保存の時点でそろいます。
         */
        const stored = inputsJson(row.inputs);
        const computed = scoreOf(parseInputs(stored));
        this.sql.exec(`INSERT INTO records ${insertColumns} VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, row.id, owner, row.revision, ...group,
          row.name.trim(), row.completed, computed ?? row.score, row.time, row.peakKpm, row.averageKpm, row.mistakes, row.correct, Date.now(), stored);
        const { where, params } = boardWhere(group);
        // 残す件数は「総合ランキング」の表示件数（100件）に合わせます。
        // 10件に絞ると、11位以下に落ちた記録が総合ランキングから消えてしまっていました。
        const keep = order.replace('LIMIT 10', `LIMIT ${keepPerBoard}`);
        this.sql.exec(`DELETE FROM records WHERE ${where} AND id NOT IN
          (SELECT id FROM records WHERE ${where} ${keep})`, ...params, ...params);
      }
      return this.top(group);
    });
  }
  /**
   * 計算の入力を、保存済みの値から逆算して埋めます（移行用）。
   *
   * スコアは保存せず inputs から計算する方式になったため、それ以前の記録には
   * inputs がありません。ここで一度だけ逆算して埋め、並べ替え用の score も
   * 計算し直します。移行済みの記録は飛ばすので、何度呼んでも安全です。
   */
  /**
   * 計算の入力を埋め直します。
   *
   * 通常は「まだ inputs が無い記録」だけを対象にします。
   * repair を true にすると、いったん埋めた記録も保存済みの値から作り直します
   * （移行の内容に誤りがあったときの修正用です）。
   */
  migrateInputs({ repair = false } = {}) {
    /*
     * 移行は一度だけです。
     * 実行したら settings 表に印を残し、2回目以降は拒否します。
     * repair のときは印を無視して作り直します。
     */
    this.sql.exec(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL
    )`);
    const key = repair ? 'inputs-repaired' : 'inputs-migrated';
    const done = this.sql.exec('SELECT value FROM settings WHERE key=?', key).toArray()[0];
    if (done) return { alreadyDone: true, scanned: 0, updated: 0 };

    const where = repair ? '' : 'WHERE inputs IS NULL';
    const rows = this.sql.exec(
      `SELECT id, competition, mode, setting, completed, correct, mistakes, time FROM records ${where}`,
    ).toArray();
    let updated = 0;
    for (const row of rows) {
      const inputs = deriveInputs(row);
      if (!inputs) continue;
      this.sql.exec('UPDATE records SET inputs=? WHERE id=?', JSON.stringify(inputs), row.id);
      updated += 1;
    }
    // 実行した印を残します（2回目以降はここで止まります）。
    this.sql.exec('INSERT INTO settings (key, value) VALUES (?, ?)', key, String(Date.now()));
    return { alreadyDone: false, scanned: rows.length, updated };
  }
  /**
   * 点数の計算方法を変えたときに、保存済みの記録を作り直します（一度きり）。
   *
   * 保存してあるのは計算の入力（inputs）ですが、難易度の倍率のように
   * 計算方法の変更で意味が変わる値も入っています。倍率をいまの定数から
   * 引き直し、並べ替えに使う score も計算し直します。
   * 実行したら settings 表に印を残すので、2回目以降は拒否されます。
   */
  rescore() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL
    )`);
    const done = this.sql.exec('SELECT value FROM settings WHERE key=?', 'rescore-v2').toArray()[0];
    if (done) return { alreadyDone: true, scanned: 0, updated: 0 };

    const rows = this.sql.exec('SELECT id, competition, mode, inputs FROM records').toArray();
    let updated = 0;
    for (const row of rows) {
      const inputs = refreshInputs(row.competition, row.mode, parseInputs(row.inputs));
      const score = scoreOf(inputs);
      if (!inputs || score == null) continue;
      this.sql.exec('UPDATE records SET inputs=?, score=? WHERE id=?', JSON.stringify(inputs), score, row.id);
      updated += 1;
    }
    this.sql.exec('INSERT INTO settings (key, value) VALUES (?, ?)', 'rescore-v2', String(Date.now()));
    return { alreadyDone: false, scanned: rows.length, updated };
  }
  /**
   * 点数の計算方法を変えたときに、保存済みの記録を作り直します（修正用）。
   *
   * rescore() は一度きりですが、計算式に誤りがあった場合やバランス調整のため、
   * あらためてすべての記録を再計算する必要があります。
   * このメソッドは settings 表の印を更新して再実行可能にし、
   * GitHub Actions のデプロイ時に 1 回だけ自動で呼び出されます。
   */
  rescoreV3() {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL
    )`);
    const rows = this.sql.exec('SELECT id, competition, mode, setting, completed, time, correct, mistakes, inputs FROM records').toArray();
    let updated = 0;
    for (const row of rows) {
      const derived = deriveInputs(row);
      const inputs = refreshInputs(row.competition, row.mode, derived ?? parseInputs(row.inputs));
      const score = scoreOf(inputs);
      if (!inputs || score == null) continue;
      this.sql.exec('UPDATE records SET inputs=?, score=? WHERE id=?', JSON.stringify(inputs), score, row.id);
      updated += 1;
    }
    this.sql.exec('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', 'rescore-v2', String(Date.now()));
    return { scanned: rows.length, updated };
  }
  async fetch(request) {
    try {
      const path = new URL(request.url).pathname;
      // 参加人数の窓口。GET は人数の確認だけ、POST は「いま遊んでいる」の記録です。
      if (path === '/api/presence') {
        const client = request.method === 'POST' ? await readPresence(request) : undefined;
        return Response.json(this.presence(client));
      }
      if (request.method === 'POST') return Response.json(this.record(await readRecord(request)));
      const q = new URL(request.url).searchParams;
      const view = q.get('view');
      /*
       * 移行の窓口（一度きり）。
       *
       * 実行した時点で印を残すので、2回目以降は拒否されます。
       * 誰でも呼べますが、移行は「inputs が空の記録を埋める」だけで、
       * 記録を消したり書き換えたりはしません。実行できるのも1回だけです。
       */
      if (view === 'migrate') {
        // repair=1 は、移行の内容に誤りがあったときに作り直すためのものです。
        const result = this.migrateInputs({ repair: q.get('repair') === '1' });
        if (result.alreadyDone) {
          return Response.json({ error: '移行は実行済みです' }, { status: 403 });
        }
        return Response.json(result);
      }
      if (view === 'rescore') {
        const result = this.rescore();
        if (result.alreadyDone) {
          return Response.json({ error: '作り直しは実行済みです' }, { status: 403 });
        }
        return Response.json(result);
      }
      if (view === 'rescore-v3') {
        const result = this.rescoreV3();
        return Response.json(result);
      }
      if (view === 'global') {
        return Response.json(this.global({
          competition: checkFilter(q.get('competition'), Object.keys(limits)),
          mode: checkFilter(q.get('mode'), modes),
          limit: q.has('limit') ? Number(q.get('limit')) : undefined,
        }));
      }
      if (view === 'speed') {
        return Response.json(this.speed({ metric: q.get('metric') === 'peak' ? 'peak' : 'average' }));
      }
      const raw = q.get('limit');
      return Response.json(this.top(checkBoard(q.get('competition'), q.get('mode'), raw === 'all' ? raw : Number(raw), true)));
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return Response.json({ error: error.message }, { status: error.status });
    }
  }
}

export default {
  async fetch(request, env) {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'Vary': 'Origin' });
    const path = new URL(request.url).pathname;
    if (!['/api/rankings', '/api/presence'].includes(path)) {
      return new Response('Not found', {status: 404, headers});
    }
    const origin = request.headers.get('Origin');
    if (origin && origin !== env.GAME_ORIGIN) return new Response('Origin not allowed', {status: 403, headers});
    if (origin) headers.set('Access-Control-Allow-Origin', origin);
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Content-Type');
      return new Response(null, {status: 204, headers});
    }
    if (!['GET', 'POST'].includes(request.method)) return new Response('Method not allowed', {status: 405, headers});
    try {
      const id = env.RANKINGS.idFromName('shared-v1');
      const result = await env.RANKINGS.get(id).fetch(request);
      headers.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(result.body, {status: result.status, headers});
    } catch {
      return Response.json({error: 'ランキングを利用できません'}, {status: 503, headers});
    }
  },
};