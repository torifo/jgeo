import { useCallback, useEffect, useRef, useState } from 'react'
import { inOrder, smooth } from './smooth.js'

// 席の合言葉。端末に残せないときは、開いている間だけ覚える
const memory = {}
const keep = {
  get: (id) => { try { return JSON.parse(sessionStorage.getItem(`jgeo-room-${id}`)) ?? memory[id] } catch { return memory[id] } },
  set: (id, v) => { memory[id] = v; try { sessionStorage.setItem(`jgeo-room-${id}`, JSON.stringify(v)) } catch { /* 読み直したときに、別の席になる */ } },
}

export async function createRoom(settings) {
  const res = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) })
  if (!res.ok) throw new Error(String(res.status))
  return (await res.json()).roomId
}

// 部屋につなぐ。切れたらつなぎ直し、同じ席に戻る
export function useRoom(id, name) {
  const [state, setState] = useState(null)
  const [me, setMe] = useState(null)
  const [error, setError] = useState(null)
  const [online, setOnline] = useState(false)
  const socket = useRef(null)

  useEffect(() => {
    if (!name) return
    let live = true, timer, tries = 0, at
    const connect = () => {
      const ws = socket.current = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
      ws.onopen = () => { tries = 0; ws.send(JSON.stringify({ type: 'join', roomId: id, name, token: keep.get(id)?.token })) }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data)
        if (m.type === 'joined') { keep.set(id, { token: m.token }); setMe(m.playerId); setOnline(true); setError(null) }
        if (m.type === 'state') {
          const next = { ...m, until: m.endsIn == null ? null : Date.now() + m.endsIn }, was = at
          at = `${m.phase} ${m.turn}`
          ;(was && was !== at ? smooth : inOrder)(() => setState(next))
        }
        if (m.type === 'guessed') inOrder(() => setState((s) => s && { ...s, players: s.players.map((p) => p.id === m.id ? { ...p, done: true } : p) }))
        if (m.type === 'error') { setError(m); live = false; ws.close() }
      }
      ws.onclose = (e) => {
        // つなぎ直したあとに届いた、前の接続の終わり
        if (ws !== socket.current) return
        setOnline(false)
        // 同じ席を別のタブが開いた。つなぎ直すと取り合いになる
        if (e.code === 4001) { live = false; setError({ code: 'taken' }) }
        if (live) timer = setTimeout(connect, Math.min(8000, 600 * 2 ** tries++))
      }
    }
    connect()
    // スマホで別のアプリから戻ったときと、電波が戻ったとき、待たずにつなぎ直す。Android は別のアプリへ移って 5 秒で接続を切り、
    // その間に始めた接続は、戻っても 30 秒ほど止まったままになるので、つなぎかけのものも捨てる
    const wake = () => {
      if (document.hidden || !live || socket.current.readyState === 1) return
      clearTimeout(timer); tries = 0; socket.current.close(); connect()
    }
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake)
    return () => {
      live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake)
      // 自分で部屋を出たことを知らせる。知らせないと、戻るのを 30 秒待たれる
      if (socket.current.readyState === 1) socket.current.send(JSON.stringify({ type: 'leave' }))
      socket.current.close()
    }
  }, [id, name])

  const send = useCallback((m) => { if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(m)) }, [])
  return { state, me, error, online, send }
}
