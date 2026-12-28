# JGeo - 日本の場所当てゲーム

<p align="center">
  <img src="public/icon.svg" alt="JGeo のマーク。三角点の記号" width="96">
</p>

<!-- tech-stack:start -->
<p align="center">
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Vite_7-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 7">
  <img src="https://img.shields.io/badge/Leaflet-199900?style=for-the-badge&logo=leaflet&logoColor=white" alt="Leaflet">
  <img src="https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
</p>
<!-- tech-stack:end -->

街角の 360 度写真を見回して、そこが日本のどこかを地図で当てるゲーム。GeoGuessr の遊び方を、日本だけに限って作った。無料で、登録はいらない。

**遊ぶ**: https://jgeo.opus.riumu.net/

<p align="center">
  <img src="docs/images/play-pc.webp" alt="PC で遊んでいる画面。左に街角の写真、右に日本地図と自分のピン、その下に「回答する」のボタン" width="820">
</p>

| モード選択 | 答え合わせ | ルーム |
|:---:|:---:|:---:|
| <img src="docs/images/home.webp" alt="スマホのモード選択。回る街角の写真に「ここは、日本のどこでしょう」の案内標識、下にソロプレイなどのボタン" width="250"> | <img src="docs/images/answer.webp" alt="答え合わせの画面。写真の上に正解の県と市、地図に自分のピンと正解のピン、下に距離とスコア" width="250"> | <img src="docs/images/room.webp" alt="オンラインの答え合わせ。3 人のピンと、それぞれの距離と点" width="250"> |

## できること

| 遊び方 | 内容 |
|---|---|
| ソロプレイ | 5 ラウンドの合計を競う。終わると、5 問の正解とピンを 1 枚の地図で見返せる。結果を送ると、受け取った人も同じ 5 問に答えて、1 問ずつ比べられる |
| ローカルマルチ | 1 台を順番に使い、2〜4 人で同じ場所を当てる |
| ルーム作成・ルーム参加 | ルームID かリンクで集まり、100 人まで同時に答える。ゲームの途中からでも参加でき、電波が切れても同じ席に戻れる。ホストは、同じルームのまま範囲と時間を替えられる |
| きょうの 5 問 | 毎日 0 時に替わる、全員が同じ 5 問 |

- **はじめての人への見本**：1 問目の前に 1 回だけ、動く絵で遊び方を見せる。閉じるまで時計は動かない
- **制限時間**：なし・15秒・30秒・60秒（はじめは 60秒）。写真が出てから数える（ルームはサーバーの時計）
- **出題範囲**：全国・地方・都道府県
- **点**：1 ラウンド 5,000 点。正解に近いほど高い
- **問題**：47 都道府県の 2,772 か所。どの県を選んでも 5 問そろう
- **答え合わせ**：県と市区町村のほかに、市外局番も出る。次に看板の電話番号から当てられる
- **記録**：当てた都道府県・最高点・「きょうの 5 問」を続けた日数は、端末の中だけに残る

## 技術

| | |
|---|---|
| 画面 | React 19・Vite 7・Leaflet・MapillaryJS |
| 対戦 | Node.js（Express・ws）。ルームはメモリの中だけに置く |
| 問題データ | Python（uv）。Mapillary・国土数値情報・Wikidata・総務省の一覧から作り、JSON で同梱する |
| 本番 | Docker・nginx・supervisor |

## 手元で動かす

Node.js 22 と、[Mapillary のクライアントトークン](https://www.mapillary.com/developer)が要る。

```bash
cp .env.example .env          # VITE_MAPILLARY_CLIENT_TOKEN を書く
npm install
npm run dev                   # → http://localhost:5235

# ルームで遊ぶときは、別の画面で
npm install --prefix server
npm run dev --prefix server   # → http://localhost:3101
```

```bash
npm test                      # 採点・出題・問題データ
npm test --prefix server      # ルーム
npm run lint
```

## 構成

```
jgeo/
├── index.html        # ゲーム
├── about/            # 読む頁（遊び方・出典・プライバシーポリシー）
├── src/              # 画面
├── shared/           # 採点・出題・問題データ（画面とサーバーの両方が読む）
├── server/           # ルーム
├── tools/            # 問題データと書体を作る道具
└── docs/             # 文書と、README の画像
```

- [作りの説明](docs/architecture.md)
- [本番への出し方](docs/deployment.md)
- [問題データの作り方](tools/questions/README.md)

## データの出典

- [Mapillary](https://www.mapillary.com/)（CC BY-SA 4.0）— 街角の 360 度写真。モード選択の写真は [yasunari さんの写真](https://www.mapillary.com/app/?pKey=1098679149546314)を横長に切り抜き、明るさと色を変えたもの（`public/top.webp`・`top-s.webp`・`og.jpg`。同じ CC BY-SA 4.0）
- [OpenStreetMap](https://www.openstreetmap.org/copyright)（ODbL）・[地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)（国土地理院）— 答える地図。その場で読み込み、保存や配り直しはしていない
- [国土数値情報（行政区域データ）](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html)（国土交通省）2026年版（CC BY 4.0）を加工して使用 — 市区町村の名前と、県の形
- [Wikidata](https://www.wikidata.org/)（CC0）— 有名な場所の近くかどうかの判定と、写真を探す目印の駅と市区町村
- [市外局番の一覧](https://www.soumu.go.jp/main_sosiki/joho_tsusin/top/tel_number/shigai_list.html)（総務省、2026年3月1日現在）を加工して使用 — 市区町村ごとの市外局番

## ライセンス

© 2026 torifo. All rights reserved.

無断での利用・改変・再配布はできません。2026年12月23日までに MIT License で公開した版には、その版のライセンスがそのまま適用されます。

写真・地図・データには、上の出典それぞれの利用条件が付きます。書体の Overpass と Zen Kaku Gothic New は SIL Open Font License 1.1 です。
