import { FULL } from '../../shared/game.js'
import { rangeName } from '../../shared/prefs.js'
import { send, shareLabel } from '../lib/share.js'
import { kmText, placeText, sentPath } from '../lib/text.js'
import { Copy, Icon } from '../ui/bits.jsx'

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

// 1 ラウンドずつの振り返り。guesses は、1 ラウンドにつき 1 つ
export const Rounds = ({ questions, guesses }) => (
  <section className="block">
    <h2>5 か所の答え</h2>
    <p className="quiet">押すと、その場所を Google マップで開きます。</p>
    <ol className="rounds">
      {questions.map((q, i) => (
        <li key={q.id}><a href={`https://www.google.com/maps/search/?api=1&query=${q.lat},${q.lng}`} target="_blank" rel="noopener">
          <span className="num">{i + 1}</span><span className="who">{placeText(q)}</span>
          <span className="quiet">{guesses[i].km == null ? '時間切れ' : <>距離 {kmText(guesses[i].km)}</>}</span><b className="num">+{guesses[i].points.toLocaleString()}</b><Icon name="out" />
        </a></li>
      ))}
    </ol>
  </section>
)

// 同じ 5 問を、点を付けて送る
export function Send({ range, time, questions, points, date }) {
  const url = location.origin + sentPath(range, time, questions, points)
  const text = `JGeo ${date ? 'きょうの 5 問' : rangeName(range)}で ${points.toLocaleString()}点（満点 ${(FULL * questions.length).toLocaleString()}点）\n同じ 5 問で勝負`
  return (
    <div className="pair">
      <button type="button" className="btn" onClick={() => send(text, url)}><Icon name="share" />{shareLabel()}</button>
      <Copy text={`${text}\n${url}`} label="結果をコピー" />
    </div>
  )
}
