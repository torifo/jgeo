import { useEffect, useRef, useState } from 'react'
import { rangeName } from '../../shared/prefs.js'
import { areaOf } from '../lib/areas.js'
import { createRoom, useRoom } from '../lib/room.js'
import { preload } from '../lib/packs.js'
import { go } from '../lib/route.js'
import { change, hit, isNew, read, useStore } from '../lib/store.js'
import { COLORS, ranked } from '../lib/text.js'
import Board, { Next } from '../play/Board.jsx'
import { Rank } from '../play/End.jsx'
import { Results, Sign } from '../play/Results.jsx'
import Ad from '../ui/Ad.jsx'
import Demo from '../ui/Demo.jsx'
import { Copy, Shell } from '../ui/bits.jsx'
import { Fields, Settings } from '../ui/fields.jsx'

const home = () => go('')

const NameField = ({ value, onChange }) => <label className="field">あなたの名前<input value={value} maxLength={12} placeholder="ゲスト" autoComplete="nickname" onChange={(e) => onChange(e.target.value)} /></label>

export function Create() {
  const { name: last, time, range } = useStore()
  const [name, setName] = useState(last ?? '')
  const [state, setState] = useState(''), here = useRef(false)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const make = async (e) => {
    e.preventDefault(); setState('busy')
    try {
      const id = await createRoom({ range, timeLimit: time })
      // 待っている間に別の画面へ移った人を、連れ戻さない
      if (!here.current) return
      change(() => ({ name: name.trim() || 'ゲスト' })); go(`room/${id}`)
    } catch { setState('failed') }
  }
  return (
    <Shell narrow>
      <form className="form" onSubmit={make}>
        <h1>オンラインマルチプレイ</h1>
        <NameField value={name} onChange={setName} />
        <Settings />
        {state === 'failed' && <p role="alert">ルームを作成できませんでした。少し待って、もう一度押してください。</p>}
        <div className="pair"><button type="button" className="btn" onClick={home}>戻る</button><button className="btn green" disabled={state === 'busy'}>ルームを作成</button></div>
      </form>
    </Shell>
  )
}

export function Join({ code = '' }) {
  const [name, setName] = useState(useStore().name ?? '')
  const [id, setId] = useState(code)
  const enter = (e) => { e.preventDefault(); change(() => ({ name: name.trim() || 'ゲスト' })); go(`room/${id.trim().toUpperCase()}`) }
  return (
    <Shell narrow>
      <form className="form" onSubmit={enter}>
        <h1>オンラインマルチプレイ</h1>
        <NameField value={name} onChange={setName} />
        <label className="field">ルームID<input className="num code" value={id} maxLength={6} placeholder="ABCDEF" autoCapitalize="characters" autoComplete="off" spellCheck="false" onChange={(e) => setId(e.target.value)} /></label>
        <div className="pair"><button type="button" className="btn" onClick={home}>戻る</button><button className="btn green" disabled={id.trim().length !== 6}>ルームに参加</button></div>
      </form>
    </Shell>
  )
}

const Message = ({ title, children }) => <Shell narrow><section className="form"><h1>{title}</h1>{children}</section></Shell>

