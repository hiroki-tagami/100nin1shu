// Wikimedia Commons から読み札の画像を取得するファイルです。
//
// 画像はブラウザーの Cache API に保存するので、2回目以降は素早く表示できます。
// 表示と先読みが重なっても同じ通信を共有するようにしています。

/** 読み札の取得先URL。 */
export type CardArtwork = {
  /** 画像の本体。 */
  src: string;
  /** 出典（Wikimedia Commons のページ）。 */
  source: string;
  /** 本体が取得できなかったときの予備URL。 */
  fallback: string;
};

// 権利表示を確認した100枚の配信ディレクトリ（札番号順）。
// ファイル名の MD5 ハッシュの先頭2文字を並べたものです。
const cardDirectories = [
  '04 95 f6 37 cd fe 46 d0 94 29 7e b4 85 94 05 8b 2c c6 85 97',
  '3b 11 e4 01 d2 b4 7b af cf 8a ce a6 ef f6 32 f7 c5 a5 7b 7b',
  '61 54 2a 2c 40 5a 0f 97 b8 85 48 08 02 a0 31 99 13 71 0f ae',
  'fb d7 be 25 51 26 93 0e d9 75 1b 2b a2 00 55 da e2 bf 1d f9',
  'da f2 be 05 06 61 9f 4c b1 82 c3 d2 f2 2f a6 83 cb 00 8c ff',
].join(' ').split(' ');

const commons = 'https://commons.wikimedia.org/wiki/';

/** 札番号から画像のURLを作ります。未登録の番号では null を返します。 */
export function cardArtwork(no: number): CardArtwork | null {
  const directory = cardDirectories[no - 1];
  if (!directory) return null;

  const file = 'Hyakuninisshu_' + String(no).padStart(3, '0') + '.jpg';
  return {
    src: `https://upload.wikimedia.org/wikipedia/commons/${directory[0]}/${directory}/${file}`,
    source: commons + 'File:' + file,
    fallback: commons + 'Special:FilePath/' + file,
  };
}

const cacheName = 'hyakunin-typing-poet-cards-v1';

/** 通信で受け取った画像を、すぐ描画できる形に変換します。 */
async function decodeCard(response: Response) {
  const isImage = response.ok && response.headers.get('content-type')?.startsWith('image/');
  if (!isImage) throw new Error('読み札の画像を取得できませんでした');

  const image = new Image();
  image.decoding = 'async';
  image.src = URL.createObjectURL(await response.blob());
  try {
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(image.src);
    throw error;
  }
}

/** キャッシュを優先し、なければ通信して取得します。 */
export async function loadCardImage(artwork: CardArtwork) {
  try {
    const cache = await window.caches.open(cacheName);
    const saved = await cache.match(artwork.src);
    const fromCache = saved ? await decodeSaved(cache, artwork, saved) : null;
    if (fromCache) return fromCache;

    const response = await fetch(artwork.src, { credentials: 'omit' });
    const copy = response.clone();
    const image = await decodeCard(response);
    // 保存に失敗しても表示は続けます。
    void cache.put(artwork.src, copy).catch(() => {});
    return image;
  } catch {
    return decodeFallback(artwork);
  }
}

/** キャッシュに保存済みの画像を読み込みます。壊れていれば削除します。 */
async function decodeSaved(cache: Cache, artwork: CardArtwork, saved: Response) {
  try {
    return await decodeCard(saved);
  } catch {
    await cache.delete(artwork.src);
    return null;
  }
}

/** 予備の取得先から画像を読み込みます（失敗しても表示は試みます）。 */
function decodeFallback(artwork: CardArtwork) {
  const image = new Image();
  image.decoding = 'async';
  image.src = artwork.fallback;
  image.decode?.().catch(() => {});
  return image;
}

// 先読みと表示が重なったときに、通信とデコード済みの画像を共有します。
const activeCardImages = new Map<string, { users: number; ready: Promise<HTMLImageElement> }>();

/** 画像を借ります。使い終わったら release() を呼んでください。 */
export function acquireCardImage(artwork: CardArtwork) {
  const key = artwork.src;
  const entry = activeCardImages.get(key) ?? { users: 0, ready: loadCardImage(artwork) };
  activeCardImages.set(key, entry);
  entry.users++;

  return {
    ready: entry.ready,
    release() {
      entry.users--;
      void entry.ready.then(image => {
        // 先読みから表示へ移る同じ描画周期内の引き継ぎを待ってから解放します。
        if (entry.users || activeCardImages.get(key) !== entry) return;
        activeCardImages.delete(key);
        if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
      });
    },
  };
}
