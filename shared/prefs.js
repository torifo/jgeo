// 都道府県と地方。範囲の番号は、全国 'jp'・地方 'r1'〜'r8'・県 '01'〜'47'
const NAMES = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ')

export const PREFS = NAMES.map((name, i) => ({ code: String(i + 1).padStart(2, '0'), name }))
export const prefName = (code) => NAMES[Number(code) - 1] ?? ''

// [名前, 最初の県, 最後の県]。県の番号は北から並んでいて、三重だけ近畿に入れる
export const REGIONS = [
  ['北海道', 1, 1], ['東北', 2, 7], ['関東', 8, 14], ['中部', 15, 23],
  ['近畿', 24, 30], ['中国', 31, 35], ['四国', 36, 39], ['九州・沖縄', 40, 47],
].map(([name, from, to], i) => ({ code: `r${i + 1}`, name, prefs: PREFS.slice(from - 1, to).map((p) => p.code) }))

export function rangeName(range) {
  return range === 'jp' ? '全国' : REGIONS.find((r) => r.code === range)?.name ?? prefName(range)
}

export function isRange(range) {
  return range === 'jp' || REGIONS.some((r) => r.code === range) || PREFS.some((p) => p.code === range)
}

export function inRange(pref, range) {
  return range === 'jp' || pref === range || !!REGIONS.find((r) => r.code === range)?.prefs.includes(pref)
}
