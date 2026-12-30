// ゲームで使う「型（データの形）」だけをまとめたファイルです。
// 画面・ロジック・通信の各ファイルが同じ型を共有できるようにします。

/** ゲームの画面。一度に1つだけ表示されます。 */
export type Screen = 'home' | 'settings' | 'ready' | 'play' | 'result' | 'how' | 'ranking';

/** ランキングに保存される1件の記録。 */
export type RecordRow = {
  id?: string;
  name: string;
  /**
   * スコア。inputs があればそちらから計算した値が入ります。
   * 古い記録はサーバーに保存された値のままです。
   */
  score: number;
  completed: number;
  time: number;
  date: number;
  competition?: string;
  mode?: string;
  setting?: number;
  /** ミスした回数。 */
  mistakes?: number;
  /** 正しく打てたキーの数。 */
  correct?: number;
  // 速度を保存する前の古い記録には、この2項目がありません。
  peakKpm?: number;
  averageKpm?: number;
  /**
   * スコアを計算するための入力（真実の源）。
   *
   * スコアそのものは保存せず、この入力から毎回計算します。
   * 計算方法を変えたときに、過去の記録も自動で新しい式になるようにするためです。
   */
  inputs?: ScoreInputs | string | null;
};

/**
 * スコアを計算するための入力。
 *
 * scoring.ts の scoreRound に、そのまま渡せる形にしています。
 * サーバーはこの中身をそのまま保存し、表示するときに計算し直します。
 */
export type ScoreInputs = {
  /** クリアした枚数。 */
  cards: number;
  /** 正しく打ったキー数。 */
  keys: number;
  /** ミスした回数。 */
  misses: number;
  /** プレイ時間（秒）。 */
  seconds: number;
  /** 難易度の倍率。 */
  multiplier: number;
  /** 難易度ごとの基準枚数（1分あたり）。 */
  cardsPerMinute: number;
  /** 1枚あたりの打数。 */
  keysPerCard: number;
  /** 時間の厳しさを測る秒数。 */
  roundSeconds: number;
  /** 100首モードか。 */
  hundredMode?: boolean;
  /** 100首モードの実測の経過時間（秒）。 */
  hundredSeconds?: number;
  /** 競技かるたの盤面の枚数。 */
  boardCards?: number;
  /** 固定時間チャレンジの山札の枚数。 */
  deckCards?: number;
  /** 枚数指定タイムアタックか。 */
  finishRequired?: boolean;
  /**
   * 取りかかり（読まれてから打ち始めるまで）の秒数の合計。
   *
   * 暗唱（ヒントなし）と競技かるただけで使います。
   * 札を覚えているほど短くなるので、「覚えているか」を点数に映す指標です。
   */
  reactionSeconds?: number;
  /** 取りかかりを測った札の枚数。reactionSeconds の平均を出すのに使います。 */
  reactionCards?: number;
  /**
   * お手つき（読まれた札ではない札を取った）の回数。競技かるただけで使います。
   *
   * 単なる打ち間違い（misses）とは分けて数えます。
   * 取り違えは「札を覚えていない」ことの表れなので、重く減点します。
   */
  fouls?: number;
};

/** ランキング画面の絞り込み条件。空文字と null は「すべて」を表します。 */
export type RankingFilters = {
  competition: string;
  mode: string;
  limit: number | null;
};

/**
 * 速度ランキングの並べ方。
 * average は1プレイの平均速度、peak は直近5秒の最高速度です。
 */
export type SpeedMetric = 'average' | 'peak';

/** プレイ中に一瞬だけ表示する「加点」のお知らせ。 */
export type Milestone = {
  title: string;
  seconds: number;
  points: number;
  speedSeconds: number;
  id: number;
};

/** ローマ字ガイドの1区切り（かな1〜2文字と、それに対応するキー）。 */
export type GuidePart = { keys: string; kana: string };

/** 入力候補のつながり。`keys` を打つと `end` 文字目のかなまで進みます。 */
export type Edge = { keys: string; end: number };

/** 札の本文1文字（または1単語）と、読みの中での位置。 */
export type PoemUnit = { text: string; start: number; end: number };
