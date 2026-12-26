# 本番への出し方

main に push すると、GitHub Actions が試験を流し、Docker のイメージを GHCR（`ghcr.io/torifo/jgeo`）に置く。サーバーの入れ替えは手で行う。

```
手元 ── push ──▶ GitHub Actions ──▶ GHCR ── pull ──▶ サーバー（docker compose）
```

イメージの中では、supervisor が nginx（画面と読む頁）と Node（`/api`・`/ws`）を並べて動かす。https はサーバーの入口の nginx が受け、`X-Real-IP` を付けて渡す。

## 組み立てに要る値

GitHub の Settings → Secrets and variables → Actions に置く。どれも組み立てのときに画面へ埋め込まれるため、変えたら組み立て直す。

| 名前 | 置き場所 | 中身 |
|---|---|---|
| `VITE_MAPILLARY_CLIENT_TOKEN` | Secrets | Mapillary のクライアントトークン |
| `VITE_AD_CLIENT` | Variables | AdSense の番号（`ca-pub-…`）。無い間は、作者のほかの作品が出る |
| `VITE_AD_BOX`・`VITE_AD_FLAT`・`VITE_AD_TALL` | Variables | 四角・横長・縦長の広告ユニットの番号 |

## 入れ替える

サーバーの `docker-compose.yml` があるフォルダで行う。

```bash
docker tag ghcr.io/torifo/jgeo:latest ghcr.io/torifo/jgeo:rollback-$(date +%Y%m%d)   # いまの版を残す
./deploy.sh                                                                          # 新しい版を取って起動
```

ルームはメモリの中だけにあるため、入れ替えると遊んでいるルームは消える。

## 戻す

```bash
IMAGE_TAG=rollback-20261226 docker compose up -d
```

## 確かめる

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://jgeo.opus.riumu.net/
curl -s -o /dev/null -w '%{http_code}\n' https://jgeo.opus.riumu.net/about/
curl -s -X POST -H 'Content-Type: application/json' -d '{}' https://jgeo.opus.riumu.net/api/rooms   # {"roomId":"…"}
```
