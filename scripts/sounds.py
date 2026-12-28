"""Makes the small sounds in assets/sounds, such as a pencil when a to-do is ticked.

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


def toss(random, change):
    """What was dropped in the trash bin reaches the bottom."""
    return mix(0.15, (even(tap(random, 0.13, [(150 * change, 1, 1), (330 * change, 0.6, 0.7)], 0.028)), 1, 0.003))


def tick(random, change):
    """Two short strokes of a pencil."""
    one, two = (rub(random, length, 1700 * change, 2500 * change, 120) * hump(length, 0.4) for length in (0.055, 0.1))
    return mix(0.2, (even(one), 0.75, 0), (even(two), 1, 0.075))


def loudest(sound):
    """How loud the loudest twentieth of a second is, much as an ear would judge it."""
    heard = band(sound, 350, 9000)
    window = int(0.05 * rate)
    return np.sqrt(np.convolve(heard**2, np.ones(window) / window).max())


# How often each is made with small differences, how loud, and the number its noise starts from.
kinds = {
    "toss": (2, -43, 4, toss),
    "tick": (3, -31, 10, tick),
}

if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True)
    for name, (many, level, number, make) in kinds.items():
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
