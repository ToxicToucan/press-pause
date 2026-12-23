"""Draws the made-up map in the sample game and writes src/storage/sample-map.ts.

    python3 scripts/sample-map.py [preview.png]

Needs Pillow. The picture goes into the journal and its backups, so it stays a few KB.
"""

import base64
import io
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

width, height, scale = 96, 128, 6
night, grass, leaf, stone, light, water, foam, lamp = range(8)
colors = ["#1b211d", "#2f4438", "#48634f", "#6e7a78", "#c9ccc0", "#35566b", "#8fb3bf", "#e0b45c"]

picture = Image.new("P", (width, height), grass)
picture.putpalette([int(color[at : at + 2], 16) for color in colors for at in (1, 3, 5)])
draw = ImageDraw.Draw(picture)
dice = random.Random(7)


def box(x, y, wide, high, color):
    draw.rectangle((x, y, x + wide - 1, y + high - 1), color)


for _ in range(260):  # Tufts of grass.
    picture.putpixel((dice.randrange(width), dice.randrange(height)), leaf)


def middle(y):
    """Where the river is at each height."""
    return 62 + round(5 * ((y // 6) % 4 in (1, 2)) - (y - 40) * 0.12)


# The river, from the fall behind the castle to the lake.
for y in range(30, 100):
    box(middle(y) - 5, y, 11, 1, water)
    if y % 5 == 0:
        box(middle(y) - 3 + y % 3, y, 4, 1, foam)
box(0, 100, width, 28, water)
for _ in range(34):
    box(dice.randrange(width - 5), dice.randrange(103, 127), dice.randrange(2, 6), 1, foam)

# Paths, dotted as on an old map.
for x, y in [(20 + step * 2, 70 - step) for step in range(0, 14, 2)] + [(20, y) for y in range(74, 98, 4)]:
    box(x, y, 2, 2, light)
for x in range(24, 46, 4):
    box(x, 96, 2, 2, light)

# The castle and its waterfall.
box(30, 14, 52, 24, stone)
for x in (26, 50, 76):
    box(x, 8, 12, 32, stone)
    for tooth in (0, 4, 8):
        box(x + tooth, 5, 3, 3, stone)
    box(x + 5, 16, 2, 5, night)
draw.rectangle((26, 39, 87, 40), night)
box(39, 29, 8, 10, night)
box(40, 27, 6, 2, night)
box(63, 20, 10, 22, water)
for x in (64, 67, 71):
    box(x, 20 + x % 3, 1, 21, foam)
box(61, 41, 14, 2, foam)

# The mill.
box(12, 52, 18, 16, stone)
for step in range(7):
    box(11 + step, 51 - step, 20 - step * 2, 1, light)
box(19, 60, 4, 8, night)
box(24, 55, 3, 3, lamp)

# A bridge across.
box(middle(74) - 8, 72, 17, 6, stone)
for x in range(-8, 9, 4):
    box(middle(74) + x, 72, 1, 6, night)

# The docks and a boat.
box(38, 92, 8, 26, stone)
for y in range(94, 118, 4):
    box(38, y, 8, 1, night)
box(28, 110, 18, 4, stone)
box(58, 112, 18, 3, light)
box(60, 115, 14, 2, light)
box(66, 101, 1, 11, light)
box(74, 109, 2, 3, lamp)

# The three lanterns.
for x, y in ((33, 58), (48, 88), (90, 34)):
    box(x, y, 1, 7, night)
    box(x - 1, y - 3, 3, 3, lamp)

# Trees.
for x, y in ((6, 20), (14, 28), (5, 38), (84, 54), (76, 62), (88, 68), (80, 80), (89, 88), (6, 82), (30, 80), (70, 92)):
    for step in range(5):
        box(x - step // 2 - 1, y + step, step // 2 * 2 + 3, 1, leaf)
    box(x, y + 5, 1, 2, night)

picture = picture.resize((width * scale, height * scale), Image.Resampling.NEAREST)
file = io.BytesIO()
picture.save(file, "PNG", optimize=True)
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_bytes(file.getvalue())
Path(__file__).parent.parent.joinpath("src/storage/sample-map.ts").write_text(
    "/** Drawn for this app by scripts/sample-map.py, as a PNG. */\n"
    "export const sampleMap = {\n"
    f"  width: {picture.width},\n  height: {picture.height},\n"
    f"  data: '{base64.b64encode(file.getvalue()).decode()}',\n"
    "};\n"
)
print(f"{len(file.getvalue())} bytes")
