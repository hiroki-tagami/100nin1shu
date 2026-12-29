#!/usr/bin/env node
// 計算の入力を保存する形へ移行するための一度きりのスクリプトです。
//
// スコアは保存せず、保存した入力（inputs）から計算する方式になりました。
// それ以前の記録には inputs がないため、このスクリプトで一度だけ逆算して埋めます。
//
// 使い方:
//   1. Worker をデプロイする（環境変数 MIGRATE_TOKEN を設定しておく）
//      npx wrangler secret put MIGRATE_TOKEN --config cloudflare-ranking/wrangler.jsonc
//   2. このスクリプトを実行する
//      node cloudflare-ranking/migrate-inputs.mjs <WorkerのURL> <合言葉>
//   3. 終わったら合言葉を消す（これ以降は移行できなくなります）
//      npx wrangler secret delete MIGRATE_TOKEN --config cloudflare-ranking/wrangler.jsonc
//
// 移行が終わったら、このファイルごと削除してください。

const [endpoint, token] = process.argv.slice(2);
if (!endpoint || !token) {
  console.error('使い方: node migrate-inputs.mjs <WorkerのURL> <合言葉>');
  process.exit(1);
}

// Worker の URL でも、API の URL でも動くようにします。
const url = endpoint.endsWith('/api/rankings')
  ? new URL(endpoint)
  : new URL('/api/rankings', endpoint);
url.search = new URLSearchParams({ view: 'migrate', token }).toString();

const response = await fetch(url, { headers: { 'Cache-Control': 'no-store' } });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error('移行できませんでした:', body.error ?? response.status);
  process.exit(1);
}
console.log(`移行しました: ${body.updated} / ${body.scanned} 件（すでに移行済みの記録は飛ばしています）`);
