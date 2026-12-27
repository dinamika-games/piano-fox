"""Writes a short tune, played with recorded tones of a real upright piano, and
which keys are struck when: to try out the network without a piano at hand.

    .venv/bin/python tools/network/tune.py

It gives tune.wav (44.1 kHz, e.g., as the microphone of a headless Chrome),
tune.json and, for the network, tune-16k.wav in tools/network/downloads/.

NOTE: This is much easier than life: a clean recording without a room, a phone
or a child. It shows that the network runs as it should, not how well it hears.
"""

import json
import urllib.parse
import urllib.request
from pathlib import Path

import librosa
import numpy as np
import soundfile

from paths import DOWNLOADS, SAMPLES, SAMPLES_URL

RATE = 44100
BEAT = 0.6  # seconds, thus 100 beats a minute

C, D, E, F, G, A, B, HIGH_C = 60, 62, 64, 65, 67, 69, 71, 72

# Beat, keys, loudness (1 to 3).
TUNE: list[tuple[float, list[int], int]] = [
    # Hot Cross Buns.
    (0, [E], 2), (1, [D], 2), (2, [C], 2),
    (4, [E], 2), (5, [D], 2), (6, [C], 2),
    (8, [C], 2), (8.5, [C], 2), (9, [C], 2), (9.5, [C], 2),
    (10, [D], 2), (10.5, [D], 2), (11, [D], 2), (11.5, [D], 2),
    (12, [E], 2), (13, [D], 2), (14, [C], 2),
    # Up and down, softly and loudly.
    *((17 + i, [key], 1) for i, key in enumerate([C, D, E, F, G, A, B, HIGH_C])),
    *((26 + i, [key], 3) for i, key in enumerate([HIGH_C, B, A, G, F, E, D, C])),
    # Two and three keys at once.
    (36, [C, E], 2), (38, [C, G], 2), (40, [C, E, G], 2), (42, [F, A, HIGH_C], 2), (44, [48, E, G], 2),
]
START = 1.0  # seconds
END = 3.0


def sample(key: int, loudness: int) -> np.ndarray:
    """One struck key, which starts with the strike."""
    # The recordings have every fourth key, from 21 on; the others are made from
    # the nearest one, up to two semitones away.
    number = round((key - 21) / 4)
    nearest = 21 + 4 * number
    name = f"Player_dyn{loudness}_rr1_{2 * number:03d}.wav"
    path = SAMPLES / name
    if not path.exists():
        SAMPLES.mkdir(parents=True, exist_ok=True)
        print(f"Getting {name}")
        with urllib.request.urlopen(f"{SAMPLES_URL}/{urllib.parse.quote(name)}", timeout=60) as response:
            path.write_bytes(response.read())
    sound, rate = soundfile.read(path, dtype="float32")
    assert rate == RATE
    sound = sound.mean(axis=1)
    if nearest != key:
        slower = 2 ** ((nearest - key) / 12)
        sound = librosa.resample(sound, orig_sr=RATE, target_sr=RATE * slower)
    # The strike is where the sound first reaches a tenth of its peak.
    strike = int(np.argmax(np.abs(sound) > 0.1 * np.abs(sound).max()))
    return sound[max(0, strike - 20) :]


def main() -> None:
    notes = [(START + beat * BEAT, key, loudness) for beat, keys, loudness in TUNE for key in keys]
    tune = np.zeros(int((max(time for time, *_ in notes) + END) * RATE), dtype=np.float32)
    for time, key, loudness in notes:
        # The key is held until the next strike, then the damper falls.
        later = [other for other, *_ in notes if other > time]
        held = int(((min(later) if later else time + 2) - time) * RATE)
        sound = sample(key, loudness)[: held + RATE // 10].copy()
        release = sound[held:]
        release *= np.exp(-np.arange(len(release)) / (0.02 * RATE))
        start = int(time * RATE)
        tune[start : start + len(sound)] += sound[: len(tune) - start]
    tune *= 0.5 / np.abs(tune).max()

    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    soundfile.write(DOWNLOADS / "tune.wav", tune, RATE, subtype="PCM_16")
    lower = librosa.resample(tune, orig_sr=RATE, target_sr=16000)
    soundfile.write(DOWNLOADS / "tune-16k.wav", lower, 16000, subtype="FLOAT")
    listed = [{"seconds": round(time, 4), "key": key, "loudness": loudness} for time, key, loudness in notes]
    (DOWNLOADS / "tune.json").write_text(json.dumps(listed, indent=1))
    print(f"{len(tune) / RATE:.1f} s with {len(notes)} strikes: {DOWNLOADS / 'tune.wav'}")


if __name__ == "__main__":
    main()
