"""Downloads the voices Listen offers and checks that they are still the files the app expects."""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

packs = json.loads((Path(__file__).parent.parent / "src/domain/voice-packs.json").read_text())
changed = []
for pack in packs.values():
    digest, size = hashlib.sha256(), 0
    with urllib.request.urlopen(pack["url"], timeout=60) as file:
        while piece := file.read(1 << 20):
            digest.update(piece)
            size += len(piece)
    same = (size, digest.hexdigest()) == (pack["bytes"], pack["sha256"])
    print(pack["label"], size, digest.hexdigest(), "ok" if same else "CHANGED")
    if not same:
        changed.append(pack["label"])
if changed:
    sys.exit(f"::error::Not the file the app expects: {', '.join(changed)}")
