#!/usr/bin/env node
// 計算の入力を保存する形へ移行するための一度きりのスクリプトです。
//
// スコアは保存せず、保存した入力（inputs）から計算する方式になりました。
// それ以前の記録には inputs がないため、このスクリプトで逆算して埋めます。
//
// 移行の内容に誤りがあったときは --repair を付けると、いったん埋めた記録も
// 保存済みの値から作り直します（1回だけ）。
//
// 使い方: node cloudflare-ranking/migrate-inputs.mjs <WorkerのURL> [--repair]

const args = process.argv.slice(2);
const endpoint = args.find(arg => !arg.startsWith('--'));
const repair = args.includes('--repair');

if (!endpoint) {
  console.error('使い方: node migrate-inputs.mjs <WorkerのURL> [--repair]');
  process.exit(1);
}

// Worker の URL でも、API の URL でも動くようにします。
const url = endpoint.endsWith('/api/rankings')
  ? new URL(endpoint)
  : new URL('/api/rankings', endpoint);
url.search = new URLSearchParams(repair ? { view: 'migrate', repair: '1' } : { view: 'migrate' }).toString();

const response = await fetch(url, { headers: { 'Cache-Control': 'no-store' } });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error('移行できませんでした:', body.error ?? response.status);
  process.exit(1);
}
console.log(`${repair ? '作り直しました' : '移行しました'}: ${body.updated} / ${body.scanned} 件`);
