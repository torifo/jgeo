import { useEffect, useMemo } from 'react'
import { today } from '../shared/game.js'
import { useRoute } from './lib/route.js'
import { useStore } from './lib/store.js'
import { readSent } from './lib/text.js'
import Home from './pages/Home.jsx'
import Local from './pages/Local.jsx'
import Play from './pages/Play.jsx'
import Record from './pages/Record.jsx'
import Room, { Create, Join } from './pages/Room.jsx'

// ルームのリンク（?room=番号）で来た人を、そのルームへ
const invited = new URLSearchParams(location.search).get('room')
if (invited) history.replaceState(null, '', `${location.pathname}#/room/${encodeURIComponent(invited)}`)

const TITLES = { play: 'ソロプレイ', daily: 'きょうの 5 問', c: '同じ 5 問で勝負', local: 'ローカルマルチ', room: 'オンラインマルチ', join: 'オンラインマルチ', record: '記録' }
const TOP = document.title

export default function App() {
  const [page, ...rest] = useRoute(), [a] = rest, link = rest.join('/')
  const { name, range, time } = useStore()
  const sent = useMemo(() => page === 'c' ? readSent(link.split('/')) : null, [page, link])
  useEffect(() => { document.title = TITLES[page] ? `${TITLES[page]}｜JGeo` : TOP }, [page])
  if (page === 'play') return <Play key="play" range={range} time={time} />
  if (page === 'daily') return <Play key="daily" range="jp" time={time} date={today()} />
  if (sent) return <Play key={link} {...sent} />
  if (page === 'local') return <Local />
  if (page === 'record') return <Record />
  if (page === 'join') return <Join />
  if (page === 'room' && !a) return <Create />
  // リンクで来た人には、先に名前を聞く
  if (page === 'room') return name ? <Room key={a} id={a.toUpperCase()} /> : <Join code={a.toUpperCase()} />
  return <Home />
}
