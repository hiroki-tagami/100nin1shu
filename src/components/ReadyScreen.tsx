// プレイ開始前の確認画面です。
// 条件を確認してもらい、Enter か Space でプレイを始めます。

type Props = {
  matchLabel: string;
  levelLabel: string;
  conditionText: string;
  onBegin: () => void;
  onBack: () => void;
};

export function ReadyScreen({ matchLabel, levelLabel, conditionText, onBegin, onBack }: Props) {
  return (
    <section className="ready-stage" aria-labelledby="ready-title">
      <div className="ready-slip">
        <div className="ready-landscape" aria-hidden="true"><span>歌</span></div>
        <div className="ready-message">
          <p>{matchLabel}　{levelLabel}</p>
          <h1 id="ready-title">いざ、第一首。</h1>
          <p>{conditionText}</p>
          <button type="button" className="ready-launch" onClick={onBegin}>
            <kbd>Enter</kbd> または <kbd>Space</kbd> で開始
          </button>
          <button type="button" className="ready-back" onClick={onBack}>Esc で設定に戻る</button>
        </div>
      </div>
    </section>
  );
}