export default function Room({ id }) {
  // 別のタブで名前を変えても、入ったときの名前のまま続ける
  const [name] = useState(() => read().name), [novice] = useState(isNew)
  const { state, me, error, online, send } = useRoom(id, name)
  // sent は、答えを送って返事を待っているか。late は、答える前に時間が切れたか。over は、5 問目の答え合わせから先に最終結果を開いたか
  const [pin, setPin] = useState(null), [sent, setSent] = useState(false), [late, setLate] = useState(false), [over, setOver] = useState(false), [last, setLast] = useState(null)
  useEffect(preload, [])
  const { phase, round, range } = state ?? {}
  // はじめての人には、待合室で遊び方を見せる。始まったら、見たことにする
  useEffect(() => { if (phase === 'play') change(() => ({ shown: true })) }, [phase])
  // 問題が替わったら、前のピンを外す。turn は出題のたびに増えるので、切れている間に次のゲームが始まっても見分けられる
  const turn = `${phase === 'end'} ${state?.turn}`
  if (turn !== last) { setLast(turn); setPin(null); setSent(false); setLate(false); setOver(false) }
  // 切れたら、送った答えが届いていないかもしれない。つなぎ直したあとに、もう一度答えられるようにする
  if (sent && !online) setSent(false)
  // 自分が近くに当てたら、記録の地図に色を付ける。同じ答え合わせの知らせは何度も届くので、写真の番号で 1 回にする
  const { id: photo, pref } = state?.answer ?? {}, km = state?.results?.find((r) => r.id === me)?.km
  useEffect(() => { if (photo) hit(pref, km, range) }, [photo, pref, km, range])

  if (error?.code === 'taken') return <Message title="別のタブで開いています"><p>このルームは、あとから開いたタブで続いています。</p><button type="button" className="btn blue" onClick={() => location.reload()}>このタブで続ける</button></Message>
  if (error) return <Message title="ルームに参加できませんでした"><p role="alert">{error.message}</p><button type="button" className="btn blue" onClick={home}>モード選択に戻る</button></Message>
  // 席を取り直した直後は、自分のいない前の一覧がまだ残っている
  if (!state?.players.some((p) => p.id === me)) return <Message title="オンラインロビー"><p role="status">ルームにつないでいます</p></Message>

  const { players, question, rounds, timeLimit, hostId } = state
  const host = hostId === me, mine = players.find((p) => p.id === me)
  const colors = new Map(players.map((p, i) => [p.id, COLORS[i % COLORS.length]]))
  const lost = !online && <p className="note" role="status">接続が切れました。つなぎ直しています</p>

  if (phase === 'play' || phase === 'reveal' && !over) {
    const open = phase === 'reveal', all = (state.results ?? []).map((r) => ({ ...r, me: r.id === me, color: colors.get(r.id) }))
    const guess = (p) => { setSent(true); send({ type: 'guess', turn: state.turn, ...p }) }, fixed = mine.done || sent || late
    const decided = players.filter((p) => p.done).length, here = players.filter((p) => p.on || p.done).length
    const marks = open ? all.filter((r) => r.lat != null) : pin ? [{ ...pin, color: colors.get(me) }] : []
    return (
      <Board id={question.id} onQuit={home}
        note={lost || (open ? <Sign q={state.answer} /> : mine.done && <p className="note">回答送信済み — 他のプレイヤーを待っています（{decided}/{here}人回答済み）</p>)}
        until={open || mine.done ? null : state.until} onTimeUp={() => { setLate(true); if (pin) guess(pin) }}
        map={{ area: areaOf(range), marks, answer: open ? { lat: state.answer.lat, lng: state.answer.lng } : undefined, turn: round, onPin: open || fixed ? undefined : setPin }}>
        <div className="row"><span>ラウンド {round + 1} / {rounds}</span><span>{players.filter((p) => p.on).length}人参加中</span></div>
        {open && <Results rows={all} />}
        {!open && <button type="button" className="btn green" disabled={!pin || fixed || !online} onClick={() => guess(pin)}>{mine.done ? '回答済み' : late ? '時間切れ' : '回答する'}</button>}
        {!open && host && mine.done && !timeLimit && <Next className="btn" onClick={() => send({ type: 'close' })}>待たずに答え合わせへ進む</Next>}
        {open && (round + 1 === rounds
          ? <Next onClick={() => { if (host) send({ type: 'next' }); else { setOver(true); scrollTo(0, 0) } }}>最終結果を見る</Next>
          : host ? <Next onClick={() => send({ type: 'next' })}>次のラウンドへ</Next> : <p className="quiet">ホストが次のラウンドを開始するのを待っています</p>)}
      </Board>
    )
  }

  // 先に最終結果を開いた人がホストになったときは、部屋がまだ答え合わせの途中なので、終わらせてから伝える
  const tell = (m) => { if (phase === 'reveal') send({ type: 'next' }); send(m) }
  const start = () => tell({ type: 'start' })
  // ホストは、同じルームのまま範囲と時間を替えられる
  const rules = host && <Fields time={timeLimit} range={range} onChange={(v) => tell({ type: 'settings', timeLimit: v.time, range: v.range })} />
  if (phase !== 'lobby') {
    return (
      <Shell narrow>
        <section className="end">
          <h1>最終結果</h1>
          <Rank rows={ranked(players.map((p) => ({ id: p.id, name: p.name, me: p.id === me, color: colors.get(p.id), points: p.total })))} />
          {lost}
          {rules && <div className="rules">{rules}</div>}
          <div className="pair"><button type="button" className="btn" onClick={home}>モード選択に戻る</button>{host && <button type="button" className="btn blue" onClick={start}>もう一度プレイ</button>}</div>
          {!host && <p className="quiet">ホストが「もう一度プレイ」を押すと、同じルームで続けて遊べます。</p>}
        </section>
        <Ad />
      </Shell>
    )
  }
  return (
    <Shell narrow>
      <section className="lobby">
        <h1>オンラインロビー</h1>
        <div className="card">
          <p className="quiet">ルームID</p><p className="num code">{id}</p>
          <div className="pair"><Copy text={id} label="IDをコピー" /><Copy text={`${location.origin}/?room=${id}`} label="リンクをコピー" /></div>
        </div>
        <div>
          <p className="quiet">参加者（{players.length}人）{!host && `　制限時間 ${timeLimit ? `${timeLimit}秒` : 'なし'}・${rangeName(range)}`}</p>
          <ul className="people">{players.map((p) => <li key={p.id} data-off={!p.on || undefined}><i className="dot" style={{ '--c': colors.get(p.id) }} /><span className="who">{p.name}</span>{p.id === me && <small>（あなた）</small>}{p.id === hostId && <em>ホスト</em>}</li>)}</ul>
        </div>
        {rules && <div className="rules">{rules}</div>}
        {lost}
        <div className="pair"><button type="button" className="btn" onClick={home}>退出</button>{host && <button type="button" className="btn green" onClick={start}>ゲーム開始</button>}</div>
        {!host && <p className="quiet">ホストがゲームを開始するのを待っています</p>}
        {novice && <div><h2>遊び方</h2><Demo /></div>}
      </section>
      <Ad />
    </Shell>
  )
}
