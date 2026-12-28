"""Makes the small sounds in assets/sounds, such as a rustle when a game is picked up.

They are worked out here from noise and a few soft tones. Nothing is recorded or taken from anyone
else, so they are ours. The same script always gives the same files.

  python3 scripts/sounds.py
"""

import wave
from pathlib import Path

import numpy as np

rate = 44100
out = Path(__file__).parent.parent / "assets/sounds"


def seconds(length):
    return np.arange(int(length * rate)) / rate


def band(sound, low, high, soft=0.35):
    """Keeps what is between two pitches, with edges `soft` octaves wide so nothing rings."""
    # Quiet on both sides, or what starts at once would come back at the end.
    quiet = int(0.05 * rate)
    whole = np.pad(sound, quiet)
    pitch = np.fft.rfftfreq(len(whole), 1 / rate)
    octave = np.log2(np.maximum(pitch, 1))
    up = 1 / (1 + np.exp(-(octave - np.log2(low)) / soft * 4))
    down = 1 / (1 + np.exp((octave - np.log2(high)) / soft * 4))
    return np.fft.irfft(np.fft.rfft(whole) * up * down, len(whole))[quiet:-quiet]


def hump(length, top, ends=2.0):
    """Rises to its loudest at `top`, from 0 to 1, and falls away slowly."""
    at = np.linspace(0, 1, int(length * rate))
    return np.where(at < top, np.sin(np.pi / 2 * at / top) ** 2, np.cos(np.pi / 2 * (at - top) / (1 - top)) ** ends)


def wander(random, length, times):
    """A line that goes up and down slowly between 0 and 1, about so many times a second."""
    knots = random.random(max(4, int(length * times) + 3))
    at = np.linspace(0, len(knots) - 1.001, int(length * rate))
    part = at % 1
    part = part * part * (3 - 2 * part)
    return knots[at.astype(int)] * (1 - part) + knots[at.astype(int) + 1] * part


def crinkle(random, shape, many, low, high):
    """Paper: many tiny folds that give way, a few of them louder. `shape` says when most of them do."""
    size = len(shape)
    folds = np.zeros(size)
    count = random.poisson(many * size / rate)
    places = random.choice(size, count, p=shape / shape.sum())
    np.add.at(folds, places, random.choice([-1, 1], count) * random.pareto(2.6, count).clip(0, 5))
    grain = random.normal(size=int(0.006 * rate)) * np.exp(-seconds(0.006) / 0.0014)
    return band(np.convolve(folds, grain)[:size], low, high)


def rub(random, length, start, end, grain=38):
    """One thing sliding over another. It starts at one pitch and ends at another."""
    size = int(length * rate)
    noise = random.normal(size=size)
    at = np.linspace(0, 1, size)
    low, high = (band(noise, pitch * 0.6, pitch * 1.7) for pitch in (start, end))
    low, high = low / low.std(), high / high.std()
    return (low * np.cos(at * np.pi / 2) + high * np.sin(at * np.pi / 2)) * (0.55 + 0.45 * wander(random, length, grain))


def tap(random, length, pitches, fade):
    """Something light and hollow, such as a cardboard box, is put down."""
    at = seconds(length)
    tone = sum(
        loud * np.sin(2 * np.pi * pitch * at * (1 + 0.04 * np.exp(-at / 0.01))) * np.exp(-at / (fade * short))
        for pitch, loud, short in pitches
    )
    touch = band(random.normal(size=len(at)), 500, 2600)
    touch *= np.exp(-at / 0.009) / touch.std()
    return (tone + 0.28 * touch) * np.minimum(1, at / 0.0015)


def mix(length, *parts):
    """Each part is a sound, how loud, and when it starts."""
    whole = np.zeros(int(length * rate))
    for sound, loud, start in parts:
        first = int(start * rate)
        piece = sound[: len(whole) - first]
        whole[first : first + len(piece)] += piece * loud
    return whole


def even(sound):
    """Every part as loud as the others before they are mixed."""
    return sound / np.sqrt(np.mean(sound**2))


def lift(random, change):
    shape = hump(0.2, 0.3)
    paper = even(crinkle(random, shape + 1e-6, 520, 1500, 6500) * shape)
    return mix(0.24, (paper, 1, 0), (even(rub(random, 0.2, 700 * change, 1300 * change) * shape), 0.7, 0))


def slide(random, change):
    length = 0.2
    shape = hump(length, 0.35)
    return mix(length, (even(rub(random, length, 1150 * change, 800 * change) * shape), 1, 0))


