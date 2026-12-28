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


def crinkle(random, shape, many, high):
    """Soft paper: many small folds that give way, none much louder than the rest. `shape` says when most do."""
    size = len(shape)
    folds = np.zeros(size)
    count = random.poisson(many * size / rate)
    places = random.choice(size, count, p=shape / shape.sum())
    np.add.at(folds, places, random.choice([-1, 1], count) * random.uniform(0.4, 1.2, count))
    # Each fold swells and fades. One that starts at once clicks, and many of those sound scratchy.
    at = seconds(0.016)
    grain = random.normal(size=len(at)) * (at / 0.003) * np.exp(-at / 0.003)
    return band(np.convolve(folds, grain)[:size], 500, high, 1)


def brush(random, length, start, end):
    """A hand over felt: like `rub`, but lower, with soft edges and nothing rough in it."""
    size = int(length * rate)
    noise = random.normal(size=size)
    at = np.linspace(0, 1, size)
    low, high = (band(noise, pitch * 0.5, pitch * 1.5, 1.2) for pitch in (start, end))
    low, high = low / low.std(), high / high.std()
    return (low * np.cos(at * np.pi / 2) + high * np.sin(at * np.pi / 2)) * (0.8 + 0.2 * wander(random, length, 9))


def rub(random, length, start, end, grain):
    """One thing scratching over another, such as a pencil. It starts at one pitch and ends at another."""
    size = int(length * rate)
    noise = random.normal(size=size)
    at = np.linspace(0, 1, size)
    low, high = (band(noise, pitch * 0.6, pitch * 1.7) for pitch in (start, end))
    low, high = low / low.std(), high / high.std()
    return (low * np.cos(at * np.pi / 2) + high * np.sin(at * np.pi / 2)) * (0.55 + 0.45 * wander(random, length, grain))


def tap(random, length, pitches, fade):
    """Something light and hollow, such as a cardboard box, is put down on wood."""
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
    shape = hump(0.26, 0.35)
    paper = even(crinkle(random, shape + 1e-6, 900, 2600) * shape)
    return mix(0.28, (even(brush(random, 0.26, 420 * change, 800 * change) * shape), 1, 0), (paper, 0.4, 0))


def slide(random, change):
    shape = hump(0.14, 0.4)
    return mix(0.15, (even(brush(random, 0.14, 700 * change, 480 * change) * shape), 1, 0))


def drop(random, change):
    box = [(190 * change, 0.8, 1.1), (380 * change, 0.8, 0.8), (620 * change, 0.25, 0.45)]
    return mix(0.28, (even(tap(random, 0.27, box, 0.034)), 1, 0))


def turn(random, change):
    shape = hump(0.2, 0.55)
    box = [(240 * change, 1, 1), (480 * change, 0.5, 0.7)]
    return mix(
        0.36,
        (even(brush(random, 0.2, 480 * change, 900 * change) * shape), 0.8, 0),
        (even(tap(random, 0.17, box, 0.026)), 0.75, 0.17),
    )


def toss(random, change):
    shape = hump(0.46, 0.3, 1.4) * (0.55 + 0.45 * wander(random, 0.46, 10))
    paper = even(crinkle(random, shape + 1e-6, 1800, 2900 * change) * (0.4 + shape))
    box = [(150 * change, 1, 1), (330 * change, 0.6, 0.7)]
    return mix(0.52, (paper * hump(0.46, 0.2, 1), 1, 0), (even(tap(random, 0.13, box, 0.028)), 0.9, 0.36))


def opens(random, change):
    """A lid that comes up: a short breath, and a light tap."""
    shape = hump(0.13, 0.5)
    lid = [(300 * change, 1, 1), (640 * change, 0.4, 0.6)]
    return mix(
        0.24,
        (even(brush(random, 0.13, 420 * change, 700 * change) * shape), 0.5, 0),
        (even(tap(random, 0.13, lid, 0.02)), 0.8, 0.09),
    )


def lands(random, change, low):
    """Something flat comes to rest, like the end of the trash bin's sound but smaller."""
    return mix(0.18, (even(tap(random, 0.17, [(low * change, 1, 1), (2.2 * low * change, 0.6, 0.7)], 0.026)), 1, 0))


def page(random, change):
    """A soft sheet comes up. Short, because a long one sounds like static."""
    shape = hump(0.18, 0.5)
    return mix(0.19, (even(brush(random, 0.18, 480 * change, 820 * change) * shape), 1, 0))


def file(random, change):
    """A sheet that is slipped into a folder and reaches the bottom."""
    shape = hump(0.22, 0.6)
    card = [(280 * change, 1, 1), (560 * change, 0.5, 0.6)]
    return mix(
        0.36,
        (even(brush(random, 0.22, 950 * change, 650 * change) * shape), 0.9, 0),
        (even(tap(random, 0.14, card, 0.02)), 0.7, 0.2),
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
    "open": (3, -31, opens),
    "shut": (3, -30, lambda random, change: lands(random, change, 220)),
    "page": (2, -33, page),
    "away": (2, -31, lambda random, change: lands(random, change, 170)),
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
