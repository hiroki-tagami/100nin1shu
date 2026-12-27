import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type Poem = { no: number; poet: string; upper: string; lower: string; roman: string };
// 初期プレイ用の代表歌。歌データを追加してもゲームロジックはそのまま使えます。
const poems: Poem[] = [
  { no: 1, poet: '天智天皇', upper: '秋の田の かりほの庵の 苫をあらみ', lower: 'わが衣手は 露にぬれつつ', roman: 'aki no ta no kariho no iho no toma wo arami waga koromode wa tsuyu ni nuretsutsu' },
  { no: 2, poet: '持統天皇', upper: '春すぎて 夏来にけらし 白妙の', lower: '衣ほすてふ 天の香具山', roman: 'haru sugite natsu ki ni kerashi shirotae no koromo hosuchofu ama no kaguyama' },
  { no: 3, poet: '柿本人麻呂', upper: 'あしびきの 山鳥の尾の しだり尾の', lower: 'ながながし夜を ひとりかも寝む', roman: 'ashibiki no yamadori no o no shidario no naganagashi yo wo hitori kamo nemu' },
  { no: 4, poet: '山部赤人', upper: '田子の浦に うち出でて見れば 白妙の', lower: '富士の高嶺に 雪は降りつつ', roman: 'tago no ura ni uchi idete mireba shirotae no fuji no takane ni yuki wa furitsutsu' },
  { no: 5, poet: '猿丸大夫', upper: '奥山に 紅葉踏みわけ 鳴く鹿の', lower: '声きく時ぞ 秋は悲しき', roman: 'okuyama ni momiji fumiwake naku shika no koe kiku toki zo aki wa kanashiki' },
  { no: 9, poet: '小野小町', upper: '花の色は うつりにけりな いたづらに', lower: 'わが身世にふる ながめせしまに', roman: 'hana no iro wa utsurinikeri na itazura ni waga mi yo ni furu nagame seshi ma ni' },
  { no: 17, poet: '在原業平朝臣', upper: 'ちはやぶる 神代もきかず 竜田川', lower: 'からくれなゐに 水くくるとは', roman: 'chihayaburu kamiyo mo kikazu tatsutagawa karakurenai ni mizu kukuru to wa' },
  { no: 33, poet: '紀友則', upper: 'ひさかたの 光のどけき 春の日に', lower: 'しづ心なく 花の散るらむ', roman: 'hisakata no hikari nodokeki haru no hi ni shizugokoro naku hana no chiruran' },
  { no: 40, poet: '平兼盛', upper: 'しのぶれど 色に出でにけり わが恋は', lower: 'ものや思ふと 人の問ふまで', roman: 'shinoburedo iro ni idenikeri waga koi wa mono ya omou to hito no tou made' },
  { no: 77, poet: '崇徳院', upper: '瀬を早み 岩にせかるる 滝川の', lower: 'われても末に 逢はむとぞ思ふ', roman: 'se wo hayami iwa ni sekaruru takigawa no warete mo sue ni ahamu to zo omou' },
];

