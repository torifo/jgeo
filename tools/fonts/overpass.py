"""数字の書体（Overpass）の縦の寸法を直す。元のままだと、数字が行のまん中より上に寄って見える。

  uv run --with fonttools --with brotli tools/fonts/overpass.py
"""
from pathlib import Path

from fontTools.ttLib import TTFont

path = Path(__file__).resolve().parents[2] / 'src' / 'fonts' / 'overpass.woff2'
font = TTFont(path)
os2, hhea = font['OS/2'], font['hhea']
size, cap = hhea.ascent - hhea.descent, os2.sCapHeight
up, down = (size + cap) // 2, (size - cap) // 2
print('大文字の高さ', cap, '上下', (hhea.ascent, hhea.descent), '→', (up, -down))
hhea.ascent, hhea.descent = os2.sTypoAscender, os2.sTypoDescender = up, -down
os2.usWinAscent, os2.usWinDescent = up, down
font.flavor = 'woff2'
font.save(path)
