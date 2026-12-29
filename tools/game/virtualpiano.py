"""A digital piano made of nothing, for `midi.mjs`: a port of ALSA, which Chrome on Linux takes for a real one. Needs no package and no root.

Reads lines: a number is a key, struck and released; "off" and "on" are the switch of the piano. Writes when each was struck, in
milliseconds since 1970.
"""

import ctypes
import sys
import time

ALSA = ctypes.CDLL("libasound.so.2")
# From <alsa/seq.h> and <alsa/seq_event.h>.
OPEN_DUPLEX, CAP_READ, CAP_SUBS_READ, TYPE_MIDI_GENERIC, TYPE_PIANO = 3, 1, 1 << 5, 1 << 1, 1 << 20
NOTE_ON, DIRECT, SUBSCRIBERS, UNKNOWN = 6, 253, 254, 253


class Event(ctypes.Structure):
    _fields_ = [
        ("type", ctypes.c_uint8), ("flags", ctypes.c_uint8), ("tag", ctypes.c_uint8), ("queue", ctypes.c_uint8), ("time", ctypes.c_uint32 * 2),
        ("source", ctypes.c_uint8 * 2), ("dest", ctypes.c_uint8 * 2),
        ("channel", ctypes.c_uint8), ("note", ctypes.c_uint8), ("velocity", ctypes.c_uint8), ("off", ctypes.c_uint8), ("duration", ctypes.c_uint32), ("rest", ctypes.c_uint32),
    ]


def switch_on() -> tuple[ctypes.c_void_p, int]:
    piano = ctypes.c_void_p()
    if ALSA.snd_seq_open(ctypes.byref(piano), b"default", OPEN_DUPLEX, 0) < 0:
        sys.exit("There is no ALSA sequencer.")
    ALSA.snd_seq_set_client_name(piano, b"Virtual Piano")
    return piano, ALSA.snd_seq_create_simple_port(piano, b"Virtual Piano", CAP_READ | CAP_SUBS_READ, TYPE_MIDI_GENERIC | TYPE_PIANO)


def send(piano: ctypes.c_void_p, port: int, key: int, velocity: int) -> None:
    event = Event(type=NOTE_ON, queue=DIRECT, note=key, velocity=velocity)
    event.source[1] = port
    event.dest[0], event.dest[1] = SUBSCRIBERS, UNKNOWN
    ALSA.snd_seq_event_output_direct(piano, ctypes.byref(event))


on = None
for line in sys.stdin:
    word = line.strip()
    if word == "on" and on is None:
        on = switch_on()
    elif word == "off" and on is not None:
        ALSA.snd_seq_close(on[0])
        on = None
    elif word.isdigit() and on is not None:
        print(int(word), time.time() * 1000, flush=True)
        send(*on, int(word), 64)
        time.sleep(0.02)
        # As many pianos end a tone.
        send(*on, int(word), 0)
