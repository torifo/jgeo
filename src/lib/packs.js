import { unpack } from '../../shared/game.js'
import { loadStreet } from '../play/loadStreet.js'

// 問題データ（約 2,400 か所）。遊び始めるときに読む
let kept
export const loadSpots = () => kept ??= import('../../shared/packs/street.json').then((m) => unpack(m.default)).catch((e) => { kept = null; throw e })

// 出番の前に読んでおくと、待たずに始まる
export const preload = () => { for (const load of [loadSpots, loadStreet]) load().catch(() => { /* 出番でもう一度読む */ }) }
