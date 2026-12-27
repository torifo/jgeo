import { flushSync } from 'react-dom'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// 画面を替えるとき、前の画面からつなぐ（動きは styles.css の「画面のつなぎ」）。できないブラウザーと、動きを減らす設定では、そのまま替える。
// 前の画面を写し取るまでの 1〜2 コマの間に来た変更は、順番どおりに、一緒に当てる
let waiting = null
export function smooth(change) {
  if (waiting) return void waiting.push(change)
  if (!document.startViewTransition || calm()) return change()
  waiting = [change]
  document.startViewTransition(() => { const all = waiting; waiting = null; flushSync(() => all.forEach((f) => f())) })
    .ready.catch(() => { /* 裏に回っているときなど。つながないだけで、画面は替わっている */ })
}
export const inOrder = (change) => waiting ? void waiting.push(change) : change()
