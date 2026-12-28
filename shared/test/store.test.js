import { test } from 'node:test'
import assert from 'node:assert/strict'

// 端末の記録と、ほかのタブからの知らせの代わり
const box = new Map()
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }
globalThis.addEventListener = () => {}
const { change, finish, hit, read, runOf } = await import('../../src/lib/store.js')

test('最高点には選ばれた 5 問だけを入れ、きょうの 5 問は 0 点でもはじめの点を残す', () => {
  const ids = ['1', '2', '3', '4', '5'], date = '2026-12-27'
  const end = (points, more) => finish({ ids, range: 'jp', points, ...more })
  end(100); end(0, { date }); end(150, { date }); end(200, { sent: {} }); end(50, { range: 'r7' })
  assert.deepEqual(read().best, { jp: 100, r7: 50 })
  assert.deepEqual(read().days, { [date]: 0 })
  assert.equal(read().plays, 5)
  assert.deepEqual(read().seen, ids)
  assert.deepEqual(JSON.parse(box.get('jgeo')), read())
})

test('最近出た場所は、新しい順に 400 か所まで覚える', () => {
  for (let i = 0; i < 90; i++) finish({ ids: Array.from({ length: 5 }, (_, j) => `${i}-${j}`), range: 'jp', points: 0 })
  assert.equal(read().seen.length, 400)
  assert.equal(read().seen[0], '89-0')
})

test('30km 以内に当てた県に色を付け、はじめての県だけを知らせる。県を選んだ遊びは数えない', () => {
  assert.deepEqual([hit('39', 30.1, 'jp'), hit('39', null, 'jp'), hit('39', 1, '39')], [false, false, false])
  assert.equal(read().prefs['39'], undefined)
  assert.deepEqual([hit('39', 30, 'jp'), hit('39', 0, 'r7')], [true, false])
  assert.equal(read().prefs['39'], 2)
})

test('続けた日数は、きょうがまだなら、きのうまでを数える', () => {
  const days = { '2026-12-31': 1, '2027-01-01': 0, '2026-12-29': 5 }
  assert.equal(runOf(days, '2027-01-01'), 2)
  assert.equal(runOf(days, '2027-01-02'), 2)
  assert.equal(runOf(days, '2027-01-03'), 0)
})

test('前の版が書いた 30 秒は 1 回だけ 60 秒に替え、あとから自分で選んだ 30 秒は残す', () => {
  const open = (kept) => { box.set('jgeo', JSON.stringify(kept)); change(() => ({})); return read().time }
  assert.deepEqual([open({}), open({ time: 30, plays: 3 }), open({ time: 15 }), open({ time: 0 })], [60, 60, 15, 0])
  assert.equal(read().plays, 0)
  open({ time: 30, plays: 3 }); assert.equal(read().plays, 3)
  change(() => ({ time: 30 })); change(() => ({}))
  assert.equal(read().time, 30)
})
