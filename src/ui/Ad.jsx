import { useEffect, useRef } from 'react'

// AdSense の番号があれば広告を、無ければ自分の作品の紹介を、同じ大きさの枠に出す。
// 遊んでいる画面には置かない。押す所から 150px 以上離す（AdSense のゲームの決まり）
const CLIENT = import.meta.env.VITE_AD_CLIENT
const SLOTS = { box: import.meta.env.VITE_AD_BOX, flat: import.meta.env.VITE_AD_FLAT, tall: import.meta.env.VITE_AD_TALL }

const WORKS = [
  ['シクティ', '市区町村のピースを置いて、日本地図を組み立てるジグソーパズル。', 'https://shikuty.opus.riumu.net/', 'https://shikuty.opus.riumu.net/og.png'],
  ['方言ポーチ', 'ふだんの文を日本各地の方言に変えたり、言葉の意味を調べたりできます。', 'https://dialect-pouch.riumu.net/', 'https://dialect-pouch.riumu.net/og.jpg'],
  ['花火と心模様', '画面を押すと、夜空に花火が上がります。', 'https://hanabi-canvas.riumu.net/', 'https://hanabi-canvas.riumu.net/og.jpg'],
]
let turn = Math.floor(Math.random() * WORKS.length)

export default function Ad({ shape = 'box' }) {
  const slot = SLOTS[shape]
  const work = useRef(null)
  work.current ??= WORKS[turn++ % WORKS.length]
  useEffect(() => {
    if (!CLIENT || !slot) return
    if (!document.querySelector('script[data-ads]')) {
      const s = document.createElement('script')
      s.async = true; s.crossOrigin = 'anonymous'; s.dataset.ads = ''
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`
      document.head.append(s)
    }
    try { (window.adsbygoogle ??= []).push({}) } catch { /* 広告が出せなくても遊びは続ける */ }
  }, [slot])
  if (CLIENT && slot) {
    return <aside className={`ad ${shape}`}><small>広告</small><ins className="adsbygoogle slot" data-ad-client={CLIENT} data-ad-slot={slot} data-full-width-responsive="false" /></aside>
  }
  const [name, text, href, image] = work.current
  return <aside className={`ad ${shape}`}><small>JGeo を作った人の、ほかの作品</small><a href={href} target="_blank" rel="noopener"><img src={image} alt="" width="1200" height="630" loading="lazy" /><span><b>{name}</b>{text}</span></a></aside>
}
