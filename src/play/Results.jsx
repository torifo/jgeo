import { kmText, placeText } from '../lib/text.js'

// 答え合わせで、写真の上に出す正解。次に看板の電話番号から当てられるように、市外局番も添える
export const Sign = ({ q }) => <p className="sign">正解: {placeText(q)}{q.tel && <small>市外局番 <span className="num">{q.tel}</span></small>}</p>

// ラウンドごとの、みんなの距離と点。rows は [{id, name, color, me, km, points}]
export const Results = ({ rows }) => (
  <ol className="results">
    {rows.map((r) => (
      <li key={r.id} data-me={r.me || undefined}><i className="dot" style={{ '--c': r.color }} /><span className="who">{r.name}</span>{r.me && <small>（あなた）</small>}
        {r.km == null ? <span className="late">時間切れ（0点）</span> : <span className="num">{kmText(r.km)} / <b>+{r.points.toLocaleString()}</b></span>}</li>
    ))}
  </ol>
)
