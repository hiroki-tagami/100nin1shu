// 「遊び方」の説明カードです。
//
// 文章だけを返す部品にして、画面の組み立て（App）から切り離しています。

/** 点数の計算方法を表形式でまとめた部分。 */
function ScoringGuide() {
  return (
    <div className="scoring-guide">
      <h3>点数の計算方法</h3>
      {/* dl は「用語と説明」の組を並べるリストです。dt が用語、dd が説明です */}
      <dl>
        <dt>基本点</dt>
        <dd>1枚クリアで難易度に応じた点数。暗唱モードはヒントなしでより高得点。</dd>
        <dt>ノーミス加点</dt>
        <dd>ミスなしでクリアすると、基本点の40%を追加。</dd>
        <dt>速度加点</dt>
        <dd>入力速度に応じて加点。200正打/分で基本点の50%、最大100%まで。ミス率が高いほど減点。</dd>
        <dt>時間延長（100首モードのみ）</dt>
        <dd>各句をノーミスで詠むと制限時間が延長される。速ければ速いほど長く延びる。</dd>
        <dt>札の見た目（競技かるた）</dt>
        <dd>「札のみ」は絵だけを頼りに探すため、「テキスト＋札」より点数が1.5倍になる。</dd>
      </dl>
    </div>
  );
}

/** 遊び方の3ステップ（競技を選ぶ → 難易度を選ぶ → 入力する）。 */
function Steps() {
  return (
    <div className="steps">
      <div>
        <b>01</b><strong>競技を選ぶ</strong>
        <p>100首モード・枚数指定・固定時間から、好きな競技を選ぼう。</p>
      </div>
      <div>
        <b>02</b><strong>難易度を選ぶ</strong>
        <p>上の句だけ、下の句だけ、一首まるごと、分割、暗唱から選べる。</p>
      </div>
      <div>
        <b>03</b><strong>ローマ字入力</strong>
        <p>表示された歌を、ガイドに沿って打ち込もう。</p>
      </div>
    </div>
  );
}

/** 遊び方の説明カード全体。 */
export function HowToPlay() {
  return (
    // article は「それだけで完結する内容のまとまり」を表します
    <article id="how" className="how-card">
      <span className="section-label">HOW TO PLAY</span>
      <h2>遊び方は、かんたん。</h2>
      {/* 3つの手順 → 点数の決まり の順に読めるように並べています */}
      <Steps />
      <ScoringGuide />
    </article>
  );
}
