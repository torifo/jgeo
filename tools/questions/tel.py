"""市区町村ごとの市外局番（tel.json）。総務省「市外局番の一覧」の Word 版を shigai.txt にしたものから作る。

一覧は「県と市、または郡（○○町及び○○村に限る。）」の形で書かれている。市や町の一部だけの番号は、分けずに並べて書く。
"""
import collections, re

import pyogrio

from common import DATA, KOKUDO, save

# 一覧と行政区域で書き方の違う名前
SAME = {'篠山市': '丹波篠山市', '龍ヶ崎市': '龍ケ崎市', '袖ヶ浦市': '袖ケ浦市', '鎌ヶ谷市': '鎌ケ谷市'}


def split(text):
    """括弧の外の「、」と「及び」で分け、[(名前, 括弧の中)] にする"""
    out, depth, now = [], 0, ''
    for part in re.split(r'([（）]|、|及び)', text):
        depth += (part == '（') - (part == '）')
        if depth == 0 and part in ('、', '及び'):
            out.append(now); now = ''
        else:
            now += part
    return [re.fullmatch(r'([^（]*)(?:（(.*)）)?', p).groups() for p in [*out, now] if p]


def limit(text):
    """括弧の中を (だけか, [(名前, 括弧の中)]) にする"""
    m = re.fullmatch(r'(.*?)(に限る|を除く)。', text or '')
    return (m[2] == 'に限る', split(m[1])) if m else (None, [])


def main():
    towns = pyogrio.read_dataframe(KOKUDO / 'N03-20260101.geojson', columns=['N03_001', 'N03_003', 'N03_004', 'N03_005', 'N03_007'], read_geometry=False).drop_duplicates()
    towns = [tuple(v if isinstance(v, str) else '' for v in r) for r in towns.itertuples(index=False)]
    prefs = {t[0]: t[4][:2] for t in towns if t[4]}
    found = collections.defaultdict(set)

    def put(area, pref, name, inside, code):
        """area は候補の市区町村。name に合うものへ番号を付け、付けたものを返す"""
        only, names = limit(inside)
        name = SAME.get(name, name)
        if name == '23区':
            hit = [t for t in area if t[2].endswith('区')]
        else:
            hit = [t for t in area if name in (t[1], t[2], t[1] + t[2], t[2] + t[3], t[3])]
        if not hit:   # 市や区や町の中の、一部の町名
            hit = [t for t in area if t[3] and name.startswith(t[2] + t[3])] or [t for t in area if t[2] and name.startswith((t[1] + t[2], t[2]))]
            only, names = None, []
        # 括弧の中に町や区の名前があれば、そこだけに絞る（または外す）。町や区の一部だけを外すときは残す
        some = [(t, n == (t[3] or t[2]) and not sub) for n, sub in names for t in hit if n.startswith(t[3] or t[2])]
        if some:
            hit = [t for t, _ in some] if only else [t for t in hit if (t, True) not in some]
        for t in hit:
            found[prefs[t[0]] + t[2] + t[3]].add(code)
        return hit

    lines = [v.strip() for v in (DATA / 'tel' / 'shigai.txt').read_text().splitlines()]
    # 県の名前で始まる行が区画で、そのすぐ下（注が 1 行入ることがある）の数字だけの行が番号
    rows = [(v, '0' + next(n for n in lines[i + 1:i + 4] if re.fullmatch(r'\d+', n))) for i, v in enumerate(lines) if re.match('|'.join(prefs), v)]
    for text, code in rows:
        pref = None
        for name, inside in split(text):
            for p in prefs:
                if name.startswith(p):
                    pref, name = p, name[len(p):]
            if not put([t for t in towns if t[0] == pref], pref, name, inside, code):
                print('見つからない', pref, name, inside, code)
    # 短い番号ほど広い所で使われている。それを先に書く
    save('tel.json', {k: '・'.join(sorted(v, key=lambda n: (len(n), n))) for k, v in sorted(found.items())})
    print('番号の区画', len(rows), '市区町村', len(found), '番号が 2 つ以上', sum(len(v) > 1 for v in found.values()),
          '付かなかった', sorted({t[0] + t[2] + t[3] for t in towns if t[2] and prefs.get(t[0], '') + t[2] + t[3] not in found}))


if __name__ == '__main__':
    main()
