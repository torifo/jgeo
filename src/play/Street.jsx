import { useEffect, useRef, useState } from 'react'
import { ComponentSize, Viewer, isSupported } from 'mapillary-js'
import 'mapillary-js/dist/mapillary.css'

// 街角の 360 度写真。写真が消えていることがあるので、出せなければ onBroken で別の場所に替える。
// 全員が同じ問題のルームなどでは替えられないので、そのことを伝える。
// 続けて出せないときは、写真でなく Mapillary か通信が止まっているので、替え続けない
let misses = 0
// turn は、1 台を順番に使うときの、いまの人。onReady は、写真が出たとき（出せずにあきらめたら true を渡す）
export default function Street({ id, turn, onReady, onBroken }) {
  const box = useRef(null), viewer = useRef(null), tell = useRef({})
  // done は出し終えた回、at はいまの写真（道を進むと id から変わる）、life は部品を作り直した数
  const [done, setDone] = useState({}), [at, setAt] = useState(id), [life, setLife] = useState(0)
  const now = `${id} ${turn} ${life}`
  useEffect(() => { tell.current = { onReady, onBroken } })

  // 部品は 1 つだけ作り、問題が変わったら写真を移る
  useEffect(() => {
    const el = box.current
    const v = viewer.current = new Viewer({ accessToken: import.meta.env.VITE_MAPILLARY_CLIENT_TOKEN, container: el, component: { cover: false, bearing: { size: ComponentSize.Large }, zoom: { size: ComponentSize.Large } } })
    v.on('image', (e) => setAt(e.image.id))
    const seen = new ResizeObserver(() => v.resize())
    seen.observe(el)
    // 裏に回っている間などに描く仕組み（WebGL）を取り上げられると、返ってきても写真だけ真っ黒なままになる。部品ごと作り直す
    const again = () => setLife((n) => n + 1)
    el.addEventListener('webglcontextrestored', again, true)
    return () => {
      seen.disconnect(); el.removeEventListener('webglcontextrestored', again, true)
      // remove() は読んだ写真を手放さず、遊び直すたびにたまる（MapillaryJS 4.1.2）。読みかけの分が終わるのを待って、空にする
      const kept = v._navigator?.graphService
      v.remove()
      setTimeout(() => kept?.reset$([]).subscribe(), 10_000)
    }
  }, [life])

  useEffect(() => {
    let live = true
    const v = viewer.current
    v.moveTo(id).then(() => {
      if (!live) return
      misses = 0
      // 前の問題や前の人の向きと拡大を、引き継がない
      v.setCenter([.5, .5]); v.setZoom(0)
      setDone({ now, lost: !isSupported() })
      tell.current.onReady?.(!isSupported())
    }, (e) => {
      if (!live || e?.name === 'CancelMapillaryError') return
      if (tell.current.onBroken && ++misses < 5) return tell.current.onBroken()
      setDone({ now, lost: true })
      tell.current.onReady?.(true)
    })
    return () => { live = false }
  }, [id, now])

  // Mapillary の部品は渡した枠の position を書き換えるので、置き場所を決める枠を外に分ける
  return (
    <div className="photo">
      <div ref={box} style={{ height: '100%' }} />
      {done.now === now && !done.lost && at !== id && <button type="button" className="round first" onClick={() => viewer.current.moveTo(id).catch(() => { /* 出せなければ、いまの写真のまま */ })}>スタート<br />地点へ</button>}
      {done.now !== now && <p className="veil" role="status">写真を読み込んでいます</p>}
      {done.now === now && done.lost && <p className="veil" role="alert">写真を読み込めませんでした。<br />地図のどこかを選んで、次へ進んでください。</p>}
    </div>
  )
}
