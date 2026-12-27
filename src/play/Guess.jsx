import { useEffect, useRef } from 'react'
import { calm } from '../lib/smooth.js'
import { L, baseMaps, createMap, follow, goal, pin } from './maps.js'

// 問題の間は、日本のまわりから外へ行けない。答え合わせの間は外す。端のピンまで入れるためと、すべる途中で引き戻されないため
const NEAR = L.latLngBounds([18, 116], [50, 158]), FREE = L.latLngBounds([-85, -400], [85, 600])

// 答える地図。marks は [{lat, lng, color, name}]、answer は正解。turn が変わったら、範囲の全体に戻す
export default function Guess({ area, marks, answer, turn, onPin }) {
  const box = useRef(null), map = useRef(null), layer = useRef(null), press = useRef(onPin), fit = useRef(null), open = useRef(null)
  useEffect(() => { press.current = onPin })

  useEffect(() => {
    const m = map.current = createMap(box.current, { minZoom: 3, maxBounds: NEAR })
    layer.current = L.layerGroup().addTo(m)
    m.setView([36.5, 137.5], 5)
    baseMaps(m)
    const put = ({ lat, lng }) => press.current?.({ lat, lng })
    m.on('click', (e) => put(e.latlng))
    // キーボードだけの人は、矢印で動かして Enter でまん中に置く
    m.on('keydown', ({ originalEvent: e }) => { if (e.key === 'Enter' && e.target === box.current) put(m.getCenter()) })
    // 端末を横にしたときなども、答え合わせのピンが入るように合わせ直す
    return follow(m, box.current, () => fit.current?.())
  }, [])

  const view = JSON.stringify(area), asking = !answer
  useEffect(() => {
    if (!asking) return
    map.current.options.maxBounds = NEAR
    map.current.fitBounds(JSON.parse(view), { animate: false })
  }, [view, asking, turn])

  const shown = JSON.stringify([marks, answer])
  useEffect(() => {
    const [pins, right] = JSON.parse(shown), at = right && `${right.lat},${right.lng}`
    // 答え合わせに入ったときだけ動かす。ルームで人が抜けて並びが変わったときなどは、描き直すだけ
    const move = at && at !== open.current && !calm()
    open.current = at
    layer.current.clearLayers()
    const lines = right ? pins.map((p) => L.polyline([p, move ? p : right], { color: p.color, weight: 3, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(layer.current)) : []
    if (right) L.marker(right, { icon: goal(move), keyboard: false, zIndexOffset: 1000, alt: '正解' }).addTo(layer.current)
    for (const p of pins) {
      const m = L.marker(p, { icon: pin(p.color), keyboard: false, alt: p.name ?? 'あなたのピン' }).addTo(layer.current)
      // 名前はほかの人が決めたものなので、HTML として読ませない
      if (p.name && pins.length <= 12) m.bindTooltip(Object.assign(document.createElement('span'), { textContent: p.name }), { permanent: true, direction: 'bottom', className: 'name-tag' })
    }
    if (!right) { fit.current = null; return }
    // 答え合わせで下の欄が伸びたあとの大きさに合わせてから、ピンの高さと四すみのボタンの分をよけて入れる
    const m = map.current.invalidateSize({ animate: false }), all = L.latLngBounds([right, ...pins]), room = { paddingTopLeft: [76, 58], paddingBottomRight: [76, 32], maxZoom: pins.length ? 12 : 8 }
    m.options.maxBounds = FREE
    fit.current = () => m.fitBounds(all, { ...room, animate: false })
    if (!move) return void fit.current()
    // 地図がすべり、止まったら、点線がピンから正解へ伸びる
    m.flyToBounds(all, { ...room, duration: .8 })
    let id
    const wait = setTimeout(() => {
      const from = performance.now(), step = (now) => {
        const t = Math.min(1, Math.max(0, now - from) / 350)
        lines.forEach((l, i) => l.setLatLngs([pins[i], [pins[i].lat + (right.lat - pins[i].lat) * t, pins[i].lng + (right.lng - pins[i].lng) * t]]))
        if (t < 1) id = requestAnimationFrame(step)
      }
      id = requestAnimationFrame(step)
    }, 850)
    return () => { clearTimeout(wait); cancelAnimationFrame(id) }
  }, [shown])

  return <div ref={box} className="map" role="application" aria-label={onPin ? '日本地図。押した所にピンを置きます。キーボードでは、矢印で動かして Enter を押すと、まん中に置きます' : '日本地図'} />
}
