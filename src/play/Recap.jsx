import { useEffect, useRef } from 'react'
import { COLORS } from '../lib/text.js'
import { L, baseMaps, createMap, follow, nth, spot } from './maps.js'

// 5 問の正解（数字）とピン（青い丸）を、1 枚の地図で見返す。時間切れの問題は、正解だけ
export default function Recap({ questions, guesses }) {
  const box = useRef(null), shown = JSON.stringify([questions, guesses])
  useEffect(() => {
    const [questions, guesses] = JSON.parse(shown)
    // 頁を送る指やホイールを横取りしない。スマホでは 2 本の指で拡大できる
    const m = createMap(box.current, { scrollWheelZoom: false, dragging: !L.Browser.mobile })
    const fit = () => m.fitBounds(L.latLngBounds([...questions, ...guesses.filter((g) => g.km != null)]), { padding: [46, 30], maxZoom: 12, animate: false })
    fit(); baseMaps(m)
    questions.forEach((q, i) => {
      const g = guesses[i]
      if (g.km != null) {
        L.polyline([g, q], { color: COLORS[0], weight: 3, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(m)
        L.marker(g, { icon: spot(), interactive: false, keyboard: false, alt: `${i + 1} 問目のピン` }).addTo(m)
      }
      L.marker(q, { icon: nth(i + 1), interactive: false, keyboard: false, zIndexOffset: 1000, alt: `${i + 1} 問目の正解` }).addTo(m)
    })
    return follow(m, box.current, fit)
  }, [shown])
  return <div className="recap"><div ref={box} className="map" role="img" aria-label="5 問の正解とピンの地図" /></div>
}
