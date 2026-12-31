"""Lists what is inside Pokka, the library that runs the voices Reaper, Clara and others, with its licenses,
in scripts/licenses/pokka.json. scripts/credits.py puts that in the app.

Run it when pokka/Cargo.lock changes. It needs Rust, and gets the parts from where they are published:
  python3 scripts/pokka-licenses.py
"""

import json
import re
import subprocess
from pathlib import Path

root = Path(__file__).parent.parent
phone = "aarch64-apple-ios"


def cargo(*command):
    return subprocess.run(["cargo", *command], cwd=root / "pokka", capture_output=True, text=True, check=True).stdout


# Only what ends up in the app, without the tools that build it.
used = set(re.findall(r"^(\S+) v(\S+)", cargo("tree", "--locked", "-e", "normal", "--target", phone, "--prefix", "none"), re.M))
packages = json.loads(cargo("metadata", "--locked", "--format-version", "1", "--filter-platform", phone))["packages"]


def text_of(folder):
    """Its license as the makers wrote it. MIT first, because its text names them."""
    files = [f for f in folder.iterdir() if f.is_file() and re.match(r"(licen[cs]e|copying|unlicense)", f.name, re.I)]
    files.sort(key=lambda f: ("mit" not in f.name.lower(), "apache" not in f.name.lower(), f.name))
    texts = [f.read_text(errors="replace").strip() for f in files if "unicode" in f.name.lower()]
    first = next((f.read_text(errors="replace").strip() for f in files if "unicode" not in f.name.lower()), "")
    return "\n\n".join(filter(None, [first, *texts]))


items = []
for package in packages:
    if (package["name"], package["version"]) not in used or package["source"] is None:
        continue
    folder = Path(package["manifest_path"]).parent
    text = text_of(folder)
    if not text and package["source"].startswith("git"):
        # Its license lies at the top of its project, a few folders up.
        text = next(filter(None, (text_of(above) for above in list(folder.parents)[:3])), "")
    authors = ", ".join(re.sub(r"\s*(<.*|\S+@\S+)", "", author) for author in package["authors"])
    items.append({"name": f"{package['name']} {package['version']}", "license": package["license"], "authors": authors, "text": text})
items.sort(key=lambda item: item["name"].lower())
out = root / "scripts/licenses/pokka.json"
out.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n")
print(len(items), "parts. No text of their own:", [(item["name"], item["license"]) for item in items if not item["text"]])
print("Licenses:", sorted({item["license"] for item in items}))
