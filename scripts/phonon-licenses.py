"""Lists what is inside PhononCore, the library that runs the Phonon voice, with its licenses,
in scripts/licenses/phonon-core.json. scripts/credits.py puts that in the app.

Run it when the version in pods/PhononCore.podspec changes, with a copy of
https://github.com/gradium-ai/xn-ptts at that version and the library for the iPhone:
  python3 scripts/phonon-licenses.py path/to/xn-ptts path/to/ios-arm64/libptts_ffi.a
"""

import json
import re
import subprocess
import sys
from pathlib import Path

source, library = sys.argv[1:]
features = "ptts-ffi/accelerate,ptts-ffi/kai"
told = subprocess.run(
    ["cargo", "metadata", "--format-version", "1", "--filter-platform", "aarch64-apple-ios", "--features", features],
    cwd=source, capture_output=True, text=True, check=True,
)
data = json.loads(told.stdout)
packages = {package["id"]: package for package in data["packages"]}
nodes = {node["id"]: node for node in data["resolve"]["nodes"]}

# Everything it could use, without what is only for its tests and its building.
used, left = set(), [key for key, package in packages.items() if package["name"] == "ptts-ffi"]
while left:
    key = left.pop()
    if key not in used:
        used.add(key)
        left += [dep["pkg"] for dep in nodes[key]["deps"] if any(kind["kind"] is None for kind in dep["dep_kinds"])]

# Of those, what is really in the library: its names are in the symbols, or its files in the messages.
symbols = subprocess.run(["llvm-nm", "--defined-only", library], capture_output=True, text=True).stdout
named = set()
for size, name in re.findall(r"(\d+)([a-z_][a-z0-9_]*)", symbols):
    named.add(name[: int(size)])
raw = Path(library).read_bytes()
kept = r"(licen[cs]e|copying|unlicense|notice)"


def is_inside(package):
    if f"{package['name']}-{package['version']}/".encode() in raw or package["name"] == "ptts-ffi":
        return True
    return any(
        target["name"].replace("-", "_") in named and {"lib", "rlib"} & set(target["kind"]) for target in package["targets"]
    )


def text_of(folder):
    """The shortest of the licenses to choose from, and what always comes with it."""
    files = [file for file in sorted(folder.iterdir()) if file.is_file() and re.match(kept, file.name, re.I)]
    notices = [file for file in files if re.match("notice", file.name, re.I)]
    choices = [file for file in files if file not in notices]
    mit = [file for file in choices if "mit" in file.name.lower()]
    picked = (mit or sorted(choices, key=lambda file: file.stat().st_size))[:1]
    return "\n\n".join(file.read_text(errors="replace").replace("\r\n", "\n").strip() for file in picked + notices)


items = []
for key in used:
    package = packages[key]
    if not is_inside(package):
        continue
    folder = Path(package["manifest_path"]).parent
    text = text_of(folder) or (text_of(Path(source)) if folder.is_relative_to(Path(source).resolve()) else "")
    authors = ", ".join(re.sub(r"\s*<.*", "", author) for author in package["authors"])
    items.append({"name": f"{package['name']} {package['version']}", "license": package["license"], "authors": authors, "text": text})
    if package["name"] == "xn":
        third = folder / "third_party/kleidiai/LICENSES"
        for file in sorted(third.iterdir()):
            items.append({"name": f"KleidiAI ({file.stem})", "license": file.stem, "authors": "Arm Limited", "text": file.read_text().strip()})
items.sort(key=lambda item: item["name"].lower())
out = Path(__file__).parent / "licenses/phonon-core.json"
out.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n")
print(len(items), "parts. No text of their own:", [(item["name"], item["license"]) for item in items if not item["text"]])
print("Licenses:", sorted({item["license"] for item in items}))
