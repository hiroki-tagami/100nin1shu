// Node 22.13 以降。SQLite のトランザクション内で同じ条件の上位10件を確定する。
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  karutaKeysPerCard, karutaMultiplier, refreshInputs, scoreOf,
} from '../scoring.mjs';

const database = process.env.RANKING_DB || './data/rankings.sqlite';
mkdirSync(dirname(database), { recursive: true });
const db = new DatabaseSync(database);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, revision INTEGER NOT NULL,
    competition TEXT NOT NULL, mode TEXT NOT NULL, setting INTEGER NOT NULL,
    name TEXT NOT NULL, completed INTEGER NOT NULL, score INTEGER NOT NULL,
    time REAL NOT NULL, peakKpm INTEGER NOT NULL, averageKpm INTEGER NOT NULL,
    mistakes INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0, date INTEGER NOT NULL,
    inputs TEXT
  );
  CREATE INDEX IF NOT EXISTS board ON records(competition, mode, setting);
  CREATE INDEX IF NOT EXISTS score_global ON records(score DESC);
  CREATE TABLE IF NOT EXISTS presence (
    client TEXT PRIMARY KEY, last_seen INTEGER NOT NULL
  );`);
// 既存 DB に mistakes / correct 列がない場合は追加する。
try { db.exec('ALTER TABLE records ADD COLUMN mistakes INTEGER NOT NULL DEFAULT 0'); } catch {}
try { db.exec('ALTER TABLE records ADD COLUMN correct INTEGER NOT NULL DEFAULT 0'); } catch {}
// スコアの計算に使った入力を保存する列。スコアそのものは保存せず、ここから計算し直せます。
try { db.exec('ALTER TABLE records ADD COLUMN inputs TEXT'); } catch {}
// 以前の版は列名を指定せず INSERT していたため、後から追加した mistakes / correct が
// 末尾に並び、値が1つずつずれて保存されていた行がある。その行だけ正しい列へ戻す。
try {
  db.exec(`UPDATE records
    SET mistakes = date, correct = mistakes, date = correct
    WHERE correct > 1000000000000 AND date < 1000000`);
} catch {}

// 参加中の人数を数えるときの有効期間。最後の通信からこの時間を過ぎたら退室とみなす。
const presenceTtlMs = 60_000;

// karuta は競技かるたモード。設定値は並べる札の枚数です。
const limits = { hundred: [30,60,90], target: [10,25,50,75,100], fixed: [30,60,150,300,600], karuta: [5,10,15,25] };
const modes = ['upper','lower','full','split','recall'];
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
const origins = new Set((process.env.RANKING_ORIGINS || 'http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173,http://127.0.0.1:5173').split(',').map(s => s.trim()));
const order = `ORDER BY completed DESC,
  CASE WHEN competition='target' OR (competition='hundred' AND completed=100) THEN time ELSE 0 END ASC,
  score DESC, date ASC, id ASC LIMIT 10`;
const cols = 'id,competition,mode,setting,name,completed,score,time,peakKpm,averageKpm,mistakes,correct,date,inputs';
const exact = 'competition=? AND mode=? AND setting=?';
/**
 * 順位を分ける条件（WHERE 句）を作ります。
 *
 * 競技かるたモードには難易度の設定がありません（常に下の句を打つため）。
 * それでも mode で分けてしまうと、遊ぶ前に選んでいた難易度によって
 * 記録が別のランキングへ散らばってしまいます。
 * そのため競技かるただけは「競技＋枚数」で分けます。
 */
function boardWhere(group) {
  if (group[0] === 'karuta') return { where: 'competition=? AND setting=?', params: [group[0], group[2]] };
  if (group.length === 3) return { where: exact, params: group };
  return { where: 'competition=? AND mode=?', params: group };
}
// 1つの条件（競技・難易度・枚数）で残す件数。
// スコアの計算方法を変えたときに再計算できるよう、多めに残します。
const keepOrder = order.replace('LIMIT 10', 'LIMIT 1000');
// 速度ランキングに載せる最低枚数。1〜2枚だけの記録は、たまたま速い瞬間が出やすいため外します。
const speedRankingMinCards = 5;
const find = db.prepare('SELECT owner,competition,mode,setting FROM records WHERE id=?');
// 列名を明示して INSERT する。ALTER TABLE で後から足した列は物理的に末尾へ並ぶため、
// 位置だけに頼ると mistakes / correct と date の順番がずれてデータが壊れる。
const insert = db.prepare(`INSERT INTO records
  (id,owner,revision,competition,mode,setting,name,completed,score,time,peakKpm,averageKpm,mistakes,correct,date,inputs)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const rename = db.prepare('UPDATE records SET name=?, revision=? WHERE id=? AND revision < ?');
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
function board(competition, mode, limit, allowAll) {
  if (!Object.hasOwn(limits, competition) || !modes.includes(mode)) fail(400, '競技条件が不正です');
  if (allowAll && competition === 'hundred' && limit === 'all') return [competition, mode];
  if (!limits[competition].includes(limit)) fail(400, '枚数または時間が不正です');
  return [competition, mode, limit];
}
function filter(value, list) { return value && list.includes(value) ? value : undefined; }
/**
 * 「いま遊んでいる」ことを記録し、参加中の人数を返します。
 * client がなければ人数を数えるだけです。
 */
