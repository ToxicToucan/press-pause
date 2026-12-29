"""Writes assets/console-logos.json from logos.mjs, with every letter as a shape, so iOS draws them the same.

Needs Node and `pip install fonttools`.
"""
import json
import math
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

from fontTools.misc.transform import Identity, Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

here = Path(__file__).parent
root = here.parent.parent
font = TTFont(root / "assets/fonts/DepartureMono-Regular.otf")
glyphs, letters, em = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
colors = {"currentColor": "ink", "var(--p1)": "accent", "var(--p2)": "paper", "var(--p3)": "ink"}


def round_number(value):
    return f"{value:.2f}".rstrip("0").rstrip(".")


def moved(text):
    now = Identity
    for name, inside in re.findall(r"(\w+)\(([^)]*)\)", text or ""):
        n = [float(part) for part in re.split(r"[ ,]+", inside.strip())]
        if name == "translate":
            now = now.translate(n[0], n[1] if len(n) > 1 else 0)
        elif name == "scale":
            now = now.scale(n[0], n[1] if len(n) > 1 else n[0])
        elif name == "rotate":
            x, y = n[1:] if len(n) > 1 else (0, 0)
            now = now.translate(x, y).rotate(math.radians(n[0])).translate(-x, -y)
        elif name == "skewX":
            now = now.transform(Transform(1, 0, math.tan(math.radians(n[0])), 1, 0, 0))
        else:
            raise ValueError(name)
    return now


def path_of(node, tag):
    get = lambda key: float(node.get(key, 0))
    if tag == "path":
        return node.get("d"), Identity
    if tag == "rect":
        x, y, w, h = (round_number(get(key)) for key in ("x", "y", "width", "height"))
        return f"M{x} {y}h{w}v{h}h-{w}z", Identity
    if tag == "circle":
        x, y, r = get("cx"), get("cy"), get("r")
        n = round_number
        return f"M{n(x - r)} {n(y)}a{n(r)} {n(r)} 0 1 0 {n(2 * r)} 0a{n(r)} {n(r)} 0 1 0 -{n(2 * r)} 0z", Identity
    if tag == "text":
        names = [letters[ord(letter)] for letter in node.text]
        wide = sum(glyphs[name].width for name in names)
        size = get("font-size")
        length = get("textLength") or wide * size / em
        start = get("x") - (length / 2 if node.get("text-anchor") == "middle" else 0)
        # Baked in with two decimals, so no shape needs a matrix of its own.
        at = Identity.translate(start, get("y")).scale(length / wide, -size / em)
        pen, along = SVGPathPen(glyphs, round_number), 0
        for name in names:
            glyphs[name].draw(TransformPen(pen, at.translate(along, 0)))
            along += glyphs[name].width
        return pen.getCommands(), Identity
    raise ValueError(tag)


def shapes_of(node, at, given):
    tag = node.tag
    style = {**given, **{key: node.get(key) for key in ("fill", "stroke", "stroke-width", "fill-rule") if node.get(key)}}
    style["opacity"] = given["opacity"] * float(node.get("opacity", 1))
    at = at.transform(moved(node.get("transform")))
    if tag in ("svg", "g"):
        return [shape for child in node for shape in shapes_of(child, at, style)]
    d, _ = path_of(node, tag)
    if not d:
        return []
    shape = {"d": d}
    if at != Identity:
        shape["at"] = [round(value, 4) for value in at]
    fill, stroke = style.get("fill", "currentColor"), style.get("stroke")
    if fill != "none":
        shape["fill"] = colors.get(fill, fill)
    if stroke:
        shape |= {"stroke": colors.get(stroke, stroke), "wide": float(style.get("stroke-width", 1))}
    if style.get("fill-rule"):
        shape["evenOdd"] = True
    if style["opacity"] != 1:
        shape["opacity"] = style["opacity"]
    return [shape]


def bake(logo):
    width, height, body = logo[:3]
    tree = ET.fromstring(f"<svg>{body}</svg>")
    merged = []
    for shape in shapes_of(tree, Identity, {"opacity": 1}):
        last = merged[-1] if merged else None
        # Neighbors that look alike become one, because fewer shapes draw faster.
        if last and "at" not in shape and "stroke" not in shape and {**last, "d": ""} == {**shape, "d": ""}:
            last["d"] += shape["d"]
        else:
            merged.append(shape)
    return {"width": width, "height": height, "shapes": merged}


node = "import('./logos.mjs').then((all) => console.log(JSON.stringify({ ...all })))"
drawn = json.loads(subprocess.check_output(["node", "-e", node], cwd=here))
baked = {kind: {name: bake(logo) for name, logo in drawn[kind].items()} for kind in ("logos", "shortLogos")}
(root / "assets/console-logos.json").write_text(json.dumps(baked, separators=(",", ":")) + "\n")
print({kind: len(some) for kind, some in baked.items()})
