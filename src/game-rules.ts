// ゲームの「設定値」だけを置くファイルです。
//
// 点数や秒数などの数値をここに集めています。ゲームの仕組み（ロジック）と
// 設定（数値）を分けておくと、ルールを変えたいときにこのファイルだけを見れば済みます。

/** 難易度（出題する句の範囲）。点数や説明文もここで決まります。 */
export const levels = {
  upper: {
    label: '初級・上の句のみ',
    points: 100,
    kpmPerBonusSecond: 60,
    help: '上の句をガイドに沿って打とう。',
  },
  lower: {
    label: '初級・下の句のみ',
    points: 100,
    kpmPerBonusSecond: 60,
    help: '下の句をガイドに沿って打とう。',
  },
  full: {
    label: '中級・一首表示',
    points: 220,
    kpmPerBonusSecond: 80,
    help: '上下の句を一緒に見ながら、上の句から続けて打とう。',
  },
  split: {
    label: '上級・分割（上→下）',
    points: 280,
    kpmPerBonusSecond: 100,
    help: '上の句を打つと、札が下の句に切り替わります。',
  },
  recall: {
    label: '超級・下の句を暗唱',
    points: 360,
    kpmPerBonusSecond: 120,
    help: '上の句を打つと札の本文が消えます。下の句を思い出せないときはEnterで読みとローマ字を確認できます。',
  },
};

/** 難易度のキー（'upper' など）。levels から自動で作られます。 */
export type VerseMode = keyof typeof levels;

/** 最初に選ばれている難易度。 */
export const firstMode: VerseMode = 'upper';

/** 難易度の選択肢。画面のボタンはこの順番で表示します。 */
export const verseModes = Object.keys(levels) as VerseMode[];

/** 枚数指定タイムアタックで選べる枚数。 */
export const cardChoices: readonly number[] = [10, 25, 50, 75, 100];

/** 固定時間チャレンジで選べる秒数。 */
export const timeChoices: readonly number[] = [30, 60, 150, 300, 600];

/** 100首モードで選べる持ち時間。0 は「時間無制限」を表します。 */
export const classicDurations = [30, 60, 90] as const;

/** 競技（遊び方）の名前。 */
export const competitions = {
  hundred: '100首モード',
  target: '枚数指定タイムアタック',
  fixed: '固定時間チャレンジ',
  karuta: '競技かるたモード',
};

/** 競技のキー（'hundred' など）。competitions から自動で作られます。 */
export type Competition = keyof typeof competitions;

/** 競技の選択肢。 */
export const competitionKeys = Object.keys(competitions) as Competition[];

/** ランキングの絞り込みに使う短い名前・単位・アイコン。 */
export const competitionMeta = {
  hundred: { short: '100首', unit: '秒', values: [30, 60, 90], icon: 'art-hundred' },
  target: { short: '枚数', unit: '枚', values: [10, 25, 50, 75, 100], icon: 'art-target' },
  fixed: { short: '固定時間', unit: '秒', values: [30, 60, 150, 300, 600], icon: 'art-fixed' },
  karuta: { short: '競技かるた', unit: '枚', values: [5, 10, 15, 25], icon: 'art-karuta' },
} as const;

// --- 競技かるたモードのルール ---------------------------------------------

/**
 * 競技かるたモードで選べる枚数。
 * 正式な競技かるたは25枚ずつですが、5枚単位で減らす慣行（ハンディ戦）と、
 * 10枚対10枚の短縮ルールがあるため、この4段階にしています。
 */
export const karutaCardChoices: readonly number[] = [5, 10, 15, 25];

/** 競技かるたモードで選べる持ち時間の初期値（秒）。 */
export const karutaDefaultSeconds = 90;

/** 競技かるたモードの持ち時間の選択肢（秒）。 */
export const karutaTimeChoices: readonly number[] = [60, 90, 180, 300];

