import { unpack } from '../../shared/game.js'
import { loadStreet } from '../play/loadStreet.js'

// 問題データ。遊び始めるときに読む
let kept, spots
export const loadSpots = () => kept ??= import('../../shared/packs/street.json').then((m) => spots = unpack(m.default)).catch((e) => { kept = null; throw e })
// もう読めていれば、待たずに渡す
export const readySpots = () => spots
// 入れ替えで外した問題。前に送られたリンクを開いたときだけ読む
export const loadOld = () => import('../../shared/packs/old.json').then((m) => unpack(m.default))

// 出番の前に読んでおくと、待たずに始まる
export const preload = () => { for (const load of [loadSpots, loadStreet]) load().catch(() => { /* 出番でもう一度読む */ }) }
