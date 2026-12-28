// 読み札（歌人の絵と名前）を表示する部品です。
//
// 画像の取得は poem-cards.ts に任せ、ここでは表示だけを担当します。
// 画像が出せない環境でも、出典ページへのリンクは残します。

import { useEffect, useState } from 'react';
import { acquireCardImage, cardArtwork } from '../poem-cards';
import type { Poem } from '../poem-text';

/** 画像の読み込みに失敗したときに出す代替表示。 */
function ImageFallback({ poet }: { poet: string }) {
  return <span className="card-unavailable">読み札を見る ↗</span>;
}

export function PoetCard({ poem }: { poem: Poem }) {
  const [failed, setFailed] = useState(false);
  const [src, setSrc] = useState<string>();
  const artwork = cardArtwork(poem.no);

  useEffect(() => {
    if (!artwork) return;
    let visible = true;
    const card = acquireCardImage(artwork);
    void card.ready.then(image => {
      if (visible) setSrc(image.src);
    });
    return () => {
      visible = false;
      card.release();
    };
  }, [artwork]);

  const number = String(poem.no).padStart(3, '0');
  return (
    <figure className="poet-card">
      {artwork && (
        <a href={artwork.source} target="_blank" rel="noreferrer"
           aria-label={poem.poet + 'の読み札と権利情報を開く'}>
          {failed
            ? <ImageFallback poet={poem.poet} />
            : <img src={src} alt={poem.poet + 'の読み札'} width="87" height="120"
                   decoding="async" onError={() => setFailed(true)} />}
        </a>
      )}
      <figcaption>
        <strong>{poem.poet}</strong>
        <small>第 {number} 首</small>
        {artwork && (
          <a className="image-credit" href={artwork.source} target="_blank" rel="noreferrer">
            Wikimedia Commons · パブリックドメイン ↗
          </a>
        )}
      </figcaption>
    </figure>
  );
}
