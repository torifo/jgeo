import { useEffect, useRef } from 'react'
import { L, JAPAN, baseMaps, follow, goal, pin } from './maps.js'

// 答える地図。marks は [{lat, lng, color, name}]、answer は正解。turn が変わったら、範囲の全体に戻す
export default function Guess({ area = JAPAN, marks, answer, turn, onPin }) {
  const box = useRef(null), map = useRef(null), layer = useRef(null), press = useRef(onPin), fit = useRef(null)
  useEffect(() => { press.current = onPin })

  useEffect(() => {
    const m = map.current = L.map(box.current, { zoomSnap: .25, minZoom: 3, maxZoom: 18, maxBounds: [[18, 116], [50, 158]] })
    m.attributionControl.setPrefix('')
    m.zoomControl.remove()
    L.control.zoom({ zoomInTitle: '拡大', zoomOutTitle: '縮小' }).addTo(m)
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
  useEffect(() => { if (asking) map.current.fitBounds(JSON.parse(view), { animate: false }) }, [view, asking, turn])

  const shown = JSON.stringify([marks, answer])
  useEffect(() => {
    const [pins, right] = JSON.parse(shown)
    layer.current.clearLayers()
    if (right) {
      for (const p of pins) L.polyline([p, right], { color: p.color, weight: 3, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(layer.current)
      L.marker(right, { icon: goal(), keyboard: false, zIndexOffset: 1000, alt: '正解' }).addTo(layer.current)
    }
    for (const p of pins) {
      const m = L.marker(p, { icon: pin(p.color), keyboard: false, alt: p.name ?? 'あなたのピン' }).addTo(layer.current)
      // 名前はほかの人が決めたものなので、HTML として読ませない
      if (p.name && pins.length <= 12) m.bindTooltip(Object.assign(document.createElement('span'), { textContent: p.name }), { permanent: true, direction: 'bottom', className: 'name-tag' })
    }
    // 答え合わせで下の欄が伸びたあとの大きさに合わせてから、ピンの高さと四すみのボタンの分をよけて入れる
    fit.current = right && (() => map.current.invalidateSize({ animate: false }).fitBounds(L.latLngBounds([right, ...pins]), { paddingTopLeft: [76, 58], paddingBottomRight: [76, 32], maxZoom: pins.length ? 12 : 8 }))
    fit.current?.()
  }, [shown])

  return <div ref={box} className="map" role="application" aria-label={onPin ? '日本地図。押した所にピンを置きます。キーボードでは、矢印で動かして Enter を押すと、まん中に置きます' : '日本地図'} />
}
