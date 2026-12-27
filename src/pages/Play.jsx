import { useCallback, useEffect, useRef, useState } from 'react'
import { ROUNDS, distanceKm, pick, score, seeded } from '../../shared/game.js'
import { PREFS, prefName, rangeName } from '../../shared/prefs.js'
import { areaOf } from '../lib/areas.js'
import { loadOld, loadSpots, readySpots } from '../lib/packs.js'
import { go } from '../lib/route.js'
import { smooth } from '../lib/smooth.js'
import { change, finish, hit, isNew, read, runOf } from '../lib/store.js'
import { COLORS, kmText, ranked, rounded } from '../lib/text.js'
import Board, { Next } from '../play/Board.jsx'
import { Rank, Rounds, Send } from '../play/End.jsx'
import { Results, Sign } from '../play/Results.jsx'
import Ad from '../ui/Ad.jsx'
import Demo, { Intro } from '../ui/Demo.jsx'
import { Count, Notice, Shell } from '../ui/bits.jsx'

const home = () => go(''), learned = () => change(() => ({ shown: true }))
// 1 つの答え。時間切れでピンが無ければ、p は null
const mark = (p, q, range) => { const km = p && distanceKm(p, q); return { ...p, km, points: p ? score(km, range) : 0 } }

// 5 問を選んで、始める。送られてきた問題がもう無ければ、足りないまま返す
const choose = (spots, { range, date, sent }) => sent ? sent.ids.map((id) => spots.find((q) => q.id === id)).filter(Boolean)
  : pick(spots, date ? { range, random: seeded(date) } : { range, avoid: read().seen })
const fresh = (questions) => questions.length === ROUNDS ? { questions, n: 0, rows: [], pin: null, ready: false, start: null } : null

