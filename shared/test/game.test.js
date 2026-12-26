import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { distanceKm, pick, score, seeded, today, unpack } from '../game.js'
import { PREFS, REGIONS, inRange, isRange } from '../prefs.js'
import { ranked, readSent, sentPath } from '../../src/lib/text.js'

const path = new URL('../packs/street.json', import.meta.url)
const spots = unpack(JSON.parse(readFileSync(path, 'utf8')))

test('距離と点。全国は 2000 km、地方は 600 km、県は 200 km の広さで採点する', () => {
  assert.ok(Math.abs(distanceKm({ lat: 35.681, lng: 139.767 }, { lat: 34.702, lng: 135.496 }) - 403) < 2)
  const table = {
    0: [5000, 5000, 5000], 10: [4975, 4917, 4756], 50: [4877, 4600, 3894],
    100: [4756, 4232, 3033], 200: [4524, 3583, 1839], 500: [3894, 2173, 410],
    600: [3704, 1839, 249], 2000: [1839, 178, 0],
  }
  for (const [km, points] of Object.entries(table)) {
    assert.deepEqual(['jp', 'r3', '13'].map((r) => score(Number(km), r)), points)
  }
})

test('どの範囲でも、重ならない 5 問が出る', () => {
  const ranges = ['jp', ...REGIONS.map((r) => r.code), ...PREFS.map((p) => p.code)]
  for (const range of ranges) {
    const out = pick(spots, { range, random: seeded('7') })
    assert.equal(out.length, 5, range)
    assert.equal(new Set(out.map((q) => q.id)).size, 5, range)
    assert.ok(out.every((q) => inRange(q.pref, range)), range)
  }
  assert.deepEqual(pick([], { range: 'jp' }), [])
})

test('全国の 5 問は 5 県に散らばり、最近出た場所を避け、やさしい順に並ぶ', () => {
  for (let s = 1; s < 60; s++) {
    const first = pick(spots, { range: 'jp', random: seeded(String(s)) })
    assert.equal(new Set(first.map((q) => q.pref)).size, 5)
    assert.deepEqual(first.map((q) => q.level), [1, 1, 2, 2, 3])
    const avoid = first.map((q) => q.id)
    const next = pick(spots, { range: 'jp', avoid, random: seeded(String(s)) })
    assert.equal(next.length, 5)
    assert.ok(next.every((q) => !avoid.includes(q.id)))
  }
})

test('日本の日付は 0 時に替わる', () => {
  assert.equal(today(Date.parse('2026-12-26T14:59:59.999Z')), '2026-12-26')
  assert.equal(today(Date.parse('2026-12-26T15:00:00Z')), '2026-12-27')
})

test('同じ日付からは同じ 5 問が出て、日付が変わると問題が替わる', () => {
  const ids = (date) => pick(spots, { range: 'jp', random: seeded(date) }).map((q) => q.id)
  const first = ids('2026-12-26')
  assert.equal(first.length, 5)
  assert.deepEqual(ids('2026-12-26'), first)
  assert.notDeepEqual(ids('2026-12-27'), first)
})

test('範囲の番号', () => {
  assert.equal(isRange('jp'), true)
  assert.deepEqual(REGIONS.map((r) => r.code), Array.from({ length: 8 }, (_, i) => `r${i + 1}`))
  assert.deepEqual(PREFS.map((p) => p.code), Array.from({ length: 47 }, (_, i) => String(i + 1).padStart(2, '0')))
  assert.deepEqual(REGIONS.flatMap((r) => r.prefs), PREFS.map((p) => p.code))
  for (const { code } of [...REGIONS, ...PREFS]) assert.equal(isRange(code), true)
  for (const bad of ['00', '48', '1', 13, 'r0', 'r9', '', undefined, {}]) assert.equal(isRange(bad), false)
})

test('問題データは番号が重ならず、日本の中にあり、市区町村と難しさがそろっている', () => {
  assert.equal(new Set(spots.map((q) => q.id)).size, spots.length)
  for (const q of spots) {
    assert.match(q.id, /^\d+$/)
    assert.ok(q.lat > 24 && q.lat < 45.6 && q.lng > 122.9 && q.lng < 146, q.id)
    assert.ok(PREFS.some((p) => p.code === q.pref), q.id)
    assert.ok(q.place.trim(), q.id)
    assert.ok([1, 2, 3].includes(q.level), q.id)
  }
  // 県だけを選んでも続けて遊べて、写真が消えていたときの替えも見つかる数
  for (const { code } of PREFS) assert.ok(spots.filter((q) => q.pref === code).length >= 15, code)
})

test('順位は、同じ点なら同じ数字。上位と自分だけを抜き出しても、数字は変わらない', () => {
  const rows = ranked([10, 50, 50, 30, 20].map((points, id) => ({ id, points })))
  assert.deepEqual(rows.map((r) => [r.id, r.place]), [[1, 1], [2, 1], [3, 3], [4, 4], [0, 5]])
  assert.equal(rows.filter((r, i) => i < 2 || r.id === 0).at(-1).place, 5)
})

test('送られてきた 5 問の住所は、形の合うものだけを受け取る', () => {
  const questions = spots.slice(0, 5), ids = questions.map((q) => q.id)
  const parts = (path) => path.split('/').slice(3)
  assert.deepEqual(readSent(parts(sentPath('r3', 30, questions, 12345))), { range: 'r3', time: 30, sent: { ids, points: 12345 } })
  const good = ['jp', '0', ids.join('-'), '100']
  assert.ok(readSent(good))
  assert.equal(readSent(['jp', '0', ids.join('-'), '99999']).sent.points, 25000)
  for (const [i, v] of [[0, '99'], [0, undefined], [1, '45'], [1, undefined], [2, ids.slice(1).join('-')], [2, [...ids, '1'].join('-')], [2, [...ids, ids[0]].join('-')], [2, [...ids.slice(1), ids[1]].join('-')], [2, undefined], [3, '-1'], [3, 'x'], [3, undefined]]) assert.equal(readSent(good.with(i, v)), null, `${i} ${v}`)
})
