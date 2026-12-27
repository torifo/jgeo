"""有名な場所・駅・町の中心の近くと、問題の少ない県を、写真の道に沿って拾い足す。street.json の後ろに足す（judge.py のあとに使い、もう一度 judge.py を流す）。"""
import collections, random, time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from shapely import STRtree, points

from common import km, load, save, session
from enrich import enrich
from pack import APART_KM, ENOUGH, famous, street
from street import FIELDS, TOKEN, lines, usable


def flat(rows):
    """距離を測るための平らな座標（km）。日本の中なら、ずれは 1 割ほど"""
    a = np.array([(p['lat'], p['lng']) for p in rows], float).reshape(-1, 2)
    return points(a[:, 1] * 111.2 * np.cos(np.radians(36)), a[:, 0] * 111.2)


def away(rows, others, least):
    """others のどれからも least km より離れているもの"""
    if not others or not rows:
        return rows
    (at, _), d = STRtree(flat(others)).query_nearest(flat(rows), return_distance=True, all_matches=False)
    far = dict(zip(at.tolist(), d.tolist()))
    return [p for i, p in enumerate(rows) if far[i] > least]


def around(p, half, limit):
    """その点のまわり（half 度）の 360 度写真"""
    box = f"{p['lng'] - half},{p['lat'] - half},{p['lng'] + half},{p['lat'] + half}"
    for wait in (0, 3, 9):
        time.sleep(wait)
        r = session.get('https://graph.mapillary.com/images', timeout=60,
                        params={'access_token': TOKEN, 'fields': FIELDS, 'is_pano': 'true', 'bbox': box, 'limit': limit})
        if r.ok:
            return [v for v in map(usable, r.json()['data']) if v and (v['q'] or 0) >= .65]
    return []


def by_place(place):
    """有名な場所にいちばん近い写真と、そこから 200m より離れたもう 1 枚"""
    found = sorted(around(place, .005, 50), key=lambda v: km(v, place) - v['q'] / 2)
    return found[:1] + [v for v in found if km(v, found[0]) > .2][:1]


def by_town(place):
    """駅や町の中心にいちばん近い写真"""
    return sorted(around(place, .003, 25), key=lambda v: km(v, place) - v['q'] / 2)[:1]


def by_road(spot):
    return sorted(around(spot, .003, 10), key=lambda v: -v['q'])[:1]


def choose(spots, want, apart):
    """県ごとに want[県] 個まで。同じ市区町村に偏らせず、apart km より離す"""
    out = []
    for pref, most in want.items():
        mine, chosen, munis = [p for p in spots if p['pref'] == pref], [], collections.Counter()
        for cap in (2, 5, 12, 40, 999):
            for s in mine:
                if len(chosen) >= most:
                    break
                if munis[s['muni']] < cap and all(km(s, c) >= apart for c in chosen):
                    chosen.append(s); munis[s['muni']] += 1
        out += chosen
    return out


def main():
    rows, judged = load('street.json'), load('judged_street.json')
    rich, good, bad = [[p for p in judged if p['look'] in looks] for looks in (('rich',), ('rich', 'plain'), ('drop',))]
    # 道の線を 200m ごとの点にする
    road = []
    for _, parts in lines():
        for part in parts:
            for a, b in zip(part, part[1:] or part):
                n = max(1, int(km(dict(lat=a[0], lng=a[1]), dict(lat=b[0], lng=b[1])) / .2))
                road += [{'lat': a[0] + (b[0] - a[0]) * i / n, 'lng': a[1] + (b[1] - a[1]) * i / n} for i in range(n)]
    road = [p for p in road if 20 < p['lat'] < 46]
    tree = STRtree(flat(road))

    def beside(places, most):
        """写真の道が most km 以内を通っている場所"""
        _, d = tree.query_nearest(flat(places), return_distance=True, all_matches=False)
        return [q for q, v in zip(places, d) if v < most]

    famed = away(beside(famous(), .6), judged, .5)

    # 手がかりの多い写真が ENOUGH に届かない県は、駅と町の中心のそばから、足りない数の 3 倍を選ぶ（7 割ほどは判定で落ちる）
    now = street()
    clear, whole = [collections.Counter(p['pref'] for p in now if p['level'] <= most) for most in (2, 3)]
    centers = load('centers.json')
    random.Random(47).shuffle(centers)
    centers = enrich(away(beside(centers, .3), judged, .3))
    # 合計も足りない県は、間隔を半分に詰めて選ぶ（pack.py と同じ）
    short = {p for p in whole if whole[p] < ENOUGH}
    centers = away([p for p in centers if p['pref'] not in short], rich, APART_KM) + away([p for p in centers if p['pref'] in short], rich, APART_KM / 2)
    towns = choose(centers, {p: (ENOUGH - clear[p]) * 3 for p in sorted(whole)}, APART_KM / 2)

    # それでも合計が足りない県は、道沿いのどこかから、足りない数の 1.7 倍
    spots = enrich(away(away(random.Random(47).sample(road, min(len(road), 120000)), good, APART_KM), bad, .7))
    fill = choose(spots, {p: (ENOUGH - whole[p]) * 1.7 for p in sorted(whole)}, APART_KM)
    print('有名な場所', len(famed), '駅と町', len(towns), '道沿い', len(fill), flush=True)

    with ThreadPoolExecutor(16) as ex:
        found = [v for some in [*ex.map(by_place, famed), *ex.map(by_town, towns), *ex.map(by_road, fill)] for v in some]
    had = {p['image'] for p in rows}
    fresh = enrich(list({v['image']: v for v in found if v['image'] not in had}.values()))
    save('street.json', rows + fresh)
    print('足した写真', len(fresh), dict(sorted(collections.Counter(p['pref'] for p in fresh).items())))


if __name__ == '__main__':
    main()
