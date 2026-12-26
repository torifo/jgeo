import { FULL, ROUNDS, TIMES } from '../../shared/game.js'
import { isRange, prefName } from '../../shared/prefs.js'

// 遊ぶ人の色。1 人で遊ぶときは先頭の青
export const COLORS = ['#2f74e8', '#e0392f', '#1f9d55', '#e08a00', '#9446d8', '#d63d8c', '#0f9b95', '#7a5a3c']

export const kmText = (km) => `${km.toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
export const placeText = (q) => `${prefName(q.pref)}（${q.place}）`

// 点の高い順に並べる。同じ点は同じ順位
export const ranked = (rows) => [...rows].sort((a, b) => b.points - a.points).map((r, _, all) => ({ ...r, place: all.findIndex((v) => v.points === r.points) + 1 }))

// 同じ 5 問を送る住所 '#/c/<範囲>/<制限時間>/<5 問の番号>/<点>'
export const sentPath = (range, time, questions, points) => `/#/c/${range}/${time}/${questions.map((q) => q.id).join('-')}/${points}`
export function readSent([range, time, ids = '', points]) {
  const list = ids.split('-')
  if (!isRange(range) || !TIMES.includes(Number(time)) || list.length !== ROUNDS || new Set(list).size !== ROUNDS || !/^\d{1,5}$/.test(points)) return null
  return { range, time: Number(time), sent: { ids: list, points: Math.min(FULL * ROUNDS, Number(points)) } }
}
