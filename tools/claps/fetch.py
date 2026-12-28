"""Gets recordings of real claps, and of what could be taken for one, for measure.mjs.

    python3 tools/claps/fetch.py

It writes about 400 MB to tools/claps/downloads/, which Git ignores, and needs no packages.
All of it is only to measure: voices are in it, and most licenses ask to name the authors.

* handclaps/: Lee et al. (2026), 17 people who clap in ten ways, without a room. CC BY 4.0.
  downloads/levels.tsv tells how loud each of their 15 claps was, as the files here are made equally loud.
* fsd50k/: the clips of FSD50K (Fonseca et al., 2022) in sounds.tsv, only those which are CC0 or
  CC BY. The metadata of FSD50K tells the author of each, by the same number.
* numbers/: AudioMNIST (Becker et al., 2024), 0 to 9 in English from 60 people. MIT.
* speech/: FLEURS (Conneau et al., 2023), read German, Croatian and English. CC BY 4.0.

measure.mjs needs the tones of tools/decision/fetch.mjs, too. See docs/CLAPS.md for what is
held out, and docs/REFERENCES.md for the works.
"""

import array
import csv
import hashlib
import io
import math
import struct
import tarfile
import urllib.request
import wave
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOWNLOADS = HERE / "downloads"
HANDCLAPS = "https://zenodo.org/api/records/22892926/files/handclaps.zip/content"
HANDCLAPS_SHA256 = "96752e289ce3787567839f3c03513bfd96db02cdf59ecd83116d8b559125d4d5"
# Which of the 15 claps of each kind we take, and from which of the 8 microphones around.
CLAPS = {"01": 0, "06": 3, "11": 6}
# A copy of https://zenodo.org/records/4060432 with single files.
FSD50K = "https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips"
# Enough for about 10 s.
MOST_BYTES = 900_000
NUMBERS = "https://raw.githubusercontent.com/soerenab/AudioMNIST/master/data"
FLEURS = "https://huggingface.co/datasets/google/fleurs/resolve/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data"
SENTENCES = 60


def chunks(wav: bytes):
    at = 12
    while at + 8 <= len(wav):
        size = struct.unpack("<I", wav[at + 4 : at + 8])[0]
        yield wav[at : at + 4], wav[at + 8 : at + 8 + size]
        at += 8 + size + size % 2


def samples_of(name: str, wav: bytes, channel: int) -> tuple[array.array, int]:
    """One channel of a WAV file with 32-bit floats, and its rate."""
    parts = dict(chunks(wav))
    kind, channels, rate, _, _, bits = struct.unpack("<HHIIHH", parts[b"fmt "][:16])
    if bits != 32 or kind not in (3, 0xFFFE):
        raise ValueError(f"{name}: not 32-bit floats")
    data = parts[b"data"]
    return array.array("f", data[: len(data) // 4 * 4])[channel::channels], rate


def level_of(samples: array.array, rate: int) -> float:
    """In dB, as `level` in clapfeatures.ts: the first 10 ms from where 1 ms comes within 10 dB of the loudest."""
    step = rate // 1000
    energies = [sum(value * value for value in samples[at : at + step]) for at in range(0, len(samples) - step + 1, step)]
    first = next(i for i, energy in enumerate(energies) if energy >= max(energies) / 10)
    return 10 * math.log10(sum(energies[first : first + 10]) / (10 * step))


def save(path: Path, wav: bytes, channel: int = 0) -> None:
    """One channel, as 16 bits with a peak of a half."""
    samples, rate = samples_of(path.name, wav, channel)
    peak = max(map(abs, samples)) or 1
    with wave.open(str(path), "wb") as file:
        file.setparams((1, 2, rate, 0, "NONE", ""))
        file.writeframes(array.array("h", (round(16383 * value / peak) for value in samples)).tobytes())


def get(job: tuple[str, Path]) -> None:
    url, path = job
    if not path.exists():
        request = urllib.request.Request(url, headers={"Range": f"bytes=0-{MOST_BYTES - 1}"})
        with urllib.request.urlopen(request) as answer:
            path.write_bytes(answer.read())


def main() -> None:
    for name in ("handclaps", "fsd50k", "numbers", "speech"):
        (DOWNLOADS / name).mkdir(parents=True, exist_ok=True)

    levels = DOWNLOADS / "levels.tsv"
    if len(list((DOWNLOADS / "handclaps").iterdir())) < 500 or not levels.exists():
        with urllib.request.urlopen(HANDCLAPS) as answer:
            content = answer.read()
        if hashlib.sha256(content).hexdigest() != HANDCLAPS_SHA256:
            raise ValueError("handclaps.zip has changed")
        archive = zipfile.ZipFile(io.BytesIO(content))
        rows = ["person\tway\tclap\tlevel"]
        for name in sorted(archive.namelist()):
            parts = name.split("/")
            if len(parts) != 3 or not parts[2].endswith(".wav"):
                continue
            person, way, number = parts[0][-2:], parts[1], parts[2][4:6]
            # Always from the same microphone.
            rows.append(f"{person}\t{way}\t{number}\t{level_of(*samples_of(name, archive.read(name), 0)):.2f}")
            if number in CLAPS:
                save(DOWNLOADS / f"handclaps/{person}_{way}_{number}.wav", archive.read(name), CLAPS[number])
        levels.write_text("\n".join(rows) + "\n")

    with open(HERE / "sounds.tsv", newline="") as file:
        clips = list(csv.DictReader(file, delimiter="\t"))
    jobs = [(f"{FSD50K}/{clip['folder']}/{clip['id']}.wav", DOWNLOADS / f"fsd50k/{clip['id']}.wav") for clip in clips]
    for speaker in range(1, 61):
        for digit in range(10):
            name = f"{digit}_{speaker:02d}"
            jobs.append((f"{NUMBERS}/{speaker:02d}/{name}_0.wav", DOWNLOADS / f"numbers/{name}.wav"))
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(get, jobs))

    for language in ("de_de", "hr_hr", "en_us"):
        for part in ("dev", "test"):
            path = lambda n: DOWNLOADS / f"speech/{language}-{part}-{n:02d}.wav"  # noqa: E731
            if path(SENTENCES - 1).exists():
                continue
            # Only the beginning of the archive is downloaded.
            with urllib.request.urlopen(f"{FLEURS}/{language}/audio/{part}.tar.gz") as answer:
                archive = tarfile.open(fileobj=answer, mode="r|gz")
                count = 0
                for member in archive:
                    if member.isfile() and member.name.endswith(".wav"):
                        save(path(count), archive.extractfile(member).read())
                        count += 1
                    if count == SENTENCES:
                        break
    for folder in sorted(path for path in DOWNLOADS.iterdir() if path.is_dir()):
        print(f"{folder.name}: {len(list(folder.iterdir()))} files")


if __name__ == "__main__":
    main()
