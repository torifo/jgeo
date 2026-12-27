import { useCallback, useEffect, useState } from 'react'
import { ROUNDS, distanceKm, pick, score, seeded } from '../../shared/game.js'
import { PREFS, prefName } from '../../shared/prefs.js'
import { areaOf } from '../lib/areas.js'
import { loadOld, loadSpots } from '../lib/packs.js'
import { go } from '../lib/route.js'
import { finish, hit, read } from '../lib/store.js'
import { COLORS, kmText, ranked, rounded } from '../lib/text.js'
import Board, { Next } from '../play/Board.jsx'
import { Rank, Rounds, Send } from '../play/End.jsx'
import { Results, Sign } from '../play/Results.jsx'
import Ad from '../ui/Ad.jsx'
import { Count, Notice, Shell } from '../ui/bits.jsx'

const home = () => go('')
// 1 つの答え。時間切れでピンが無ければ、p は null
const mark = (p, q, range) => { const km = p && distanceKm(p, q); return { ...p, km, points: p ? score(km, range) : 0 } }

// ソロ・ローカルマルチ・きょうの 5 問・送られてきた 5 問。players は名前の並び、date はきょうの日付、sent は送られてきた 5 問
export default function Play({ players = [''], sent, ...rest }) {
  // 遊んでいる間に別のタブで設定を変えても、日付が変わっても、始めたときのまま続ける
  const [{ range, time, date }] = useState(rest)
  // rows[ラウンド][人] が答え、pin はいま置いているピン、ready は写真が出たか、start はいまの人の時計を動かし始めた時刻（写真が出てから）
  const [game, setGame] = useState(null)
  const [failed, setFailed] = useState(null)
  const [wait, setWait] = useState(!!sent)
  const party = players.length > 1

  const begin = useCallback(async () => {
    try {
      const spots = await loadSpots()
      const find = (list) => sent.ids.map((id) => list.find((q) => q.id === id)).filter(Boolean)
      const questions = sent ? find(find(spots).length === ROUNDS ? spots : [...spots, ...await loadOld()])
        : pick(spots, date ? { range, random: seeded(date) } : { range, avoid: read().seen })
      if (questions.length < ROUNDS) throw new Error('old')
      setGame({ questions, n: 0, rows: [], pin: null, ready: false, start: null })
    } catch (e) { setFailed(e) }
  }, [range, date, sent])
  // 問題データは外から読むもの。読めたら始める
  useEffect(() => { const id = setTimeout(begin); return () => clearTimeout(id) }, [begin])

  if (failed?.message === 'old') return <Notice title="問題を開けませんでした"><p>送られてきた 5 問の中に、もう無い場所があります。</p><button type="button" className="btn blue" onClick={home}>モード選択に戻る</button></Notice>
  if (failed) return <Notice title="問題を開けませんでした"><p>電波の良い所で、もう一度ためしてください。</p><button type="button" className="btn blue" onClick={() => location.reload()}>もう一度</button></Notice>
  if (wait) {
    return (
      <Notice title="同じ 5 問で勝負">
        <p>街角の写真を見て、日本のどこかを地図で当てます。<br />相手は <b className="num yellow">{sent.points.toLocaleString()}</b> 点です。{time > 0 && <>制限時間は 1 問 {time}秒です。</>}</p>
        <button type="button" className="btn green big" onClick={() => setWait(false)}>ゲーム開始</button>
      </Notice>
    )
  }
  if (!game) return <Notice title="問題を選んでいます" />

  const { questions, n, rows, pin, ready, start } = game
  // 全員が答え終わるまで、そのラウンドの点は足さない。先に答えた人の点が、次の人の手がかりになってしまう
  const totals = players.map((_, i) => rows.filter((r) => r.length === players.length).reduce((sum, r) => sum + r[i].points, 0))
  // 同じ 5 問を送ってきた人の答え
  const rivals = sent?.pins && questions.map((q, i) => mark(sent.pins[i], q, range))

  if (n === ROUNDS) {
    const again = () => { setGame(null); if (date || sent) go('play'); else begin() }
    const gap = sent && totals[0] - sent.points
    const best = rows.map((r) => r.reduce((a, b) => b.points > a.points ? b : a))
    return (
      <Shell>
        <div className="with-rail">
          <div>
            <section className="end">
              {party
                ? <><h1>最終結果</h1><Rank rows={ranked(players.map((name, i) => ({ id: i, name, color: COLORS[i], points: totals[i] })))} /></>
                : <><h1>ゲーム終了！</h1><p className="score"><Count to={totals[0]} /> 点</p><p className="soft">{ROUNDS} ラウンドの合計スコア</p>
                  {sent && <p><b>{gap > 0 ? `相手に ${gap.toLocaleString()}点の差で勝ちました。` : gap < 0 ? `相手に ${(-gap).toLocaleString()}点届きませんでした。` : '相手と同じ点です。'}</b></p>}</>}
              <div className="pair"><button type="button" className="btn" onClick={home}>モード選択に戻る</button><button type="button" className="btn blue" onClick={again}>もう一度プレイ</button></div>
              {!party && <Send {...{ range, time, questions, date }} guesses={best} points={totals[0]} />}
              {!party && <p className="quiet">受け取った人は、同じ 5 問で点を競えます。</p>}
            </section>
            <Rounds {...{ questions, rivals, party }} guesses={best} />
            <Ad />
          </div>
          <div className="rail"><Ad shape="tall" /></div>
        </div>
      </Shell>
    )
  }

  const q = questions[n], row = rows[n] ?? [], turn = row.length, done = turn === players.length

  const put = (p) => {
    const mine = mark(p && rounded(p), q, range)
    mine.first = !party && hit(q.pref, mine.km, range)
    setGame((g) => {
      // 時間切れと「回答する」が重なっても、1 人 1 回だけ。別の場所に替わった直後の、前の写真の答えも受け取らない
      if (g.n !== n || (g.rows[n]?.length ?? 0) !== turn || g.questions[n] !== q) return g
      const next = [...g.rows]
      next[n] = [...row, mine]
      return { ...g, rows: next, pin: null, ready: false, start: null }
    })
  }
  const onward = () => {
    if (n + 1 === ROUNDS) {
      if (!party) finish({ ids: questions.map((v) => v.id), range, points: totals[0], date, sent })
      scrollTo(0, 0)
    }
    setGame((g) => ({ ...g, n: g.n + 1, ready: false, start: null }))
  }
  // 写真が消えていた場所は、別の場所に替える。同じ 5 問を競うときと、ほかの人が答えたあとは替えない
  const swap = date || sent || turn ? undefined : async () => {
    const [other] = pick((await loadSpots()).filter((v) => !questions.includes(v)), { range, count: 1, avoid: read().seen })
    setGame((g) => g.n === n && !g.rows[n] ? { ...g, pin: null, ready: false, start: null, questions: g.questions.map((v, i) => i === n ? other : v) } : g)
  }

  // 答え合わせに並べる人。送られてきた 5 問では、相手も並べる
  const names = party ? players : ['あなた', '相手'], shown = (rivals ? [...row, rivals[n]] : row).map((g, i) => ({ ...g, id: i, name: names[i], color: COLORS[i] }))
  const many = shown.length > 1
  const marks = done ? shown.filter((g) => g.km != null).map(({ lat, lng, color, name }) => ({ lat, lng, color, name: many ? name : undefined })) : pin ? [{ ...pin, color: COLORS[turn] }] : []
  return (
    <Board id={q.id} turn={Math.min(turn, players.length - 1)} onReady={(lost) => setGame((g) => g.start ? g : { ...g, ready: true, start: lost ? null : Date.now() })} onBroken={swap} onQuit={home}
      note={done ? <Sign q={q} /> : party && <p className="note"><i className="dot" style={{ '--c': COLORS[turn] }} /><b>{players[turn]}</b> の番です</p>}
      until={time && start && !done ? start + time * 1000 : null} onTimeUp={() => put(pin)}
      map={{ area: areaOf(range), marks, answer: done ? { lat: q.lat, lng: q.lng } : undefined, turn: `${n}-${turn}`, onPin: done ? undefined : (p) => setGame((g) => ({ ...g, pin: p })) }}>
      <div className="row"><span>ラウンド {n + 1} / {ROUNDS}</span>{party
        ? <span className="each">{players.map((name, i) => <span key={i}><i className="dot" style={{ '--c': COLORS[i] }} />{name}: <b className="num">{totals[i].toLocaleString()}</b></span>)}</span>
        : <span>合計スコア: <b className="num yellow">{totals[0].toLocaleString()}</b></span>}</div>
      {done && many && <Results rows={ranked(shown)} />}
      {done && !many && (row[0].km == null
        ? <p className="late">時間切れ！ 0点</p>
        : <div className="got"><p>距離: <b className="num">{kmText(row[0].km)}</b></p><p>スコア: <b className="num">+{row[0].points.toLocaleString()}</b></p></div>)}
      {done && row[0].first && <p className="quiet">記録の地図に{prefName(q.pref)}が加わりました（<b className="num yellow">{Object.keys(read().prefs).length}</b> / {PREFS.length}）</p>}
      {!done && party && <p className="quiet">回答: {turn + 1} / {players.length} 人目</p>}
      {done
        ? <Next onClick={onward}>{n + 1 === ROUNDS ? party ? '最終結果を見る' : '結果を見る' : '次のラウンドへ'}</Next>
        : <button type="button" className="btn green" disabled={!pin || !ready} onClick={() => put(pin)}>回答する{party && `（${players[turn]}）`}</button>}
    </Board>
  )
}
