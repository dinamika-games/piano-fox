"""Gets recorded strikes with known times, for measure.mjs.

    .venv/bin/python tools/onsets/fetch.py

It writes to tools/onsets/downloads/, about 190 MB, which Git ignores:

* upright/: single tones of an upright piano, VSCO 2 Community Edition (CC0).
* played/: five sonatas by Scarlatti and one by Haydn from MAESTRO v2.0.0 (Hawthorne et al., 2019),
  played on a grand piano which wrote down each strike, to about 3 ms. Their
  license is CC BY-NC-SA 4.0: only to measure, never for the repository.
"""

import io
import json
import struct
import sys
import urllib.request
import zipfile
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1] / "network"))
from paths import SAMPLES_URL  # noqa: E402

DOWNLOADS = Path(__file__).resolve().parent / "downloads"
MAESTRO = "https://storage.googleapis.com/magentadata/datasets/maestro/v2.0.0/maestro-v2.0.0.zip"
# One from each of six years, thus recorded differently.
PIECES = {
    "2008": "MIDI-Unprocessed_09_R3_2008_01-07_ORIG_MID--AUDIO_09_R3_2008_wav--3",
    "2009": "MIDI-Unprocessed_01_R1_2009_01-04_ORIG_MID--AUDIO_01_R1_2009_01_R1_2009_01_WAV",
    "2014": "MIDI-UNPROCESSED_01-03_R1_2014_MID--AUDIO_01_R1_2014_wav--2",
    "2017": "MIDI-Unprocessed_083_PIANO083_MID--AUDIO-split_07-09-17_Piano-e_2_-06_wav--2",
    # NOTE: We looked at these two only after all was tuned.
    "2004": "MIDI-Unprocessed_XP_04_R1_2004_03-05_ORIG_MID--AUDIO_04_R1_2004_06_Track06_wav",
    "2011": "MIDI-Unprocessed_03_R3_2011_MID--AUDIO_R3-D1_03_Track03_wav",
}


class Remote(io.RawIOBase):
    """A file on a server which gives parts of it, so that we get 140 MB and not 100 GB."""

    def __init__(self, url: str) -> None:
        self.url = url
        self.at = 0
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD")) as answer:
            self.size = int(answer.headers["Content-Length"])

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.at

    def seek(self, offset: int, whence: int = 0) -> int:
        self.at = offset + (0, self.at, self.size)[whence]
        return self.at

    def readinto(self, buffer) -> int:
        end = min(self.size, self.at + len(buffer))
        if self.at >= end:
            return 0
        request = urllib.request.Request(self.url, headers={"Range": f"bytes={self.at}-{end - 1}"})
        with urllib.request.urlopen(request) as answer:
            data = answer.read()
        buffer[: len(data)] = data
        self.at += len(data)
        return len(data)


def strikes(midi: bytes) -> list[dict]:
    """The struck keys in a MIDI file, with their times in seconds."""
    tracks, ticks_per_beat = struct.unpack(">HH", midi[10:14])
    events = []
    start = 14
    for _ in range(tracks):
        at = start + 8
        start = at + struct.unpack(">I", midi[start + 4 : at])[0]
        tick = status = 0

        def number() -> int:
            nonlocal at
            value = 0
            while True:
                byte = midi[at]
                at += 1
                value = value << 7 | byte & 0x7F
                if byte < 0x80:
                    return value

        while at < start:
            tick += number()
            if midi[at] & 0x80:
                status = midi[at]
                at += 1
            if status == 0xFF:
                kind = midi[at]
                at += 1
                length = number()
                if kind == 0x51:  # the tempo, in microseconds per beat
                    events.append((tick, 0, int.from_bytes(midi[at : at + length], "big")))
                at += length
            elif status in (0xF0, 0xF7):
                at += number()
            else:
                if status >> 4 == 9 and midi[at + 1] > 0:
                    events.append((tick, 1, midi[at]))
                at += 1 if status >> 4 in (0xC, 0xD) else 2

    found = []
    seconds, before, tempo = 0.0, 0, 500000
    for tick, kind, value in sorted(events):
        seconds += (tick - before) * tempo / ticks_per_beat / 1e6
        before = tick
        if kind == 0:
            tempo = value
        else:
            found.append({"seconds": round(seconds, 5), "key": value})
    return found


def main() -> None:
    upright = DOWNLOADS / "upright"
    upright.mkdir(parents=True, exist_ok=True)
    # Every fourth key, for G2 to A5.
    for loudness in (1, 2, 3):
        for number in range(10, 32, 2):
            path = upright / f"Player_dyn{loudness}_rr1_{number:03d}.wav"
            if not path.exists():
                with urllib.request.urlopen(f"{SAMPLES_URL}/{path.name}") as answer:
                    path.write_bytes(answer.read())
    print(f"{len(list(upright.iterdir()))} tones: {upright}")

    played = DOWNLOADS / "played"
    played.mkdir(exist_ok=True)
    if all((played / f"{year}.wav").exists() for year in PIECES):
        return
    archive = zipfile.ZipFile(io.BufferedReader(Remote(MAESTRO), 1 << 20))
    for year, name in PIECES.items():
        path = f"maestro-v2.0.0/{year}/{name}"
        listed = strikes(archive.read(f"{path}.midi"))
        (played / f"{year}.json").write_text(json.dumps(listed))
        (played / f"{year}.wav").write_bytes(archive.read(f"{path}.wav"))
        print(f"{year}: {len(listed)} strikes")


if __name__ == "__main__":
    main()
