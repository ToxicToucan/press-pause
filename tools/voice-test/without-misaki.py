"""Takes MisakiSwift and KokoroG2P out of a copy of kokoro-coreml.

Only sounds the app made itself go in. KokoroG2P also brings a library that FluidAudio has too, and
Xcode refuses the same name twice.
"""

import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
package = root / "Package.swift"
text = package.read_text()


def cut(pattern: str) -> None:
    global text
    text, found = re.subn(pattern, "", text, flags=re.S)
    if found != 1:
        raise SystemExit(f"Package.swift has changed: {pattern}")


cut(r'\n        \.package\(\n            url: "https://github\.com/mattmireles/MisakiSwift",.*?\n        \),')
cut(r'\n                \.product\(name: "MisakiSwift", package: "MisakiSwift"\),')
cut(r'\n        \.library\(name: "KokoroG2P", targets: \["KokoroG2P"\]\),')
cut(r'\n        \.target\(\n            name: "KokoroG2P",.*?\n        \),')
cut(r'\n        \.binaryTarget\(\n            name: "NemoTextProcessing",.*?\n        \),')
package.write_text(text)

(root / "swift-tts/Sources/KokoroTTS/KokoroMisakiPhonemizer.swift").write_text(
    """import Foundation

/// Stands in for the real one, which the test app leaves out.
public final class KokoroMisakiPhonemizer: KokoroPhonemizer {
    public init(british: Bool) {}

    public func phonemize(_ text: String) throws -> KokoroPhonemeResult {
        throw KokoroPhonemizerError.emptyOutput
    }
}
"""
)
