"""Wikidata（CC0）から、街角の難しさを決めるために有名な場所を集める。"""
import re

from common import save, sparql

# 種類ごとの Wikidata の分類
KINDS = {
    'castle': 'Q23413', 'airport': 'Q1248784', 'stadium': 'Q483110', 'cape': 'Q185113',
    'bridge': 'Q12280', 'port': 'Q44782', 'dam': 'Q12323', 'kofun': 'Q1141225',
    'amusement': 'Q194195', 'racecourse': 'Q1777138', 'temple': 'Q5393308', 'shrine': 'Q845945',
    'park': 'Q22698', 'station': 'Q55488', 'lake': 'Q23397', 'island': 'Q23442',
    'mountain': 'Q8502', 'volcano': 'Q8072',
}


def notable(kind, cls):
    rows = {}
    least = 14 if kind == 'station' else 12
    for b in sparql(f'''SELECT ?i ?c ?n WHERE {{
        ?i wdt:P31/wdt:P279* wd:{cls}; wdt:P17 wd:Q17; wdt:P625 ?c; wikibase:sitelinks ?n; rdfs:label ?name.
        FILTER(LANG(?name) = "ja" && ISLITERAL(?c) && ?n >= {least})
        ?a schema:about ?i; schema:isPartOf <https://ja.wikipedia.org/>. }}'''):
        lng, lat = map(float, re.match(r'Point\((\S+) (\S+)\)', b['c']['value']).groups())
        rows.setdefault(b['i']['value'], {'lat': round(lat, 5), 'lng': round(lng, 5), 'kind': kind, 'links': int(b['n']['value'])})
    return rows


def main():
    places = {}
    for kind, cls in KINDS.items():
        rows = notable(kind, cls)
        for q, row in rows.items():
            places.setdefault(q, row)
        print(kind, len(rows))
    save('places.json', list(places.values()))


if __name__ == '__main__':
    main()
