# ランキング保存用の API（Cloudflare Workers）

歌麻呂タイピングのランキングを保存するための、小さな API です。
Cloudflare Workers の Durable Object（SQLite）に記録を保存します。

## できること

| メソッド | パス | 説明 |
| --- | --- | --- |
| GET | `/api/rankings?view=global` | 総合ランキング（スコア順）を返します |
| GET | `/api/rankings?competition=...&mode=...&limit=...` | 条件ごとの上位10件を返します（競技かるたは `mode` を無視します） |
| GET | `/api/rankings?view=speed&metric=average` | 速度ランキング（平均速度順）を返します |
| GET | `/api/rankings?view=speed&metric=peak` | 速度ランキング（最高速度順）を返します |
| GET | `/api/rankings?view=migrate&token=...` | 保存済みの記録に計算の入力（`inputs`）を逆算して埋めます（移行用・合言葉が必要） |
| POST | `/api/rankings` | プレイ結果を1件登録します |

`view=global` には、絞り込み用に `competition` / `mode` / `limit` を組み合わせて指定できます。

`view=speed` は競技・難易度をまたいで速さだけで並べます（`metric` は `average` か `peak`）。
1〜2枚だけ打った記録は、たまたま速い瞬間が出やすいため対象外です（5枚以上のみ）。

### スコアの保存について

記録には**スコアの計算に使った入力**（`inputs`）を保存します。スコアそのものは
表示のたびにブラウザで計算し直すため、計算方法を変えても過去の記録が自動で
新しい式になります（再計算のスクリプトは不要です）。

サーバーには並べ替えと保持件数の判定のため `score` 列も持ちますが、これは
保存時のキャッシュです。ブラウザは `inputs` から計算した値で並べ替え直します。

1つの条件（競技・難易度・枚数）ごとに **1,000件** を保持します。

## 構成

```
cloudflare-ranking/
  worker.mjs              API 本体
  wrangler.jsonc          Cloudflare の設定
  server/rankings.mjs     手元で動かすための Node.js 版
```

## 手元で試す

Node.js 22.13 以降が必要です。

```sh
node cloudflare-ranking/server/rankings.mjs
```

`http://localhost:8787/api/rankings` で応答します。保存先は `data/rankings.sqlite` です。
ブラウザーから呼ぶ場合は、環境変数 `RANKING_ORIGINS` に呼び出し元の URL を指定してください。

```sh
RANKING_ORIGINS=http://localhost:5173 node cloudflare-ranking/server/rankings.mjs
```

ゲーム側の接続先は、ビルド時の環境変数 `VITE_RANKING_API_URL` で変更できます。
未指定の場合は `/api/rankings`（同じドメイン）を使います。

## 公開するとき

`wrangler.jsonc` の `GAME_ORIGIN` を、ゲームを配信する URL に合わせてください。
別のドメインから呼ぶと CORS のエラーになります。

Cloudflare へのデプロイには `wrangler deploy` を使います。認証情報は環境ごとに用意してください。

## 記録について

- 採点対象のプレイだけを「名無し」で自動登録します。
- 各条件の上位100件を保持します（結果画面には上位10件だけを表示します）。
- 競技かるたモードは難易度の設定がないため、競技と枚数だけで順位を分けます。
  そのため `mode` は保存されますが、順位の計算には使われません。
- 名前・成績・速度は公開される情報です。
- 得点はゲーム側で計算しているため、競技用の不正スコア検証は行いません。

## 一度きりの移行（計算の入力を保存する形へ）

スコアを保存せず入力（`inputs`）から計算する方式に変えたため、それ以前の記録には
`inputs` がありません。次の手順で一度だけ埋めます。

```sh
# 1. 合言葉を設定してデプロイ
npx wrangler secret put MIGRATE_TOKEN --config cloudflare-ranking/wrangler.jsonc

# 2. 移行を実行（何度呼んでも、移行済みの記録は飛ばします）
node cloudflare-ranking/migrate-inputs.mjs https://<WorkerのURL> <合言葉>

# 3. 合言葉を消す（これ以降は移行できません）
npx wrangler secret delete MIGRATE_TOKEN --config cloudflare-ranking/wrangler.jsonc
```

移行が終わったら `migrate-inputs.mjs` は削除してください。
