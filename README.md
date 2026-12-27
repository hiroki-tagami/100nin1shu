# 歌詠みタイピング

百人一首をローマ字で入力して競う、GitHub Pages 向けの静的タイピングゲームです。現在は操作感を確認するための代表歌10首を収録しています。

## ローカル起動

```sh
npm install
npm run dev
```

## GitHub Pages 公開

1. リポジトリの Settings → Pages → Build and deployment で **GitHub Actions** を選択。
2. `main` に push すると `.github/workflows/deploy.yml` がビルドして公開します。
ho

ランキングはブラウザーの `localStorage` に保存されるため、記録はその端末内だけです。端末横断のランキングには API / DB が必要です。
