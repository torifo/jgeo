# 街角の問題データの作り方

Mapillary の 360 度写真から問題を選ぶ。途中のファイルは環境変数 `JGEO_DATA` のフォルダ（無ければ `~/dev/data/jgeo/`）に置き、git には入れない。

国土数値情報の行政区域データを `~/dev/data/kokudo/N03-20260101.geojson` に置く。Mapillary のトークンはリポジトリ直下の `.env` の `VITE_MAPILLARY_CLIENT_TOKEN` を使う。写真の判定には `codex` コマンドと macOS のヒラギノ角ゴシック W6 が要る。

リポジトリの一番上で、次の順に動かす。

```bash
uv venv ~/dev/data/jgeo/venv
PY=~/dev/data/jgeo/venv/bin/python
uv pip install --python "$PY" -r tools/questions/requirements.txt
"$PY" tools/questions/places.py   # Wikidata から有名な場所を集める（places.json）
"$PY" tools/questions/street.py   # 県ごとに写真を選び、enrich.py で県と市区町村の名前を付ける（street.json）
"$PY" tools/questions/judge.py    # 40 枚ずつの一覧を見て、手がかりの多さを判定する（judged_street.json）
"$PY" tools/questions/pack.py     # 近すぎる写真を間引き、難しさを決めて書き出す
```

`pack.py` は `shared/packs/street.json` に `id, lat, lng, pref, level, place` の順で問題を書く。`place` は市区町村の名前（`muni`）。手がかりの多い写真は、有名な場所（`places.json` のうち市区町村の中心を除き、`links` が 12 以上）の近くなら難しさ 1、それ以外なら 2。ふつうの写真は 3 にする。

`src/lib/areas.json` には、答える地図に使う県ごとの四角を、選んだ問題の座標から南端・西端・北端・東端の順で書く。

出典は Wikidata（CC0）、国土数値情報 行政区域データ（国土交通省、2026 年版 CC BY 4.0）、Mapillary（CC BY-SA 4.0）。
