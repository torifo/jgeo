import { kmText } from '../lib/text.js'

// ラウンドごとの、みんなの距離と点。rows は [{id, name, color, me, km, points}]
export const Results = ({ rows }) => (
  <ol className="results">
    {rows.map((r) => (
      <li key={r.id} data-me={r.me || undefined}><i className="dot" style={{ '--c': r.color }} /><span className="who">{r.name}</span>{r.me && <small>（あなた）</small>}
        {r.km == null ? <span className="late">時間切れ（0点）</span> : <span className="num">{kmText(r.km)} / <b>+{r.points.toLocaleString()}</b></span>}</li>
    ))}
  </ol>
)
