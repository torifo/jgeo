"""街角の問題を選び、画面とサーバーが読む形で書き出す。"""
import collections, json

from common import PACKS, ROOT, km, load

PER_PREF = 90          # 県ごとの問題の数の上限
ENOUGH = 60            # 手がかりの少ない写真は、県の問題がこの数に届くまでだけ使う
APART_KM = 2           # 問題どうしの間隔


def spread(rows):
    """並び順を保ったまま、県ごとの数と、近すぎる場所を抑える。ENOUGH に届かない県だけ、間隔を半分に詰めてもう一度選ぶ"""
    out, near = [], collections.defaultdict(list)
    count = collections.Counter()
    for apart, most in ((APART_KM, PER_PREF), (APART_KM / 2, ENOUGH)):
        for p in rows:
            a, b = int(p['lat'] * 5), int(p['lng'] * 5)
            if count[p['pref']] >= (ENOUGH if p['level'] == 3 else most) or any(km(p, q) < apart for i in (-1, 0, 1) for j in (-1, 0, 1) for q in near[a + i, b + j]):
                continue
            near[a, b].append(p); count[p['pref']] += 1; out.append(p)
    return out


def famous():
    """見れば分かる有名な場所。山と島は、尾根や港の写真になりやすく、手がかりにならない"""
    return [q for q in load('places.json') if q['kind'] not in ('town', 'mountain', 'volcano', 'island') and q['links'] >= 8]


def street():
    # 埋立地など、どの市区町村にも入っていない場所は使わない
    rows, spots, tel = [p for p in load('judged_street.json') if p['look'] in ('rich', 'plain') and p['muni'] != '所属未定地'], famous(), load('tel.json')
    for p in rows:
        close = p['look'] == 'rich' and any(abs(p['lat'] - q['lat']) < .009 and abs(p['lng'] - q['lng']) < .011 for q in spots)
        p |= {'id': p['image'], 'place': p['muni'], 'level': 1 if close else 2 if p['look'] == 'rich' else 3, 'tel': tel[p['pref'] + p['muni']]}
    rows.sort(key=lambda p: (p['level'], -p['votes'], -(p['q'] or 0)))
    return spread(rows)


COLS = ['id', 'lat', 'lng', 'pref', 'level', 'place', 'tel']


def read(name):
    path = PACKS / f'{name}.json'
    v = json.loads(path.read_text()) if path.exists() else {'cols': COLS, 'rows': []}
    return [dict(zip(v['cols'], r)) for r in v['rows']]


def save(name, rows):
    body = ',\n'.join(json.dumps([p[c] for c in COLS], ensure_ascii=False, separators=(',', ':')) for p in rows)
    (PACKS / f'{name}.json').write_text(f'{{"cols":{json.dumps(COLS)},"rows":[\n{body}\n]}}\n')


def write(rows):
    PACKS.mkdir(parents=True, exist_ok=True)
    # 外した問題も old.json に残す。前に送られた「同じ 5 問」のリンクを開けるように
    now = {p['id'] for p in rows}
    save('old', list({p['id']: p for p in read('old') + read('street') if p['id'] not in now}.values()))
    save('street', rows)
    c = collections.Counter(p['pref'] for p in rows)
    print('street', len(rows), '県の最少', min(c.values()), '県の数', len(c), '難しさ', dict(sorted(collections.Counter(p['level'] for p in rows).items(), key=str)),
          (PACKS / 'street.json').stat().st_size // 1024, 'KB')

    # 答える地図の最初の見え方。県ごとに、問題がすべて入る四角
    box = {}
    for p in rows:
        b = box.setdefault(p['pref'], [90, 180, 0, 0])
        box[p['pref']] = [min(b[0], p['lat']), min(b[1], p['lng']), max(b[2], p['lat']), max(b[3], p['lng'])]
    (ROOT / 'src' / 'lib' / 'areas.json').write_text(json.dumps({k: [round(v, 2) for v in b] for k, b in sorted(box.items())}) + '\n')


if __name__ == '__main__':
    write(street())