/**
 * 読手が読み上げる速さの設定。
 * 競技かるたの読唱はおおよそ1音150〜200ms。ここでは3段階にしています。
 */
export const karutaReadSpeeds = [
  { key: 'slow', label: 'ゆっくり', charMs: 240, gapMs: 420 },
  { key: 'normal', label: '標準', charMs: 160, gapMs: 300 },
  { key: 'fast', label: '速い', charMs: 105, gapMs: 200 },
] as const;

/** 読唱の速さの設定キー。 */
export type KarutaReadSpeed = (typeof karutaReadSpeeds)[number]['key'];

/** 読唱の速さの初期値。 */
export const karutaDefaultReadSpeed: KarutaReadSpeed = 'normal';

/** 正解してから、次の札へ進むまでの余韻（ミリ秒）。 */
export const karutaJudgeHoldMs = 420;

/** ミス・お手つきを見せてから、次の札へ進むまでの余韻（ミリ秒）。 */
export const karutaMistakeHoldMs = 620;

/** 競技かるたの序歌（正式なもの）。開始前に読まれます。 */
export const karutaOpeningPoem =
  'なにわづに さくやこのはな ふゆごもり いまをはるべと さくやこのはな';

/** 競技かるたモードで、1枚取るごとに入る基本点。 */
export const karutaPointsPerCard = 100;

/**
 * 札の見た目ごとの、点数の倍率。
 *
 * 文字が読める「テキスト＋札」より、絵だけを頼りに探す「札のみ」のほうが
 * 難しいため、高い倍率にしています。同じ速さ・正確さなら、
 * 札のみのほうが1.5倍の点になります。
 */
export function karutaDisplayScoreRate(display: KarutaDisplayMode) {
  return display === 'fuda' ? 1.5 : 1;
}

/**
 * 競技かるたモードの残り時間ボーナス。
 * 早く取り切るほど高得点になるよう、残り1秒あたりの点数を決めています。
 */
export const karutaPointsPerSecond = 10;

/**
 * 盤面の札を描く方式。
 *
 *   1. テキスト＋札 … 読み札の画像の上に、下の句を縦書きで重ねる
 *   2. 札のみ       … 画像だけを見せ、文字は重ねない
 */
export const karutaDisplayModes = [
  { key: 'tategaki', label: 'テキスト＋札' },
  { key: 'fuda', label: '札のみ' },
] as const;

/** 盤面の描き方のキー。 */
export type KarutaDisplayMode = (typeof karutaDisplayModes)[number]['key'];

/**
 * 盤面の描き方の初期値。
 * テキスト＋札は実際の取り札に一番近く、歌を探しやすいので既定にしています。
 */
export const karutaDefaultDisplay: KarutaDisplayMode = 'tategaki';

/**
 * 札の大きさの選択肢。
 *
 * 画面に収まる大きさは枚数と画面の高さで決まりますが、
 * 「もっと大きく読みたい」「なるべく多く一度に見たい」という好みがあるため、
 * 全体の倍率として選べるようにしています。
 */
export const karutaCardSizes = [
  { key: 'small', label: '小さめ', scale: 0.82 },
  { key: 'normal', label: '標準', scale: 1 },
  { key: 'large', label: '大きめ', scale: 1.2 },
] as const;

/** 札の大きさのキー。 */
export type KarutaCardSize = (typeof karutaCardSizes)[number]['key'];

/** 札の大きさの初期値。 */
export const karutaDefaultCardSize: KarutaCardSize = 'normal';

/** 札の大きさの倍率を取り出します。 */
export function karutaCardScale(size: KarutaCardSize) {
  return karutaCardSizes.find(item => item.key === size)?.scale ?? 1;
}

