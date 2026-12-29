// 点数・速度・時間延長の計算をまとめたファイルです。
//
// 画面から切り離した「純粋な計算」だけを置いています。
// 同じ入力なら必ず同じ結果になるので、動作を確かめやすくなります。
//
// 得点の式（すべての競技・難易度で共通）:
//
//   得点 = 点数の土台
//        × 難易度（1枚の価値）
//        × 時間の厳しさ
//        × 速さの倍率
//        × 正確さ
//        × 達成の割合（取った枚数 ÷ 基準枚数）
//        × 取りかかり（暗唱・かるたのみ）
//
// 「打った量（正打数）」ではなく「速さ」を土台にしているのが要点です。
// 打数をそのまま足すと、100首のような長い競技だけが極端に高くなるため、
// 枚数は「基準に対してどれだけ打てたか」の割合として効かせます。
//
// 難易度ごとの基準枚数（cardsPerMinute）があるので、句だけの難易度で
// たくさん打てても、一首で少なくしか打てなくても、同じ土俵で比べられます。
//
// このゲームの本質は「札を覚えていること」と「早く取れること」です。
// 速さの倍率は2乗で抑え、覚えているかどうかは、難易度（暗唱・かるた）と
// 取りかかり（読まれてから打ち始めるまでの秒数）で差を付けます。

import {
  hundredReferenceSeconds,
  karutaAchievementBase,
  karutaFoulPenaltyRate,
  missPenaltyRate,
  reactionRateMax,
  reactionRateMin,
  reactionReferenceSeconds,
  reactionSecondsFloor,
  referenceCardKeys,
  referenceKpm,
  referenceSeconds,
  scoreBase,
  scoreMax,
  speedRateExponent,
  speedRateMax,
  speedRateMin,
  speedWindowMs,
  timeBonusCeiling,
  timePressureMax,
  timePressureMin,
} from './game-rules';
import type { ScoreInputs } from './types';

/** 1回のプレイで測ったタイピング成績。 */
export type TypingMetrics = {
  /** ミス率（例：'12.3'）。表示用に小数1桁の文字列です。 */
  missRate: string;
  /** 1分あたりの正打数。 */
  kpm: number;
  /** 1秒あたりの正打数。 */
  kps: number;
};

/**
 * 正打数・ミス数・秒数からタイピング成績を計算します。
 * ミス率 = ミス ÷ (正打 + ミス) です。
 */
export function typingMetrics(correct: number, misses: number, seconds: number): TypingMetrics {
  /** 打った回数の合計（正打＋ミス）。ミス率の分母になります。 */
  const attempts = correct + misses;
  return {
    missRate: attempts ? (100 * misses / attempts).toFixed(1) : '0.0',
    kpm: seconds > 0 ? Math.round(correct * 60 / seconds) : 0,
    kps: seconds > 0 ? correct / seconds : 0,
  };
}

/**
 * 直近の打鍵から「1分あたりの正打数」を求めます。
 * 開始から5秒未満のときは、実際にプレイした時間で割ります。
 */
export function windowKpm(count: number, elapsedMs: number) {
  /** 割る時間。開始直後は5秒より短い実際の時間を使います。 */
  const windowMs = Math.min(speedWindowMs, elapsedMs);
  return windowMs > 0 ? count * 60000 / windowMs : 0;
}

// --- 倍率の計算 -----------------------------------------------------------

/**
 * 制限時間の厳しさを倍率にします。
 *
 * 制限時間が短いほど、1打にかけられる時間が少なく難しくなります。
 * 基準（60秒）で1.0、30秒で2.0、120秒で0.5です。
 * 長すぎる競技で0に近づきすぎないよう、下限・上限で抑えています。
 */
export function timePressure(seconds: number) {
  if (!(seconds > 0)) return 1;
  return Math.min(timePressureMax, Math.max(timePressureMin, referenceSeconds / seconds));
}

/**
 * 100首モードの時間の厳しさ。
 *
 * 持ち時間（60秒など）ではなく、実測の経過時間を hundredReferenceSeconds と
 * 比べます。100首を速く打ち切るほど高い倍率になります。
 */
export function hundredPressure(seconds: number) {
  if (!(seconds > 0)) return 1;
  return Math.min(timePressureMax, Math.max(timePressureMin, hundredReferenceSeconds / seconds));
}

