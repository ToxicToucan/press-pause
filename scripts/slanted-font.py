"""Makes assets/fonts/slant-pixel, the slanted letters for words in *italics*.

Fusion Pixel has no slanted style. This redraws its letters on the same 12 pixel grid with the upper
rows moved to the right, so every pixel stays as sharp as in the font itself. Its license, the SIL Open
Font License, lets the result carry any name but "Fusion Pixel". Letters outside the ranges below,
such as kanji, are left out and show upright.

Needs `pip install fonttools`. Run it from the project's folder: python3 scripts/slanted-font.py
"""

from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

folder = Path('assets/fonts')
source = TTFont(folder / 'fusion-pixel/fusion-pixel-12px-proportional-ja.ttf')
name = 'Slant Pixel 12'
pixel = source['head'].unitsPerEm // 12
ranges = [
    (0x20, 0x7E),  # Latin
    (0xA0, 0x24F),
    (0x370, 0x3FF),  # Greek
    (0x400, 0x45F),  # Cyrillic
    (0x1E00, 0x1EFF),
    (0x2010, 0x2044),  # Quotes and dashes
    (0x20AC, 0x20AC),
    (0x2190, 0x2193),
    (0x3041, 0x30FF),  # Kana
]
# How many rows go up before a letter moves one more pixel over.
steep = 3


def outlines(glyph):
    """The corners of each outline. Every edge in this font is flat or upright."""
    pen = DecomposingRecordingPen(glyphs)
    glyph.draw(pen)
    found, corners = [], []
    for step, points in pen.value:
        if step == 'moveTo':
            corners = [points[0]]
        elif step == 'lineTo':
            corners.append(points[0])
        elif step in ('closePath', 'endPath'):
            found.append(corners)
        else:
            raise ValueError(f'A curve in a pixel font: {step}')
    return found


def filled(shape, x, y):
    """Whether the middle of a pixel is inside, by how often the outlines go around it."""
    around = 0
    for corners in shape:
        for (x1, y1), (x2, y2) in zip(corners, corners[1:] + corners[:1]):
            if x1 == x2 and x1 > x and min(y1, y2) < y < max(y1, y2):
                around += 1 if y2 > y1 else -1
    return around != 0


def slanted(glyph):
    shape = outlines(glyph)
    pen = TTGlyphPen(None)
    if not shape:
        return pen.glyph(), 0
    xs = [x for corners in shape for x, _ in corners]
    ys = [y for corners in shape for _, y in corners]
    if any(value % pixel for value in xs + ys):
        raise ValueError('A letter off the grid')
    left = []
    for row in range(min(ys) // pixel, max(ys) // pixel):
        move = row // steep
        start = None
        for column in range(min(xs) // pixel, max(xs) // pixel + 1):
            on = filled(shape, (column + 0.5) * pixel, (row + 0.5) * pixel)
            if on and start is None:
                start = column
            if not on and start is not None:
                x1, x2 = (start + move) * pixel, (column + move) * pixel
                y1, y2 = row * pixel, (row + 1) * pixel
                pen.moveTo((x1, y1))
                pen.lineTo((x1, y2))
                pen.lineTo((x2, y2))
                pen.lineTo((x2, y1))
                pen.closePath()
                left.append(x1)
                start = None
    return pen.glyph(), min(left)


glyphs = source.getGlyphSet()
cmap = {
    code: glyph
    for code, glyph in source.getBestCmap().items()
    if any(first <= code <= last for first, last in ranges)
}
order = ['.notdef', *sorted(set(cmap.values()) - {'.notdef'})]
drawn, widths = {}, {}
for glyph in order:
    drawn[glyph], left = slanted(glyphs[glyph])
    widths[glyph] = (source['hmtx'][glyph][0], left)

font = FontBuilder(source['head'].unitsPerEm, isTTF=True)
font.setupGlyphOrder(order)
font.setupCharacterMap(cmap)
font.setupGlyf(drawn)
font.setupHorizontalMetrics(widths)
head, os2 = source['hhea'], source['OS/2']
font.setupHorizontalHeader(ascent=head.ascent, descent=head.descent, lineGap=head.lineGap)
font.setupNameTable(
    {
        'copyright': source['name'].getDebugName(0) + ' Slanted letters made from it for Press Pause.',
        'familyName': name,
        'styleName': 'Regular',
        'uniqueFontIdentifier': f'{name}; {source["name"].getDebugName(5)}',
        'fullName': name,
        'psName': name.replace(' ', ''),
        'version': source['name'].getDebugName(5),
        'licenseDescription': source['name'].getDebugName(13) or '',
        'licenseInfoURL': 'https://openfontlicense.org',
    }
)
font.setupOS2(
    sTypoAscender=os2.sTypoAscender,
    sTypoDescender=os2.sTypoDescender,
    sTypoLineGap=os2.sTypoLineGap,
    usWinAscent=os2.usWinAscent,
    usWinDescent=os2.usWinDescent,
    sxHeight=os2.sxHeight,
    sCapHeight=os2.sCapHeight,
)
font.setupPost()
# The same font gives the same file.
font.font['head'].created = font.font['head'].modified = source['head'].modified
font.font.recalcTimestamp = False
out = folder / 'slant-pixel'
out.mkdir(exist_ok=True)
font.save(out / 'slant-pixel-12px.ttf')
print(f'{len(order)} letters, {(out / "slant-pixel-12px.ttf").stat().st_size // 1024} KB')
