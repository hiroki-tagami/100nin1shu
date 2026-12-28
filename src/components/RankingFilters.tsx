// ランキングの絞り込みUIです。
//
// プルダウンではなく、競技や難易度のアイコンが付いたカードを並べています。
// 選択肢は「すべて」＋設定ファイルの値、という形で組み立てます。

import { competitionMeta, modeMeta, verseModes } from '../game-rules';
import type { Competition, VerseMode } from '../game-rules';
import { competitionKeys } from '../game-rules';

type Option<T extends string> = { value: T | ''; label: string; icon: string };

/** 「すべて」を先頭に置いた選択肢を作ります。 */
function withAll<T extends string>(items: Option<T>[]): Option<T>[] {
  return [{ value: '', label: 'すべて', icon: '' }, ...items];
}

/** 競技の選択肢。 */
export function competitionOptions(): Option<Competition>[] {
  return withAll(competitionKeys.map(value => ({
    value,
    label: competitionMeta[value].short,
    icon: competitionMeta[value].icon,
  })));
}

/** 難易度の選択肢。 */
export function modeOptions(): Option<VerseMode>[] {
  return withAll(verseModes.map(value => ({
    value,
    label: modeMeta[value].short,
    icon: modeMeta[value].icon,
  })));
}

/** 1つの選択肢を描く部品。 */
function Chip({ name, option, checked, onSelect }: {
  name: string;
  option: Option<string>;
  checked: boolean;
  onSelect: (value: string) => void;
}) {
  const bodyClass = option.icon ? 'chip-body ' + option.icon : 'chip-body';
  return (
    <label className="filter-chip">
      <input type="radio" name={name} value={option.value} checked={checked}
             onChange={() => onSelect(option.value)} />
      <span className={bodyClass}>{option.label}</span>
    </label>
  );
}

/** 横並びの選択肢グループ。 */
export function FilterChips({ label, options, value, onChange }: {
  label: string;
  options: Option<string>[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="filter-chips">
      <legend>{label}</legend>
      <div className="chip-row">
        {options.map(option => (
          <Chip key={option.value || 'all'} name={label} option={option}
                checked={value === option.value} onSelect={onChange} />
        ))}
      </div>
    </fieldset>
  );
}

/**
 * 競技を選んだときだけ出す「設定」の絞り込み。
 * 100首なら秒。
 */
export function SettingFilter({ competition, value, onChange }: {
  competition: Competition | '';
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  if (!competition) return null;

  const meta = competitionMeta[competition];
  const options = [
    { value: null, label: 'すべて', icon: '' },
    ...meta.values.map(v => ({ value: v, label: String(v) + meta.unit, icon: meta.icon })),
  ];

  return (
    <fieldset className="filter-chips filter-setting">
      <legend>{meta.short}の設定</legend>
      <div className="chip-row">
        {options.map(option => (
          <label key={String(option.value)} className="filter-chip setting-chip">
            <input type="radio" name="limit" value={option.value ?? 'all'}
                   checked={value === option.value} onChange={() => onChange(option.value)} />
            <span className={option.icon ? 'chip-body ' + option.icon : 'chip-body'}>
              {option.icon && <span className="chip-icon" aria-hidden="true"><i /></span>}
              <span className="chip-label">{option.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
