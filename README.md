# 歌麿タイピング（UTAMARO-BOY TYPING）

小倉百人一首100首をローマ字で打つゲームです。共有ランキングは Node.js の API に送信し、SQLite に保存します。

## Mac で起動する

このフォルダーで `podman compose up -d` を実行し、http://localhost:8080 を開きます。Docker Compose でも同じ構成で起動できます。フロントエンドのソースはマウントされ、ランキングは名前付きボリューム `ranking_data` に残ります。停止は `podman compose down` です。ボリュームを削除する `-v` を付けると記録も消えます。

## 公開する

GitHub Pages はゲーム画面を配信します。ランキング API は永続ディスクのあるサーバーで動かしてください。以下の例は API の前に HTTPS リバースプロキシを置く構成です。

1. 公開サーバーにこの一式を置き、`docker-compose.yml` と同じディレクトリの `.env` に `RANKING_ORIGINS=https://hiroki-tagami.github.io` を設定します。オリジンはスキームとホストまでです。複数指定はカンマ区切りです。
2. そのサーバーで `podman compose up -d rankings` を実行します。HTTPS リバースプロキシの `/api/rankings` を、同じサーバーの `http://127.0.0.1:8787/api/rankings` に転送します。公開 POST はプロキシでレート制限できます。
3. GitHub リポジトリの **Settings → Secrets and variables → Actions → Variables** で `VITE_RANKING_API_URL` に実際の API の完全な URL を登録します。例は `https://api.example.jp/api/rankings` です。これはブラウザーへ配信される公開用の接続先です。
4. **Settings → Pages → Source** は **GitHub Actions** を選択し、`develop` に push します。API URL を変更した場合も再ビルドしてください。
5. 公開したゲームで時間指定30秒を遊び、別のブラウザーで同じ級・制限時間の「みんなの記録」に結果が現れることを確認できます。

Vite をコンテナの外から起動する場合、API は Node.js 22.13 以降で `node server/rankings.mjs`、別のターミナルでフロントを `npm install`、`npm run dev` の順に起動します。API の既定ポートは8787、DBは `data/rankings.sqlite` です。

## 公開される記録

採点対象のプレイ結果は「名無し」で自動送信されます。結果画面の「名前を反映」を押すと、そのプレイの表示名を公開できます。各条件の上位10件に枚数・タイム・点数・最高／平均速度を保存します。無制限練習は送信しません。従来の端末内の記録は「この端末の以前の記録」で閲覧できます。

この API はブラウザーが計算した成績を受け取ります。値・競技条件の検査と名前変更の照合を行いますが、競技用の不正スコア検証は行いません。設定は引き続き端末内に保存します。絵札の取得先は Wikimedia、フォントの取得先は Google Fonts です。
