"""写真を 24 枚ずつの一覧にして、画像の読めるモデルに「手がかりが多い・ふつう・外す」を付けさせる。

使い方: judge.py [一覧の上限]   （codex の CLI を使う。途中で止めても、済んだ一覧は飛ばして続きから始める）
"""
import collections, io, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw, ImageFont

from common import DATA, load, save, session

PER = 24
FONT = ImageFont.truetype('/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc', 20)
SCHEMA = {'type': 'object', 'additionalProperties': False, 'required': ['rich', 'drop'],
          'properties': {k: {'type': 'array', 'items': {'type': 'integer'}} for k in ('rich', 'drop')}}
ASK = ('日本の道や観光地の 360 度写真の一覧です。番号つきの升目が 24 個あります。写真を見て日本のどこかを当てるゲームの問題に使います。\n'
       'drop＝問題に使えないもの：\n'
       '・撮った人の手、指、頭、体、傘、荷物が、景色を大きく隠している（下の端に車の屋根や帽子が少し写るだけなら使える）\n'
       '・人の顔や姿が、すぐ近くに大きく写っている\n'
       '・船や乗り物の中、建物や店の中、地下、トンネルの中\n'
       '・真っ暗、ひどいぼけやぶれ、写真が大きく欠けている\n'
       '・まわりが森や壁や草だけで、場所を考える材料が無い\n'
       'rich＝場所を推理する手がかりが多いもの（看板や標識の文字、特徴のある建物や街並み、海や港、名所、特徴のある山や畑）。\n'
       'どちらでもないものは書かないでください。番号だけを答えてください。道具やファイルは使わず、画像だけを見て決めてください。')


def street_cell(p):
    path = DATA / 'thumb' / f"{p['image']}.jpg"
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        r = session.get(p['thumb'], timeout=40)
        im = Image.open(io.BytesIO(r.content)).convert('RGB').resize((640, 320)) if r.ok else Image.new('RGB', (640, 320))
        im.save(path, quality=82)
    return Image.open(path).resize((500, 250))


def sheet(n, rows):
    path = DATA / 'sheet' / f'look_{n:03}.jpg'
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        im = Image.new('RGB', (4 * 504, 6 * 254), (255, 255, 255))
        for i, p in enumerate(rows):
            v = street_cell(p)
            d = ImageDraw.Draw(v); d.rectangle((0, 0, 34, 26), fill=(255, 255, 0)); d.text((4, 2), str(i + 1), font=FONT, fill=(0, 0, 0))
            im.paste(v, (i % 4 * 504, i // 4 * 254))
        im.save(path, quality=84)
    return path


def judge(n, rows):
    out, ids = DATA / 'judge' / f'look_{n:03}.json', [p['image'] for p in rows]
    # 写真を選び直すと、同じ番号の一覧でも中身が替わる。写真の並びが違う絵と判定は使わない
    if not out.exists() or json.loads(out.read_text()).get('ids') != ids:
        (DATA / 'sheet' / f'look_{n:03}.jpg').unlink(missing_ok=True)
        out.parent.mkdir(exist_ok=True)
        schema = DATA / 'judge' / 'schema.json'
        schema.write_text(json.dumps(SCHEMA))
        tmp = out.with_suffix('.tmp')
        subprocess.run(['codex', 'exec', '--skip-git-repo-check', '-C', str(DATA / 'sheet'), '-s', 'read-only', '-m', 'gpt-6.1-sol',
                        '-c', 'model_reasoning_effort="medium"', '--output-schema', str(schema), '-o', str(tmp),
                        '-i', str(sheet(n, rows)), '-'], input=ASK, text=True, capture_output=True, timeout=600)
        found = json.loads(tmp.read_text())   # 形が違えばここで止まり、次に流したときにやり直す
        out.write_text(json.dumps(found | {'ids': ids}))
        tmp.unlink()
        print(n, flush=True)
    return json.loads(out.read_text())


if __name__ == '__main__':
    rows = [p for p in load('street.json') if (p['q'] or 0) >= .6]
    parts = [rows[i:i + PER] for i in range(0, len(rows), PER)]
    parts = parts[:int(sys.argv[1])] if len(sys.argv) > 1 else parts

    def one(a):
        try:
            return judge(*a)
        except Exception as e:
            print('失敗', a[0], type(e).__name__, flush=True)

    with ThreadPoolExecutor(6) as ex:
        results = list(ex.map(one, enumerate(parts)))
    hand = load('hand.json') if (DATA / 'hand.json').exists() else {}   # 目で見て直した分 { 写真の番号: 'rich'・'plain'・'drop' }
    for part, r in zip(parts, results):
        for i, p in enumerate(part):
            p['look'] = hand.get(p['image'], None if r is None else 'drop' if i + 1 in r['drop'] else 'rich' if i + 1 in r['rich'] else 'plain')
    save('judged_street.json', [p for part in parts for p in part])
    print(collections.Counter(p['look'] for part in parts for p in part))
