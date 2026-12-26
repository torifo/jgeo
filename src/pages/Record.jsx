import { today } from '../../shared/game.js'
import { PREFS, rangeName } from '../../shared/prefs.js'
import { go } from '../lib/route.js'
import { runOf, useStore } from '../lib/store.js'
import Ad from '../ui/Ad.jsx'
import { Shell } from '../ui/bits.jsx'
import { JapanMap } from '../ui/fields.jsx'

const Row = ({ name, value }) => <li><span className="who">{name}</span><b className="num">{value}</b></li>

export default function Record() {
  const { prefs, best, plays, days } = useStore(), got = Object.keys(prefs).length
  return (
    <Shell>
      <div className="with-rail">
        <div>
          <h1>記録</h1>
          <p className="quiet">この端末のブラウザーの中だけに残ります。</p>
          <section className="block">
            <h2>当てた県 <span className="num yellow">{got}</span> / <span className="num">{PREFS.length}</span></h2>
            <p className="quiet">1 人かオンラインで、30km 以内に当てると色が付きます。範囲に都道府県を選んだときは数えません。</p>
            <div className="card"><JapanMap got={prefs} /></div>
          </section>
          <section className="block">
            <h2>ソロプレイ</h2>
            <ul className="list">
              {Object.entries({ jp: 0, ...best }).map(([range, points]) => <Row key={range} name={`${rangeName(range)}の最高点`} value={points ? points.toLocaleString() : 'まだ'} />)}
              <Row name="遊んだ回数" value={`${plays}回`} />
              <Row name="きょうの 5 問を続けている日数" value={`${runOf(days, today())}日`} />
            </ul>
          </section>
          <button type="button" className="btn blue" onClick={() => go('')}>モード選択に戻る</button>
          <Ad />
        </div>
        <div className="rail"><Ad shape="tall" /></div>
      </div>
    </Shell>
  )
}
