import { useSyncExternalStore } from 'react'
import { TIME } from '../../shared/game.js'

// 設定と遊んだ記録。この端末の中だけに置く
const KEY = 'jgeo', EMPTY = { time: TIME, range: 'jp', best: {}, prefs: {}, days: {}, seen: [], plays: 0, shown: false, v: 1 }
const load = () => {
  try {
    const old = JSON.parse(localStorage.getItem(KEY)) ?? {}
    // 前の版は、選んでいない人の端末にも、はじめの値の 30 秒を書いていた。1 回だけ、いまのはじめの値に替える
    if (!old.v && old.time === 30) delete old.time
    return { ...EMPTY, ...old }
  } catch { return null }
}
// kept は、書いた記録が端末に残っているか。残せない端末では、開いている間だけ覚える
let data = load() ?? EMPTY, kept = true
const listeners = new Set()
const tell = () => listeners.forEach((l) => l())

export const read = () => data
export function change(f) {
  // ほかのタブが書いた分を消さないよう、書く直前に読み直す
  if (kept) data = load() ?? data
  data = { ...data, ...f(data) }
  try { localStorage.setItem(KEY, JSON.stringify(data)); kept = true } catch { kept = false }
  tell()
}
addEventListener('storage', (e) => { if (e.key === KEY) { data = load() ?? data; tell() } })
// 遊び方をまだ見ていない、はじめての人か
export const isNew = () => !data.shown && !data.plays
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, read)

// 近くに当てた県。範囲に県を選んだ遊びは数えない。毎回同じ所に置けば取れてしまうため。返すのは、その県が初めてか
const NEAR = 30
export function hit(code, km, range) {
  if (km == null || km > NEAR || /^\d/.test(range)) return false
  change((d) => ({ prefs: { ...d.prefs, [code]: (d.prefs[code] ?? 0) + 1 } }))
  return data.prefs[code] === 1
}

// 1 人で 5 問を終えたとき。最高点は、選ばれた 5 問だけで付ける
export const finish = ({ ids, range, points, date, sent }) => change((d) => ({
  plays: d.plays + 1,
  seen: [...ids, ...d.seen.filter((id) => !ids.includes(id))].slice(0, 400),
  best: date || sent ? d.best : { ...d.best, [range]: Math.max(d.best[range] ?? 0, points) },
  // きょうの 5 問は、はじめの点を残す
  days: date ? { ...d.days, [date]: d.days[date] ?? points } : d.days,
}))

// きょうの 5 問を何日続けているか。きょうがまだなら、きのうまでの数
export function runOf(days, date) {
  let run = 0
  for (let t = Date.parse(date) - (date in days ? 0 : 86400000); new Date(t).toISOString().slice(0, 10) in days; t -= 86400000) run++
  return run
}
