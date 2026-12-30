// 端末（ブラウザー）への保存をまとめたファイルです。
//
// localStorage は「ブラウザーを閉じても残るメモ帳」のようなものです。
// 保存できない環境（プライベートモードなど）でもゲームが止まらないよう、
// すべての関数で失敗を無視するか、初期値を返すようにしています。

import { STORAGE_KEYS } from './game-rules';

// --- 設定値の保存 ---------------------------------------------------------

/**
 * 設定値を1項目ずつ読み込みます。
 * 保存されている値が選択肢にない場合は、初期値を返します。
 */
export function loadSetting<T>(field: string, initial: T, isAllowed: (value: unknown) => boolean): T {
  const key = STORAGE_KEYS.settingsPrefix + field;
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return isAllowed(stored) ? (stored as T) : initial;
  } catch {
    return initial;
  }
}

/** 設定値を1項目ずつ保存します。保存できなくても画面には反映されます。 */
export function saveSetting(field: string, value: unknown) {
  try {
    localStorage.setItem(STORAGE_KEYS.settingsPrefix + field, JSON.stringify(value));
  } catch {
    // 保存が制限されている環境では何もしません。
  }
}

// --- 公開する名前 ---------------------------------------------------------

/** 保存されている公開名を返します。未設定なら空文字です。 */
export function loadPlayerName() {
  try {
    return localStorage.getItem(STORAGE_KEYS.playerName) ?? '';
  } catch {
    return '';
  }
}

/** 公開名を保存します。 */
export function savePlayerName(name: string) {
  try {
    localStorage.setItem(STORAGE_KEYS.playerName, name);
  } catch {
    // 保存できない場合は次回の入力時にまた指定してもらいます。
  }
}

// --- 参加人数を数えるためのID ---------------------------------------------

/**
 * このブラウザーを表すIDを返します。
 *
 * リロードするたびに作り直すと、同じ人が何度も新しい参加者として数えられ、
 * 人数がどんどん増えてしまいます。そこで、一度作ったIDは localStorage に残し、
 * 2回目以降は同じIDを使い回します。
 */
export function loadClientId(create: () => string) {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.clientId);
    if (saved && /^[0-9a-f]{16}$/.test(saved)) return saved;
  } catch {
    // 読み出せない環境では、その場で作ったIDを使います。
  }
  const created = create();
  try {
    localStorage.setItem(STORAGE_KEYS.clientId, created);
  } catch {
    // 保存できない環境では、毎回新しいIDになります（人数が少し増えて見えます）。
  }
  return created;
}

// --- トップ画面で表示する札 -----------------------------------------------

/** 前回トップ画面で表示した札の番号を返します。 */
export function loadFeaturedPoemNo() {
  try {
    return Number(sessionStorage.getItem(STORAGE_KEYS.featuredPoem));
  } catch {
    return 0;
  }
}

/** トップ画面で表示した札の番号を覚えておきます。 */
export function saveFeaturedPoemNo(no: number) {
  try {
    sessionStorage.setItem(STORAGE_KEYS.featuredPoem, String(no));
  } catch {
    // 保存できなくても表示はそのまま続けます。
  }
}
