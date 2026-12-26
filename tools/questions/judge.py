"""写真を 40 枚ずつの一覧にして、画像の読めるモデルに「手がかりが多い・ふつう・外す」を付けさせる。

使い方: judge.py [一覧の上限]   （codex の CLI を使う。途中で止めても、済んだ一覧は飛ばして続きから始める）
"""
import collections, io, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw, ImageFont

from common import DATA, load, save, session

PER = 40
FONT = ImageFont.truetype('/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc', 20)
SCHEMA = {'type': 'object', 'additionalProperties': False, 'required': ['rich', 'drop'],
          'properties': {k: {'type': 'array', 'items': {'type': 'integer'}} for k in ('rich', 'drop')}}
ASK = ('日本の道の 360 度写真の一覧です。番号つきの升目が 40 個あります。写真を見て日本のどこかを当てるゲームの問題に使います。\n'
       'rich＝場所を推理する手がかりが多いもの（看板や標識の文字、特徴のある建物・街並み、海や港、名所、特徴のある山や畑）。\n'
       'drop＝問題に使えないもの（トンネルの中、真っ暗、ひどくぶれている、屋内、両側が森や壁だけで手がかりが無い、写真が大きく欠けている、人の顔が大きく写る）。\n'
       'どちらでもないものは書かないでください。番号だけを答えてください。道具やファイルは使わず、画像だけを見て決めてください。')


def street_cell(p):
    path = DATA / 'thumb' / f"{p['image']}.jpg"
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        r = session.get(p['thumb'], timeout=40)
        im = Image.open(io.BytesIO(r.content)).convert('RGB').resize((640, 320)) if r.ok else Image.new('RGB', (640, 320))
        im.save(path, quality=82)
    return Image.open(path).resize((400, 200))


def sheet(n, rows):
    path = DATA / 'sheet' / f'street_{n:03}.jpg'
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        im = Image.new('RGB', (5 * 404, 8 * 204), (255, 255, 255))
        for i, p in enumerate(rows):
            v = street_cell(p)
            d = ImageDraw.Draw(v); d.rectangle((0, 0, 34, 26), fill=(255, 255, 0)); d.text((4, 2), str(i + 1), font=FONT, fill=(0, 0, 0))
            im.paste(v, (i % 5 * 404, i // 5 * 204))
        im.save(path, quality=84)
    return path


def judge(n, rows):
    out = DATA / 'judge' / f'street_{n:03}.json'
    if not out.exists():
        out.parent.mkdir(exist_ok=True)
        schema = DATA / 'judge' / 'schema.json'
        schema.write_text(json.dumps(SCHEMA))
        tmp = out.with_suffix('.tmp')
        subprocess.run(['codex', 'exec', '--skip-git-repo-check', '-C', str(DATA / 'sheet'), '-s', 'read-only', '-m', 'gpt-6.1-sol',
                        '-c', 'model_reasoning_effort="medium"', '--output-schema', str(schema), '-o', str(tmp),
                        '-i', str(sheet(n, rows)), '-'], input=ASK, text=True, capture_output=True, timeout=600)
        json.loads(tmp.read_text())   # 形が違えばここで止まり、次に流したときにやり直す
        tmp.rename(out)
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
    for part, r in zip(parts, results):
        for i, p in enumerate(part):
            p['look'] = None if r is None else 'drop' if i + 1 in r['drop'] else 'rich' if i + 1 in r['rich'] else 'plain'
    save('judged_street.json', [p for part in parts for p in part])
    print(collections.Counter(p['look'] for part in parts for p in part))
