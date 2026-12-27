# 歌詠みタイピング

百人一首をローマ字で入力して競う、静的タイピングゲームです。現在は操作感を確認するための代表歌10首を収録しています。

## Docker で起動

Docker Compose v2 がある環境で、プロジェクトのルートから実行します。

```sh
docker compose up --build
```

ブラウザーで `http://localhost:8080` を開きます。終了するには `Ctrl+C`、バックグラウンド起動した場合は `docker compose down` を実行します。

## ローカル開発

```sh
npm install
npm run dev
```

## GitHub Pages 公開

`.github/workflows/deploy.yml` の push 対象ブランチに push すると、GitHub Actions がビルドして公開します。Settings → Pages → Build and deployment で Source を **GitHub Actions** に設定してください。

ランキングはブラウザーの `localStorage` に保存されるため、記録はその端末内だけです。端末横断のランキングには API / DB が必要です。
