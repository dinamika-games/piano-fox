"""Makes the files of the voice, `public/voice/<language>/`, from the texts of the page. Everything runs on this computer.

    python3 -m venv VENV && VENV/bin/pip install -r tools/voice/requirements.txt    # once; needs ffmpeg and npm ci, too
    npm run voice                                                                  # VENV: $PIANO_FOX_VOICE/venv
    npm run voice -- --language de                                                 # another language than English
    npm run voice -- --again found turn                                            # these anew, as they sound a little different each time
    npm run voice -- --all                                                         # all anew, as after changing this file

Without more, only what is new or whose text has changed is made, and what is no longer said is deleted: a file made anew differs
in each byte, and Git LFS keeps all versions for good. `index.json` remembers the text of each file; `test/voice.test.ts` compares.

Which voice a language has, stands in `tools/voice/models/<language>.json`. The voice and its license: docs/VOICE.md and docs/LICENSES.md. The network is of the kind of Kim et al. (2021), see docs/REFERENCES.md.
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
BETWEEN_SENTENCES = 0.22  # seconds
# As loud as the tones of the game's piano, which have -21.7 to -18.9 LUFS (docs/SOUNDS.md).
LOUDNESS = -20.0  # LUFS
HIGHEST_PEAK = 0.8
# What is so much softer than the loudest part is silence, in dB.
SILENT = -42
BEFORE, AFTER = 0.02, 0.06  # seconds, which stay of the silence
KILOBITS = 40
# The program spells "Shh!" as three letters, and a "sh" without a vowel becomes a hum. So it says a word with it, and only its "sh" is taken, for longer.
HISSES = {"en": {"Shh!": "Hush!"}}
HISS = 0.65  # seconds


def spoken(text: str, language: str) -> str:
    """How the program has to read it."""
    if language != "en":
        return text
    text = text.replace("♯", " sharp").replace("…", ".")
    # A pause for thought, not the article "a".
    return re.sub(r"\bA(?= sharp|[.,]$)", "[[ˈeɪ]]", text)


def fetch(folder: Path, chosen: dict) -> Path:
    for ending, wanted in chosen["hashes"].items():
        path = folder / f"{chosen['voice']}{ending}"
        if not path.exists():
            print(f"Loading {path.name} …")
            urllib.request.urlretrieve(chosen["address"] + path.name, path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != wanted:
            sys.exit(f"{path} is another file than expected.")
    return folder / f"{chosen['voice']}.onnx"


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


def hiss_of(sound: np.ndarray, rate: int) -> np.ndarray:
    """The longest "sh" in a word, made longer: small pieces from its middle, in any order, as noise has no pitch and no order which one would miss."""
    size, step = int(0.02 * rate), int(0.01 * rate)
    window = np.hanning(size)
    high = np.fft.rfftfreq(size, 1 / rate) > 1800
    powers = [np.abs(np.fft.rfft(sound[at : at + size] * window)) ** 2 for at in range(0, len(sound) - size, step)]
    longest = max(re.finditer("1+", "".join("1" if power[high].sum() > 0.7 * power.sum() else "0" for power in powers)), key=lambda run: len(run[0]), default=None)
    if longest is None or len(longest[0]) < 15:
        sys.exit("There is no clear \"sh\" in it: try once more.")
    start, end = longest.start() * step, longest.end() * step
    middle = sound[start + (end - start) // 5 : end - (end - start) // 4]
    # Two pieces at a time, whose powers add up to the same everywhere.
    size = 2 * (len(middle) // 4)
    window = np.sin(np.pi * (np.arange(size) + 0.5) / size)
    drawn = np.random.default_rng(1)
    long = np.zeros(int(HISS * rate) + 2 * size)
    for at in range(0, len(long) - size, size // 2):
        begin = drawn.integers(0, len(middle) - size + 1)
        piece = middle[begin : begin + size]
        long[at : at + size] += window * piece / np.sqrt(np.mean(piece**2))
    long = long[size : size + int(HISS * rate)]
    # It comes quickly, and goes slowly.
    comes, goes = int(0.07 * rate), int(0.3 * rate)
    long[:comes] *= np.sin(np.linspace(0, np.pi / 2, comes))
    long[-goes:] *= np.cos(np.linspace(0, np.pi / 2, goes))
    return long


def as_loud(sound: np.ndarray, rate: int) -> np.ndarray:
    gain = 10 ** ((LOUDNESS - loudness_of(sound, rate)) / 20)
    # Rather a little softer than bent.
    return sound * min(gain, HIGHEST_PEAK / np.max(np.abs(sound)))


def speak(voice: PiperVoice, text: str, slower: float) -> tuple[np.ndarray, int]:
    parts, rate = [], 0
    for chunk in voice.synthesize(text, SynthesisConfig(length_scale=slower)):
        rate = chunk.sample_rate
        if parts:
            parts.append(np.zeros(int(BETWEEN_SENTENCES * rate)))
        parts.append(cut(chunk.audio_float_array.astype(np.float64), rate))
    return np.concatenate(parts), rate


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", type=Path, required=True, help="the folder for the voice, about 114 MB")
    parser.add_argument("--language", default="en", help="as its file in src/texts/ is called")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--again", nargs="*", default=[], metavar="NAME")
    options = parser.parse_args()
    language = options.language
    described = ROOT / f"tools/voice/models/{language}.json"
    if not described.exists():
        sys.exit(f"There is no voice for {language} yet: describe it in {described.relative_to(ROOT)}, as in en.json.")
    # `slower`: slower than this voice reads a book, as it is for children.
    chosen = json.loads(described.read_text())
    folder = ROOT / "public/voice" / language
    index = folder / "index.json"
    sentences = json.loads(subprocess.run(["node", ROOT / "tools/voice/list.mjs", language], check=True, capture_output=True, cwd=ROOT).stdout)
    folder.mkdir(parents=True, exist_ok=True)
    before = json.loads(index.read_text())["sentences"] if index.exists() else {}
    unknown = set(options.again) - {one["name"] for one in sentences}
    if unknown:
        sys.exit(f"Nothing is called {', '.join(sorted(unknown))}.")
    voice = None
    after = {}
    for one in sentences:
        name, text = one["name"], one["text"]
        path = folder / f"{name}.mp3"
        old = before.get(name)
        if not options.all and name not in options.again and old is not None and old["text"] == text and path.exists():
            after[name] = old
            continue
        voice = voice or PiperVoice.load(fetch(options.model, chosen))
        word = HISSES.get(language, {}).get(text)
        sound, rate = speak(voice, spoken(word or text, language), chosen["slower"])
        sound = as_loud(sound if word is None else hiss_of(sound, rate), rate)
        samples = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{KILOBITS}k", "-map_metadata", "-1", "-fflags", "+bitexact", path],
            check=True, input=samples,
        )
        after[name] = {"text": text, "seconds": round(len(sound) / rate, 3), "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        print(f"{name}: {after[name]['seconds']} s, {text}")
    for path in folder.glob("*.mp3"):
        if path.stem not in after:
            print(f"{path.stem}: no longer said")
            path.unlink()
    index.write_text(json.dumps({"language": language, "voice": f"Piper, {chosen['voice']}", "sentences": after}, ensure_ascii=False, indent=1) + "\n")
    total = sum((folder / f"{name}.mp3").stat().st_size for name in after)
    print(f"{len(after)} files, {sum(one['seconds'] for one in after.values()):.0f} s, {total / 1e6:.2f} MB")


main()
