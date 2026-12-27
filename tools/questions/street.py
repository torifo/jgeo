"""Mapillary の 360 度写真から、県ごとに散らばるように問題を選ぶ。"""
import collections, random, re, time
from concurrent.futures import ThreadPoolExecutor

import mapbox_vector_tile

from common import DATA, ROOT, km, save, session, tile_lnglat, tile_xy
from enrich import enrich

TOKEN = re.search(r'VITE_MAPILLARY_CLIENT_TOKEN=(\S+)', (ROOT / '.env').read_text()).group(1)
PER_PREF = 70          # 県ごとの問題の数
APART_KM = 2.0         # 問題どうしの間隔
SINCE = 1420070400000  # 2015 年より前の写真は使わない
FIELDS = 'id,geometry,computed_geometry,captured_at,is_pano,quality_score,creator,thumb_1024_url,height'


def lines():
    """日本を z6 のタイルで見渡し、360 度写真の道の記録と、その道の線 [[(緯度, 経度), …], …] を 1 本ずつ返す"""
    (x0, y0), (x1, y1) = tile_xy(122.5, 46, 6), tile_xy(149.5, 24, 6)
    for x in range(int(x0), int(x1) + 1):
        for y in range(int(y0), int(y1) + 1):
            path = DATA / 'mly' / f'6_{x}_{y}.mvt'
            if not path.exists():
                r = session.get(f'https://tiles.mapillary.com/maps/vtp/mly1_public/2/6/{x}/{y}', params={'access_token': TOKEN}, timeout=60)
                r.raise_for_status()
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(r.content)
            raw = path.read_bytes()
            layer = mapbox_vector_tile.decode(raw, default_options={'y_coord_down': True}).get('sequence') if raw else None
            for f in (layer or {}).get('features', []):
                p = f['properties']
                if not p.get('is_pano') or (p.get('quality_score') or 0) < 0.65 or p['captured_at'] < SINCE:
                    continue
                kind, line = f['geometry']['type'], f['geometry']['coordinates']
                parts = line if kind == 'MultiLineString' else [line] if kind == 'LineString' else [[line]]
                yield p, [[tile_lnglat(x + a / layer['extent'], y + b / layer['extent'], 6)[::-1] for a, b in part] for part in parts]


def sequences():
    """道の記録ごとに、代表の 1 枚"""
    found = {}
    for p, parts in lines():
        lat, lng = parts[0][0]
        found[p['id']] = {'image': str(p['image_id']), 'lat': lat, 'lng': lng, 'q': p['quality_score'], 'by': p['creator_id']}
    return list(found.values())


def usable(d):
    """写真の記録から、要るものだけを取り出す。360 度でない・場所が無い・小さい・古い写真は None"""
    g = d.get('computed_geometry') or d.get('geometry')
    if not d.get('is_pano') or not g or (d.get('height') or 0) < 1500 or d['captured_at'] < SINCE:
        return None
    lng, lat = g['coordinates']
    return {'image': d['id'], 'lat': round(lat, 5), 'lng': round(lng, 5), 'q': d.get('quality_score'), 'at': d['captured_at'],
            'user': d.get('creator', {}).get('username'), 'thumb': d.get('thumb_1024_url'), 'h': d.get('height')}


def detail(s):
    for wait in (0, 2, 6):
        time.sleep(wait)
        r = session.get(f"https://graph.mapillary.com/{s['image']}", params={'access_token': TOKEN, 'fields': FIELDS}, timeout=30)
        if r.ok:
            break
    return usable(r.json()) if r.ok else None


def main():
    seq = [s for s in sequences() if 20 < s['lat'] < 46]
    random.Random(47).shuffle(seq)
    seq = enrich(seq)
    by_pref = collections.defaultdict(list)
    for s in seq:
        by_pref[s['pref']].append(s)

    picked = []
    for pref, rows in sorted(by_pref.items()):
        # 同じ人の写真・同じ市区町村に偏らせない。1 人・1 市区町村の数を少しずつ広げながら埋める
        chosen, users, munis = [], collections.Counter(), collections.Counter()
        for cap in (2, 5, 12, 40, 999):
            for s in rows:
                if len(chosen) >= PER_PREF * 1.4:
                    break
                if s.get('taken') or munis[s['muni']] >= cap or users[s['by']] >= cap * 6:
                    continue
                if any(km(s, c) < APART_KM for c in chosen):
                    continue
                s['taken'] = True
                chosen.append(s); users[s['by']] += 1; munis[s['muni']] += 1
        picked += chosen
    print('候補', len(seq), '選んだ数', len(picked), 'いちばん少ない県', min(collections.Counter(s['pref'] for s in picked).items(), key=lambda v: v[1]))

    with ThreadPoolExecutor(12) as ex:
        rows = [r for r in ex.map(detail, picked) if r]
    rows = enrich(rows)
    save('street.json', rows)
    print('使える数', len(rows), collections.Counter(r['pref'] for r in rows).most_common()[-5:])


if __name__ == '__main__':
    main()