/**
 * 速さを倍率にします。
 *
 *   倍率 = (kpm ÷ 200)²     上限は (1530 ÷ 200)² = 58.5
 *
 *   150基礎   … ×0.56
 *   200一般   … ×1.00（ここが基準）
 *   300スムーズ… ×2.25
 *   400速い   … ×4.00
 *   503超高速 … ×6.33
 *   1530最速  … ×58.5（上限）
 *
 * 基準の200正打/分は、日本語ローマ字入力で「日常的なPC入力に支障がない水準」の
 * 目安です。上限の1,530正打/分（306 WPM）は、2024年に出たバーストの世界最速記録です。
 */
export function speedRate(kpm: number) {
  if (!(kpm > 0)) return speedRateMin;
  const rate = (kpm / referenceKpm) ** speedRateExponent;
  return Math.min(speedRateMax, Math.max(speedRateMin, rate));
}

/**
 * 正確さを倍率にします（missPenaltyRate〜1）。
 *
 * ミス率0%で1倍、100%で missPenaltyRate（0.2）まで下がります。
 * 速い人ほど1回のミスが痛いので、√(速度比) で重みを付けます。
 *
 *   200正打/分・ミス5%  … ×0.960（従来どおり）
 *   503正打/分・ミス5%  … ×0.908（1.6倍重い）
 *   503正打/分・ミス20% … ×0.633
 */
export function accuracyRate(missRatePercent: number, kpm = referenceKpm) {
  /** 0〜1に直したミス率。 */
  const rate = Math.min(1, Math.max(0, missRatePercent / 100));
  /** 速さによる重み。200正打/分で1.0、503で約1.59になります。 */
  const weight = Math.sqrt(Math.max(0.01, kpm / referenceKpm));
  return Math.max(missPenaltyRate, 1 - rate * (1 - missPenaltyRate) * weight);
}

/**
 * 取りかかり（読まれてから打ち始めるまで）の倍率を求めます。
 *
 * 基準の秒数ちょうどで1.0、その半分で2.0、2倍で0.5になります。
 * 札を覚えている人は読唱の終わりを待たずに手が動くので高く、
 * 覚えていない人は本文を探し始めてから打つので低くなります。
 *
 *   0.4秒 … ×3.0（覚えていて、読唱の途中から打ち始める）
 *   1.2秒 … ×1.0（基準）
 *   2.4秒 … ×0.5（本文を探してから打ち始める）
 *   3秒以上 … ×0.4（下限）
 *
 * 本文が最初から見えている難易度では、この倍率を掛けません
 * （探す手間がないため）。
 */
export function reactionRate(seconds: number) {
  if (!(reactionReferenceSeconds > 0)) return 1;
  if (!Number.isFinite(seconds) || seconds < 0) return 1;
  /** 0で割らないよう、測った秒数には下限を置きます。 */
  const measured = Math.max(reactionSecondsFloor, seconds);
  const rate = reactionReferenceSeconds / measured;
  return Math.min(reactionRateMax, Math.max(reactionRateMin, rate));
}

/**
 * 難易度の実効倍率を求めます。
 *
 * 「句だけ」は1枚あたりの打数が一首の半分ほどなので、同じ枚数を打っても
 * 1枚の価値は軽くなります。難易度の倍率に、1枚あたりの打数の比の平方根を
 * 掛けて補正します（平方根にしているのは、補正しすぎると句だけの難易度が
 * 一首と同点になり、難易度を選ぶ意味がなくなるためです）。
 *
 *   上の句のみ（30.8打） … ×1.43
 *   下の句のみ（32.0打） … ×1.40
 *   一首・分割・暗唱（62.9打）… ×1.00
 */
export function difficultyRate(multiplier: number, keysPerCard: number) {
  if (!(keysPerCard > 0)) return multiplier;
  return multiplier * Math.sqrt(referenceCardKeys / keysPerCard);
}

/** 達成の割合。難易度ごとの基準枚数に対して、どれだけ打てたかを表します。 */
export function achievementRate(cards: number, cardsPerMinute: number, seconds: number) {
  if (!(cardsPerMinute > 0) || !(seconds > 0)) return 0;
  /** その難易度で、その時間なら何枚打てるのが標準か。 */
  const expected = cardsPerMinute * seconds / 60;
  if (!(expected > 0)) return 0;
  return cards / expected;
}

