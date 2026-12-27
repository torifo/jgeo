# 街角の問題データの作り方

Mapillary の 360 度写真から問題を選ぶ。途中のファイルは環境変数 `JGEO_DATA` のフォルダ（無ければ `~/dev/data/jgeo/`）に置き、git には入れない。

国土数値情報の行政区域データを `~/dev/data/kokudo/N03-20260101.geojson` に置く。Mapillary のトークンはリポジトリ直下の `.env` の `VITE_MAPILLARY_CLIENT_TOKEN` を使う。写真の判定には `codex` コマンドと macOS のヒラギノ角ゴシック W6 が要る。

リポジトリの一番上で、次の順に動かす。

```bash
uv venv ~/dev/data/jgeo/venv
PY=~/dev/data/jgeo/venv/bin/python
uv pip install --python "$PY" -r tools/questions/requirements.txt
"$PY" tools/questions/places.py   # Wikidata から、有名な場所（places.json）と、駅・市区町村（centers.json）を集める
"$PY" tools/questions/tel.py      # 市区町村ごとの市外局番（tel.json）。下の「市外局番」を先に
"$PY" tools/questions/street.py   # 県ごとに写真を選び、enrich.py で県と市区町村の名前を付ける（street.json）
"$PY" tools/questions/judge.py    # 24 枚ずつの一覧を見て、手がかりの多さを判定する（looks.json・judged_street.json）
"$PY" tools/questions/pack.py     # 近すぎる写真を間引き、難しさを決めて書き出す
```

写真を増やすときは、次の 3 つをくり返す。判定は写真の番号ごとに残るので、足した分だけを見る。

```bash
"$PY" tools/questions/more.py     # 有名な場所・駅・市区町村の近くと、足りない県の道沿いから拾い足す
"$PY" tools/questions/judge.py
"$PY" tools/questions/pack.py
```

- **判定**：1 枚を、並びとモデルを替えて 2 回見る。どちらかが「外す」なら使わず、どちらも「手がかりが多い」なら多いとする。目で見て直した分は `hand.json`（`{ 写真の番号: 'rich'・'plain'・'drop' }`）に書くと、判定より先に効く
- **難しさ**：手がかりの多い写真は、有名な場所（`places.json` のうち、山と島を除き、`links` が 8 以上）の近くなら 1、それ以外なら 2。ふつうの写真は 3
- **県ごとの数**：手がかりの多い写真は 90 まで。ふつうの写真は、県の合計が 60 に届くまでだけ使う。問題どうしは 2 km 離し、60 に届かない県だけ 1 km まで詰める
- **市外局番**：総務省の「[市外局番の一覧](https://www.soumu.go.jp/main_sosiki/joho_tsusin/top/tel_number/shigai_list.html)」の Word 版を、`textutil -convert txt` で `~/dev/data/jgeo/tel/shigai.txt` にしておく。市区町村の中で番号が分かれる所は、すべて並べる

`pack.py` は `shared/packs/street.json` に `id, lat, lng, pref, level, place, tel` の順で問題を書く。`place` は市区町村の名前。外れた問題は `old.json` に移し、前に送られたリンクのために残す。

`src/lib/areas.json` には、答える地図に使う県ごとの四角を、選んだ問題の座標から南端・西端・北端・東端の順で書く。

出典は Wikidata（CC0）、国土数値情報 行政区域データ（国土交通省、2026 年版 CC BY 4.0）、市外局番の一覧（総務省、2026 年 3 月 1 日現在）、Mapillary（CC BY-SA 4.0）。
