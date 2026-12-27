"""Writes the sounds with which compare.ts looks for lost accuracy: many more
strikes than in tune.py, also softly, with noise and in a room.

    .venv/bin/python tools/network/sounds.py

It gets about 200 MB of recorded piano tones (CC0) and gives sounds.json and
sound-*.wav in tools/network/downloads/.

NOTE: As in tune.py, this is easier than life: one piano, always in tune, played
by a computer. It shows whether a smaller network hears less than the present
one, not how well either hears.
"""

import json

import librosa
import numpy as np
import soundfile

from paths import DOWNLOADS
from tune import RATE, sample

LOWEST, HIGHEST = 36, 96  # C2 to C7
STEP = 0.32  # seconds between the strikes
START, END = 1.0, 2.0

# How loud the sound is, against a peak of 0.5, and what else is in it.
VERSIONS = {
    "loud": {"gain": 1.0},
    "soft": {"gain": 0.1},
    "very-soft": {"gain": 0.01},
    "noise": {"gain": 0.1, "noise": 0.003},
    "room": {"gain": 0.3, "room": 0.5},
}

Note = tuple[float, int, int, float]  # seconds, key, loudness from 1 to 3, how long


def scales() -> list[Note]:
    """Each key alone, softly, normally and loudly."""
    order = [(key, loudness) for loudness in (1, 2, 3) for key in range(LOWEST, HIGHEST + 1)]
    return [(START + i * STEP, key, loudness, STEP) for i, (key, loudness) in enumerate(order)]


def two_hands(random: np.random.Generator, steps: int = 160) -> list[Note]:
    """One to three keys of the right hand, and often one or two of the left one.
    They are white and black, near and far, and some ring on under the others."""
    notes = []
    for i in range(steps):
        keys = set(random.choice(np.arange(60, 85), size=random.integers(1, 4), replace=False))
        if random.random() < 0.6:
            keys |= set(random.choice(np.arange(40, 60), size=random.integers(1, 3), replace=False))
        for key in sorted(keys):
            held = STEP * random.choice([0.9, 0.9, 1.9])
            notes.append((START + i * STEP, int(key), int(random.integers(1, 4)), held))
    return notes


def render(notes: list[Note]) -> np.ndarray:
    tones: dict[tuple[int, int], np.ndarray] = {}
    sound = np.zeros(int((max(time for time, *_ in notes) + END) * RATE), dtype=np.float32)
    for time, key, loudness, held in notes:
        if (key, loudness) not in tones:
            tones[key, loudness] = sample(key, loudness)
        # The same key again stops the tone.
        again = [other for other, same, *_ in notes if same == key and other > time]
        length = int(min(held, min(again) - time - 0.02 if again else held) * RATE)
        tone = tones[key, loudness][: length + RATE // 10].copy()
        tone[length:] *= np.exp(-np.arange(len(tone[length:])) / (0.02 * RATE))
        start = int(time * RATE)
        sound[start : start + len(tone)] += tone[: len(sound) - start]
    return sound * 0.5 / np.abs(sound).max()


def changed(sound: np.ndarray, random: np.random.Generator, gain: float, noise: float = 0, room: float = 0) -> np.ndarray:
    if room:
        # A simple room, after Moorer (1979): noise which fades away, by 60 dB
        # in `room` seconds.
        time = np.arange(int(room * RATE)) / RATE
        echo = random.standard_normal(len(time)) * 10 ** (-3 * time / room)
        echo *= 0.7 / np.sqrt(np.sum(echo**2))
        echo[0] += 1
        size = len(sound) + len(echo)
        sound = np.fft.irfft(np.fft.rfft(sound, size) * np.fft.rfft(echo, size), size)[: len(sound)]
        sound *= 0.5 / np.abs(sound).max()
    return (sound * gain + noise * random.standard_normal(len(sound))).astype(np.float32)


def main() -> None:
    random = np.random.default_rng(2026)
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    listed = []
    for piece, notes in {"scales": scales(), "hands": two_hands(random)}.items():
        sound = render(notes)
        for version, changes in VERSIONS.items():
            lower = librosa.resample(changed(sound, random, **changes), orig_sr=RATE, target_sr=16000)
            name = f"sound-{piece}-{version}.wav"
            soundfile.write(DOWNLOADS / name, lower, 16000, subtype="FLOAT")
            strikes = [{"seconds": round(time, 4), "key": key} for time, key, *_ in notes]
            listed.append({"file": name, "strikes": strikes})
            print(f"{name}: {len(lower) / 16000:.0f} s with {len(notes)} strikes")
    (DOWNLOADS / "sounds.json").write_text(json.dumps(listed))


if __name__ == "__main__":
    main()
