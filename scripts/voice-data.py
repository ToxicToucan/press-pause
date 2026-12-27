"""Builds the small files in assets/voices that the downloadable voices need.

words.txt      CMU Pronouncing Dictionary, BSD style license, first way to say each word.
letters.bin    g2p_en's network for words that aren't in it, Apache-2.0, stored in 8 bits.
<voice>.bin    the sound of each speaker, from the voices' own files, stored in 16 bits.

  python3 scripts/voice-data.py cmudict.js checkpoint20.npz kitten-voices.npz kokoro-voices.npz
"""
import re
import sys

import numpy as np

words_js, letters, kitten, kokoro = sys.argv[1:]
out = 'assets/voices/'

lines = []
for word, phones in re.findall(r'^  "?([^"\n]+?)"?: "([A-Z0-2 ]+)",?$', open(words_js).read(), re.M):
    if '(' not in word:
        lines.append(f'{word} {phones}')
with open(out + 'words.txt', 'w') as file:
    file.write('\n' + '\n'.join(lines) + '\n')


def pack(arrays, kind):
    """Each one is a 32-bit float to multiply by, then its whole numbers, padded to 4 bytes."""
    top = np.iinfo(kind).max
    for a in arrays:
        a = np.asarray(a, 'f4').ravel()
        scale = np.abs(a).max() / top
        data = np.float32(scale).tobytes() + np.round(a / scale).astype(kind).tobytes()
        yield data + b'\0' * (-len(data) % 4)


net = np.load(letters)
order = ['enc_emb', 'enc_w_ih', 'enc_w_hh', 'enc_b_ih', 'enc_b_hh',
         'dec_emb', 'dec_w_ih', 'dec_w_hh', 'dec_b_ih', 'dec_b_hh', 'fc_w', 'fc_b']
print([(k, net[k].shape) for k in order])
with open(out + 'letters.bin', 'wb') as file:
    file.write(b''.join(pack((net[k] for k in order), 'i1')))

small, large = np.load(kitten), np.load(kokoro)
for name, source, key in [('bella', small, 'expr-voice-2-f'), ('hugo', small, 'expr-voice-4-m'),
                          ('heart', large, 'af_heart'), ('michael', large, 'am_michael'),
                          ('emma', large, 'bf_emma'), ('isabella', large, 'bf_isabella'),
                          ('george', large, 'bm_george'), ('fable', large, 'bm_fable')]:
    with open(f'{out}{name}.bin', 'wb') as file:
        file.write(b''.join(pack([source[key]], 'i2')))
print(len(lines), 'words')
