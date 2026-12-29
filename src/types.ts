// ゲームで使う「型（データの形）」だけをまとめたファイルです。
// 画面・ロジック・通信の各ファイルが同じ型を共有できるようにします。

/** ゲームの画面。一度に1つだけ表示されます。 */
export type Screen = 'home' | 'settings' | 'ready' | 'play' | 'result' | 'how' | 'ranking';

/** ランキングに保存される1件の記録。 */
export type RecordRow = {
  id?: string;
  name: string;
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
