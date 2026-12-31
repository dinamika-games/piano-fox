"""Makes the files of the voice, `public/voice/<language>/`, from the texts of the page. Everything runs on this computer.

    python3 -m venv VENV && VENV/bin/pip install -r tools/voice/requirements.txt    # once; needs ffmpeg and npm ci, too
    npm run voice                                                                  # VENV: $PIANO_FOX_VOICE/venv
    npm run voice -- --language de                                                 # another language than English
    npm run voice -- --again found turn                                            # these anew, as they sound a little different each time
    npm run voice -- --all                                                         # all anew, as after changing this file

Without more, only what is new or whose text has changed is made, and what is no longer said is deleted: a file made anew differs
in each byte, and Git LFS keeps all versions for good. `index.json` remembers the text of each file; `test/voice.test.ts` compares.

Which voice a language has, stands in `tools/voice/models/<language>.json`: the program (Piper, if none is named), its files, how much slower it speaks,
`reads`, what it would say wrongly and how it has to be written for it, and `hiss`: the word whose "sh" becomes "Shh!", see `hiss_of`, or the language whose
file is taken, if this voice has no clear "sh". The voices and their licenses: docs/VOICE.md and
docs/LICENSES.md. The network of Piper is of the kind of Kim et al. (2021), see docs/REFERENCES.md.
"""

import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
import wave
from itertools import islice
from pathlib import Path
from typing import Callable, Iterator

import numpy as np
from scipy.signal import lfilter, resample_poly

from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parents[2]
RATE = 22050  # of the files
BETWEEN_SENTENCES = 0.22  # seconds
# As loud as the tones of the game's piano, which have -21.7 to -18.9 LUFS (docs/SOUNDS.md).
LOUDNESS = -20.0  # LUFS
HIGHEST_PEAK = 0.8
# What is so much softer than the loudest part is silence, in dB.
SILENT = -42
BEFORE, AFTER = 0.02, 0.06  # seconds, which stay of the silence
# Some voices breathe or hiss softly for up to 0.3 s before the first word. What is louder than `CLEAR` for 0.03 s belongs to a word; before it, no more
# than `SOFT` stays, enough for a soft "h" or "f".
CLEAR = -30  # dB
SOFT = 0.12  # seconds
KILOBITS = 40
# Piper says a phrase a little differently each time, and sometimes badly. So it says it several times, and the best is taken, see `best`.
TRIES = 8
# Shorter than the limit of test/voice.test.ts. What is longer is said a little faster.
LONGEST = 1.45  # seconds
# A sentence of a story (docs/STORIES.md), which a child hears once.
LONGEST_STORY = 2.8  # seconds
HISS = 0.65  # seconds
SLOWER_HISS = 1.8  # than by itself, as a longer "sh" gives more to choose from


def spoken(text: str, language: str, reads: dict[str, str]) -> str:
    """How the program has to read it."""
    for word, written in reads.items():
        text = re.sub(rf"(?<!\w){re.escape(word)}(?!\w)", lambda _: written, text)
    if language != "en":
        return text
    text = text.replace("♯", " sharp").replace("…", ".")
    # A pause for thought, not the article "a".
    return re.sub(r"\bA(?= sharp|[.,]$)", "[[ˈeɪ]]", text)


def fetch(folder: Path, chosen: dict) -> None:
    """The files of the voice, if they are not there yet. An ending, as ".onnx", belongs to the name of the voice."""
    for source in chosen.get("sources", [chosen]):
        for name, wanted in source["hashes"].items():
            name = chosen["voice"] + name if name.startswith(".") else name
            path = folder / source.get("folder", "") / name
            if not path.exists():
                print(f"Loading {path.name} …")
                path.parent.mkdir(parents=True, exist_ok=True)
                urllib.request.urlretrieve(source["address"] + name, path)
            if hashlib.sha256(path.read_bytes()).hexdigest() != wanted:
                sys.exit(f"{path} is another file than expected.")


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
    clear = np.convolve(levels > np.max(levels) * 10 ** (CLEAR / 20), np.ones(int(0.03 * rate)), "valid").argmax()
    first = max(heard[0], clear - int(SOFT * rate))
    sound = sound[max(0, first - int(BEFORE * rate)) : heard[-1] + int(AFTER * rate)].copy()
    for part, edge in ((slice(0, int(0.005 * rate)), 1), (slice(-int(0.03 * rate), None), -1)):
        sound[part] *= np.linspace(0, 1, len(sound[part]))[::edge]
    return sound


