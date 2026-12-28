# 歌麿タイピング（UTAMARO-BOY TYPING）の共有ランキング

GitHub Pages で配信するゲームに、Cloudflare Workers Free のランキング保存先を追加します。SQLite-backed Durable Object は初回デプロイ時に構成されます。ゲーム本体は前回のサーバーランキング対応版を使います。

## 初回の設定

1. ZIP の中の `.github/workflows/deploy.yml` と `cloudflare-ranking/` をゲームのリポジトリの同じ位置に配置します。
2. Cloudflare の Workers Free アカウントで **Workers & Pages** を開き、アカウントの `workers.dev` サブドメインを設定します。すでに手動で公開した場合は同じアカウントを使います。
3. Cloudflare で **Edit Cloudflare Workers** テンプレートから、対象アカウントに限定した API トークンを作成します。
4. GitHub リポジトリの **Settings → Secrets and variables → Actions → Secrets** に、`CLOUDFLARE_API_TOKEN`（上のトークン）と `CLOUDFLARE_ACCOUNT_ID`（対象アカウントの ID）を登録します。
5. **Settings → Pages → Source** を **GitHub Actions** にして、ファイルを `develop` に push します。Actions の **Deploy rankings and game** がランキング API を公開し、続けてゲームをビルドして Pages に公開します。

ゲームには公開された Worker の URL が自動設定されます。以前の Repository variable `VITE_RANKING_API_URL` を残すと、その値を優先します。古い URL が入っていれば変数を削除してください。SQLite の記録を引き継ぐには、同じ Cloudflare アカウント・Worker 名・Durable Object クラス名を使います。

## 確認する

APIのURLに `?competition=hundred&mode=upper&limit=60` を付けて開くと、初回は `[]` が返ります。Pages で時間指定30秒を遊んでから、別のブラウザーでランキングの同じ級・時間を選びます。ゲームを別のドメインに移す場合は、wrangler.jsonc の GAME_ORIGIN を変更して develop に push します。

## 記録と費用

採点するプレイを「名無し」で自動登録し、各条件の上位10件を保持します。名前・成績・最高／平均速度は公開情報です。以前の端末内の記録は自動送信されません。得点はゲーム側で計算するため、競技用の不正スコア検証は含みません。

Free プランではリクエスト数やDBの読み書きなどに上限があり、超えるとランキングの登録・取得に失敗する場合があります。ゲーム画面は引き続き GitHub Pages が配信します。利用状況は Cloudflare のダッシュボードで確認できます。

[Workers の上限](https://developers.cloudflare.com/workers/platform/limits/) ／ [Durable Objects の無料枠](https://developers.cloudflare.com/durable-objects/platform/pricing/)
