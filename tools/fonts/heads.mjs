// 見出しの書体（Zen Kaku Gothic New Black）から、使う文字だけを取り出す。見出しの文を変えたら動かし直す
//   node tools/fonts/heads.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const files = ['src/pages/', 'src/play/', 'src/ui/'].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith('.jsx')).map((f) => d + f))
const sources = [...files, 'about/index.html'].map(read).join('\n')

const heads = [...sources.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => m[2].replace(/<[^>]*>|\{[^}]*\}/g, ''))
// 1 つのことだけを伝える画面の題は、部品に title で渡している
const titles = [...sources.matchAll(/ title="([^"]+)"/g)].map((m) => m[1])
const text = [...new Set([...heads, ...titles, '点0123456789'].join('').replace(/\s/g, ''))].sort().join('')

const css = await fetch(`https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@900&text=${encodeURIComponent(text)}`,
  { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' } }).then((r) => r.text())
const font = await fetch(css.match(/url\((.+?)\) format\('woff2'\)/)[1]).then((r) => r.arrayBuffer())
writeFileSync(new URL('src/fonts/zen-head.woff2', root), Buffer.from(font))
console.log(text.length, '字', font.byteLength, 'バイト', text)
