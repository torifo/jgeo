import { useState } from 'react'
import { go } from '../lib/route.js'
import { smooth } from '../lib/smooth.js'
import { useStore } from '../lib/store.js'
import { Pick, Shell } from '../ui/bits.jsx'
import { Settings } from '../ui/fields.jsx'
import Play from './Play.jsx'

// ローカルマルチ。1 台を順番に使う
export default function Local() {
  const { range, time } = useStore()
  const [count, setCount] = useState(2)
  const [names, setNames] = useState(['プレイヤー1', 'プレイヤー2', 'プレイヤー3', 'プレイヤー4'])
  const [players, setPlayers] = useState(null)
  if (players) return <Play {...{ range, time, players }} />
  return (
    <Shell narrow>
      <form className="form" onSubmit={(e) => { e.preventDefault(); smooth(() => setPlayers(names.slice(0, count).map((n, i) => n.trim() || `プレイヤー${i + 1}`))) }}>
        <h1>ローカルマルチプレイ</h1>
        <Pick legend="プレイヤー数" value={count} onChange={setCount} options={[[2, '2人'], [3, '3人'], [4, '4人']]} />
        <Settings />
        {names.slice(0, count).map((n, i) => <label key={i} className="field">プレイヤー {i + 1}<input value={n} maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => setNames(names.map((v, j) => i === j ? e.target.value : v))} /></label>)}
        <div className="pair"><button type="button" className="btn" onClick={() => go('')}>戻る</button><button className="btn green">ゲーム開始</button></div>
      </form>
    </Shell>
  )
}
