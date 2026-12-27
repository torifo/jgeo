import { useSyncExternalStore } from 'react'
import { smooth } from './smooth.js'

const listen = (f) => { const move = () => smooth(f); addEventListener('hashchange', move); return () => removeEventListener('hashchange', move) }
const read = () => location.hash.replace(/^#\/?/, '')

// いまの場所を '/' で分けたもの。'#/room/ABC123' → ['room', 'ABC123']
export const useRoute = () => useSyncExternalStore(listen, read).split('/')

export const go = (path) => { location.hash = path ? `/${path}` : ''; scrollTo(0, 0) }
