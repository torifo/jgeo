import L from 'leaflet'
import { change, read } from '../lib/store.js'
import { DROP } from '../ui/bits.jsx'

const GSI = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院</a>'
const BASES = {
  OpenStreetMap: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'],
  '国土地理院（標準）': ['https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png', GSI],
  '国土地理院（淡色）': ['https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', GSI],
}

// 答える地図の下地。右上で切り替え、次に遊ぶときも同じものから始める
export function baseMaps(map) {
  const layers = Object.fromEntries(Object.entries(BASES).map(([name, [url, attribution]]) => [name, L.tileLayer(url, { attribution, maxZoom: 18 })]))
  ;(layers[read().base] ?? layers.OpenStreetMap).addTo(map)
  L.control.layers(layers).addTo(map)
  map.on('baselayerchange', (e) => change(() => ({ base: e.name })))
}

const icon = (html) => L.divIcon({ className: '', html, iconSize: [34, 44], iconAnchor: [17, 43] })
const badge = (html, size) => L.divIcon({ className: '', html, iconSize: [size, size] })

// 遊ぶ人のピンはその人の色、正解は赤紫に白い丸印
export const pin = (color) => icon(`<svg class="pin" width="34" height="44" viewBox="0 0 34 44"><path d="${DROP}" fill="${color}" stroke="#fff" stroke-width="2.200"/><circle cx="17" cy="16.500" r="5" fill="#fff"/></svg>`)
// late は、地図がすべり終わるころに落とす
export const goal = (late) => icon(`<svg class="pin${late ? ' late' : ''}" width="34" height="44" viewBox="0 0 34 44"><path d="${DROP}" fill="#d81b72" stroke="#fff" stroke-width="2.200"/><path d="M10.500 17l4.500 4.500 8.500-9.500" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/></svg>`)

// 5 問をまとめた地図の印。正解は数字、ピンは青い丸
export const nth = (n) => badge(`<b class="nth num">${n}</b>`, 26)
export const spot = () => badge('<i class="spot"></i>', 16)

// 枠の大きさが変わったら、まん中を保ったまま描き直す
export function follow(map, el, then) {
  const seen = new ResizeObserver(() => { const was = map.getSize(); if (!map.invalidateSize({ animate: false }).getSize().equals(was)) then() })
  seen.observe(el)
  // 拡大の動きの途中で片付けると、あとから終わりの処理が走ってエラーになる（Leaflet 1.9）。動いていないことにしておく
  return () => { seen.disconnect(); map._animatingZoom = false; map.remove() }
}

// 地図を作るときの共通の決まり。大きさの変わり目は follow が見るので、Leaflet には見させない（先に合わせられると、follow が気づけない）
export function createMap(el, options) {
  const m = L.map(el, { zoomSnap: .25, maxZoom: 18, zoomControl: false, trackResize: false, ...options })
  m.attributionControl.setPrefix('')
  L.control.zoom({ zoomInTitle: '拡大', zoomOutTitle: '縮小' }).addTo(m)
  return m
}
export { L }
