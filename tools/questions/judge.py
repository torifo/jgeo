"""写真を 24 枚ずつの一覧にして、画像の読めるモデルに「手がかりが多い・ふつう・外す」を付けさせる（codex の CLI を使う）。

判定は写真の番号ごとに looks.json に残す。途中で止めても、写真を足しても、まだの分だけを見る。
1 枚を、並びとモデルを替えて 2 回見る。どちらかが「外す」なら使わず、どちらも「手がかりが多い」なら多いとする。
"""
import collections, io, json, random, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from common import DATA, load, save, session

PER = 24
PASSES = [('gpt-6.1-sol', 'medium'), ('gpt-6.3-astra', 'low')]
FONT = ImageFont.truetype('/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc', 20)
SCHEMA = {'type': 'object', 'additionalProperties': False, 'required': ['rich', 'drop'],
          'properties': {k: {'type': 'array', 'items': {'type': 'integer'}} for k in ('rich', 'drop')}}
ASK = ('日本の道や観光地の 360 度写真の一覧です。番号つきの升目が 24 個あります（最後の一覧は少ないことがあります）。写真を見て日本のどこかを当てるゲームの問題に使います。\n'
       'drop＝問題に使えないもの：\n'
       '・撮った人の手、指、頭、体、傘、荷物が、景色を大きく隠している（下の端に車の屋根や帽子が少し写るだけなら使える）\n'
       '・人の顔や姿が、すぐ近くに大きく写っている\n'
       '・船や乗り物の中、建物や店の中、地下、トンネルの中\n'
       '・真っ暗、ひどいぼけやぶれ、写真が大きく欠けている\n'
       '・まわりが森や壁や草や海だけで、場所を考える材料が無い\n'
       'rich＝場所を推理する手がかりが多いもの（看板や標識の文字、特徴のある建物や街並み、港、名所、特徴のある山や畑）。\n'
       'どちらでもないものは書かないでください。番号だけを答えてください。道具やファイルは使わず、画像だけを見て決めてください。')


def cell(p):
    path = DATA / 'thumb' / f"{p['image']}.jpg"
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        r = session.get(p['thumb'], timeout=40)
        im = Image.open(io.BytesIO(r.content)).convert('RGB').resize((640, 320)) if r.ok else Image.new('RGB', (640, 320))
        im.save(path, quality=82)
    return Image.open(path)


def sheet(rows, cols, path):
    """番号つきの一覧の絵。1 枚の幅は 2,016 を列の数で割った大きさ"""
    w, h = 2016 // cols, 1008 // cols
    im = Image.new('RGB', (cols * w, -(-len(rows) // cols) * h), (255, 255, 255))
    for i, p in enumerate(rows):
        v = cell(p).resize((w - 4, h - 4))
        d = ImageDraw.Draw(v); d.rectangle((0, 0, 40, 26), fill=(255, 255, 0)); d.text((4, 2), str(i + 1), font=FONT, fill=(0, 0, 0))
        im.paste(v, (i % cols * w, i // cols * h))
    im.save(path, quality=84)


def judge(model, effort, rows):
    with tempfile.TemporaryDirectory() as d:
        look, schema, out = Path(d, 'look.jpg'), Path(d, 'schema.json'), Path(d, 'out.json')
        sheet(rows, 4, look); schema.write_text(json.dumps(SCHEMA))
        subprocess.run(['codex', 'exec', '--skip-git-repo-check', '-C', d, '-s', 'read-only', '-m', model, '-c', f'model_reasoning_effort="{effort}"',
                        '--output-schema', str(schema), '-o', str(out), '-i', str(look), '-'], input=ASK, text=True, capture_output=True, timeout=600)
        v = json.loads(out.read_text())   # 形が違えばここで止まり、次に流したときにやり直す
    return {p['image']: 'drop' if i in v['drop'] else 'rich' if i in v['rich'] else 'plain' for i, p in enumerate(rows, 1)}


def main():
    looks = load('looks.json') if (DATA / 'looks.json').exists() else {}
    rows = [p for p in load('street.json') if (p['q'] or 0) >= .6]
    for n, (model, effort) in enumerate(PASSES):
        left = [p for p in rows if len(v := looks.get(p['image'], [])) == n and 'drop' not in v]
        random.Random(n).shuffle(left)
        parts = [left[i:i + PER] for i in range(0, len(left), PER)]
        print(model, effort, '写真', len(left), '一覧', len(parts), flush=True)
        with ThreadPoolExecutor(8) as ex:
            for done in as_completed([ex.submit(judge, model, effort, part) for part in parts]):
                try:
                    found = done.result()
                except Exception as e:
                    print('失敗', type(e).__name__, flush=True)
                    continue
                for image, look in found.items():
                    looks.setdefault(image, []).append(look)
                save('looks.json', looks)

    hand = load('hand.json') if (DATA / 'hand.json').exists() else {}   # 目で見て直した分 { 写真の番号: 'rich'・'plain'・'drop' }
    for p in rows:
        v = looks.get(p['image'], [])
        p['votes'] = v.count('rich')   # 「手がかりが多い」と見た回数。ふつうの写真どうしの順番に使う
        p['look'] = hand.get(p['image']) or ('drop' if 'drop' in v else None if len(v) < len(PASSES) else 'rich' if set(v) == {'rich'} else 'plain')
    save('judged_street.json', rows)
    print(collections.Counter(p['look'] for p in rows))


if __name__ == '__main__':
    main()
