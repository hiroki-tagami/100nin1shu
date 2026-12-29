// ランキングの表を表示する部品です。
//
// 列は「順位・名前・スコア・完走枚数・プレイモード・速度・ミス率・達成日時」の8つです。
// 1〜3位にはメダル、上位10位は少し大きめ、登録が新しい記録には NEW を付けます。
// 自分の記録があれば、その行まで自動でスクロールして目立たせます。

import { useLayoutEffect, useRef } from 'react';
import { formatAchievedAt, formatScore } from '../format';
import { formatMissRate, formatModeLabel, formatSpeed } from './ranking-labels';
import type { RecordRow, SpeedMetric } from '../types';

/** これを過ぎた「新しい記録」には NEW を付けます（24時間）。 */
const newForMs = 24 * 60 * 60 * 1000;

/** 画面に渡す値。 */
type Props = {
  /** 表示する記録の一覧（上位から順）。 */
  rows: RecordRow[];
  /** 今回のプレイのID。この行を強調します。 */
  currentId?: string;
  /**
   * 速度ランキングとして表示するか。
   * 指定すると、順位を決めている値をスコアの位置に出し、
   * スコアは速度の位置へ小さく回します（並び順の理由が分かるようにするため）。
   */
  speedMetric?: SpeedMetric;
};

/** 1〜3位のメダル。順位が分かるよう、読み上げ用のラベルも付けます。 */
function Medal({ place }: { place: 1 | 2 | 3 }) {
  /** 金・銀・銅の見た目を決めるクラス名。 */
  const tone = place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';
  return (
    <span className={'rank-medal ' + tone} role="img" aria-label={place + '位'}>
      {/* リボンとメダルは飾りなので、読み上げの対象から外します */}
      <i aria-hidden="true" />
      <b aria-hidden="true">{place}</b>
    </span>
  );
}

/**
 * 表の1行ぶんの表示。
 * 順位・名前・スコア・完走枚数・プレイモード・速度・ミス率・達成日時の順に並びます。
 */
function RankingRow({ row, index, current, speedMetric }: {
  /** この行の記録。 */
  row: RecordRow;
  /** 0から始まる行番号。順位は+1して表示します。 */
  index: number;
  /** 今回のプレイの行か。 */
  current: boolean;
  /** 速度ランキングとして表示するなら、その並べ方。 */
  speedMetric?: SpeedMetric;
}) {
  /** 順位（1位なら1）。 */
  const place = index + 1;
  /** 1桁の順位でも「04」のように2桁でそろえます。 */
  const rank = String(place).padStart(2, '0');
  /** 上位3位か（メダルを付けます）。 */
  const top3 = place <= 3;
  /** 上位10位か（少し大きく表示します）。 */
  const top10 = place <= 10;
  /** 最近登録された記録か。 */
  const isNew = typeof row.date === 'number' && row.date > 0 && Date.now() - row.date < newForMs;
  /** 行の見た目を決めるクラス名。 */
  const className = 'rank-row'
    + (current ? ' rank-current' : '')
    + (top10 ? ' is-top10' : '')
    + (top3 ? ' is-top3 place-' + place : '');

  return (
    <div className={className}>
      {/* 順位。1〜3位はメダル、それ以外は数字を出します */}
      {top3
        ? <Medal place={place as 1 | 2 | 3} />
        : <span className={'rank-num' + (top10 ? ' strong' : '')}>{rank}</span>}

      {/* 名前。今回の記録には「今回」の札、新しい記録には NEW を添えます */}
      <strong>
        {row.name}
        {current && <small className="rank-you">今回</small>}
        {isNew && <small className="rank-new">NEW</small>}
      </strong>

      {speedMetric
        // 速度ランキングでは順位を決めた値（平均 or 最高）を主役にします
        ? <b className="rank-speed-main">
            {formatSpeed(row, speedMetric)}<small> 打/分</small>
          </b>
        : <b>{formatScore(row.score)}<small> pt</small></b>}

      {/* 完走した枚数。固定時間チャレンジでは「何枚打てたか」が成績そのものです */}
      <span className="rank-detail rank-cards">{row.completed}<small> 枚</small></span>

      <span className="rank-mode">{formatModeLabel(row)}</span>
      {speedMetric
        // 速度ランキングではスコアを小さく添えます（難易度の重みが違うため参考値）
        ? <span className="rank-detail rank-score" data-label="スコア">
            {formatScore(row.score)} <small>pt</small>
          </span>
        : <span className="rank-detail rank-speed" data-label="速度">
            {formatSpeed(row)} <small>打/分</small>
          </span>}
      {/* ミス率は「正打＋ミス」から計算します（古い記録は「—」） */}
      <span className="rank-detail rank-miss" data-label="ミス率">{formatMissRate(row)}</span>
      {/* 達成日時。並び順がスコア順なので、いつ達成したものかを確かめられます */}
      <span className="rank-detail rank-date" data-label="達成日時">{formatAchievedAt(row.date)}</span>
    </div>
  );
}

/** 記録がないときの表示。速度ランキングでは、条件ではなく枚数の条件を伝えます。 */
function EmptyRanking({ speed }: { speed: boolean }) {
  return (
    <div className="empty-rank">
      <span>◇</span>
      <p>{speed ? '5枚以上打った記録はまだありません。' : 'この条件の記録はまだありません。'}</p>
    </div>
  );
}

/** ランキングの表全体。 */
export function RankingTable({ rows, currentId, speedMetric }: Props) {
  /** 表全体の要素。自分の行までスクロールするのに使います。 */
  const listRef = useRef<HTMLDivElement>(null);

  // 自分の行が画面の中央に来るようにスクロールします。
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('.rank-current');
    if (!list || !current) return;
    list.scrollTop = Math.max(0, current.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  }, [currentId]);

  return (
    // aria-live は「中身が変わったら読み上げる」指定です。
    // 自分の記録を探しているとき（currentId あり）は読み上げを止めます。
    <div ref={listRef} className="rank-list rank-table" aria-live={currentId ? 'off' : 'polite'}>
      {/* 表の見出し行。画面の読み上げでは各列の意味を伝えるので、ここは装飾扱いです */}
      <div className="rank-thead" aria-hidden="true">
        {speedMetric
          ? <>
              <span>順位</span><span>名前</span>
              <span>{speedMetric === 'peak' ? '最高速度' : '平均速度'}</span>
              <span>完走枚数</span><span>プレイモード</span><span>スコア</span>
            </>
          : <>
              <span>順位</span><span>名前</span><span>スコア</span><span>完走枚数</span>
              <span>プレイモード</span><span>速度</span>
            </>}
        <span>ミス率</span><span>達成日時</span>
      </div>
      {/* 記録があれば1行ずつ並べ、なければ「まだありません」を出します */}
      {rows.length
        ? rows.map((row, index) => (
            <RankingRow key={row.id ?? row.date + '-' + index} row={row}
                        index={index} current={Boolean(currentId) && row.id === currentId}
                        speedMetric={speedMetric} />
          ))
        : <EmptyRanking speed={Boolean(speedMetric)} />}
    </div>
  );
}
