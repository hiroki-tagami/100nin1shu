// ゲームの「設定値」だけを置くファイルです。
//
// 点数や秒数などの数値をここに集めています。ゲームの仕組み（ロジック）と
// 設定（数値）を分けておくと、ルールを変えたいときにこのファイルだけを見れば済みます。

/**
 * 難易度（出題する句の範囲）ごとの倍率。
 *
 * 点数の土台は「正しく打ったキーの数」です（札の長さがそのまま難しさになるため）。
 * そこへ、句の見え方の難しさを multiplier として掛けます。
 * 同じ1打でも、暗唱のように思い出す手間があるほど高くなります。
 *
 *   上の句のみ … 1.00（ガイドどおりに打つだけ）
 *   下の句のみ … 1.05（上の句を思い出しながら続きを打つ）
 *   一首表示   … 1.55（句の切れ目で一度止まる）
 *   分割       … 1.85（上の句を打つと本文が切り替わる）
 *   暗唱       … 2.30（下の句の本文が消える）
 *
 * 倍率は「1枚あたりの価値」を表します。打数の多い句だけを選ぶと1枚の価値が
 * 下がるのは自然なので、暗唱がいちばん高く、句だけがいちばん低くなります。
 * cardsPerMinute は「その難易度で1分に何枚打てるのが標準か」で、
 * 枚数の多さを点数の差にしすぎないために使います。
 * keysPerCard は1枚あたりの打数の理論値です。実際の打数から求めると、
 * ミスして打ち直したぶんだけ打数が増え、ミスが多い人ほど難易度の倍率が
 * 高くなってしまうため、句の長さから決めた固定値を使います。
 */
export const levels = {
  upper: {
    label: '初級・上の句のみ',
    multiplier: 1,
    cardsPerMinute: 16,
    keysPerCard: 30.8,
    kpmPerBonusSecond: 60,
    help: '上の句を、画面のローマ字ガイドどおりに打ちます。',
  },
  lower: {
    label: '初級・下の句のみ',
    multiplier: 1.05,
    cardsPerMinute: 16,
    keysPerCard: 32.0,
    kpmPerBonusSecond: 60,
    help: '下の句を、画面のローマ字ガイドどおりに打ちます。',
  },
  full: {
    label: '中級・一首表示',
    multiplier: 1.55,
    cardsPerMinute: 8,
    keysPerCard: 62.9,
    kpmPerBonusSecond: 80,
    help: '一首まるごとを表示します。上の句から続けて打ちます。',
  },
  split: {
    label: '上級・分割（上→下）',
    multiplier: 1.85,
    cardsPerMinute: 8,
    keysPerCard: 62.9,
    kpmPerBonusSecond: 100,
    help: '上の句を打ち終えると、札が下の句に切り替わります。',
  },
  recall: {
    label: '超級・下の句を暗唱',
    multiplier: 2.3,
    cardsPerMinute: 8,
    keysPerCard: 62.9,
    kpmPerBonusSecond: 120,
    help: '上の句を打ち終えると、札の本文が消えます。下の句を思い出せないときは、Enterで読みとローマ字を確認できます。',
  },
};

/** 暗唱モードでヒントを見たときの、下の句の倍率（分割モードと同じ扱い）。 */
export const recallHintedMultiplier: number = levels.split.multiplier;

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

/**
 * 札の見た目ごとの、難易度の倍率。
 *
 * 文字が読める「テキスト＋札」より、絵だけを頼りに探す「札のみ」のほうが
 * 難しいため、高い倍率にしています。ほかの競技の難易度（1.0〜1.6）と
 * 同じ枠で使うので、同じ速さ・正確さなら札のみのほうが1.5倍の点になります。
 */
export function karutaDisplayScoreRate(display: KarutaDisplayMode) {
  return display === 'fuda' ? 1.5 : 1;
}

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


// --- スコア計算のルール ---------------------------------------------------

/*
 * 得点の考え方。
 *
 *   得点 = Σ（その札の正打数 × 1打の基本点 × 難易度 × 時間の厳しさ × 速さ × 正確さ）
 *
 * 「正打数」を土台にしているので、長い句・多い枚数を打つほど自然に高くなります。
 * そのうえで、次の倍率で競技どうしの有利・不利をそろえています。
 *
 *   ・時間の厳しさ … 制限時間が短いほど高い。時間が長いほど低い
 *   ・速さ         … 速く打つほど高い。枚数が少なくても速ければ多い枚数を追い越せる
 *   ・正確さ       … ミスが多いほど低い
 *
 * すべての競技・難易度で同じ式を使うため、設定を変えても矛盾しません。
 */

/**
 * 1枚の札の価値を測るための基準の打数（一首ぶん）。
 *
 * 「句だけ」と「一首」を同じ土俵で比べるために使います。
 * 1枚あたりの打数がこの値より少ないほど、1枚の価値は軽くなります。
 */
export const referenceCardKeys = 63;

/**
 * 時間の厳しさを測る基準の秒数。
 * 制限時間がこの秒数のとき倍率は1.0になり、短いほど高く・長いほど低くなります。
 */
export const referenceSeconds = 60;

