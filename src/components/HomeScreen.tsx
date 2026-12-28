// トップ画面です。
//
// 毎回ちがう札を1枚選び、その歌と絵を大きく見せます。
// 「前回と同じ札は避ける」だけの工夫で、開くたびの印象が変わります。

import { useEffect, useState } from 'react';
import type React from 'react';
import { acquireCardImage, cardArtwork } from '../poem-cards';
import { allPoems } from '../poem-text';
import { loadFeaturedPoemNo, saveFeaturedPoemNo } from '../local-store';

/** 前回とちがう札を1枚選びます。 */
function pickFeaturedPoem() {
  const previous = loadFeaturedPoemNo();
  const choices = allPoems.length > 1
    ? allPoems.filter(poem => poem.no !== previous)
    : allPoems;
  return choices[Math.floor(Math.random() * choices.length)];
}

/** 札の絵を背景に敷くための画像URLを用意します。 */
function useCardImage(no: number) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    const artwork = cardArtwork(no);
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
  }, [no]);

  return src;
}

/** 縦書きの歌。単語ごとに改行します。 */
function VerticalPoem({ text }: { text: string }) {
  const phrases = text.split(/\s+/);
  return (
    <div className="vertical-poem">
      {phrases.map((phrase, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {phrase}
        </span>
      ))}
    </div>
  );
}

type Props = {
  startButton: React.Ref<HTMLButtonElement>;
  openSettings: () => void;
  openRanking: () => void;
};

export function HomeScreen({ startButton, openSettings, openRanking }: Props) {
  const [featured] = useState(pickFeaturedPoem);
  const cardSrc = useCardImage(featured.no);

  useEffect(() => {
    saveFeaturedPoemNo(featured.no);
  }, [featured.no]);

  const poemText = featured.upper + ' ' + featured.lower;

  return (
    <section className="hero" id="top">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-line" /> 百人一首 × タイピング</div>
        <h1>歌を詠み、<br /><em>指で競え。</em></h1>
        <p>流れる札を追いかけて、上の句から下の句まで。<br />一番多く詠めた人が、今日の歌麿。</p>
        <div className="hero-buttons">
          <button className="primary" ref={startButton} onClick={openSettings} aria-keyshortcuts="Enter Space">
            挑戦をはじめる <span>↗</span>
          </button>
          <button className="text-link" onClick={openRanking}>ランキングを見る <span>→</span></button>
        </div>
        <div className="hero-note"><kbd>Enter</kbd> または <kbd>Space</kbd> で設定へ</div>
      </div>
      <div className="hero-art">
        {cardSrc && <img className="hero-card-bg" src={cardSrc} alt="" aria-hidden="true" />}
        <div className="sun" />
        <VerticalPoem text={poemText} />
        <div className="card-annotation">
          No. {String(featured.no).padStart(3, '0')} <span>{featured.poet}</span>
        </div>
        <div className="hero-counter"><strong>{allPoems.length}</strong><small>首の名歌に挑む</small></div>
        <div className="art-grain" />
      </div>
    </section>
  );
}