def drop(random, change):
    box = [(190 * change, 0.6, 1), (410 * change, 0.8, 0.75), (730 * change, 0.4, 0.5)]
    shape = hump(0.09, 0.2)
    paper = even(crinkle(random, shape + 1e-6, 500, 1400, 5000) * shape)
    return mix(0.24, (even(tap(random, 0.22, box, 0.03)), 1, 0), (paper, 0.22, 0.012))


def turn(random, change):
    shape = hump(0.17, 0.55)
    box = [(260 * change, 1, 1), (560 * change, 0.6, 0.7)]
    return mix(
        0.32,
        (even(rub(random, 0.17, 800 * change, 1700 * change) * shape), 0.8, 0),
        (even(tap(random, 0.14, box, 0.022)), 0.75, 0.15),
    )


def toss(random, change):
    shape = hump(0.42, 0.25, 1.4) * (0.35 + 0.65 * wander(random, 0.42, 14))
    paper = even(crinkle(random, shape + 1e-6, 1500, 1100 * change, 6000) * (0.4 + shape))
    box = [(150 * change, 1, 1), (330 * change, 0.6, 0.7)]
    return mix(0.52, (paper * hump(0.42, 0.12, 1), 1, 0), (even(tap(random, 0.13, box, 0.028)), 0.5, 0.36))


def fold(random, change, start, end, top):
    shape = hump(0.22, top)
    paper = even(crinkle(random, shape + 1e-6, 380, 1500, 5500) * shape)
    return mix(0.24, (even(rub(random, 0.22, start * change, end * change) * shape), 1, 0), (paper, 0.45, 0))


def page(random, change, start, end):
    """A sheet of paper that is pulled over a desk."""
    shape = hump(0.3, 0.4)
    air = even(rub(random, 0.3, start * change, end * change, 22) * shape)
    return mix(0.32, (air, 1, 0), (even(crinkle(random, shape + 1e-6, 220, 2000, 6500) * shape), 0.35, 0))


def file(random, change):
    """A sheet that is slipped into a folder and reaches the bottom."""
    shape = hump(0.2, 0.6)
    card = [(300 * change, 1, 1), (640 * change, 0.6, 0.6)]
    return mix(
        0.34,
        (even(rub(random, 0.2, 1900 * change, 1200 * change, 26) * shape), 1, 0),
        (even(tap(random, 0.12, card, 0.016)), 0.65, 0.185),
    )


def tick(random, change):
    """Two short strokes of a pencil."""
    one, two = (rub(random, length, 1700 * change, 2500 * change, 120) * hump(length, 0.4) for length in (0.055, 0.1))
    return mix(0.2, (even(one), 0.75, 0), (even(two), 1, 0.075))


def loudest(sound):
    """How loud the loudest twentieth of a second is, much as an ear would judge it."""
    heard = band(sound, 350, 9000)
    window = int(0.05 * rate)
    return np.sqrt(np.convolve(heard**2, np.ones(window) / window).max())


# How often each is made with small differences, and how loud. Things heard again and again are the softest.
kinds = {
    "lift": (3, -27, lift),
    "slide": (4, -33, slide),
    "drop": (3, -25, drop),
    "turn": (3, -28, turn),
    "toss": (2, -26, toss),
    "open": (3, -31, lambda random, change: fold(random, change, 700, 1300, 0.45)),
    "shut": (3, -31, lambda random, change: fold(random, change, 1200, 600, 0.3)),
    "page": (2, -31, lambda random, change: page(random, change, 900, 1900)),
    "away": (2, -32, lambda random, change: page(random, change, 1700, 800)),
    "file": (3, -28, file),
    "tick": (3, -31, tick),
}

if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True)
    for number, (name, (many, level, make)) in enumerate(kinds.items()):
        for one in range(many):
            random = np.random.default_rng([number, one])
            sound = make(random, 1 + 0.07 * (one - (many - 1) / 2))
            sound = band(sound, 90, 9500)
            ends = np.minimum(1, np.minimum(np.arange(len(sound)), np.arange(len(sound))[::-1]) / (0.004 * rate))
            sound = sound * ends * 10 ** (level / 20) / loudest(sound)
            peak = np.abs(sound).max()
            assert peak < 0.7, f"{name} {one} is too loud for the file"
            with wave.open(str(out / f"{name}-{one + 1}.wav"), "wb") as to:
                to.setnchannels(1)
                to.setsampwidth(2)
                to.setframerate(rate)
                to.writeframes((sound * 32767).round().astype("<i2").tobytes())
            print(f"{name}-{one + 1}  {len(sound) / rate:.2f} s  peak {20 * np.log10(peak):.0f} dB")
