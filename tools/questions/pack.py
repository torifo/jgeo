"""街角の問題を選び、画面とサーバーが読む形で書き出す。"""
import collections, json

from common import PACKS, ROOT, km, load


def spread(rows, per_pref, apart):
    """並び順を保ったまま、県ごとの数と、近すぎる場所を抑える"""
    out, near = [], collections.defaultdict(list)
    count = collections.Counter()
    for p in rows:
        a, b = int(p['lat'] * 5), int(p['lng'] * 5)
        if count[p['pref']] >= per_pref or any(km(p, q) < apart for i in (-1, 0, 1) for j in (-1, 0, 1) for q in near[a + i, b + j]):
            continue
        near[a, b].append(p); count[p['pref']] += 1; out.append(p)
    return out


def street():
    rows = [p for p in load('judged_street.json') if p['look'] in ('rich', 'plain')]
    rows.sort(key=lambda p: (p['look'] != 'rich', -(p['q'] or 0)))
    out = spread(rows, 90, 2)
    famous = [q for q in load('places.json') if q['kind'] != 'town' and q['links'] >= 8]
    for p in out:
        close = any(abs(p['lat'] - q['lat']) < .009 and abs(p['lng'] - q['lng']) < .011 for q in famous)
        p |= {'id': p['image'], 'place': p['muni'], 'level': 1 if p['look'] == 'rich' and close else 2 if p['look'] == 'rich' else 3}
    return out


def write(rows):
    cols = ['id', 'lat', 'lng', 'pref', 'level', 'place']
    PACKS.mkdir(parents=True, exist_ok=True)
    body = ',\n'.join(json.dumps([p[c] for c in cols], ensure_ascii=False, separators=(',', ':')) for p in rows)
    (PACKS / 'street.json').write_text(f'{{"cols":{json.dumps(cols)},"rows":[\n{body}\n]}}\n')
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