/** 点数の内訳（結果画面に出す「根拠」）。 */
export type ScoreBreakdown = {
  /** 札ごとの記録（結果画面の「1枚あたり」と速度の表示に使います）。 */
  cards: {
    /** 正しく打ったキー数。 */
    keys: number;
    /** この札で入った点。 */
    points: number;
    /** 難易度の実効倍率（1枚の価値）。 */
    difficulty: number;
    /** 時間の厳しさ（制限時間から決まる倍率）。 */
    pressure: number;
    /** 速さの倍率。 */
    speed: number;
    /** 正確さの倍率。 */
    accuracy: number;
    /** 達成の割合（この札のぶん）。 */
    achievement: number;
    /** 取りかかりの倍率。 */
    reaction: number;
    /** お手つきによる減点の倍率。 */
    foul: number;
  }[];
  /** 使った制限時間（秒）。時間の厳しさの根拠です。 */
  roundSeconds: number;
  /** プレイ全体で使った倍率。 */
  difficulty: number;
  pressure: number;
  speed: number;
  accuracy: number;
  /** 達成の割合（取った枚数 ÷ 基準枚数）。 */
  achievement: number;
  /** 取りかかりの倍率（平均の秒数から決まる倍率）。 */
  reaction: number;
  /** お手つきによる減点の倍率。お手つきが無ければ1.0。 */
  foul: number;
  /** お手つきの回数（競技かるただけ）。 */
  fouls: number;
  /** プレイ全体の平均速度（正打/分）。 */
  kpm: number;
  /** ミス率（%）。 */
  missRate: number;
  /** 打った枚数。 */
  cards_done: number;
  /**
   * 項目ごとの「稼いだ点数」。
   *
   * 得点は倍率の掛け算なので、単純に分け合うことはできません。
   * そこで土台から順に1つずつ掛けていき、掛ける前と後の差をその項目の寄与とします。
   * base ＋ difficulty ＋ pressure ＋ speed ＋ accuracy ＋ achievement ＋ reaction ＋ foul が
   * ほぼ実際の得点に一致します（丸めのぶんだけずれます）。
   */
  contribution: {
    /** 倍率をすべて 1.0 としたときの点（点数の土台）。 */
    base: number;
    difficulty: number;
    pressure: number;
    speed: number;
    accuracy: number;
    achievement: number;
    reaction: number;
    foul: number;
  };
};

/** 記録がないときの内訳。 */
export function emptyBreakdown(roundSeconds = 0): ScoreBreakdown {
  return {
    cards: [], roundSeconds,
    difficulty: 1, pressure: 1, speed: 1, accuracy: 1, achievement: 0, reaction: 1, foul: 1, fouls: 0,
    kpm: 0, missRate: 0, cards_done: 0,
    contribution: {
      base: 0, difficulty: 0, pressure: 0, speed: 0, accuracy: 0, achievement: 0, reaction: 0, foul: 0,
    },
  };
}

/** 1回のプレイの結果から得点を計算するための入力。 */
export type RoundScoreOptions = ScoreInputs;

/**
 * 計算に使った入力を、保存できる形に整えます。
 * スコアは保存せず、この入力から毎回計算し直します。
 */
export function scoreInputsOf(options: RoundScoreOptions): ScoreInputs {
  const inputs: ScoreInputs = {
    cards: options.cards,
    keys: options.keys,
    misses: options.misses,
    seconds: options.seconds,
    multiplier: options.multiplier,
    cardsPerMinute: options.cardsPerMinute,
    keysPerCard: options.keysPerCard,
    roundSeconds: options.roundSeconds,
  };
  if (options.hundredMode) {
    inputs.hundredMode = true;
    inputs.hundredSeconds = options.hundredSeconds ?? options.seconds;
  }
  if (options.boardCards != null) inputs.boardCards = options.boardCards;
  if (options.deckCards != null) inputs.deckCards = options.deckCards;
  if (options.finishRequired) inputs.finishRequired = true;
  if (options.reactionSeconds) inputs.reactionSeconds = options.reactionSeconds;
  if (options.reactionCards) inputs.reactionCards = options.reactionCards;
  if (options.fouls) inputs.fouls = options.fouls;
  return inputs;
}

