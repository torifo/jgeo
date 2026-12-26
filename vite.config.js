import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const server = 'http://127.0.0.1:3101'
const proxy = { '/api': server, '/ws': { target: server, ws: true } }

// 読む頁の文が言葉の途中で折れないように、文節の切れ目に <wbr> を入れる（styles.css の .read p と組）
const phrases = {
  name: 'phrases',
  transformIndexHtml(html) {
    const [head, body] = html.split('<body>')
    return `${head}<body>${body.replace(/>([^<]+)</g, (_, text) => `>${text.replace(/(?<=[ぁ-ん、。])(?=[^ぁ-んー、。）」\s])/g, '<wbr>')}<`)}`
  },
}

export default defineConfig({
  plugins: [react(), phrases],
  // 読む頁は、それぞれのフォルダに HTML を置く
  build: { rollupOptions: { input: ['index.html', 'about/index.html'] }, chunkSizeWarningLimit: 1500 },
  server: { port: 5235, strictPort: true, proxy },
  preview: { port: 5235, strictPort: true, proxy },
})
