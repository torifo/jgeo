import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Icon } from '../ui/bits.jsx'
import Guess from './Guess.jsx'
import { loadStreet } from './loadStreet.js'

const Street = lazy(loadStreet)

// 残り時間。端末が眠っても狂わないよう、終わりの時刻から数える
function Clock({ until, onEnd }) {
  const [left, setLeft] = useState(() => Math.ceil((until - Date.now()) / 1000))
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd })
  useEffect(() => {
    const id = setInterval(() => {
      const n = Math.ceil((until - Date.now()) / 1000)
      setLeft(n)
      if (n <= 0) { clearInterval(id); end.current() }
    }, 200)
    return () => clearInterval(id)
  }, [until])
  return <p className="clock" data-hurry={left <= 5 || undefined} role="timer"><span className="hide">残り</span><b className="num">{Math.max(0, left)}</b>秒</p>
}

const sure = (then = 'モード選択に戻りますか？') => confirm(`ゲームをやめて、${then}`)

// 遊ぶ画面。街角の写真・答える地図・下の欄。答え合わせも同じ画面のまま見せる
export default function Board({ id, onReady, onBroken, note, until, onTimeUp, map, onQuit, children }) {
  const [big, setBig] = useState(false)
  // 写真を回す指が画面の端にかかると、スマホの「戻る」が働く。聞かずにゲームを終わらせない（続けて 2 回戻ると、そのまま戻る）
  useEffect(() => {
    const ask = (e) => { if (e.navigationType === 'traverse' && e.cancelable && !sure('この画面を離れますか？')) e.preventDefault() }
    window.navigation?.addEventListener('navigate', ask)
    return () => window.navigation?.removeEventListener('navigate', ask)
  }, [])
  return (
    <main className="play" data-big={big || undefined}>
      <h1 className="hide">ここは、日本のどこでしょう</h1>
      <div className="photo-pane">
        <Suspense fallback={<div className="photo"><p className="veil">写真を読み込んでいます</p></div>}><Street id={id} onReady={onReady} onBroken={onBroken} /></Suspense>
        <div className="over">
          <div role="status">{note}</div>
          {until && <Clock key={until} until={until} onEnd={onTimeUp} />}
          <button type="button" className="round" aria-label="ゲームをやめる" onClick={() => sure() && onQuit()}><Icon name="close" /></button>
        </div>
      </div>
      <div className="map-pane">
        <Guess {...map} />
        <button type="button" className="round grow" aria-pressed={big} aria-label="地図を広げる" onClick={() => setBig(!big)}><Icon name={big ? 'half' : 'wide'} /></button>
      </div>
      <div className="panel">{children}</div>
    </main>
  )
}

// 「回答する」を二度押しした指が、同じ所に出たこのボタンに当たっても働かせない
export function Next({ onClick, className = 'btn blue', children }) {
  const [born] = useState(() => Date.now())
  return <button type="button" className={className} onClick={() => Date.now() - born > 400 && onClick()}>{children}</button>
}
