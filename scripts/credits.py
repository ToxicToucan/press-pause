"""Lists the packages inside the built app with their licenses, in assets/credits.json, for More > Credits.

Run it after adding or updating a package:
  npx expo export --platform ios --source-maps --no-bytecode --output-dir /tmp/exp && python3 scripts/credits.py /tmp/exp
"""

import json
import re
import subprocess
import sys
from pathlib import Path

root = Path(__file__).parent.parent
modules = root / "node_modules"


def packages_in(value):
    """Every package whose code is in a source map."""
    for part in value.get("sections", []):
        yield from packages_in(part["map"])
    for source in value.get("sources", []):
        if "node_modules/" in source:
            path = source[source.rindex("node_modules/") + 13 :].split("/")
            yield "/".join(path[:2]) if path[0].startswith("@") else path[0]


names = set()
for file in Path(sys.argv[1]).rglob("*.map"):
    names.update(packages_in(json.loads(file.read_text())))
linked = subprocess.run(
    ["npx", "expo-modules-autolinking", "resolve", "-p", "apple", "--json"], cwd=root, capture_output=True, text=True, check=True
)
names.update(module["packageName"] for module in json.loads(linked.stdout)["modules"])
names.update(json.loads((root / "package.json").read_text())["dependencies"])

texts, missing = [], []


def text_of(text):
    text = text.replace("\r\n", "\n").strip()
    if text not in texts:
        texts.append(text)
    return texts.index(text)


third = (root / "THIRD-PARTY.md").read_text()
mit = text_of(third[third.index("Permission is hereby granted") : third.index("## Packages")])
apache = text_of((root / "assets/voices/APACHE-2.0.txt").read_text())
bsd = text_of((root / "scripts/licenses/BSD-3-Clause.txt").read_text())
boost = text_of((root / "scripts/licenses/BSL-1.0.txt").read_text())
by = text_of((root / "scripts/licenses/CC-BY-4.0.txt").read_text())
by_name = {"MIT": mit, "Apache-2.0": apache, "BSD-3-Clause": bsd}


def item(name, license, text=None):
    return {"name": name, "license": license, **({} if text is None else {"text": text})}


def file(path):
    return text_of((root / path).read_text())


letters = [
    item("Departure Mono", "Helena Zhang, SIL Open Font License 1.1", file("assets/fonts/DepartureMono-LICENSE.txt")),
    item("Fusion Pixel", "TakWolf, SIL Open Font License 1.1", file("assets/fonts/fusion-pixel/OFL.txt")),
    item("Slant Pixel 12", "Made from Fusion Pixel, SIL Open Font License 1.1", file("assets/fonts/slant-pixel/OFL.txt")),
    item("Ark Pixel", "Part of Fusion Pixel", file("assets/fonts/fusion-pixel/ark-pixel.txt")),
    item("Cubic 11", "Part of Fusion Pixel", file("assets/fonts/fusion-pixel/cubic-11.txt")),
    item("Galmuri", "Part of Fusion Pixel", file("assets/fonts/fusion-pixel/galmuri.txt")),
    item("IBM Plex Mono", "IBM Corp., SIL Open Font License 1.1", file("node_modules/@expo-google-fonts/ibm-plex-mono/LICENSE_FONT")),
    item("GNU Unifont", "Roman Czyborra, Paul Hardy and others, for the pixel emoji", file("assets/pixel-emoji/OFL.txt")),
]
voices = [
    item("CMU Pronouncing Dictionary", "Carnegie Mellon University", file("assets/voices/CMUDICT-LICENSE.txt")),
    item("g2p_en", "Kyubyong Park and Jongseok Park, Apache License 2.0", apache),
    item("Kokoro-82M", "hexgrad, converted to Core ML by Matt Mireles, Apache License 2.0", apache),
    item("Phonon 31M", "Gradium, Apache License 2.0", apache),
    item("Pocket TTS", "Kyutai, converted to Core ML by FluidInference, CC BY 4.0", by),
    item("Pokka Mini", "bgub, Apache License 2.0", apache),
    item(
        "Pokka's voices",
        "Clara, Arthur, Dean and June from the CSTR VCTK Corpus, University of Edinburgh. Oliver from Hi-Fi TTS, "
        "Evelina Bakhturina and others. Walter from LibriSpeech, Vassil Panayotov and others, enhanced by Kyutai. "
        "All CC BY 4.0. Stuart and Grace are CC0. Reaper and Narrator are Press Pause's own",
        by,
    ),
    item(
        "Pocket's voices",
        "Vera, Charles, Paul and Eve from the CSTR VCTK Corpus, University of Edinburgh, CC BY 4.0. "
        "Caro, Peter and Bill from volunteers of LibriVox, CC0",
        by,
    ),
]
themes = third[third.index("## Theme colors") : third.index("### MIT License")]
colors = [
    item(name, about.replace("(c) ", "").replace("[readme](https://github.com/morhetz/gruvbox)", "readme"), mit)
    for name, about in re.findall(r"^- ([^:]+): (.+)$", themes, re.M)
]

