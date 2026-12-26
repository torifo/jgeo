"""問題データの台本で共通に使うもの。"""
import json, math, os, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.environ.get('JGEO_DATA', '~/dev/data/jgeo')).expanduser()
KOKUDO = Path('~/dev/data/kokudo').expanduser()
PACKS = ROOT / 'shared' / 'packs'

session = requests.Session()
session.headers['User-Agent'] = 'jgeo-question-builder (https://jgeo.opus.riumu.net/)'
session.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=16, max_retries=3))


def load(name):
    return json.loads((DATA / name).read_text())


def save(name, value):
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / name).write_text(json.dumps(value, ensure_ascii=False))


def km(a, b):
    """緯度経度の辞書どうしの距離（km）"""
    p, q = math.radians(a['lat']), math.radians(b['lat'])
    h = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b['lng'] - a['lng']) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def tile_xy(lng, lat, z):
    n = 2 ** z
    return (lng + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def tile_lnglat(x, y, z):
    n = 2 ** z
    return x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))


def sparql(query):
    for wait in (0, 5, 15, 30):
        time.sleep(wait)
        r = session.get('https://query.wikidata.org/sparql', params={'query': query, 'format': 'json'}, timeout=120)
        if r.ok:
            return r.json()['results']['bindings']
    r.raise_for_status()
