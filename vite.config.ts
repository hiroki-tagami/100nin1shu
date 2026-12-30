import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    // ランキングと参加人数のAPIを、開発用のランキングサーバーへ転送します。
    proxy: { '/api': process.env.RANKING_PROXY_TARGET || 'http://127.0.0.1:8787' },
  },
});
