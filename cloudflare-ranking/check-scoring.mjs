#!/usr/bin/env node
// ブラウザ側（src/scoring.ts）とサーバー側（cloudflare-ranking/scoring.mjs）の
// 点数計算が一致するかを確かめます。
//
// 同じ式を2か所に持っているため、片方だけ直すとズレます。CI と手元の両方で
// 実行して、ズレたままリリースしないようにします。
//
// 使い方: npm run check:scoring
//
// ブラウザ側は TypeScript なので、esbuild で1つのファイルにまとめてから読み込みます。

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { scoreOf } from './scoring.mjs';

/** 計算が変わったときに、もう一度確かめるべき入力。 */
const cases = [
  // 固定時間・一首・60秒（実在する記録に近い値）
  { cards: 8, keys: 482, misses: 9, seconds: 60, multiplier: 1.2, cardsPerMinute: 8, keysPerCard: 62.9, roundSeconds: 60, deckCards: 100 },
  // 枚数指定・分割・10枚
  { cards: 10, keys: 629, misses: 12, seconds: 92.4, multiplier: 3.0, cardsPerMinute: 8, keysPerCard: 62.9, roundSeconds: 60, finishRequired: true },
  // 100首・上の句・60秒
  { cards: 24, keys: 739, misses: 30, seconds: 60, multiplier: 0.6, cardsPerMinute: 16, keysPerCard: 30.8, hundredMode: true, hundredSeconds: 240, roundSeconds: 60 },
  // 競技かるた・25枚・とりかかるとお手つきつき
  { cards: 25, keys: 800, misses: 8, seconds: 90, multiplier: 8.0, cardsPerMinute: 25, keysPerCard: 32, roundSeconds: 90, boardCards: 25, reactionSeconds: 12.5, reactionCards: 25, fouls: 2 },
  // 暗唱・ヒントなし（とりかかりつき）
  { cards: 5, keys: 315, misses: 2, seconds: 40, multiplier: 6.0, cardsPerMinute: 8, keysPerCard: 62.9, roundSeconds: 60, reactionSeconds: 2.5, reactionCards: 5 },
  // 暗唱・ヒントあり（分割と同じ倍率）
  { cards: 5, keys: 315, misses: 2, seconds: 40, multiplier: 3.0, cardsPerMinute: 8, keysPerCard: 62.9, roundSeconds: 60 },
  // 極端な値：0枚・0打
  { cards: 0, keys: 0, misses: 0, seconds: 1, multiplier: 1.2, cardsPerMinute: 8, keysPerCard: 62.9, roundSeconds: 30, deckCards: 100 },
  // 極端な値：世界最速より速い（上限で頭打ちになるか）
  { cards: 20, keys: 9000, misses: 0, seconds: 30, multiplier: 8.0, cardsPerMinute: 25, keysPerCard: 32, roundSeconds: 30, boardCards: 25, reactionSeconds: 2, reactionCards: 20, fouls: 0 },
];

/** 一時フォルダーにまとめたブラウザ側の計算を読み込みます。 */
async function loadBrowserScoring() {
  const dir = mkdtempSync(join(tmpdir(), 'uta-scoring-'));
  const outfile = join(dir, 'scoring.mjs');
  try {
    await build({
      entryPoints: ['src/scoring.ts'],
      bundle: true,
      format: 'esm',
      outfile,
      logLevel: 'error',
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const browser = await loadBrowserScoring();
let mismatches = 0;

for (const inputs of cases) {
  const expected = browser.scoreRound(inputs).points;
  const actual = scoreOf(inputs);
  if (expected === actual) continue;
  mismatches += 1;
  console.error(`ズレています: ${JSON.stringify(inputs)}`);
  console.error(`  ブラウザ ${expected} / サーバー ${actual}`);
}

if (mismatches) {
  console.error(`\n${mismatches} / ${cases.length} 件でズレました。src/scoring.ts と cloudflare-ranking/scoring.mjs を揃えてください。`);
  process.exit(1);
}
console.log(`点数の計算は ${cases.length} 件すべて一致しました。`);