// ソロ・ローカルマルチ・きょうの 5 問・送られてきた 5 問。players は名前の並び、date はきょうの日付、sent は送られてきた 5 問
export default function Play({ players = [''], sent, ...rest }) {
  // 遊んでいる間に別のタブで設定を変えても、日付が変わっても、始めたときのまま続ける
  const [{ range, time, date }] = useState(rest)
  // rows[ラウンド][人] が答え、pin はいま置いているピン、ready は写真が出たか、start はいまの人の時計を動かし始めた時刻（写真が出てから）
  const [game, setGame] = useState(() => readySpots() ? fresh(choose(readySpots(), { range, date, sent })) : null)
  const [failed, setFailed] = useState(null)
  const [wait, setWait] = useState(!!sent)
  // はじめての人には、遊び方を見せる。閉じるまで時計を動かさない
  const [intro, setIntro] = useState(isNew)
  const told = useRef('')
  const party = players.length > 1

  const begin = useCallback(async () => {
    try {
      const spots = await loadSpots(), rule = { range, date, sent }
      const next = fresh(choose(spots, rule)) ?? (sent && fresh(choose([...spots, ...await loadOld()], rule)))
      if (!next) throw new Error('old')
      setGame(next)
    } catch (e) { setFailed(e) }
  }, [range, date, sent])
  // 問題データは外から読むもの。まだ読めていなければ、読めたら始める
  useEffect(() => { if (game || failed) return; const id = setTimeout(begin); return () => clearTimeout(id) }, [game, failed, begin])

  if (failed?.message === 'old') return <Notice title="問題を開けませんでした"><p>送られてきた 5 問の中に、もう無い場所があります。</p><button type="button" className="btn blue" onClick={home}>モード選択に戻る</button></Notice>
  if (failed) return <Notice title="問題を開けませんでした"><p>電波の良い所で、もう一度ためしてください。</p><button type="button" className="btn blue" onClick={() => location.reload()}>もう一度</button></Notice>
  if (wait) {
    return (
      <Notice title="同じ 5 問で勝負">
        <p>街角の写真を見て、日本のどこかを地図で当てます。<br />相手は <b className="num yellow">{sent.points.toLocaleString()}</b> 点です。{time > 0 && <>制限時間は 1 問 {time}秒です。</>}</p>
        {intro && <Demo />}
        <button type="button" className="btn green big" onClick={() => { learned(); smooth(() => { setWait(false); setIntro(false) }) }}>ゲーム開始</button>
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
    const again = () => { if (date || sent) go('play'); else smooth(() => setGame(fresh(choose(readySpots(), { range })))) }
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
                  {game.up > 0 && <p><b>自分の最高点を {game.up.toLocaleString()}点 更新しました（{rangeName(range)}）</b></p>}
                  {date && runOf(read().days, date) > 1 && <p className="soft">「きょうの 5 問」を <b className="num yellow">{runOf(read().days, date)}</b> 日続けています</p>}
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
  // つなぎを待つ一瞬に、二度押しや時間切れが重なっても、記録は 1 回だけ付ける
  const once = () => { const key = `${n} ${turn} ${q.id}`; return told.current !== key && !!(told.current = key) }

  const put = (p) => {
    if (!once()) return
    const mine = mark(p && rounded(p), q, range)
    mine.first = !party && hit(q.pref, mine.km, range)
    smooth(() => setGame((g) => {
      // 時間切れと「回答する」が重なっても、1 人 1 回だけ。別の場所に替わった直後の、前の写真の答えも受け取らない
      if (g.n !== n || (g.rows[n]?.length ?? 0) !== turn || g.questions[n] !== q) return g
      const next = [...g.rows]
      next[n] = [...row, mine]
      return { ...g, rows: next, pin: null, ready: false, start: null }
    }))
  }
  const onward = () => {
    if (!once()) return
    let up = 0
    if (n + 1 === ROUNDS) {
      // 前の最高点があるときだけ、更新を知らせる
      const was = date || sent || party ? 0 : read().best[range]
      if (was) up = totals[0] - was
      if (!party) finish({ ids: questions.map((v) => v.id), range, points: totals[0], date, sent })
      scrollTo(0, 0)
    }
    smooth(() => setGame((g) => g.n === n ? { ...g, n: n + 1, up, ready: false, start: null } : g))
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
    <>
      <Board id={q.id} next={questions[n + 1]?.id} turn={Math.min(turn, players.length - 1)} onReady={(lost) => setGame((g) => g.start ? g : { ...g, ready: true, start: lost ? null : Date.now() })} onBroken={swap} onQuit={home}
        note={done ? <Sign q={q} /> : party && <p className="note"><i className="dot" style={{ '--c': COLORS[turn] }} /><b>{players[turn]}</b> の番です</p>}
        until={time && start && !done && !intro ? start + time * 1000 : null} onTimeUp={() => put(pin)}
        map={{ area: areaOf(range), marks, answer: done ? { lat: q.lat, lng: q.lng } : undefined, turn: `${n}-${turn}`, onPin: done ? undefined : (p) => setGame((g) => ({ ...g, pin: p })) }}>
        <div className="row"><span>ラウンド {n + 1} / {ROUNDS}</span>{party
          ? <span className="each">{players.map((name, i) => <span key={i}><i className="dot" style={{ '--c': COLORS[i] }} />{name}: <b className="num">{totals[i].toLocaleString()}</b></span>)}</span>
          : <span>合計スコア: <b className="num yellow">{totals[0].toLocaleString()}</b></span>}</div>
        {done && many && <Results rows={ranked(shown)} />}
        {done && !many && (row[0].km == null
          ? <p className="late">時間切れ！ 0点</p>
          : <div className="got"><p>距離: <b className="num">{kmText(row[0].km)}</b></p><p>スコア: <b className="num">+<Count to={row[0].points} /></b></p></div>)}
        {done && row[0].first && <p className="quiet">記録の地図に{prefName(q.pref)}が加わりました（<b className="num yellow">{Object.keys(read().prefs).length}</b> / {PREFS.length}）</p>}
        {!done && party && <p className="quiet">回答: {turn + 1} / {players.length} 人目</p>}
        {done
          ? <Next onClick={onward}>{n + 1 === ROUNDS ? party ? '最終結果を見る' : '結果を見る' : '次のラウンドへ'}</Next>
          : <button type="button" className="btn green" disabled={!pin || !ready} onClick={() => put(pin)}>回答する{party && `（${players[turn]}）`}</button>}
      </Board>
      {intro && <Intro time={time} onStart={() => { learned(); smooth(() => { setIntro(false); setGame((g) => ({ ...g, start: g.start && Date.now() })) }) }} />}
    </>
  )
}