type RecordRow = { name: string; score: number; completed: number; time: number; date: number };
const storeKey = 'uta-typing-ranking-v1';
function App() {
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const [left, setLeft] = useState(60);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [score, setScore] = useState(0);
  const [name, setName] = useState('');
  const [rankings, setRankings] = useState<RecordRow[]>(() => JSON.parse(localStorage.getItem(storeKey) || '[]'));
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);
  const order = useMemo(() => [...poems].sort(() => Math.random() - 0.5), [playing, finished]);
  const current = order[index % order.length];
  const cleanTarget = current.roman.replaceAll(' ', '');
  const normalized = typed.toLowerCase().replace(/[^a-z]/g, '');
  const visibleRoman = current.roman;
  const parts = (() => {
    let n = normalized.length;
    let prefix = '';
    let rest = '';
    for (const ch of visibleRoman) {
      if (ch === ' ') { if (n > 0) prefix += ch; else rest += ch; continue; }
      if (n > 0) { prefix += ch; n--; } else rest += ch;
    }
    return { prefix, rest };
  })();
  const complete = () => {
    setDone(v => v + 1); setScore(v => v + 100 + Math.max(0, 30 - mistakes)); setIndex(v => v + 1); setTyped('');
  };
  useEffect(() => {
    if (!playing) return;
    inputRef.current?.focus();
    const timer = window.setInterval(() => setLeft(v => {
      if (v <= 1) { window.clearInterval(timer); setPlaying(false); setFinished(true); return 0; }
      return v - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [playing]);
  function begin() { setIndex(0); setDone(0); setScore(0); setMistakes(0); setTyped(''); setLeft(seconds); setFinished(false); setSaved(false); startedAt.current = Date.now(); setPlaying(true); }
  function onType(value: string) {
    const next = value.toLowerCase().replace(/[^a-z]/g, '');
    // 誤入力を含めず、歌の読みと一致する先頭部分だけを受け付けます。
    const candidate = next.slice(0, cleanTarget.length);
    let valid = 0;
    while (valid < candidate.length && candidate[valid] === cleanTarget[valid]) valid++;
    if (candidate.length > valid) { setMistakes(v => v + candidate.length - valid); }
    const corrected = candidate.slice(0, valid);
    setTyped(corrected);
    if (corrected.length === cleanTarget.length) complete();
  }
  function saveScore() {
    if (!name.trim() || saved) return;
    const row = { name: name.trim().slice(0, 12), score, completed: done, time: Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)), date: Date.now() };
    const next = [...rankings, row].sort((a, b) => b.completed - a.completed || b.score - a.score || a.time - b.time).slice(0, 10);
    setRankings(next); localStorage.setItem(storeKey, JSON.stringify(next)); setSaved(true);
  }
  const progress = done >= 100 ? 'ALL CLEAR' : `${done} / 100 枚`;
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#top"><span className="brand-mark">歌</span><span>歌詠み<span className="brand-sub">UTA-YOMI TYPING</span></span></a><nav><a href="#how">遊び方</a><a href="#ranking">ランキング</a><button className="sound-button" aria-label="音量">♫</button></nav></header>
    <section className="hero" id="top"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> 百人一首 × タイピング</div><h1>歌を詠み、<br/><em>指で競え。</em></h1><p>流れる札を追いかけて、上の句から下の句まで。<br/>一番多く詠めた人が、今日の歌詠み。</p><div className="hero-buttons"><button className="primary" onClick={begin}>ゲームスタート <span>↗</span></button><a className="text-link" href="#ranking">ランキングを見る <span>↓</span></a></div><div className="hero-note"><span className="pulse"/> いつでも、何度でも挑戦できます</div></div><div className="hero-art"><div className="sun"/><div className="vertical-poem">ちはやぶる<br/>神代もきかず<br/>竜田川<br/>からくれなゐに<br/>水くくるとは</div><div className="card-annotation">No. 017 <span>在原業平朝臣</span></div><div className="art-stamp">秋<br/>歌</div><div className="hero-counter"><strong>100</strong><small>首の名歌に挑む</small></div><div className="art-grain"/></div></section>
    <section className="game-wrap" aria-live="polite"><div className="game-head"><div><span className="section-label">PLAY ZONE</span><h2>さあ、詠もう。</h2></div><div className="game-settings"><label>制限時間<select value={seconds} onChange={e => setSeconds(Number(e.target.value))} disabled={playing}><option value="30">30 秒</option><option value="60">60 秒</option><option value="90">90 秒</option></select></label><div className="timer"><span>残り時間</span><b>{String(left).padStart(2, '0')}<i>秒</i></b></div></div></div>
      <div className={`play-board ${playing ? 'is-playing' : ''}`}><div className="board-top"><span><i className="tiny-dot"/> {playing ? 'NOW PLAYING' : finished ? 'RESULT' : 'READY'}</span><span className="board-progress">{progress}</span></div>
        {playing ? <><div className="poem-card"><div className="poem-meta"><span>第 {String(current.no).padStart(3, '0')} 首</span><span>{current.poet}</span></div><div className="poem-upper">{current.upper}</div><div className="poem-lower">{current.lower}</div><div className="roman-line"><span className="typed-text">{parts.prefix}</span><span className="remaining-text">{parts.rest}</span></div><div className="typing-track"><span style={{width:`${Math.min(100, normalized.length / cleanTarget.length * 100)}%`}}/></div></div><input ref={inputRef} className="type-input" autoComplete="off" autoCapitalize="off" spellCheck={false} value={typed} onChange={e => onType(e.target.value)} placeholder="ここにローマ字を入力…" aria-label="ローマ字入力"/><div className="keyboard-hint">ローマ字で入力 <kbd>ESC</kbd> でリセット</div></> : finished ? <div className="result-panel"><div className="result-kicker">本日の詠み上げ</div><strong className="result-number">{done}<small>枚</small></strong><p>{done === 100 ? `全首クリア！ ${Math.max(0, Math.round((Date.now()-startedAt.current)/1000))}秒で完走` : `正確率 ${Math.round((done / Math.max(1, done + mistakes)) * 100)}% ・ ${score.toLocaleString()} 点`}</p><div className="save-row"><input value={name} onChange={e => setName(e.target.value)} placeholder="ランキングに載せる名前" maxLength={12}/><button onClick={saveScore} disabled={!name.trim() || saved}>{saved ? '記録しました' : '記録する'}</button></div><button className="restart" onClick={begin}>もう一度挑戦 ↗</button></div> : <div className="ready-panel"><div className="ready-seal">詠</div><h3>札が流れる前に、<br/>指をあたためて。</h3><p>画面に表示された歌のローマ字を入力。<br/>時間内に詠めた枚数でランキング。</p><button className="start-inline" onClick={begin}>挑戦をはじめる <span>→</span></button></div>}
        <div className="board-stats"><div><span>詠み上げ</span><b>{done}<small> 枚</small></b></div><div><span>スコア</span><b>{score.toLocaleString()}</b></div><div><span>ミス</span><b>{mistakes}</b></div><div className="board-tip">百首すべて詠みきったら<br/><strong>クリアタイム</strong>で勝負。</div></div></div>
    </section>
    <section className="lower-grid"><article id="how" className="how-card"><span className="section-label">HOW TO PLAY</span><h2>遊び方は、かんたん。</h2><div className="steps"><div><b>01</b><strong>スタート</strong><p>時間を選んで<br/>挑戦をはじめよう。</p></div><div><b>02</b><strong>ローマ字入力</strong><p>表示された歌を<br/>そのまま打ち込む。</p></div><div><b>03</b><strong>枚数で競う</strong><p>百首完走後は<br/>タイムでランキング。</p></div></div></article><article id="ranking" className="ranking-card"><div className="ranking-heading"><div><span className="section-label">TOP PLAYERS</span><h2>今週の歌詠み</h2></div><span className="ranking-icon">♛</span></div><div className="rank-list">{rankings.length ? rankings.slice(0,5).map((r,i)=><div className="rank-row" key={`${r.name}-${r.date}`}><span className={`rank-num ${i===0?'gold':''}`}>{String(i+1).padStart(2,'0')}</span><strong>{r.name}</strong><span className="rank-detail">{r.completed === 100 ? `${r.time}秒` : `${r.completed}枚`}</span><b>{r.score.toLocaleString()}<small> pt</small></b></div>) : <div className="empty-rank"><span>◇</span><p>まだ記録がありません。<br/>最初の歌詠みになろう。</p></div>}</div><div className="ranking-foot"><span>この端末に保存されます</span><span>TOP 10</span></div></article></section>
    <footer><a className="footer-brand" href="#top">歌詠み <span>UTA-YOMI TYPING</span></a><span>古典のことばを、今日の指先で。</span><span>© 2026 UTA-YOMI</span></footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