# Parts of React Native that come as finished code, from their own projects.
packages = [
    item("Boost", "Boost Software License 1.0", boost),
    item("Double Conversion", "Copyright 2006-2011 the V8 project authors", bsd),
    item("fast_float", "Copyright 2021 The fast_float authors, MIT", mit),
    item("{fmt}", "Copyright 2012 - present Victor Zverovich and {fmt} contributors, MIT", mit),
    item("Folly", "Copyright Meta Platforms, Inc. and affiliates, Apache License 2.0", apache),
    item("glog", "Copyright 2008 Google Inc.", bsd),
    item("Hermes", "Copyright Meta Platforms, Inc. and affiliates, MIT", mit),
    item("SocketRocket", "Copyright 2016-present Facebook, Inc.", bsd),
    item("SQLite", "Public domain"),
    item("kokoro-coreml", "Matt Mireles, its part that runs Kokoro, Apache License 2.0", apache),
    item("FluidAudio", "FluidInference, its part for Pocket TTS, Apache License 2.0", apache),
    # What pdf.js brings for scanned pages. Only in the Windows app and the browser.
    item("JBIG2 decoder", "PDFium, for PDFs on a PC", file("node_modules/pdfjs-dist/wasm/LICENSE_JBIG2")),
    item("OpenJPEG", "For PDFs on a PC", file("node_modules/pdfjs-dist/wasm/LICENSE_OPENJPEG")),
    item("qcms", "Mozilla Corporation, for PDFs on a PC", file("node_modules/pdfjs-dist/wasm/LICENSE_QCMS")),
]
for name in sorted(names):
    folder = modules / name
    if not (folder / "package.json").exists():
        continue  # one of this app's own modules
    about = json.loads((folder / "package.json").read_text())
    own = next((f for f in sorted(folder.iterdir()) if re.match(r"(licen[cs]e|copying)(\.|-|$)", f.name, re.I) and f.is_file()), None)
    license = about.get("license")
    if isinstance(license, dict):
        license = license.get("type")
    text = text_of(own.read_text(errors="replace")) if own else by_name.get(license)
    if text is None:
        missing.append(name)
    if not own:
        author = about.get("author")
        author = author.get("name") if isinstance(author, dict) else author
        if author:
            license += ", " + re.sub(r"\s*[<(].*", "", author)
        elif name.startswith("@react-native/"):
            license += ", copyright Meta Platforms, Inc. and affiliates"
    packages.append(item(name, license or "Its own license", text))


# The libraries that run Phonon and Pokka are finished files, each made from all of these.
def parts_of(library):
    return [
        item(part["name"], ", ".join(filter(None, [part["authors"], part["license"]])), text_of(part["text"]) if part["text"] else mit)
        for part in json.loads((root / f"scripts/licenses/{library}.json").read_text())
    ]


phonon, pokka = parts_of("phonon-core"), parts_of("pokka")
packages.sort(key=lambda p: p["name"].lstrip("@{").lower())
groups = [
    {"title": "Letters and emoji", "items": letters},
    {"title": "Voices", "items": voices},
    {"title": "Inside Phonon", "items": phonon},
    {"title": "Inside Pokka", "items": pokka},
    {"title": "Theme colors", "items": colors},
    {"title": "Code", "items": packages},
]
out = root / "assets" / "credits.json"
out.write_text(json.dumps({"groups": groups, "texts": texts}, ensure_ascii=False, indent=1) + "\n")
print([len(g["items"]) for g in groups], len(texts), "texts. No license text:", missing)
