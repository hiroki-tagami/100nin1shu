// ランキング画面です。
//
// 「みんなの記録（サーバー）」と「この端末の記録」の2つを切り替えて表示します。
// 絞り込みの状態はこの画面の中だけで持ち、ゲームの設定は変更しません。

import { useMemo, useState } from 'react';
import {
  cardChoices, competitionMeta, karutaCardChoices, rankingTopCount, resultTopCount, timeChoices,
} from '../game-rules';
import type { Competition, VerseMode } from '../game-rules';
import { allPoems } from '../poem-text';
import { competitionKey, competitionPrefix, readLocalRankings } from '../ranking-client';
import { wholeNumberUpTo } from '../format';
import { FilterChips, SettingFilter, competitionOptions, modeOptions } from './RankingFilters';
import { RankingTable } from './RankingTable';
import { SharedRanking } from './SharedRanking';
import { LocalSpeedRanking, SpeedRanking } from './SpeedRanking';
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

/** 「みんなの記録」と「この端末の記録」を切り替える選択。 */
function ArchiveToggle({ archive, onChange }: { archive: boolean; onChange: (archive: boolean) => void }) {
  return (
    <label className="archive-toggle">保存先
      <select value={archive ? 'old' : 'shared'} onChange={e => onChange(e.target.value === 'old')}>
        <option value="shared">みんなの記録</option>
        <option value="old">この端末の記録</option>
      </select>
    </label>
  );
}

// --- みんなの記録 ---------------------------------------------------------

/** みんなの記録（サーバー）のランキング画面。 */
function SharedRankingView({ onToggleArchive }: {
  /** 保存先の切り替え。 */
  onToggleArchive: (archive: boolean) => void;
}) {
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
      <div className="rank-filters global-filters">
        <ArchiveToggle archive={false} onChange={onToggleArchive} />
        {/* スコア順と速度順の切り替え。速度は競技・難易度をまたいで比べます */}
        <label className="view-toggle">並べ方
          <select value={speed ? 'speed' : 'score'} onChange={e => setSpeed(e.target.value === 'speed')}>
            <option value="score">スコア順</option>
            <option value="speed">速度順</option>
          </select>
        </label>
        {/*
          速度ランキングでは絞り込みを出しません。
          競技・難易度をまたいで「1分に何打できたか」を比べる表だからです。
        */}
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

// --- この端末の記録 -------------------------------------------------------

/**
 * 保存先キーの一覧から、記録がある「枚数・秒数」を取り出します。
 * 以前のプレイで使った設定だけを、絞り込みの候補に出せます。
 */
function recordedLimits(mode: VerseMode, competition: Competition, unit: string, max: number) {
  const prefix = competitionPrefix(mode, competition);
  const values: number[] = [];

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix) || !key.endsWith(unit)) continue;

      const value = Number(key.slice(prefix.length, -unit.length));
      const valid = wholeNumberUpTo(max)(value);
      if (valid && readLocalRankings(key).length) values.push(value);
    }
  } catch {
    // 保存が制限されている環境でもプリセットは選べます。
  }

  return values.sort((a, b) => a - b);
}

/** 選択中の条件から、実際に表示する枚数・秒数を決めます。 */
function resolveLimit(limit: number, presets: readonly number[], pastLimits: number[]) {
  const known = presets.includes(limit) || pastLimits.includes(limit);
  return known ? limit : presets[0];
}