/**
 * 達成の割合を求めます。
 *
 * 競技によって「何をもって達成とするか」が違うので、ここで分けます。
 *
 *   ・かるた        … 5枚（karutaAchievementBase）で1.0。取った枚数に比例
 *   ・枚数指定      … 打ち切るのが前提なので1.0（速さだけで競う）
 *   ・固定時間      … 1.0（何枚打てたかは速さで評価する）
 *   ・100首         … 100首のうち何首打ち切ったか
 *   ・そのほか      … 基準枚数に対して、その時間で何枚打てたか
 *
 * かるたは「25枚のうち何枚取れたか」ではなく「5枚で1.0」にしています。
 * 盤面の枚数を分母にすると、25枚の盤面を5枚しか取れなかったときに0.2倍となり、
 * 枚数を増やすほど点が下がってしまいます。かるたは枚数が多いほど
 * 覚えていることが問われるので、取った枚数に比例して伸びる形にしています。
 *
 * 固定時間チャレンジは「制限時間内に何枚打てるか」を競う競技なので、
 * 打った枚数は速さの倍率がそのまま表します。達成の割合でも枚数を測ると、
 * 同じことを二重に評価してしまいます。
 * また、山札（100首）に対する割合で測ると、60秒では100首打ち切れないため
 * 常に減点になってしまいます（8枚なら 0.08）。
 */
function achievementOf(
  options: RoundScoreOptions,
  cards: number,
  cardsPerMinute: number,
  seconds: number,
) {
  if (options.boardCards != null) {
    return Math.max(0, cards) / karutaAchievementBase;
  }
  if (options.finishRequired) return cards > 0 ? 1 : 0;
  if (options.hundredMode) return Math.max(0, cards) / 100;
  /*
   * 固定時間チャレンジ。何枚打てたかは速さの倍率が表すので、達成の割合は
   * 1.0 固定にします（1枚も打たなければ0）。
   */
  if (options.deckCards != null) return cards > 0 ? 1 : 0;
  return achievementRate(cards, cardsPerMinute, seconds);
}

/**
 * 取りかかりの倍率を求めます。
 *
 * 測った合計秒数を札の枚数で割った平均を、基準（1.2秒）と比べます。
 * 測っていない競技・難易度は1.0（倍率を掛けない）です。
 */
function reactionOf(options: RoundScoreOptions) {
  const total = options.reactionSeconds ?? 0;
  const cards = options.reactionCards ?? 0;
  if (!(total > 0) || !(cards > 0)) return 1;
  return reactionRate(total / cards);
}

/**
 * お手つきによる減点の倍率を求めます。
 *
 * 1枚につき何回お手つきしたかで決めます。お手つきが無ければ1.0です。
 * 取り違えは「札を覚えていない」ことの表れなので、単なる打ち間違いより
 * 重く扱います。1枚あたり1回で 1 ÷ (1 + 2.8) ≒ 0.26倍になります。
 */
function foulRate(options: RoundScoreOptions) {
  const fouls = options.fouls ?? 0;
  const cards = options.cards;
  if (!(fouls > 0) || !(cards > 0)) return 1;
  return 1 / (1 + fouls / cards * karutaFoulPenaltyRate);
}

/**
 * 1回のプレイの得点を計算します。
 *
 * 倍率を1つずつ掛けながら各項目の寄与も求めます。
 * 寄与をすべて足すと、実際の得点にほぼ一致します。
 */
