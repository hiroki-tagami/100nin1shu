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
} as const;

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

/** 速度加点の上限（1分あたりの正打数）。 */
export const speedBonusCapKpm = 250;

/** ノーミスでクリアしたときの加点割合（基本点の20%）。 */
export const cleanBonusRate = 1 / 5;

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
