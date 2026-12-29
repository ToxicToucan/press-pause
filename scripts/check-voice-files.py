"""Downloads the voices Listen offers and checks that they are still the files the app expects."""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

packs = json.loads((Path(__file__).parent.parent / "src/domain/listen/voice-packs.json").read_text())
changed = []
for pack in packs.values():
    # A voice of many files lists each of them, and its own address is where theirs begin.
    for part in pack.get("files", [pack]):
        name = f"{pack['label']} {part.get('path', '')}".strip()
        digest, size = hashlib.sha256(), 0
        with urllib.request.urlopen(part.get("url") or pack["url"] + part["path"], timeout=60) as file:
            while piece := file.read(1 << 20):
                digest.update(piece)
                size += len(piece)
        same = (size, digest.hexdigest()) == (part["bytes"], part["sha256"])
        print(name, size, digest.hexdigest(), "ok" if same else "CHANGED", flush=True)
        if not same:
            changed.append(name)
if changed:
    sys.exit(f"::error::Not the file the app expects: {', '.join(changed)}")
