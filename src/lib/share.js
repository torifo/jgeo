const phone = () => !!navigator.share && matchMedia('(pointer: coarse)').matches

export function send(text, url) {
  if (phone()) navigator.share({ text: `${text}\n${url}` }).catch(() => { /* 送るのをやめたとき */ })
  else window.open(`https://x.com/intent/post?${new URLSearchParams({ text, url })}`, '_blank', 'noopener')
}
export const shareLabel = () => phone() ? '結果を送る' : 'Xに投稿する'