function LocalRankingView({ onToggleArchive, initialCompetition, initialMode, initialCards }: {
  /** 保存先の切り替え。 */
  onToggleArchive: (archive: boolean) => void;
  /** 最初に選んでおく競技（いまの設定）。 */
  initialCompetition: Competition;
  /** 最初に選んでおく難易度（いまの設定）。 */
  initialMode: VerseMode;
  /** 最初に選んでおく枚数（いまの設定）。 */
  initialCards: number;
}) {
  /** 選ばれている競技。 */
  const [competition, setCompetition] = useState<Competition>(initialCompetition);
  /** 選ばれている難易度。 */
  const [mode, setMode] = useState<VerseMode>(initialMode);
  /** 選ばれている枚数・秒数。 */
  const [limit, setLimit] = useState(initialCards);
  /** 速さだけで並べた「速度ランキング」を出すか。 */
  const [speed, setSpeed] = useState(false);
  /** 速度ランキングの並べ方（平均 or 最高）。 */
  const [metric, setMetric] = useState<SpeedMetric>('average');

  const isClassic = competition === 'hundred';
  /** 競技かるたは難易度を持たないので、難易度の選択を出しません。 */
  const hasMode = competition !== 'karuta';
  // 単位と選択肢は競技ごとに違います（枚数を競う競技は「枚」）。
  // 競技かるたの選択肢を timeChoices で出すと、存在しない秒数で絞り込んでしまいます。
  const unit = competitionMeta[competition].unit;
  const max = allPoems.length;
  const presets = competition === 'target' ? cardChoices
    : competition === 'karuta' ? karutaCardChoices
    : timeChoices;

  const pastLimits = useMemo(() => {
    if (isClassic) return [];
    const found = recordedLimits(mode, competition, unit, max);
    return found.filter(value => !presets.includes(value));
  }, [isClassic, mode, competition, unit, max, presets]);

  const selected = resolveLimit(limit, presets, pastLimits);
  const rows = readLocalRankings(competitionKey(mode, competition, selected));

  return (
    <article id="ranking" className="ranking-card">
      <Heading title={speed ? '速度ランキング' : rankingTitle(competition)} />
      <div className="rank-filters">
        <ArchiveToggle archive onChange={onToggleArchive} />
        {/* スコア順と速度順の切り替え。速度は競技・難易度をまたいで比べます */}
        <label className="view-toggle">並べ方
          <select value={speed ? 'speed' : 'score'} onChange={e => setSpeed(e.target.value === 'speed')}>
            <option value="score">スコア順</option>
            <option value="speed">速度順</option>
          </select>
        </label>
        {/* 速度ランキングでは、条件ごとに分けず1つの表にまとめるので絞り込みを出しません */}
        {!speed && <>
        <FilterChips label="競技" options={competitionOptions()} value={competition}
                     onChange={value => {
                       const next = (value || initialCompetition) as Competition;
                       setCompetition(next);
                       // 競技が変わると選択肢も変わるので、前の値をそのまま持ち越さず
                       // その競技の先頭の値へ移します（存在しない条件で0件になるのを防ぎます）。
                       if (next === 'hundred') setLimit(60);
                       else if (next === 'target') setLimit(cardChoices[0]);
                       else if (next === 'karuta') setLimit(karutaCardChoices[0]);
                       else setLimit(timeChoices[0]);
                     }} />
        {hasMode && (
          <FilterChips label="難易度" options={modeOptions()} value={mode}
                       onChange={value => setMode((value || initialMode) as VerseMode)} />
        )}
        {!isClassic && (
          <label>設定
            <select value={selected} onChange={e => setLimit(Number(e.target.value))}>
              {presets.map(value => <option key={value} value={value}>{value}{unit}</option>)}
              {pastLimits.map(value => <option key={value} value={value}>{value}{unit}（記録あり）</option>)}
            </select>
          </label>
        )}
        </>}
      </div>
      {speed
        ? <LocalSpeedRanking metric={metric} onMetric={setMetric} />
        : <RankingTable rows={rows} />}
      <div className="ranking-foot">
        <span>{speed ? '速度ランキング（5枚以上の記録）' : 'この端末の記録'}</span>
        <span>TOP {resultTopCount}</span>
      </div>
    </article>
  );
}

// --- 画面本体 -------------------------------------------------------------

/**
 * ランキング画面。
 * 「みんなの記録」と「この端末の記録」を切り替えて表示します。
 */
export function RankingScreen({ initialCompetition, initialMode, initialCards }: {
  /** 最初に選んでおく競技。 */
  initialCompetition: Competition;
  /** 最初に選んでおく難易度。 */
  initialMode: VerseMode;
  /** 最初に選んでおく枚数。 */
  initialCards: number;
}) {
  /** この端末の記録を表示しているか。false ならみんなの記録です。 */
  const [archive, setArchive] = useState(false);

  if (archive) {
    return (
      <LocalRankingView onToggleArchive={setArchive}
        initialCompetition={initialCompetition} initialMode={initialMode} initialCards={initialCards} />
    );
  }
  return <SharedRankingView onToggleArchive={setArchive} />;
}
