// 表示用の文字列に変換する小さな関数をまとめたファイルです。
// 画面のあちこちで使う「秒 → 1:05」「ランダムなID」などを1か所に置いています。

/** 秒数を「1:05」の形にします。 */
export function formatElapsed(seconds: number) {
  /** 秒未満を切り捨てた整数の秒。 */
  const whole = Math.floor(seconds);
  /** 分の部分。 */
  const minutes = Math.floor(whole / 60);
  /** 秒の部分。1桁のときは「05」のように0で埋めます。 */
  const rest = String(whole % 60).padStart(2, '0');
  return minutes + ':' + rest;
}

/** タイムアタック用に「1:05.123」の形にします（ミリ秒まで）。 */
export function raceTime(seconds: number) {
  /** ミリ秒に直した時間。 */
  const ms = Math.round(seconds * 1000);
  return formatElapsed(ms / 1000) + '.' + String(ms % 1000).padStart(3, '0');
}

/** 16進数のランダム文字列を作ります。記録のIDに使います。 */
export function randomHex(bytes: number) {
  /** 暗号学的に安全な乱数。他人が推測できないIDを作るために使います。 */
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, n => n.toString(16).padStart(2, '0')).join('');
}

/** 数値かどうかを調べます。 */
function isNumber(value: unknown): value is number {
  return typeof value === 'number';
}

/**
 * 「1以上 max 以下の整数か」を判定する関数を作ります。
 * 保存された設定が壊れていないか確認するのに使います。
 */
export function wholeNumberUpTo(max: number) {
  return (value: unknown): value is number => {
    if (!isNumber(value)) return false;
    if (!Number.isInteger(value)) return false;
    return value >= 1 && value <= max;
  };
}
