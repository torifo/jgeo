import { useEffect, useId, useRef, useState } from 'react'
import { calm } from '../lib/smooth.js'

const PATHS = {
  close: 'M5 5l10 10M15 5L5 15', pause: 'M7 4.500v11M13 4.500v11', play: 'M6 4l10 6-10 6z',
  wide: 'M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6', half: 'M3 8h5V3M17 12h-5v5M8 8L3 3M12 12l5 5',
  share: 'M10 12V3M6.500 6L10 2.800 13.500 6M4 10v6.500h12V10', copy: 'M7 7h9v9H7zM4 13V4h9', next: 'M8 4.500l5.500 5.500L8 15.500', out: 'M8 5H4.500v10.500H15V12M11 4h5v5M16 4l-7 7',
}
export const Icon = ({ name }) => <svg className="icon" viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[name]} /></svg>

// 地図のピンの形
export const DROP = 'M17 43C8 31 2.500 24.500 2.500 16.500a14.500 14.500 0 0129 0c0 8-5.500 14.500-14.500 26.500z'

// 案内標識の青に、地図のピン
export const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0a56a8" /><rect x="2.500" y="2.500" width="27" height="27" rx="5" fill="none" stroke="#fff" strokeWidth="1.800" /><path d="M16 25.800c-4.700-5.700-7.200-9.200-7.200-12.400a7.200 7.200 0 0114.400 0c0 3.200-2.500 6.700-7.200 12.400z" fill="#fff" /><circle cx="16" cy="13.300" r="2.800" fill="#0a56a8" /></svg>
)

// 1 つ選ぶ。選んだ印がすべって動く
export function Pick({ legend, options, value, onChange }) {
  const name = useId(), at = options.findIndex(([v]) => v === value)
  return (
    <fieldset className="pick">
      <legend>{legend}</legend>
      <div style={{ '--n': options.length, '--i': at }}>
        <span className="mark" aria-hidden="true" />
        {options.map(([v, label]) => <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} />{label}</label>)}
      </div>
    </fieldset>
  )
}

// 数を下から数え上げる。動きを減らす設定なら、すぐに出す
export function Count({ to }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let id
    const from = performance.now(), time = calm() ? 0 : 900
    const step = (now) => {
      const t = time ? Math.min(1, (now - from) / time) : 1
      setN(Math.round(to * (1 - (1 - t) ** 3)))
      if (t < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [to])
  return <><span className="num count" data-to={to.toLocaleString()} aria-hidden="true">{n.toLocaleString()}</span><span className="hide">{to.toLocaleString()}</span></>
}

// 押すと言葉が入れ替わる、コピーのボタン
export function Copy({ text, label }) {
  const [done, setDone] = useState(false)
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try { await navigator.clipboard.writeText(text) } catch { prompt('ここからコピーしてください', text); return }
    setDone(true); clearTimeout(timer.current); timer.current = setTimeout(() => setDone(false), 1800)
  }
  return (
    <button type="button" className="btn" onClick={copy} data-done={done || undefined}>
      <Icon name="copy" /><span className="swap"><span>{label}</span><span aria-hidden="true">コピーしました</span></span><span className="hide" role="status">{done && 'コピーしました'}</span>
    </button>
  )
}

export const Top = () => (
  <header className="top">
    <a className="btn skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus() }}>本文へ進む</a>
    <a className="logo" href="/#/"><Mark />JGeo<small>日本の場所当てゲーム</small></a>
    <nav><a href="/#/record">記録</a><a href="/about/">遊び方</a></nav>
  </header>
)

export const Foot = () => (
  <footer className="foot">
    <nav aria-label="このサイト"><a href="/#/">トップ</a><a href="/#/record">記録</a><a href="/about/">遊び方・このサイトについて</a><a href="/about/#privacy">プライバシーポリシー</a><a href="/about/#source">写真と地図の出典</a></nav>
    <p>街角の写真：Mapillary（CC BY-SA 4.0）　地図：OpenStreetMap、国土地理院</p>
    <p>© 2026 torifo</p>
  </footer>
)

export const Shell = ({ children, narrow }) => <><Top /><main id="main" tabIndex={-1} className={narrow ? 'page narrow' : 'page'}>{children}</main><Foot /></>

// 1 つのことだけを伝える画面
export const Notice = ({ title, children }) => <main className="notice"><h1>{title}</h1>{children}</main>
