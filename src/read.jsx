import { createRoot } from 'react-dom/client'
import './styles.css'
import Ad from './ui/Ad.jsx'
import Demo from './ui/Demo.jsx'
import { Foot, Top } from './ui/bits.jsx'

// 読む頁。文は HTML に書いてあり、ここでは頭・足・広告だけを入れる
const each = (selector, f) => document.querySelectorAll(selector).forEach(f)
each('#top', (el) => createRoot(el).render(<Top />))
each('#foot', (el) => createRoot(el).render(<Foot />))
each('#demo', (el) => createRoot(el).render(<Demo />))
each('[data-ad]', (el) => createRoot(el).render(<Ad shape={el.dataset.ad} />))
