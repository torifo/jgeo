import { TIMES } from '../../shared/game.js'
import { PREFS, REGIONS } from '../../shared/prefs.js'
import japan from '../lib/japan.json'
import { change, useStore } from '../lib/store.js'
import { Pick } from './bits.jsx'

const TIME_OPTIONS = TIMES.map((t) => [t, t ? `${t}秒` : 'なし'])

// 制限時間と範囲
export const Fields = ({ time, range, onChange }) => (
  <>
    <Pick legend="制限時間" value={time} onChange={(v) => onChange({ time: v })} options={TIME_OPTIONS} />
    <label className="field">出題範囲
      <select value={range} onChange={(e) => onChange({ range: e.target.value })}>
        <option value="jp">全国</option>
        <optgroup label="地方">{REGIONS.slice(1).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</optgroup>
        <optgroup label="都道府県">{PREFS.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</optgroup>
      </select>
    </label>
  </>
)

// どの遊び方でも同じものを使い、次に開いたときも覚えている
export function Settings() {
  const { time, range } = useStore()
  return <Fields {...{ time, range }} onChange={(v) => change(() => v)} />
}

export function JapanMap({ got }) {
  return (
    <svg className="japan" viewBox={japan.viewBox} role="img" aria-label={`当てた県は ${Object.keys(got).length} 県。${PREFS.filter((p) => got[p.code]).map((p) => p.name).join('、')}`}>
      <path className="inset" d="M14 298H300L350 248V14" />
      {japan.prefs.map(([code, d]) => <path key={code} d={d} data-got={got[code] ? '' : undefined}><title>{PREFS[Number(code) - 1].name}</title></path>)}
    </svg>
  )
}