def hiss_of(sound: np.ndarray, rate: int) -> np.ndarray:
    """The longest "sh" in a word, made longer, as the programs spell "Shh!" as letters, and make a hum of a "sh" without a vowel: small pieces from its middle, in any order, as noise has no pitch and no order which one would miss."""
    size, step = int(0.02 * rate), int(0.01 * rate)
    window = np.hanning(size)
    high = np.fft.rfftfreq(size, 1 / rate) > 1800
    powers = [np.abs(np.fft.rfft(sound[at : at + size] * window)) ** 2 for at in range(0, len(sound) - size, step)]
    longest = max(re.finditer("1+", "".join("1" if power[high].sum() > 0.7 * power.sum() else "0" for power in powers)), key=lambda run: len(run[0]), default=None)
    if longest is None or len(longest[0]) < 15:
        raise ValueError("There is no clear \"sh\" in it.")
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


# Says a text, so much slower than by itself.
Speaker = Callable[[str, float], np.ndarray]


def at_our_rate(sound: np.ndarray, rate: int) -> np.ndarray:
    return sound if rate == RATE else resample_poly(sound, RATE, rate)


def after_pause(sound: np.ndarray) -> np.ndarray:
    """What comes after the longest pause."""
    size = int(0.01 * RATE)
    levels = np.sqrt(np.mean(sound[: len(sound) // size * size].reshape(-1, size) ** 2, axis=1))
    pauses = "".join("0" if level > np.max(levels) * 10 ** (CLEAR / 20) else "1" for level in levels)
    longest = max(re.finditer("(?<=0)1+(?=0)", pauses), key=lambda run: len(run[0]), default=None)
    if longest is None or len(longest[0]) < 15:
        raise ValueError("There is no clear pause in it.")
    return cut(sound[(longest.end() - 6) * size :], RATE)


def piper(folder: Path, chosen: dict) -> Speaker:
    """`before`: some voices garble a phrase of one or two words, but say it well after others. So they say these first, and they are cut away. `noise`: how
    much the sound and the lengths vary, if not as the voice has it by itself."""
    voice = PiperVoice.load(folder / f"{chosen['voice']}.onnx")
    before = chosen.get("before", "")
    noise, noise_of_lengths = chosen.get("noise", (None, None))

    def speak(text: str, slower: float) -> np.ndarray:
        parts = []
        for chunk in voice.synthesize(before + text, SynthesisConfig(length_scale=slower, speaker_id=chosen.get("speaker"), noise_scale=noise, noise_w_scale=noise_of_lengths)):
            if parts:
                parts.append(np.zeros(int(BETWEEN_SENTENCES * RATE)))
            parts.append(cut(at_our_rate(chunk.audio_float_array.astype(np.float64), chunk.sample_rate), RATE))
        sound = np.concatenate(parts)
        return after_pause(sound) if before else sound

    return speak


def open_jtalk(folder: Path, chosen: dict) -> Speaker:
    """For Japanese; from PyPI, see requirements.txt. `accents`: after which part of a word the pitch falls, where the program does not know it."""
    import pyopenjtalk
    from pyopenjtalk.htsengine import HTSEngine

    engine = HTSEngine(str(folder / chosen["sources"][0]["folder"] / f"{chosen['voice']}.htsvoice").encode())

    def speak(text: str, slower: float) -> np.ndarray:
        engine.set_speed(1 / slower)
        words = pyopenjtalk.run_frontend(text)
        for word in words:
            word["acc"] = chosen["accents"].get(text, {}).get(word["string"], word["acc"])
        sound = np.asarray(engine.synthesize(pyopenjtalk.make_label(words)), dtype=np.float64)
        return cut(at_our_rate(sound, engine.get_sampling_frequency()), RATE)

    return speak


def rhvoice(folder: Path, chosen: dict) -> Speaker:
    """For Bosnian/Croatian/Serbian; from the packages of the distribution, unpacked into `rhvoice/`, see docs/VOICE.md."""
    home = folder / "rhvoice"
    places = {"LD_LIBRARY_PATH": home / "usr/lib/x86_64-linux-gnu", "RHVOICE_DATA_PATH": home / "data", "RHVOICE_CONFIG_PATH": home / "etc/RHVoice"}

    def speak(text: str, slower: float) -> np.ndarray:
        written = home / "said.wav"
        subprocess.run(
            [home / "usr/bin/RHVoice-test", "-p", chosen["voice"], "-r", str(round(100 / slower)), "-o", written],
            check=True, input=text.encode(), env=os.environ | {name: str(path) for name, path in places.items()},
        )
        with wave.open(io.BytesIO(written.read_bytes())) as file:
            rate, frames = file.getframerate(), file.readframes(-1)
        written.unlink()
        return cut(at_our_rate(np.frombuffer(frames, "<i2") / 32768, rate), RATE)

    return speak


# The program, whether it says the same each time, and its name.
PROGRAMS = {"piper": (piper, False, "Piper"), "open-jtalk": (open_jtalk, True, "Open JTalk"), "rhvoice": (rhvoice, True, "RHVoice")}


def pauses_in(sound: np.ndarray) -> tuple[float, float]:
    """Seconds: how long it is soft before the first clear sound, and the longest silence after it."""
    size = int(0.01 * RATE)
    levels = np.sqrt(np.mean(sound[: len(sound) // size * size].reshape(-1, size) ** 2, axis=1))
    clear = "".join("1" if level > np.max(levels) * 10 ** (CLEAR / 20) else "0" for level in levels)
    lead = clear.index("1")
    return lead / 100, max((len(gap) for gap in re.findall("0+", clear.strip("0"))), default=0) / 100


def best(tries: list[np.ndarray]) -> np.ndarray:
    """The one nearest to the middle of all in its length, with little before the first word and with no long pause. A phrase has its pauses, as before a "t";
    so only what is longer than in the others counts."""
    measured = np.array([(len(sound) / RATE, *pauses_in(sound)) for sound in tries])
    length, _, pause = np.median(measured, axis=0)
    faults = np.abs(measured[:, 0] - length) + measured[:, 1] + 2 * np.maximum(0, measured[:, 2] - pause)
    return tries[int(np.argmin(faults))]


def say(speak: Speaker, text: str, slower: float, tries: int, longest: float) -> np.ndarray:
    def some() -> Iterator[np.ndarray]:
        for _ in range(4 * tries):
            try:
                yield speak(text, slower)
            except ValueError:
                pass
        sys.exit(f"{text}: it fails again and again.")

    while True:
        sound = best(list(islice(some(), tries)))
        if len(sound) / RATE <= longest or slower < 0.7:
            return sound
        slower -= 0.05


def say_hiss(speak: Speaker, word: str) -> np.ndarray:
    for _ in range(4 * TRIES):
        try:
            return hiss_of(speak(word, SLOWER_HISS), RATE)
        except ValueError:
            pass
    sys.exit(f"There is no clear \"sh\" in {word}: take another word.")


def write(sound: np.ndarray, path: Path) -> float:
    """As MP3. Returns its seconds."""
    samples = (np.clip(sound, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{KILOBITS}k", "-map_metadata", "-1", "-fflags", "+bitexact", path],
        check=True, input=samples,
    )
    return round(len(sound) / RATE, 3)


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
    make, is_same, program = PROGRAMS[chosen.get("program", "piper")]
    speak = None
    after = {}

    def keep(sentences: dict) -> None:
        index.write_text(json.dumps({"language": language, "voice": f"{program}, {chosen['voice']}", "sentences": sentences}, ensure_ascii=False, indent=1) + "\n")

    for one in sentences:
        name, text = one["name"], one["text"]
        path = folder / f"{name}.mp3"
        old = before.get(name)
        if not options.all and name not in options.again and old is not None and old["text"] == text and path.exists():
            after[name] = old
            continue
        word = chosen.get("hiss", {}).get(text)
        other = ROOT / f"public/voice/{word}/index.json"
        if word is not None and other.exists():
            path.write_bytes((other.parent / path.name).read_bytes())
            after[name] = json.loads(other.read_text())["sentences"][name] | {"text": text}
        else:
            if speak is None:
                fetch(options.model, chosen)
                speak = make(options.model, chosen)
            if word is None:
                sound = say(speak, spoken(text, language, chosen.get("reads", {})), chosen["slower"], 1 if is_same else TRIES, LONGEST_STORY if name.startswith("story-") else LONGEST)
            else:
                sound = say_hiss(speak, word)
            seconds = write(as_loud(sound, RATE), path)
            after[name] = {"text": text, "seconds": seconds, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        # Already now, as another phrase may fail.
        keep(before | after)
        print(f"{name}: {after[name]['seconds']} s, {text}")
    for path in folder.glob("*.mp3"):
        if path.stem not in after:
            print(f"{path.stem}: no longer said")
            path.unlink()
    keep(after)
    total = sum((folder / f"{name}.mp3").stat().st_size for name in after)
    print(f"{len(after)} files, {sum(one['seconds'] for one in after.values()):.0f} s, {total / 1e6:.2f} MB")


main()
