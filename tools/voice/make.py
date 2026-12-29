"""Makes the files of the voice, `public/voice/en/`, from the texts of the page. Everything runs on this computer.

    python3 -m venv VENV && VENV/bin/pip install -r tools/voice/requirements.txt    # once; needs ffmpeg and npm ci, too
    npm run voice                                                                  # VENV: $PIANO_FOX_VOICE/venv
    npm run voice -- --again hide.won run.now                                      # these anew, as they sound a little different each time
    npm run voice -- --all                                                         # all anew, as after changing this file

Without more, only what is new or whose text has changed is made, and what is no longer said is deleted: a file made anew differs
in each byte, and Git LFS keeps all versions for good. `index.json` remembers the text of each file; `test/voice.test.ts` compares.

The voice and its license: docs/VOICE.md and docs/LICENSES.md. The network is of the kind of Kim et al. (2021), see docs/REFERENCES.md.
"""

import argparse
import hashlib
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np
from scipy.signal import lfilter

from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / "public/voice/en"
INDEX = FOLDER / "index.json"

# "Cori (high)", in the state of 2026-12-28.
VOICE = "en_GB-cori-high"
ADDRESS = "https://huggingface.co/rhasspy/piper-voices/resolve/b35e8d70c72a6e090b48d2886a80bce91d8a9593/en/en_GB/cori/high/"
HASHES = {
    ".onnx": "470b4dd634c98f8a4850d7626ffc3dfc90774628eeef6605a6dd8f88f30a5903",
    ".onnx.json": "9e7fb5b5671612c22f3c81cbe46c1ae87b031a4632bcb509e499dad6f1e2adec",
}

# Slower than this voice reads a book: it is for children.
SLOWER = 1.15
BETWEEN_SENTENCES = 0.22  # seconds
# As loud as the tones of the game's piano, which have -21.7 to -18.9 LUFS (docs/SOUNDS.md).
LOUDNESS = -20.0  # LUFS
HIGHEST_PEAK = 0.8
# What is so much softer than the loudest part is silence, in dB.
SILENT = -42
BEFORE, AFTER = 0.02, 0.06  # seconds, which stay of the silence
KILOBITS = 40


def spoken(text: str) -> str:
    """How the program has to read it. English only: another language needs its own."""
    text = text.replace("♯", " sharp").replace("…", ".")
    # A pause for thought, not the article "a".
    return re.sub(r"\bA(?= sharp|[.,]$)", "[[ˈeɪ]]", text)


def fetch(folder: Path) -> Path:
    for ending, wanted in HASHES.items():
        path = folder / f"{VOICE}{ending}"
        if not path.exists():
            print(f"Loading {path.name} …")
            urllib.request.urlretrieve(ADDRESS + path.name, path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != wanted:
            sys.exit(f"{path} is another file than expected.")
    return folder / f"{VOICE}.onnx"


def loudness_of(sound: np.ndarray, rate: int) -> float:
    """ITU-R BS.1770-5 for one channel, with both gates."""
    # The two filters of the standard, for any rate: by the analogue forms behind its numbers for 48 kHz.
    def shelf(f0=1681.974450955533, gain=3.999843853973347, q=0.7071752369554196):
        k, vh = np.tan(np.pi * f0 / rate), 10 ** (gain / 20)
        vb = vh**0.4996667741545416
        a0 = 1 + k / q + k * k
        return [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]

    def high(f0=38.13547087602444, q=0.5003270373238773):
        k = np.tan(np.pi * f0 / rate)
        a0 = 1 + k / q + k * k
        return [1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]

    for b, a in (shelf(), high()):
        sound = lfilter(b, a, sound)
    size, step = int(0.4 * rate), int(0.1 * rate)
    sound = np.pad(sound, (0, max(0, size - len(sound))))
    blocks = np.array([np.mean(sound[i : i + size] ** 2) for i in range(0, len(sound) - size + 1, step)])
    level = lambda power: -0.691 + 10 * np.log10(power + 1e-12)
    blocks = blocks[level(blocks) > -70]
    return float(level(np.mean(blocks[level(blocks) > level(np.mean(blocks)) - 10])))


def cut(sound: np.ndarray, rate: int) -> np.ndarray:
    """Without the silence at both ends, and without a click there."""
    size = int(0.01 * rate)
    levels = np.sqrt(np.convolve(sound**2, np.ones(size) / size, "same"))
    heard = np.flatnonzero(levels > np.max(levels) * 10 ** (SILENT / 20))
    sound = sound[max(0, heard[0] - int(BEFORE * rate)) : heard[-1] + int(AFTER * rate)].copy()
    for part, edge in ((slice(0, int(0.005 * rate)), 1), (slice(-int(0.03 * rate), None), -1)):
        sound[part] *= np.linspace(0, 1, len(sound[part]))[::edge]
    return sound


def speak(voice: PiperVoice, text: str) -> tuple[np.ndarray, int]:
    parts, rate = [], 0
    for chunk in voice.synthesize(spoken(text), SynthesisConfig(length_scale=SLOWER)):
        rate = chunk.sample_rate
        if parts:
            parts.append(np.zeros(int(BETWEEN_SENTENCES * rate)))
        parts.append(cut(chunk.audio_float_array.astype(np.float64), rate))
    sound = np.concatenate(parts)
    gain = 10 ** ((LOUDNESS - loudness_of(sound, rate)) / 20)
    # Rather a little softer than bent.
    return sound * min(gain, HIGHEST_PEAK / np.max(np.abs(sound))), rate


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", type=Path, required=True, help="the folder for the voice, about 114 MB")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--again", nargs="*", default=[], metavar="NAME")
    options = parser.parse_args()
    sentences = json.loads(subprocess.run(["node", ROOT / "tools/voice/list.mjs"], check=True, capture_output=True, cwd=ROOT).stdout)
    FOLDER.mkdir(parents=True, exist_ok=True)
    before = json.loads(INDEX.read_text())["sentences"] if INDEX.exists() else {}
    unknown = set(options.again) - {one["name"] for one in sentences}
    if unknown:
        sys.exit(f"Nothing is called {', '.join(sorted(unknown))}.")
    voice = None
    after = {}
    for one in sentences:
        name, text = one["name"], one["text"]
        path = FOLDER / f"{name}.mp3"
        old = before.get(name)
        if not options.all and name not in options.again and old is not None and old["text"] == text and path.exists():
            after[name] = old
            continue
        voice = voice or PiperVoice.load(fetch(options.model))
        sound, rate = speak(voice, text)
        samples = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{KILOBITS}k", "-map_metadata", "-1", "-fflags", "+bitexact", path],
            check=True, input=samples,
        )
        after[name] = {"text": text, "seconds": round(len(sound) / rate, 3), "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        print(f"{name}: {after[name]['seconds']} s, {text}")
    for path in FOLDER.glob("*.mp3"):
        if path.stem not in after:
            print(f"{path.stem}: no longer said")
            path.unlink()
    INDEX.write_text(json.dumps({"language": "en", "voice": f"Piper, {VOICE}", "sentences": after}, ensure_ascii=False, indent=1) + "\n")
    total = sum((FOLDER / f"{name}.mp3").stat().st_size for name in after)
    print(f"{len(after)} files, {sum(one['seconds'] for one in after.values()):.0f} s, {total / 1e6:.2f} MB")


main()
