// ランキング画面です。
//
// みんなの記録（サーバー）を、競技・難易度・枚数で絞り込んで表示します。
// 絞り込みの状態はこの画面の中だけで持ち、ゲームの設定は変更しません。

import { useState } from 'react';
import { competitionMeta, rankingTopCount } from '../game-rules';
import type { Competition } from '../game-rules';
import { FilterChips, SettingFilter, competitionOptions, modeOptions } from './RankingFilters';
import { SharedRanking } from './SharedRanking';
import { SpeedRanking } from './SpeedRanking';
import type { RankingFilters, SpeedMetric } from '../types';

/** 画面の見出し（どちらのランキングか）。 */
function Heading({ title }: { title: string }) {
  return (
    <div className="ranking-heading">
      <div>
        <span className="section-label">TOP PLAYERS</span>
        <h2>{title}</h2>
      </div>
      <span className="ranking-icon" aria-hidden="true">♛</span>
    </div>
  );
}

/**
 * ランキングの見出しを決めます。
 * 競技を選んでいなければ「総合ランキング」、選んでいればその競技名を出します。
 */
function rankingTitle(competition: Competition | '') {
  if (!competition) return '総合ランキング';
  return competitionMeta[competition].short + 'ランキング';
}

/**
 * ランキングの見方の切り替え。
 *
 * 点数は難易度・とりかかり・お手つきで重みが変わるので、「純粋に速いのは誰か」は
 * 点数からは分かりません。そこで速度ランキングを対等な見方として並べます。
 */
const rankViews = [
  { key: 'score', label: 'スコア順', note: '難易度・とりかかり・お手つきを含めた総合点' },
  { key: 'speed', label: '速度順', note: '1分あたりの正打数だけで並べた表' },
] as const;

// --- みんなの記録 ---------------------------------------------------------

/** みんなの記録（サーバー）のランキング画面。 */
function SharedRankingView() {
  /** 絞り込み条件。初期状態は「すべて」です。 */
  const [filters, setFilters] = useState<RankingFilters>({ competition: '', mode: '', limit: null });
  /**
   * 速さだけで並べた「速度ランキング」を出すか。
   * 速度は競技・難易度をまたいで比べられるので、切り替えると絞り込みは使いません。
   */
  const [speed, setSpeed] = useState(false);
  /** 速度ランキングの並べ方（平均 or 最高）。 */
  const [metric, setMetric] = useState<SpeedMetric>('average');

  // 競技かるたを選んだら難易度の絞り込みを消すので、条件からも外します。
  const activeFilters: RankingFilters = filters.competition === 'karuta'
    ? { ...filters, mode: '' }
    : filters;

  /**
   * 競技を選び直したときの処理。
   *
   * 競技が変わると、枚数・秒数の選択肢も変わります（100首は30秒、競技かるたは5枚など）。
   * 前の競技の値をそのまま残すと、その競技には存在しない条件で絞り込んでしまい、
   * 記録があるのに「まだありません」と表示されていました。
   * 記憶していた設定が新しい競技にもある場合だけ引き継ぎます。
   */
  function selectCompetition(value: string) {
    // 選択肢の配列は競技ごとに型が違う（読み取り専用のタプル）ので、数値の配列として扱います。
    const values: readonly number[] = value
      ? competitionMeta[value as Competition].values
      : [];
    setFilters(previous => ({
      ...previous,
      competition: value,
      limit: value && previous.limit != null && values.includes(previous.limit)
        ? previous.limit
        : null,
    }));
  }

  return (
    <article id="ranking" className="ranking-card">
      <Heading title={speed ? '速度ランキング' : rankingTitle(filters.competition as Competition | '')} />
      {/*
        スコア順と速度順の切り替え。

        点数は難易度・とりかかり・お手つきで重みが変わるので、「純粋に速いのは誰か」は
        点数からは分かりません。そこで速度ランキングを対等な見方として並べます。
        速度は競技・難易度をまたいで比べられるので、こちらでは絞り込みを使いません。
      */}
      <div className="rank-views" role="tablist" aria-label="ランキングの見方">
        {rankViews.map(view => (
          <button key={view.key} type="button" role="tab" title={view.note}
                  aria-selected={speed === (view.key === 'speed')}
                  onClick={() => setSpeed(view.key === 'speed')}>
            {view.label}
          </button>
        ))}
      </div>
      <div className="rank-filters global-filters">
        {!speed && (
          <>
            <FilterChips label="競技" options={competitionOptions()} value={filters.competition} onChange={selectCompetition} />
            {/* 競技かるたは難易度を持たないので、絞り込みを出しません */}
            {filters.competition !== 'karuta' && (
              <FilterChips label="難易度" options={modeOptions()} value={filters.mode}
                           onChange={value => setFilters(previous => ({ ...previous, mode: value }))} />
            )}
            <SettingFilter competition={filters.competition as Competition | ''} value={filters.limit}
                           onChange={value => setFilters(previous => ({ ...previous, limit: value }))} />
          </>
        )}
      </div>
      {speed
        ? <SpeedRanking metric={metric} onMetric={setMetric} />
        : <SharedRanking filters={activeFilters} />}
      <div className="ranking-foot">
        <span>{speed ? '速度ランキング（5枚以上の記録）' : 'みんなの記録'}</span>
        <span>TOP {rankingTopCount}</span>
      </div>
    </article>
  );
}

// --- 画面本体 -------------------------------------------------------------

/**
 * ランキング画面。
 * みんなの記録（サーバー）だけを表示します。
 */
export function RankingScreen() {
  return <SharedRankingView />;
}
