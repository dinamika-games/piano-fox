"""Compares our streaming model with the original one on the same sound.

    .venv/bin/python tools/network/check.py [WAV at 16 kHz, one channel]

It runs the unchanged code of online_amt, our model in PyTorch, and the exported
one in ONNX Runtime. Without a WAV, it takes the one of tune.py, and also tells
when the strikes were heard. Then it writes the first seconds, and the answers of
the original to them, to test/network-reference.json, with which `npm test`
checks ONNX Runtime Web.
"""

import base64
import json
import sys
from pathlib import Path

import librosa.filters
import librosa.util
import numpy as np
import onnxruntime
import soundfile
import torch

from checkpoint import load_checkpoint
from paths import CHECKPOINT, DOWNLOADS, MODEL, ORIGINAL, REFERENCE
from streaming import DELAY, SOUNDING, STATES, STEP, STRUCK, StreamingTranscriber

RATE = 16000
REFERENCE_STEPS = 125  # 4 s


def original(steps: np.ndarray) -> np.ndarray:
    # NOTE: online_amt was written for librosa 0.7, which took these arguments
    # by position. The code itself stays as it is.
    mel, pad_center = librosa.filters.mel, librosa.util.pad_center
    librosa.filters.mel = lambda sr, n_fft, n_mels, fmin, fmax, htk: mel(
        sr=sr, n_fft=n_fft, n_mels=n_mels, fmin=fmin, fmax=fmax, htk=htk
    )
    librosa.util.pad_center = lambda data, size: pad_center(data, size=size)
    sys.path.insert(0, str(ORIGINAL))
    from autoregressive.models import AR_Transcriber
    from transcribe import OnlineTranscriber

    # As `load_model` of online_amt, but without running code from the file.
    saved = load_checkpoint(CHECKPOINT)
    model = AR_Transcriber(229, 88, saved["model_complexity_conv"], saved["model_complexity_lstm"])
    model.load_state_dict(saved["model_state_dict"])

    answers = []
    step = model.lm_model_step

    def listen_in(*arguments):
        probabilities, hidden = step(*arguments)
        answers.append(probabilities[0, 0].clone())  # It is changed afterwards.
        return probabilities, hidden

    model.lm_model_step = listen_in
    transcriber = OnlineTranscriber(model)
    # NOTE: online_amt stops computing when it was quiet for some seconds. We do
    # not, as a soft piano far from the microphone may be as quiet.
    transcriber.inten_threshold = -1
    for samples in steps:
        transcriber.inference(samples)
    return torch.stack(answers).numpy()


def streaming(steps: np.ndarray) -> np.ndarray:
    model = StreamingTranscriber.load(CHECKPOINT)
    state = tuple(model.initial_state().values())
    answers = []
    with torch.no_grad():
        for samples in steps:
            probabilities, *state = model(torch.from_numpy(samples)[None], *state)
            answers.append(probabilities)
    return torch.stack(answers).numpy()


def exported(steps: np.ndarray) -> np.ndarray:
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    session = onnxruntime.InferenceSession(MODEL, options, providers=["CPUExecutionProvider"])
    types = {"tensor(float)": np.float32, "tensor(int64)": np.int64}
    state = {i.name: np.zeros(i.shape, types[i.type]) for i in session.get_inputs() if i.name != "samples"}
    answers = []
    for samples in steps:
        probabilities, *after = session.run(None, {"samples": samples[None], **state})
        state = dict(zip(state, after, strict=True))
        answers.append(probabilities)
    return np.stack(answers)


def decided(probabilities: np.ndarray) -> np.ndarray:
    """What online_amt takes the keys to do."""
    return (probabilities * np.where(np.arange(STATES) >= STRUCK, 2, 1)).argmax(axis=2)


def compare(name: str, ours: np.ndarray, reference: np.ndarray) -> None:
    error = np.abs(ours - reference)
    other = int((decided(ours) != decided(reference)).sum())
    print(f"{name}: largest difference of a probability {error.max():.1e}, mean {error.mean():.1e}; "
          f"other decisions: {other} of {reference.shape[0] * reference.shape[1]}")


def report_strikes(probabilities: np.ndarray) -> None:
    played = [(note["seconds"], note["key"]) for note in json.loads((DOWNLOADS / "tune.json").read_text())]
    states = decided(probabilities)
    strikes = states >= STRUCK
    strikes[1:] &= states[:-1] < STRUCK
    # The moment which a step tells about; see `DELAY`.
    heard = [((n + 1) * STEP / RATE - DELAY / RATE, 21 + key) for n, key in np.argwhere(strikes)]
    errors, extra = [], list(heard)
    for time, key in played:
        near = [h for h in extra if h[1] == key and abs(h[0] - time) < 0.1]
        if not near:
            print(f"  Not heard: key {key} at {time:.2f} s")
            continue
        best = min(near, key=lambda h: abs(h[0] - time))
        extra.remove(best)
        errors.append(best[0] - time)
    for time, key in extra:
        print(f"  Not played: key {key} at {time:.2f} s")
    ms = 1000 * np.array(errors)
    print(f"Strikes: {len(errors)} of {len(played)} heard, {len(extra)} too many; "
          f"heard minus played: mean {ms.mean():+.0f} ms, from {ms.min():+.0f} to {ms.max():+.0f} ms")


def write_reference(steps: np.ndarray) -> None:
    """Small enough for the repository: the sound with 16 bits, and only the keys
    for which there is something to tell."""
    whole = np.round(steps[:REFERENCE_STEPS] * 32768).astype("<i2")
    answers = original(whole.astype(np.float32) / 32768)
    struck = answers[:, :, STRUCK:].sum(axis=2)
    sounding = answers[:, :, SOUNDING:].sum(axis=2)
    heard = [
        [int(n), int(key), round(float(struck[n, key]), 5), round(float(sounding[n, key]), 5)]
        for n, key in np.argwhere(np.maximum(struck, sounding) > 0.001)
    ]
    samples = base64.b64encode(whole.tobytes()).decode()
    REFERENCE.write_text(json.dumps({"samples": samples, "heard": heard}) + "\n")
    print(f"{REFERENCE}: {len(whole)} steps")


def main() -> None:
    # NOTE: The threads wait for each other in each of the many short steps, which
    # takes ages on a busy computer.
    torch.set_num_threads(1)
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DOWNLOADS / "tune-16k.wav"
    sound, rate = soundfile.read(path, dtype="float32")
    if rate != RATE or sound.ndim != 1:
        raise SystemExit("The sound must have 16 kHz and one channel.")
    steps = sound[: len(sound) // STEP * STEP].reshape(-1, STEP)
    print(f"{path.name}: {len(steps)} steps, {len(steps) * STEP / RATE:.1f} s")

    reference = original(steps)
    compare("Ours in PyTorch  against online_amt", streaming(steps), reference)
    compare("Ours in ONNX     against online_amt", exported(steps), reference)
    if len(sys.argv) == 1:
        report_strikes(reference)
        write_reference(steps)


if __name__ == "__main__":
    main()
