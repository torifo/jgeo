import { useEffect, useRef, useState } from 'react'
import { ComponentSize, Viewer, isSupported } from 'mapillary-js'
import 'mapillary-js/dist/mapillary.css'

// 街角の 360 度写真。写真が消えていることがあるので、出せなければ onBroken で別の場所に替える。
// 全員が同じ問題のルームなどでは替えられないので、そのことを伝える。
// 続けて出せないときは、写真でなく Mapillary か通信が止まっているので、替え続けない
let misses = 0
// turn は、1 台を順番に使うときの、いまの人。next は、次に出す写真。onReady は、写真が出たとき（出せずにあきらめたら true を渡す）
export default function Street({ id, turn, next, onReady, onBroken }) {
  const box = useRef(null), viewer = useRef(null), tell = useRef({})
  // done は出し終えた回、at はいまの写真（道を進むと id から変わる）、life は部品を作り直した数
  const [done, setDone] = useState({}), [at, setAt] = useState(id), [life, setLife] = useState(0), [slow, setSlow] = useState()
  const now = `${id} ${turn} ${life}`, ready = done.now === now
  useEffect(() => { tell.current = { onReady, onBroken } })

  // 部品は 1 つだけ作り、問題が変わったら写真を移る
  useEffect(() => {
    const el = box.current
    const v = viewer.current = new Viewer({ accessToken: import.meta.env.VITE_MAPILLARY_CLIENT_TOKEN, container: el, component: { cover: false, keyboard: { keyPlay: false }, bearing: { size: ComponentSize.Large }, zoom: { size: ComponentSize.Large } } })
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
      // 写真が替わった知らせ（image）は少し遅れて届く。待つと、「スタート地点へ」が一瞬出る
      setAt(id)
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

  // いまの写真が出たら、次の写真を読んでおく。答え合わせのあと、待たずに替わる（読めなくても、出番でもう一度読む）
  useEffect(() => {
    if (!ready || !next) return
    const id = setTimeout(() => viewer.current._navigator?.graphService.cacheImage$(next).subscribe({ error() {} }), 1000)
    return () => clearTimeout(id)
  }, [ready, next])
  // 電波が悪いと、いつまでも出ないことがある。10 秒待っても出ないときと、読み込めなかったときは、読み直すボタンを出す
  useEffect(() => { const id = setTimeout(() => setSlow(now), 10_000); return () => clearTimeout(id) }, [now])

  // Mapillary の部品は渡した枠の position を書き換えるので、置き場所を決める枠を外に分ける
  return (
    <div className="photo">
      <div ref={box} style={{ height: '100%' }} />
      {ready && !done.lost && at !== id && <button type="button" className="round first" onClick={() => viewer.current.moveTo(id).catch(() => { /* 出せなければ、いまの写真のまま */ })}>スタート<br />地点へ</button>}
      <div className="veil" role="status" data-off={ready && !done.lost || undefined}>
        <p>{ready && done.lost ? '写真を読み込めませんでした。' : '写真を読み込んでいます'}</p>
        {(ready ? done.lost : slow === now) && <button type="button" className="btn" onClick={() => setLife((n) => n + 1)}>もう一度読み込む</button>}
        {ready && done.lost && <p>それでも出ないときは、地図のどこかを選んで、次へ進めます。</p>}
      </div>
    </div>
  )
}
