// 画面をまたいで使う小さな React フックを置いたファイルです。

import { useState } from 'react';
import { loadSetting, saveSetting } from './local-store';

/**
 * 端末に保存される設定値です。
 *
 * 項目ごとに別々のキーで保存するので、別のタブで変更したほかの設定まで
 * 上書きしてしまうことがありません。
 */
export function useStoredSetting<T>(
  /** 保存に使う項目名（'mode' など）。 */
  field: string,
  /** まだ保存がないときに使う初期値。 */
  initial: T,
  /** 保存された値を使ってよいか判定する関数（壊れた値への備え）。 */
  isAllowed: (value: unknown) => boolean,
): [T, (next: T) => void] {
  /** 画面に出す値。最初は保存済みの値（なければ初期値）を読みます。 */
  const [value, setValue] = useState<T>(() => loadSetting(field, initial, isAllowed));

  /** 値を変えて、端末にも保存します。 */
  function update(next: T) {
    setValue(next);
    saveSetting(field, next);
  }

  return [value, update];
}

/** 配列の中にある値だけを許可する判定関数を作ります。 */
export function oneOf<T>(allowed: readonly T[]) {
  return (value: unknown): value is T => allowed.some(item => item === value);
}

/** true / false だけを許可する判定関数です。 */
export function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}
