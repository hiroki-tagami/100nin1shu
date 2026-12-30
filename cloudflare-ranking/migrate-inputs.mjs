#!/usr/bin/env node
// 保存済みの記録を作り直すための、一度きりのスクリプトです。
//
// ランキングにはスコアではなく計算の入力（inputs）を保存していますが、
// 難易度の倍率のように「計算方法を変えると意味が変わる」値も入っています。
// このスクリプトは、倍率をいまの定数から引き直し、並べ替えに使う score も
// 計算し直します。
//
// 実行は一度だけです。2回目以降はサーバー側の印（settings 表）で拒否されます。
//
// 使い方: node cloudflare-ranking/migrate-inputs.mjs <WorkerのURL>

const args = process.argv.slice(2);
const view = args.find(arg => arg.startsWith('--view='))?.slice('--view='.length) || 'rescore';
const endpoint = args.find(arg => !arg.startsWith('--'));

if (!endpoint) {
  console.error('使い方: node migrate-inputs.mjs [--view=rescore|rescore-v3] <WorkerのURL>');
  process.exit(1);
}

// Worker の URL でも、API の URL でも動くようにします。
const url = endpoint.endsWith('/api/rankings')
  ? new URL(endpoint)
  : new URL('/api/rankings', endpoint);
url.search = new URLSearchParams({ view }).toString();

const response = await fetch(url, { headers: { 'Cache-Control': 'no-store' } });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error('作り直せませんでした:', body.error ?? response.status);
  process.exit(1);
}
console.log(`作り直しました: ${body.updated} / ${body.scanned} 件`);