function updatePresence(client) {
  const now = Date.now();
  db.prepare('DELETE FROM presence WHERE last_seen < ?').run(now - presenceTtlMs);
  if (client) {
    db.prepare(`INSERT INTO presence (client, last_seen) VALUES (?, ?)
      ON CONFLICT(client) DO UPDATE SET last_seen = excluded.last_seen`).run(client, now);
  }
  const row = db.prepare('SELECT COUNT(*) AS online FROM presence').get();
  return { online: Number(row?.online ?? 0) };
}
/** 本文からクライアントIDを取り出します。 */
function readPresence(body) {
  const client = body?.client;
  if (typeof client !== 'string' || !/^[0-9a-f]{16}$/.test(client)) fail(400, 'クライアントIDが不正です');
  return client;
}
function integer(n, max) { return Number.isSafeInteger(n) && n >= 0 && n <= max; }
/**
 * 保存済みの記録から、スコアの計算に使った入力を逆算します。
 * 移行のときに一度だけ使います（制限時間は競技ごとの既定値で補います）。
 */
function deriveInputs(row) {
  const karuta = row.competition === 'karuta';
  const fixed = row.competition === 'fixed';
  const target = row.competition === 'target';
  const hundred = row.competition === 'hundred';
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
  return inputs;
}

/**
 * スコアの計算に使った入力を、保存できる JSON 文字列にします。
 * 形が違うものは保存しません（あとで計算し直せなくなるため）。
 */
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
  const numbers = ['cards','keys','misses','seconds','multiplier','cardsPerMinute','keysPerCard','roundSeconds'];
  if (!numbers.every(key => Number.isFinite(inputs[key]))) return null;
  const json = JSON.stringify(inputs);
  return json.length > 1000 ? null : json;
}
function buildGlobal(whereParts) {
  const conditions = [];
  const params = [];
  for (const { col, value } of whereParts) {
    if (value != null) { conditions.push(`${col}=?`); params.push(value); }
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  return { sql: `SELECT ${cols} FROM records ${where} ORDER BY score DESC, completed DESC, date ASC, id ASC LIMIT 1000`, params };
}

/**
 * 速度ランキング（速さだけで並べた表）を作ります。
 *
 * スコアは難易度や制限時間で重みが変わりますが、速さは「1分に何打できたか」なので
 * 競技・難易度をまたいで比べられます。
 * 1〜2枚だけ打った記録は、たまたま速い瞬間が出やすいため対象外にします。
 */
function buildSpeed(metric) {
  const column = metric === 'peak' ? 'peakKpm' : 'averageKpm';
  return {
    sql: `SELECT ${cols} FROM records WHERE completed >= ?
      ORDER BY ${column} DESC, completed DESC, date ASC, id ASC LIMIT 1000`,
    params: [speedRankingMinCards],
  };
}

function save(data) {
  if (!data || typeof data !== 'object') fail(400, '記録が不正です');
  const {competition, mode, limit, id, token, revision, name, completed, score, time, peakKpm, averageKpm, mistakes, correct, inputs} = data;
  const group = board(competition, mode, limit, false);
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) || typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(token) || !integer(revision, 1000000) || !integer(mistakes, 1e7) || !integer(correct, 1e7) ||
      typeof name !== 'string' || !name.trim() || name.length > 12 || /[\u0000-\u001f\u007f]/u.test(name) ||
      !integer(completed, competition === 'fixed' ? 100000 : 100) || (competition === 'target' && completed !== limit) ||
      !integer(score, 1e12) || !Number.isFinite(time) || time <= 0 || !integer(peakKpm, 1e7) || !integer(averageKpm, 1e7)) fail(400, '記録が不正です');
  const owner = createHash('sha256').update(token).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try {
    const old = find.get(id);
    if (old) {
      // 競技かるたは難易度を持たないので、比較から外します。
      const sameBoard = competition === 'karuta'
        ? old.competition === competition && old.setting === limit
        : old.competition === competition && old.mode === mode && old.setting === limit;
      if (old.owner !== owner || !sameBoard) fail(409, '記録を変更できません');
      // 得点・タイムは初回確定。遅れて届いた古い名前で上書きしない。
      rename.run(name.trim(), revision, id, revision);
    } else {
      /*
       * 並べ替えに使う score は、送られてきた値ではなく inputs から計算し直します。
       * クライアントの計算方法とサーバーの式がずれても、保存の時点でそろいます。
       */
      const stored = inputsJson(inputs);
      const computed = scoreOf(parseInputs(stored));
      insert.run(id,owner,revision,...group,name.trim(),completed,computed ?? score,time,peakKpm,averageKpm,mistakes,correct,Date.now(),stored);
    }
    const key = boardWhere(group);
    db.prepare(`DELETE FROM records WHERE ${key.where} AND id NOT IN (SELECT id FROM records WHERE ${key.where} ${keepOrder})`)
      .run(...key.params, ...key.params);
    const rows = db.prepare(`SELECT ${cols} FROM records WHERE ${key.where} ${order}`).all(...key.params);
    db.exec('COMMIT');
    return rows;
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
async function jsonBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'JSONが必要です');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) fail(413, '記録が大きすぎます');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { fail(400, 'JSONが不正です'); }
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!['/api/rankings', '/api/presence'].includes(url.pathname)) fail(404, 'APIが見つかりません');
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) fail(403, '公開元の設定を確認してください');
    if (origin) res.setHeader('Access-Control-Allow-Origin',origin);
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers','Content-Type');
      res.writeHead(204); res.end(); return;
    }
    // 参加人数の窓口。GET は人数の確認だけ、POST は「いま遊んでいる」の記録です。
    if (url.pathname === '/api/presence') {
      const client = req.method === 'POST' ? readPresence(await jsonBody(req)) : undefined;
      res.end(JSON.stringify(updatePresence(client)));
      return;
    }

    let rows;
    if (req.method === 'GET') {
      const query = url.searchParams;
      // 移行の窓口（一度きり）。実行したら印を残し、2回目以降は拒否します。
      if (query.get('view') === 'migrate') {
        // repair=1 は、移行の内容に誤りがあったときに作り直すためのものです。
        const repair = query.get('repair') === '1';
        const key = repair ? 'inputs-repaired' : 'inputs-migrated';
        db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
        const done = db.prepare('SELECT value FROM settings WHERE key=?').get(key);
        if (done) fail(403, '移行は実行済みです');
        const where = repair ? '' : 'WHERE inputs IS NULL';
        const rows = db.prepare(`SELECT id,competition,mode,setting,completed,correct,mistakes,time FROM records ${where}`).all();
        const update = db.prepare('UPDATE records SET inputs=? WHERE id=?');
        let updated = 0;
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const row of rows) {
            const inputs = deriveInputs(row);
            if (!inputs) continue;
            update.run(JSON.stringify(inputs), row.id);
            updated += 1;
          }
          db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(key, String(Date.now()));
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        res.end(JSON.stringify({ scanned: rows.length, updated }));
        return;
      }
      /*
       * 点数の計算方法を変えたときの作り直し（一度きり）。
       *
       * 保存してあるのは計算の入力（inputs）ですが、難易度の倍率のように
       * 計算方法の変更で意味が変わる値も入っています。倍率をいまの定数から
       * 引き直し、並べ替えに使う score も計算し直します。
       * 実行したら印を残すので、2回目以降は拒否されます。
       */
      if (query.get('view') === 'rescore') {
        db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
        const done = db.prepare('SELECT value FROM settings WHERE key=?').get('rescore-v2');
        if (done) fail(403, '作り直しは実行済みです');
        const all = db.prepare('SELECT id,competition,mode,inputs FROM records').all();
        const update = db.prepare('UPDATE records SET inputs=?, score=? WHERE id=?');
        let updated = 0;
        db.exec('BEGIN IMMEDIATE');
        try {
          for (const row of all) {
            const parsed = parseInputs(row.inputs);
            const inputs = refreshInputs(row.competition, row.mode, parsed);
            const score = scoreOf(inputs);
            if (!inputs || score == null) continue;
            update.run(JSON.stringify(inputs), score, row.id);
            updated += 1;
          }
          db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('rescore-v2', String(Date.now()));
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        res.end(JSON.stringify({ scanned: all.length, updated }));
        return;
      }
      if (query.get('view') === 'global') {
        const competition = filter(query.get('competition'), Object.keys(limits));
        const { sql, params } = buildGlobal([
          { col: 'competition', value: competition },
          // 競技かるたは難易度を持たないので、難易度では絞り込みません。
          { col: 'mode', value: competition === 'karuta' ? undefined : filter(query.get('mode'), modes) },
          { col: 'setting', value: query.has('limit') ? Number(query.get('limit')) : undefined },
        ]);
        rows = db.prepare(sql).all(...params);
      } else if (query.get('view') === 'speed') {
        // 速度ランキング。metric は average（1プレイの平均）か peak（直近5秒の最高）です。
        const { sql, params } = buildSpeed(query.get('metric') === 'peak' ? 'peak' : 'average');
        rows = db.prepare(sql).all(...params);
      } else {
        const limit = query.get('limit');
        const group = board(query.get('competition'), query.get('mode'), limit === 'all' ? limit : Number(limit), true);
        // 競技かるたは難易度を持たないので、毎回 boardWhere で条件を作ります。
        const key = boardWhere(group);
        rows = db.prepare(`SELECT ${cols} FROM records WHERE ${key.where} ${order}`).all(...key.params);
      }
    } else if (req.method === 'POST') rows = save(await jsonBody(req));
    else fail(405, '未対応のメソッドです');
    res.end(JSON.stringify(rows));
  } catch (error) {
    if (!error.status) console.error(error);
    res.writeHead(error.status || 500);
    res.end(JSON.stringify({error: error.status ? error.message : '保存先に接続できません'}));
  }
});
server.listen(Number(process.env.PORT || 8787), process.env.HOST || '127.0.0.1', () => console.log('ランキングAPI起動', server.address().port));
