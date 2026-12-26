import { useEffect, useState } from 'react'
import { today } from '../../shared/game.js'
import { PREFS } from '../../shared/prefs.js'
import { preload } from '../lib/packs.js'
import { go } from '../lib/route.js'
import { useStore } from '../lib/store.js'
import Ad from '../ui/Ad.jsx'
import { Foot, Icon, Top } from '../ui/bits.jsx'
import { JapanMap, Settings } from '../ui/fields.jsx'

// 360 度の写真を 2 枚つなげて、つなぎ目なしで回す
const Strip = () => <picture><source media="(max-width: 899px)" srcSet="/top-s.webp" /><img src="/top.webp" width="4096" height="737" alt="" /></picture>

// モード選択
export default function Home() {
  const { days, prefs } = useStore(), points = days[today()], got = Object.keys(prefs).length
  const [still, setStill] = useState(false)
  useEffect(preload, [])
  return (
    <>
      <Top />
      <main id="main" tabIndex={-1}>
        <section className="gate">
          <div className="turn" data-still={still || undefined}>
            <div className="strip"><Strip /><Strip /></div>
            <h1 className="sign">ここは、日本の<br />どこでしょう</h1>
            <a className="credit" href="https://www.mapillary.com/app/?pKey=1098679149546314" target="_blank" rel="noopener"><span>写真 yasunari／Mapillary CC BY-SA 4.0</span></a>
            <button type="button" className="round" aria-label={still ? '写真を回す' : '写真を止める'} onClick={() => setStill(!still)}><Icon name={still ? 'play' : 'pause'} /></button>
          </div>
          <div className="menu">
            <p>街角の写真を見回して、地図で当てます。<br />登録なし、無料で遊べます。</p>
            <button type="button" className="btn blue big" onClick={() => go('play')}>ソロプレイ</button>
            <button type="button" className="btn purple" onClick={() => go('local')}>ローカルマルチ</button>
            <div className="pair"><button type="button" className="btn orange" onClick={() => go('room')}>ルーム作成</button><button type="button" className="btn orange" onClick={() => go('join')}>ルーム参加</button></div>
            <button type="button" className="btn daily" onClick={() => go('daily')}>きょうの 5 問<small>{points == null ? '全国から、毎日替わります' : <><span className="num yellow">{points.toLocaleString()}</span> 点</>}</small><Icon name="next" /></button>
            <hr />
            <Settings />
          </div>
        </section>
        <div className="page">
          <div className="with-rail">
            <div>
              <section className="block">
                <h2>当てた県 <span className="num yellow">{got}</span> / <span className="num">{PREFS.length}</span></h2>
                <p className="quiet">30km 以内に当てると、その県に色が付きます。</p>
                <a className="card" href="/#/record" aria-label="記録を見る"><JapanMap got={prefs} /></a>
              </section>
              <Ad />
            </div>
            <div className="rail"><Ad shape="tall" /></div>
          </div>
        </div>
      </main>
      <Foot />
    </>
  )
}
