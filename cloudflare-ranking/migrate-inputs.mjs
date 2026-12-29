#!/usr/bin/env node
// 計算の入力を保存する形へ移行するための一度きりのスクリプトです。
//
// スコアは保存せず、保存した入力（inputs）から計算する方式になりました。
// それ以前の記録には inputs がないため、このスクリプトで一度だけ逆算して埋めます。
//
// 移行は Worker 側で「実行済み」の印を残すため、2回目以降は拒否されます。
// 移行が終わったら、このファイルごと削除してください。
//
// 使い方: node cloudflare-ranking/migrate-inputs.mjs <WorkerのURL>

const [endpoint] = process.argv.slice(2);
if (!endpoint) {
  console.error('使い方: node migrate-inputs.mjs <WorkerのURL>');
  process.exit(1);
}

// Worker の URL でも、API の URL でも動くようにします。
const url = endpoint.endsWith('/api/rankings')
  ? new URL(endpoint)
  : new URL('/api/rankings', endpoint);
url.search = new URLSearchParams({ view: 'migrate' }).toString();

const response = await fetch(url, { headers: { 'Cache-Control': 'no-store' } });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error('移行できませんでした:', body.error ?? response.status);
  process.exit(1);
}
console.log(`移行しました: ${body.updated} / ${body.scanned} 件`);
