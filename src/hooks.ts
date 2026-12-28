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
  field: string,
  initial: T,
  isAllowed: (value: unknown) => boolean,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => loadSetting(field, initial, isAllowed));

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
