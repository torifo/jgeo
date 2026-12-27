import { useState } from 'react'
import { distanceKm, score } from '../../shared/game.js'
import japan from '../lib/japan.json'
import { COLORS, kmText, placeText } from '../lib/text.js'
import { DROP, Icon } from './bits.jsx'

// 見本の問題。写真は入口と同じ鳥取県江府町、ピンは広島県三次市。距離と点は、遊ぶときと同じ式で出す
const RIGHT = { lat: 35.26675, lng: 133.47692, pref: '31', place: '江府町' }, KM = distanceKm({ lat: 34.806, lng: 132.852 }, RIGHT)
// 左上の別枠に描いてある南の島は、外す
const LAND = japan.prefs.flatMap(([, d]) => d.split(/(?=M)/)).filter((d) => { const [x, y] = d.match(/[\d.]+/g); return x > 350 || y > 298 }).join('')
const Pin = ({ color, children, ...rest }) => <g {...rest}><g transform="scale(.75) translate(-17 -43)"><path d={DROP} fill={color} stroke="#fff" strokeWidth="2.200" />{children}</g></g>

// 遊び方の見本。遊ぶ画面と同じ並びの小さな絵が、見回す → ピンを置く → 答え合わせ を 9 秒でくり返す（動きは styles.css の「遊び方の見本」）
export default function Demo() {
  const [still, setStill] = useState(false)
  return (
    <div className="demo" data-still={still || undefined}>
      <div className="demo-box">
        <svg viewBox="0 0 300 372" role="img" aria-label="遊び方の見本。写真を見回して、地図にピンを置いて回答すると、正解と、そこまでの距離と点が出る">
          <clipPath id="demo-photo"><path d="M0 0h300v196H0z" /></clipPath>
          <clipPath id="demo-map"><path d="M0 196h300v122H0z" /></clipPath>
          <g clipPath="url(#demo-photo)"><image className="d-photo" href="/top-s.webp" x="-290" width="1089" height="196" /></g>
          <g className="d-sign"><rect x="10" y="10" width="190" height="34" rx="8" fill="#0a56a8" /><rect x="13" y="13" width="184" height="28" rx="6" fill="none" stroke="#fff" strokeWidth="1.800" /><text x="105" y="32.500">正解: {placeText(RIGHT)}</text></g>
          <g clipPath="url(#demo-map)">
            <path d="M0 196h300v122H0z" fill="#aad3df" />
            <path className="d-land" d={LAND} />
            <g className="d-line"><path d="M117.500 292.400L182.500 236" /></g>
            <Pin className="d-goal" color="#d81b72"><path d="M10.500 17l4.500 4.500 8.500-9.500" fill="none" stroke="#fff" strokeWidth="3.400" strokeLinecap="round" strokeLinejoin="round" /></Pin>
            <Pin className="d-pin" color={COLORS[0]}><circle cx="17" cy="16.500" r="5" fill="#fff" /></Pin>
          </g>
          <path d="M0 318h300v54H0z" fill="#252c34" />
          <g className="d-ask"><rect x="10" y="327" width="280" height="36" rx="8" /><text x="150" y="350.500">回答する</text></g>
          <g className="d-got"><text x="150" y="350.500">距離: <tspan className="far">{kmText(KM)}</tspan>　スコア: <tspan className="gain">+{score(KM, 'jp').toLocaleString()}</tspan></text></g>
          <circle className="d-finger" r="13" />
        </svg>
        <small>写真 yasunari／Mapillary CC BY-SA 4.0</small>
        <button type="button" className="round" aria-label={still ? '見本を動かす' : '見本を止める'} onClick={() => setStill(!still)}><Icon name={still ? 'play' : 'pause'} /></button>
      </div>
      <ol className="steps"><li>写真を動かして、手がかりを探す</li><li>地図にピンを置いて、回答する</li><li>正解に近いほど、点が高い</li></ol>
    </div>
  )
}

// はじめての人に、1 問目の前に 1 回だけ見せる。うしろでは、1 問目の写真を読んでいる
export const Intro = ({ time, onStart }) => (
  <dialog className="intro" aria-labelledby="intro" ref={(el) => { if (el && !el.open) { el.showModal(); el.lastElementChild.focus({ preventScroll: true }) } }} onCancel={(e) => { e.preventDefault(); onStart() }}>
    <h2 id="intro">遊び方</h2>
    <Demo />
    {time > 0 && <p>制限時間は 1 問 <b>{time}秒</b>です。</p>}
    <button type="button" className="btn green big" onClick={onStart}>ゲーム開始</button>
  </dialog>
)
