// 読み札（歌人の絵と名前）を表示する部品です。
//
// 画像の取得は poem-cards.ts に任せ、ここでは表示だけを担当します。
// 画像が出せない環境でも、出典ページへのリンクは残します。

import { useEffect, useState } from 'react';
import { acquireCardImage, cardArtwork } from '../poem-cards';
import type { Poem } from '../poem-text';

/** 画像の読み込みに失敗したときに出す代替表示。 */
function ImageFallback() {
  return <span className="card-unavailable">読み札を見る ↗</span>;
}

/** 札1枚の絵と歌人名を表示します。 */
export function PoetCard({ poem }: {
  /** 表示する札のデータ。 */
  poem: Poem;
}) {
  /** 画像の読み込みに失敗したか。 */
  const [failed, setFailed] = useState(false);
  /** 読み込み済みの画像URL。まだ読み込めていなければ undefined です。 */
  const [src, setSrc] = useState<string>();
  /** この札の画像の取得先。登録がない札では null になります。 */
  const artwork = cardArtwork(poem.no);

  // 札が変わったら、その札の画像を読み込みます。
  useEffect(() => {
    if (!artwork) return;

    let visible = true; // 画面を離れた後に状態を更新しないためのフラグ
    const card = acquireCardImage(artwork);
    void card.ready.then(image => {
      if (visible) setSrc(image.src);
    });

    return () => {
      visible = false;
      card.release(); // 使い終わった画像を解放します
    };
  }, [artwork]);

  /** 札番号を3桁にそろえたもの（例：007）。 */
  const number = String(poem.no).padStart(3, '0');

  return (
    // figure は「図版とその説明」をまとめる部品です
    <figure className="poet-card">
      {/* 絵を押すと、Wikimedia Commons の出典ページが開きます */}
      {artwork && (
        <a href={artwork.source} target="_blank" rel="noreferrer"
           aria-label={poem.poet + 'の読み札と権利情報を開く'}>
          {failed
            ? <ImageFallback />
            : <img src={src} alt={poem.poet + 'の読み札'} width="87" height="120"
                   decoding="async" onError={() => setFailed(true)} />}
        </a>
      )}

      {/* 図版の説明：歌人の名前・何首目か・画像の出典 */}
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