/** ランキングの絞り込みに使う難易度の短い名前とアイコン。 */
export const modeMeta: Record<VerseMode, { short: string; icon: string }> = {
  upper: { short: '上の句', icon: 'picture-upper' },
  lower: { short: '下の句', icon: 'picture-lower' },
  full: { short: '一首', icon: 'picture-full' },
  split: { short: '分割', icon: 'picture-split' },
  recall: { short: '暗唱', icon: 'picture-recall' },
};

// --- 時間延長（100首モード）のルール -------------------------------------

/**
 * 句をノーミスで打ち切ったときの基本延長（秒）。
 * 片句コースには「上下ともノーミス」の加算がありません。
 * 上の句（平均34打）と下の句（平均29打）で、初級の完走目安をそろえています。
 */
export const halfBonusByMode = {
  upper: 16,
  lower: 12,
  split: 5,
  full: 5,
  recall: 3,
} satisfies Record<VerseMode, number>;

/** 暗唱モードの下の句を打ち切ったときの延長（秒）。 */
export const recallLowerBonus = { unaided: 10, hinted: 2 };

/** 時間延長で増やせる上限（残り秒数）。 */
export const timeBonusCeiling = 60;

/** 時間延長の上限を超えた1秒あたりの点数。 */
export const pointsPerExcessSecond = 10;

/** 上下ともノーミスで1首クリアしたときの追加延長（秒）。 */
export const cleanBonus = 3;

/** 入力速度で増やせる延長の最大秒数。 */
export const maxSpeedSeconds = 3;

/** 連続ノーミスで増やせる延長の最大秒数。 */
export const maxStreakBonus = 3;

/**
 * 速度加点の基準（1分あたりの正打数）。
 * この速さで基本点の50%が加算されます。
 */
export const speedBonusBaseKpm = 200;

/** 速度加点の上限（1分あたりの正打数）。 */
export const speedBonusCapKpm = 400;

/** 速度加点の最大割合（基本点の100%）。 */
export const speedBonusMaxRate = 1;

/** ノーミスでクリアしたときの加点割合（基本点の40%）。 */
export const cleanBonusRate = 2 / 5;

/**
 * ミス率による減点の強さ。
 * ミス率50%で この割合（0.7）まで得点が下がります。
 * 速く打ててもミスが多いと伸びないようにするためです。
 */
export const missPenaltyRate = 0.7;

/** 公開する名前の最大文字数。 */
export const nameMaxLength = 12;

/** 名前を入れていないときに公開される名前。 */
export const defaultName = '名無し';

// --- 端末に保存するときのキー ---------------------------------------------

export const STORAGE_KEYS = {
  /** 端末内ランキングの保存先キー。難易度ごとに後ろへ文字を足して使います。 */
  legacyRanking: 'uta-typing-ranking-v1',
  /** 公開する名前。 */
  playerName: 'uta-typing-name',
  /** 設定値の接頭辞。うしろに項目名が続きます。 */
  settingsPrefix: 'uta-typing-settings-v1-',
  /** トップ画面で前回表示した札の番号。 */
  featuredPoem: 'uta-featured-poem',
  /** 参加人数を数えるための、このブラウザーのID。 */
  clientId: 'uta-typing-client-id',
} as const;

/** ランキング一覧に出す最大件数。 */
export const rankingTopCount = 100;

/** 結果画面に出すランキングの件数。 */
export const resultTopCount = 10;

/** ランキングAPIの接続先。ビルド時の環境変数があればそちらを使います。 */
export const rankingEndpoint = readRankingEndpoint();

/**
 * ランキングAPIのURLを決めます。
 * 公開先が同じドメインなら /api/rankings を、
 * 別サーバーに置く場合は VITE_RANKING_API_URL を使います。
 */
function readRankingEndpoint() {
  const configured = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_RANKING_API_URL;
  return configured || '/api/rankings';
}

/** 入力速度を測る時間の幅（ミリ秒）。 */
export const speedWindowMs = 5000;

/** ランキングAPIのタイムアウト（ミリ秒）。 */
export const rankingTimeoutMs = 15000;
