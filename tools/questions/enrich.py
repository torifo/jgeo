"""街角の写真に、2026 年の行政区域から県と市区町村の名前を付ける。"""
import geopandas as gpd
import numpy as np
from shapely import STRtree, points

from common import DATA, KOKUDO


def boundaries():
    """行政区域（N03）。読むのに時間がかかるので、要る列だけにして手元に残す"""
    path = DATA / 'n03_2026.parquet'
    if not path.exists():
        g = gpd.read_file(KOKUDO / 'N03-20260101.geojson', columns=['N03_004', 'N03_005', 'N03_007'])
        g = g.set_crs(6668, allow_override=True)
        g.to_parquet(path)
    return gpd.read_parquet(path)


def inside(pts, g, near):
    """点を含む区域。海の上の点（橋・港など）は、near 度以内でいちばん近い区域にする"""
    tree = STRtree(g.geometry.values)
    hit = np.full(len(pts), -1)
    a, b = tree.query(pts, predicate='intersects')
    hit[a] = b
    miss = np.flatnonzero(hit < 0)
    a, b = tree.query_nearest(pts[miss], max_distance=near, all_matches=False)
    hit[miss[a]] = b
    return hit


def enrich(rows):
    pts = points([p['lng'] for p in rows], [p['lat'] for p in rows])
    g = boundaries()
    out = []
    for p, i in zip(rows, inside(pts, g, 0.03)):
        if i < 0:
            continue
        a = g.iloc[i]
        if not isinstance(a.N03_007, str):
            continue
        muni = ''.join(v for v in (a.N03_004, a.N03_005) if isinstance(v, str))
        out.append(p | {'pref': a.N03_007[:2], 'muni': muni})
    return out
