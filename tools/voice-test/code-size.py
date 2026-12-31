"""Says how much each engine's code takes in the finished app, from the linker's map. Data it brings along
in its own bundles is listed too."""
import collections
import pathlib
import re
import sys

NAMES = {
    'onnxruntime': 'ONNX Runtime (Kokoro)',
    'PhononCore': 'Phonon',
    'libpokka': 'Pokka',
    'NemoTextProcessing': 'FluidAudio, its number reader',
    'FluidAudio': 'FluidAudio (Pocket)',
    'PocketVoice': 'Pocket',
    'MoreVoices': 'Pocket and Qwen3, our own part',
    'TTSKit': 'TTSKit (Qwen3)',
    'ArgmaxCore': 'TTSKit (Qwen3)',
    'KokoroPipeline': 'Kokoro Core ML',
    'KokoroTTS': 'Kokoro Core ML',
}


def owner(path):
    return next((said for part, said in NAMES.items() if part.lower() in path.lower()), 'the rest')


link_map, app = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
files, sizes, unknown = {}, collections.Counter(), collections.Counter()
part = ''
for line in link_map.read_text(errors='replace').splitlines():
    # Under "# Symbols:" comes a line with the names of the columns, which starts the same way.
    if line.startswith('# ') and line.endswith(':'):
        part = line
    elif part.startswith('# Object files') and (found := re.match(r'\[\s*(\d+)\] (.*)', line)):
        files[found[1]] = found[2]
    elif part.startswith('# Symbols') and (found := re.match(r'0x\w+\s+(0x\w+)\s+\[\s*(\d+)\]', line)):
        path = files.get(found[2], '')
        name = owner(path)
        sizes[name] += int(found[1], 16)
        if name == 'the rest':
            unknown[path.rsplit('/', 1)[-1]] += int(found[1], 16)
print('Code in the app, before compression:')
for name, size in sizes.most_common():
    print(f'  {size / 1e6:6.1f} MB  {name}')
print('Largest of the rest:', ', '.join(f'{name} {size / 1e6:.1f}' for name, size in unknown.most_common(6)))
print('Files in the app:')
for file in sorted(app.iterdir(), key=lambda one: one.name):
    size = sum(one.stat().st_size for one in [file, *file.rglob('*')] if one.is_file())
    if size > 100_000:
        print(f'  {size / 1e6:6.1f} MB  {file.name}')