export function scoreRound(options: RoundScoreOptions) {
  const { cards, keys, misses, seconds, multiplier, cardsPerMinute, keysPerCard } = options;
  /*
   * 速さとミス率は、丸める前の値で計算します。
   * typingMetrics は画面に出すために丸めた値（整数の kpm と小数1桁のミス率）を
   * 返すので、そのまま計算に使うと、丸めのぶんだけ点数がずれます。
   * サーバー側（cloudflare-ranking/scoring.mjs）と同じ値になるよう、ここでは
   * 生の値から計算します。
   */
  const kpm = seconds > 0 ? keys * 60 / seconds : 0;
  const attempts = keys + misses;
  const missPercent = attempts > 0 ? 100 * misses / attempts : 0;
  const difficulty = difficultyRate(multiplier, keysPerCard);
  const pressure = options.hundredMode
    ? hundredPressure(options.hundredSeconds ?? options.roundSeconds)
    : timePressure(options.roundSeconds);
  const speed = speedRate(kpm);
  const accuracy = accuracyRate(missPercent, kpm);
  /**
   * 達成の割合。
   *
   *   ・競技かるた … 盤面の枚数のうち何枚取れたか（全部取ると1.0）
   *   ・100首モード … 100首のうち何首打ち切ったか（100首で1.0）
   *   ・そのほか    … その難易度の基準枚数に対して、その時間で何枚打てたか
   *
   * かるたで取った枚数を時間で割ると、「速く全部取る」ことが速さの倍率と
   * 達成の割合で二重に効いてしまうため、枚数の比だけで測ります。
   */
  const achievement = achievementOf(options, cards, cardsPerMinute, seconds);
  /** 取りかかりの倍率。暗唱（ヒントなし）と競技かるただけ、1.0以外になります。 */
  const reaction = reactionOf(options);
  /** お手つきの減点。お手つきが無ければ1.0です。 */
  const foul = foulRate(options);

  /** 倍率を1つずつ掛けていく順番。 */
  const steps: [keyof ScoreBreakdown['contribution'], number][] = [
    ['difficulty', difficulty],
    ['pressure', pressure],
    ['speed', speed],
    ['accuracy', accuracy],
    ['achievement', achievement],
    ['reaction', reaction],
    ['foul', foul],
  ];
  const contribution = {
    base: scoreBase, difficulty: 0, pressure: 0, speed: 0, accuracy: 0, achievement: 0, reaction: 0, foul: 0,
  };
  let running = scoreBase;
  for (const [key, rate] of steps) {
    const next = running * rate;
    contribution[key] = Math.round(next - running);
    running = next;
  }

  /**
   * 最終的な点数。異常値の上限（scoreMax）で頭打ちにします。
   *
   * 速さ・時間・達成の割合は掛け算なので、人間の速度を大きく超える記録
   * （自動入力など）では何千万点にも跳ね上がります。上限を1か所に置くことで、
   * ランキングが異常値で埋まるのを防ぎます。
   */
  const raw = Math.round(running);
  const points = Math.min(scoreMax, Math.max(0, raw));
  /** 上限に当たったか（内訳の表示に使います）。 */
  const capped = raw > scoreMax;
  /** 1枚あたりの点。内訳の「1枚あたり」表示に使います。 */
  const perCard = cards > 0 ? Math.round(points / cards) : 0;
  return {
    points,
    capped,
    breakdown: {
      cards: Array.from({ length: cards }, () => ({
        keys: keysPerCard, points: perCard, difficulty, pressure, speed, accuracy, achievement, reaction, foul,
      })),
      roundSeconds: options.roundSeconds,
      difficulty, pressure, speed, accuracy, achievement, reaction, foul,
      fouls: options.fouls ?? 0,
      kpm, missRate: missPercent, cards_done: cards,
      contribution,
    } satisfies ScoreBreakdown,
  };
}

/**
 * 速く打つほど延長される秒数を求めます（100首モード）。
 * kpmPerSecond 正打/分ごとに＋1秒で、上限は max 秒です。
 */
export function speedBonusSeconds(kpm: number, kpmPerSecond: number, max: number) {
  if (!(kpmPerSecond > 0)) return 0;
  return Math.min(max, Math.floor(kpm / kpmPerSecond));
}

/** 時間延長を配分した結果。 */
export type TimeBonusResult = {
  /** 実際に増えた秒数。 */
  addedSeconds: number;
  /** 新しい残り秒数。 */
  remaining: number;
};

/**
 * 「＋n秒」のボーナスを、残り時間と上限を見ながら配分します。
 * 上限（timeBonusCeiling）を超えたぶんは延長されません。
 */
export function allocateTimeBonus(remainingBefore: number, bonusSeconds: number): TimeBonusResult {
  /** あと何秒まで延長できるか。上限に達していれば0です。 */
  const room = Math.max(0, timeBonusCeiling - remainingBefore);
  const addedSeconds = Math.min(bonusSeconds, room);
  return { addedSeconds, remaining: remainingBefore + addedSeconds };
}
