import { useEffect, useRef, useState } from 'react'
import { ComponentSize, Viewer } from 'mapillary-js'
import 'mapillary-js/dist/mapillary.css'

// 街角の 360 度写真。写真が消えていることがあるので、出せなければ onBroken で別の場所に替える。
// 全員が同じ問題のルームなどでは替えられないので、そのことを伝える。
// 続けて出せないときは、写真でなく Mapillary か通信が止まっているので、替え続けない
let misses = 0
export default function Street({ id, onReady, onBroken }) {
  const box = useRef(null), viewer = useRef(null), tell = useRef({})
  const [state, setState] = useState({})
  useEffect(() => { tell.current = { onReady, onBroken } })

  // 部品は 1 つだけ作り、問題が変わったら写真を移る
  useEffect(() => {
    const v = viewer.current = new Viewer({ accessToken: import.meta.env.VITE_MAPILLARY_CLIENT_TOKEN, container: box.current, component: { cover: false, bearing: { size: ComponentSize.Large }, zoom: { size: ComponentSize.Large } } })
    const seen = new ResizeObserver(() => v.resize())
    seen.observe(box.current)
    return () => { seen.disconnect(); v.remove() }
  }, [])

  useEffect(() => {
    let live = true
    viewer.current.moveTo(id).then(() => {
      if (!live) return
      misses = 0
      setState({ id })
      tell.current.onReady?.()
    }, (e) => {
      if (!live || e?.name === 'CancelMapillaryError') return
      if (tell.current.onBroken && ++misses < 5) tell.current.onBroken()
      else setState({ id, lost: true })
    })
    return () => { live = false }
  }, [id])

  // Mapillary の部品は渡した枠の position を書き換えるので、置き場所を決める枠を外に分ける
  return (
    <div className="photo">
      <div ref={box} style={{ height: '100%' }} />
      {state.id !== id && <p className="veil" role="status">写真を読み込んでいます</p>}
      {state.id === id && state.lost && <p className="veil" role="alert">写真を読み込めませんでした。<br />地図のどこかを選んで、次へ進んでください。</p>}
    </div>
  )
}
