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

/** 画面に渡す値（App.tsx から受け取ります）。 */
type Props = {
  /** 「挑戦をはじめる」ボタン。トップに戻ったときのフォーカス先に使います。 */
  startButton: React.Ref<HTMLButtonElement>;
  /** 「挑戦をはじめる」が押されたとき（設定画面へ）。 */
  openSettings: () => void;
  /** 「ランキングを見る」が押されたとき。 */
  openRanking: () => void;
};

/** トップ画面。大きな歌の札と、2つのボタンを表示します。 */
export function HomeScreen({ startButton, openSettings, openRanking }: Props) {
  /** 今日の札。画面を開いたときに一度だけ抽選します（再描画では変えません）。 */
  const [featured] = useState(pickFeaturedPoem);
  /** 抽選した札の画像URL。 */
  const cardSrc = useCardImage(featured.no);

  useEffect(() => {
    saveFeaturedPoemNo(featured.no);
  }, [featured.no]);

  /** 縦書きで表示する歌（上の句と下の句をつなげたもの）。 */
  const poemText = featured.upper + ' ' + featured.lower;

  return (
    // hero は「画面いっぱいの見せ場」を表すセクションです。
    // 左に文章、右に絵という2列のレイアウトになります。
    <section className="hero" id="top">
      {/* 左側：キャッチコピーとボタン */}
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-line" /> 百人一首 × タイピング</div>
        <h1>歌を詠み、<br /><em>指で競え。</em></h1>
        {/* 2つの文の間だけで改行します。文の途中は幅に合わせて自動で折り返します */}
        <p><span>流れる札を追いかけて、上の句から下の句まで。</span><span>一番多く詠めた人が、今日の歌麻呂。</span></p>

        {/* 2つのボタン。左が主な操作（設定画面へ）、右がランキングへの案内です */}
        <div className="hero-buttons">
          <button className="primary" ref={startButton} onClick={openSettings} aria-keyshortcuts="Enter Space">
            挑戦をはじめる <span>↗</span>
          </button>
          <button className="text-link" onClick={openRanking}>ランキングを見る <span>→</span></button>
        </div>

        {/* キーボードだけで進めることを伝える小さな案内 */}
        <div className="hero-note"><kbd>Enter</kbd> または <kbd>Space</kbd> で設定へ</div>
      </div>

      {/* 右側：今日の札を絵として見せる部分 */}
      <div className="hero-art">
        {/* 読み札の画像を背景に薄く敷きます。装飾なので読み上げ対象外です */}
        {cardSrc && <img className="hero-card-bg" src={cardSrc} alt="" aria-hidden="true" />}
        {/* 太陽の丸（CSSで描画） */}
        <div className="sun" />
        {/* 縦書きの歌 */}
        <VerticalPoem text={poemText} />
        {/* 札番号と歌人の名前 */}
        <div className="card-annotation">
          No. {String(featured.no).padStart(3, '0')} <span>{featured.poet}</span>
        </div>
        {/* 「100首の名歌に挑む」のカウンター */}
        <div className="hero-counter"><strong>{allPoems.length}</strong><small>首の名歌に挑む</small></div>
        {/* 全体にうっすら影を落とす飾り */}
        <div className="art-grain" />
      </div>
    </section>
  );
}
