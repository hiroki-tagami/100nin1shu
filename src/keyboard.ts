// 設定画面のキーボード操作をまとめたファイルです。
//
// マウスがなくても、矢印キーと Enter だけで遊び方を選べるようにしています。

import type React from 'react';

/** ラジオボタンかどうかを調べます。 */
function isRadioInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'radio';
}

/** 入力変換中や修飾キー同時押しは、通常の操作として扱いません。 */
function isModifierPressed(event: React.KeyboardEvent) {
  return event.nativeEvent.isComposing || event.shiftKey || event.altKey
    || event.ctrlKey || event.metaKey;
}

function isArrowKey(key: string) {
  return key === 'ArrowLeft' || key === 'ArrowRight'
    || key === 'ArrowUp' || key === 'ArrowDown';
}

function isStartKey(key: string) {
  return key === 'Enter' || key === ' ';
}

/**
 * 左右キーは同じ項目の候補を選び、上下キーは別の項目へ移動します。
 * 競技によって最後の項目が変わるため、表示中のラジオボタンから候補を求めます。
 */
function moveFocus(event: React.KeyboardEvent<HTMLDivElement>, radio: HTMLInputElement) {
  const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
  const selector = horizontal
    ? 'input[type="radio"][name="' + radio.name + '"]'
    : 'input[type="radio"]:checked';

  const choices = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>(selector));
  const index = choices.indexOf(radio);
  if (index < 0) return;

  const nextIndex = (index + (forward ? 1 : -1) + choices.length) % choices.length;
  const next = choices[nextIndex];
  next.focus();
  if (horizontal) next.click();
}

/**
 * 設定フォームのキーボード操作。
 * 矢印で選択を移し、Enter / Space でゲームを始めます。
 */
export function handleMenuKey(
  event: React.KeyboardEvent<HTMLDivElement>,
  startAction: () => void,
) {
  const radio = event.target;
  if (!isRadioInput(radio)) return;
  if (isModifierPressed(event)) return;

  if (isStartKey(event.key)) {
    event.preventDefault();
    if (!event.repeat) startAction();
    return;
  }
  if (!isArrowKey(event.key)) return;

  event.preventDefault();
  moveFocus(event, radio);
}
