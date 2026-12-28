// アプリの入口です。
//
// ここでは「HTML の #root に App を描く」だけを行います。
// ゲームの処理は App.tsx 以降の各ファイルに分かれています。

import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './lane.css';
import { App } from './App';
import { allPoems } from './poem-text';

function MissingPoems() {
  return <p>poems.json に歌を追加してください。</p>;
}

const root = document.getElementById('root');
if (!root) throw new Error('#root が見つかりません');

createRoot(root).render(
  <React.StrictMode>
    {allPoems.length ? <App /> : <MissingPoems />}
  </React.StrictMode>,
);
