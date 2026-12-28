// 採点と出題。画面とサーバーの両方が使う
import { inRange } from './prefs.js'

export const ROUNDS = 5
export const FULL = 5000
// 選べる制限時間（秒）。0 は、なし
// 1 問の秒数。TIME は、選んでいないときの値
export const TIMES = [0, 15, 30, 60], TIME = 60

export function distanceKm(a, b) {
  const rad = Math.PI / 180
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

// 全国の点は、最初の版から同じ。範囲を狭めたときは、その広さに合わせて下がり方を急にする
export function score(km, range) {
  const wide = range === 'jp' ? 2000 : range[0] === 'r' ? 600 : 200
  return Math.round(FULL * Math.exp(-km / wide))
}

// 問題データは { cols, rows } の形で置いてある
export function unpack({ cols, rows }) {
  return rows.map((row) => Object.fromEntries(cols.map((c, i) => [c, row[i]])))
}

const LEVELS = [1, 1, 2, 2, 3]

// 手がかりの多い場所から難しい場所へ。同じ県はなるべく出さず、出すときも続けない。最近出た場所は避ける
export function pick(spots, { range, count = ROUNDS, avoid = [], random = Math.random }) {
  const seen = new Set(avoid), used = new Set(), prefs = new Set(), out = []
  for (let n = 0; n < count; n++) {
    const pool = spots.filter((q) => inRange(q.pref, range) && !used.has(q.id))
    const level = LEVELS[Math.min(n, LEVELS.length - 1)], last = out.at(-1)?.pref
    const other = (q) => !prefs.has(q.pref), moved = (q) => q.pref !== last, fresh = (q) => !seen.has(q.id), fit = (q) => q.level === level
    // 条件を 1 つずつゆるめ、最初に残ったものから選ぶ
    const from = [[other, fresh, fit], [other, fresh], [moved, fresh, fit], [moved, fresh], [fresh, fit], [fresh], []]
      .map((all) => pool.filter((q) => all.every((f) => f(q)))).find((list) => list.length)
    if (!from) break
    // ちょうどの難しさが無ければ、いちばん近い難しさから
    const gap = (q) => Math.abs(q.level - level), least = Math.min(...from.map(gap)), near = from.filter((q) => gap(q) === least)
    // 県ごとの問題の数の差で出やすさが偏らないよう、先に県を選ぶ
    const codes = [...new Set(near.map((q) => q.pref))]
    const code = codes[Math.floor(random() * codes.length)]
    const list = near.filter((q) => q.pref === code)
    const q = list[Math.floor(random() * list.length)]
    used.add(q.id); prefs.add(q.pref)
    out.push(q)
  }
  // 遊び尽くした県では、残った難しい 1 問から先に選ばれることがある
  return out.sort((a, b) => a.level - b.level)
}

// 日本の日付
export const today = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10)

// 同じ言葉からは、いつも同じ並びの乱数。きょうの 5 問は、日付から選ぶ
export function seeded(word) {
  let a = 0
  for (const c of word) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
