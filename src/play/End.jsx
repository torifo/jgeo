import { FULL } from '../../shared/game.js'
import { rangeName } from '../../shared/prefs.js'
import { send, shareLabel } from '../lib/share.js'
import { kmText, placeText, sentPath } from '../lib/text.js'
import { Copy, Icon } from '../ui/bits.jsx'
import Recap from './Recap.jsx'

// 順位。rows は ranked() で並べた [{id, name, color, me, points, place}]
export const Rank = ({ rows }) => (
  <ol className="rank">
    {rows.map((r) => (
      <li key={r.id} data-first={r.place === 1 || undefined}>
        <b className="num">{r.place}</b><i className="dot" style={{ '--c': r.color }} />
        <span className="who">{r.name}</span>{r.me && <small>（あなた）</small>}<b className="num total">{r.points.toLocaleString()}</b>
      </li>
    ))}
  </ol>
)

// 1 ラウンドずつの振り返り。guesses は 1 ラウンドにつき 1 つ（何人かで遊んだときは、いちばん近かった人）、rivals は同じ 5 問を送ってきた人の答え
export const Rounds = ({ questions, guesses, rivals, party }) => (
  <section className="block">
    <h2>5 か所の答え</h2>
    {!party && <><p className="quiet">数字が正解の場所、青い丸があなたのピンです。</p><Recap {...{ questions, guesses }} /></>}
    <p className="quiet">下の場所を押すと、Google マップで開きます。</p>
    <ol className="rounds">
      {questions.map((q, i) => (
        <li key={q.id}><a href={`https://www.google.com/maps/search/?api=1&query=${q.lat},${q.lng}`} target="_blank" rel="noopener">
          <span className="num">{i + 1}</span><span className="who">{placeText(q)}</span><Icon name="out" />
          {[guesses[i], ...(rivals ? [rivals[i]] : [])].map((g, j) => <span key={j} className="one">{rivals && <span>{j ? '相手' : 'あなた'}</span>}<span>{g.km == null ? '時間切れ' : <>距離 {kmText(g.km)}</>}</span><b className="num">+{g.points.toLocaleString()}</b></span>)}
        </a></li>
      ))}
    </ol>
  </section>
)

// 同じ 5 問を、点を付けて送る
export function Send({ range, time, questions, guesses, points, date }) {
  const url = location.origin + sentPath(range, time, questions, points, guesses)
  const far = guesses.map((g) => g.km == null ? '時間切れ' : `${Math.max(1, Math.round(g.km)).toLocaleString()}km`).join('・')
  const text = `JGeo ${date ? 'きょうの 5 問' : rangeName(range)}で ${points.toLocaleString()}点（満点 ${(FULL * questions.length).toLocaleString()}点）\n${far}\n同じ 5 問で勝負`
  return (
    <div className="pair">
      <button type="button" className="btn" onClick={() => send(text, url)}><Icon name="share" />{shareLabel()}</button>
      <Copy text={`${text}\n${url}`} label="結果をコピー" />
    </div>
  )
}
