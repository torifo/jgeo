import { PREFS, inRange } from '../../shared/prefs.js'
import { JAPAN } from '../play/maps.js'
import boxes from './areas.json'

// その範囲の問題がすべて入る四角。[[南, 西], [北, 東]]
export function areaOf(range) {
  if (range === 'jp') return JAPAN
  const all = PREFS.filter((p) => inRange(p.code, range)).map((p) => boxes[p.code])
  return [[Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1]))], [Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))]]
}