/**
 * 時間の厳しさ倍率の下限・上限。
 *
 * 600秒（10分）のように長い競技で倍率が0に近づくと、打った量が得点に残りません。
 * 30秒のような短い競技で跳ね上がりすぎないよう、上下を抑えます。
 */
export const timePressureMin = 0.25;
export const timePressureMax = 3;

/**
 * 時間の厳しさを測る基準の秒数（100首モード）。
 *
 * 100首モードは持ち時間が60秒でも、実際には「100首を何分で打ち切ったか」が
 * 実質の制限時間になります（6,285打を60秒では打ち切れないため）。
 * そこで実測の経過時間を、この秒数と比べて厳しさを測ります。
 * 600秒（10分＝300正打/分）で等倍です。
 */
export const hundredReferenceSeconds = 600;

/**
 * 速さの基準（1分あたりの正打数）。
 *
 * 日本語ローマ字入力では、200正打/分が「日常的なPC入力に支障がない水準」の目安です。
 * この速さで倍率1.0、その半分（100）で0.125になります。
 */
export const referenceKpm = 200;

/**
 * 速さの倍率を伸ばす強さ（指数）。
 *
 * 倍率 = (kpm ÷ 200)³ です。
 *
 *   150基礎   … ×0.42
 *   200一般   … ×1.00
 *   300スムーズ… ×3.38
 *   400速い   … ×8.00
 *   503超高速 … ×15.91
 *
 * 3乗にしているのは、速さの差がそのまま点差になるようにするためです。
 * 1乗では「打った量」しか評価されず、速い人の努力が点数に出ませんでした。
 */
export const speedRateExponent = 3;

/**
 * 速さの倍率に上限をつける速度（正打/分）。
 *
 * 306 WPM（2024年、15秒のバーストの世界最速記録）を正打/分に直した値です。
 * 1 WPM ≒ 5打/分なので 306 × 5 = 1,530 になります。
 *
 * 上限が無いと、速度が少し違うだけで点数が数十倍に開き、上位が
 * 「速さ」ではなく「枚数」で並んでしまうため、人類最速の記録で頭打ちにします。
 */
export const speedRateMaxKpm = 1530;

/** 速さ倍率の上限値。1,530正打/分のときの (1530 ÷ 200)³ です。 */
export const speedRateMax = (speedRateMaxKpm / referenceKpm) ** speedRateExponent;

/** 速さ倍率の下限。遅くても0.1を下回らないようにします。 */
export const speedRateMin = 0.1;

/**
 * ミス率による減点の強さ。
 *
 * ミスがまったく無ければ1.0、ミス率100%でこの割合（0.2）まで下がります。
 * 速い人ほど強く効かせたいので、√(速度比) を掛けて重みを変えます
 * （1回のミスが次の打鍵の遅れに直結し、取り返すのに時間がかかるため）。
 */
export const missPenaltyRate = 0.8;

/**
 * 点数の土台。プレイ全体の得点は「この点 × 各倍率」で計算します。
 *
 * 1000にしているのは、一般的な速さ（200正打/分）で8枚打つと約700点になり、
 * 超高速（503正打/分）だと約9,000点と、桁が読みやすい大きさになるためです。
 */
export const scoreBase = 1000;

/**
 * 1回のプレイで出せる点数の上限。
 *
 * 「世界最速（speedRateMaxKpm）で、ほかの条件がすべて等倍（×1.0）」のときの点です。
 * これを超える値は出ません。自動入力のように人間の速度を大きく超える記録でも、
 * ここで頭打ちになるので、ランキングが異常値で埋まりません。
 *
 *   1,000 × 447.70 = 447,708 点
 */
export const scoreMax = Math.round(scoreBase * speedRateMax);

/*
 * 完走ボーナスはありません。
 *
 * 以前は「最後まで打ち切ったら加点」していましたが、枚数に比例する加点は
 * 打った量（正打数）の二重取りになります。100首を完走すれば、その分だけで
 * 点数が高くなるのは当然で、別にボーナスを足す必要がありません。
 *
 * 完走の価値は「速く終えるほど速さの倍率が上がる」形ですでに反映されます。
 */

/** 上下ともノーミスで1首クリアしたときの追加延長（秒）。 */
export const cleanBonus = 3;

/** 入力速度で増やせる延長の最大秒数。 */
export const maxSpeedSeconds = 3;

/** 連続ノーミスで増やせる延長の最大秒数。 */
export const maxStreakBonus = 3;

/** 公開する名前の最大文字数。 */
export const nameMaxLength = 12;

/** 名前を入れていないときに公開される名前。 */
export const defaultName = '名無し';

// --- 端末に保存するときのキー ---------------------------------------------

export const STORAGE_KEYS = {
  /** 公開する名前。 */
  playerName: 'uta-typing-name',
  /** 設定値の接頭辞。うしろに項目名が続きます。 */
  settingsPrefix: 'uta-typing-settings-v1-',
  /** トップ画面で前回表示した札の番号。 */
  featuredPoem: 'uta-featured-poem',
  /** 参加人数を数えるための、このブラウザーのID。 */
  clientId: 'uta-typing-client-id',
} as const;

/**
 * ランキング一覧に出す最大件数。
 * サーバーが1つの条件（競技・難易度・枚数）ごとに残す件数と合わせています。
 */
export const rankingTopCount = 1000;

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
