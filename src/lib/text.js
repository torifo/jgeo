import { FULL, ROUNDS, TIMES } from '../../shared/game.js'
import { isRange, prefName } from '../../shared/prefs.js'

// 遊ぶ人の色。1 人で遊ぶときは先頭の青
export const COLORS = ['#2f74e8', '#e0392f', '#1f9d55', '#e08a00', '#9446d8', '#d63d8c', '#0f9b95', '#7a5a3c']

export const kmText = (km) => `${km.toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
export const placeText = (q) => `${prefName(q.pref)}（${q.place}）`

// 点の高い順に並べる。同じ点は同じ順位
export const ranked = (rows) => [...rows].sort((a, b) => b.points - a.points).map((r, _, all) => ({ ...r, place: all.findIndex((v) => v.points === r.points) + 1 }))

// ピンの場所は約 10m に丸める。送った人と受け取った人で、同じピンが同じ点になる
export const rounded = ({ lat, lng }) => ({ lat: Math.round(lat * 1e4) / 1e4, lng: Math.round(lng * 1e4) / 1e4 })

// 同じ 5 問を送る住所 '#/c/<範囲>/<制限時間>/<5 問の番号>/<点>/<5 問のピン>'。ピンは緯度と経度の 1 万倍を 36 進で書き、時間切れは 0
const write = (g) => g.km == null ? '0' : [g.lat, g.lng].map((v) => Math.round(v * 1e4).toString(36)).join('.')
export const sentPath = (range, time, questions, points, guesses) => `/#/c/${range}/${time}/${questions.map((q) => q.id).join('-')}/${points}/${guesses.map(write).join('_')}`

// 読めないピンは undefined、時間切れは null
function readPin(text) {
  if (text === '0') return null
  const [lat, lng] = /^-?\w+\.-?\w+$/.test(text) ? text.split('.').map((v) => parseInt(v, 36) / 1e4) : []
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 360 ? { lat, lng } : undefined
}
export function readSent([range, time, ids = '', points, pins = '']) {
  const list = ids.split('-'), marks = pins.split('_').map(readPin)
  if (!isRange(range) || !TIMES.includes(Number(time)) || list.length !== ROUNDS || new Set(list).size !== ROUNDS || !/^\d{1,5}$/.test(points)) return null
  // 前の版で送られたリンクには、ピンが無い
  return { range, time: Number(time), sent: { ids: list, points: Math.min(FULL * ROUNDS, Number(points)), pins: marks.length === ROUNDS && !marks.includes(undefined) ? marks : null } }
}
