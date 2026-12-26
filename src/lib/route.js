import { useSyncExternalStore } from 'react'

const listen = (f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }
const read = () => location.hash.replace(/^#\/?/, '')

// いまの場所を '/' で分けたもの。'#/room/ABC123' → ['room', 'ABC123']
export const useRoute = () => useSyncExternalStore(listen, read).split('/')

export const go = (path) => { location.hash = path ? `/${path}` : ''; scrollTo(0, 0) }
