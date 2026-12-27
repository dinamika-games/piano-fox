"""The network of online_amt as one step: 32 ms of sound and a state go in, the
probabilities and the new state come out.

It follows the code of online_amt, https://github.com/jdasam/online_amt: the
layers are those of `autoregressive/models.py`, the features those of
`autoregressive/mel.py`, and the streaming that of `OnlineTranscriber` in
`transcribe.py`. The model is by Kwon, Jeong and Nam (2020), the version for live
sound by Jeong (2020), and both build on Onsets and Frames (Hawthorne et al.,
2018). See docs/REFERENCES.md; the notices of the licenses are in
docs/NOTICES.md.
"""

from pathlib import Path

import torch
from torch import nn

from checkpoint import load_checkpoint

STEP = 512  # samples at 16 kHz
WINDOW = 2048  # samples of one spectrum
MELS = 229
KEYS = 88
# What a key does in a step. The meaning follows from how online_amt reads them:
# off, just released, sounding, struck, struck again while sounding.
STATES = 5
SOUNDING = 2  # From here on, the key sounds.
STRUCK = 3  # From here on, the states are strikes.

# How far the answer lies behind: the network has three layers, one after the
# other, which each look one step ahead, and a spectrum tells about the middle of
# its window.
DELAY = 3 * STEP + WINDOW // 2


class ConvStack(nn.Module):
    """The names of the layers are those of the checkpoint."""

    def __init__(self, size: int):
        super().__init__()
        narrow, wide = size // 16, size // 8
        # NOTE: No padding in time, only across the pitches: when streaming, the
        # neighbours in time are the real ones.
        self.cnn = nn.Sequential(
            nn.Conv2d(1, narrow, 3, padding=(0, 1)),
            nn.BatchNorm2d(narrow),
            nn.ReLU(),
            nn.Conv2d(narrow, narrow, 3, padding=(0, 1)),
            nn.BatchNorm2d(narrow),
            nn.ReLU(),
            nn.MaxPool2d((1, 2)),
            nn.Dropout(0.25),
            nn.Conv2d(narrow, wide, 3, padding=(0, 1)),
            nn.BatchNorm2d(wide),
            nn.ReLU(),
            nn.MaxPool2d((1, 2)),
            nn.Dropout(0.25),
        )
        self.fc = nn.Sequential(nn.Linear(wide * (MELS // 4), size), nn.Dropout(0.5))


class StreamingTranscriber(nn.Module):
    """All tensors of the state are zero at the start, and after a gap."""

    def __init__(self, complexity_conv: int, complexity_lstm: int):
        super().__init__()
        size = 16 * complexity_conv
        self.hidden = 16 * complexity_lstm
        self.acoustic_model = ConvStack(size)
        self.language_model = nn.LSTM(size + 2 * KEYS, self.hidden, num_layers=2, batch_first=True)
        self.language_post = nn.Sequential(nn.Linear(self.hidden, KEYS * STATES))
        self.class_embedding = nn.Embedding(STATES, 2)
        # The filters with which the network was trained are in the checkpoint.
        self.register_buffer("mel_basis", torch.zeros(MELS, WINDOW // 2 + 1))
        self.register_buffer("window", torch.hann_window(WINDOW, periodic=True), persistent=False)

    @staticmethod
    def load(path: Path) -> "StreamingTranscriber":
        saved = load_checkpoint(path)
        weights = dict(saved["model_state_dict"])
        model = StreamingTranscriber(saved["model_complexity_conv"], saved["model_complexity_lstm"])
        weights["mel_basis"] = weights.pop("melspectrogram.mel_basis")
        # The Fourier transform as a matrix; we compute it with an FFT.
        del weights["melspectrogram.stft.forward_basis"]
        model.load_state_dict(weights)
        model.eval()
        model.remember_silence()
        return model

    def remember_silence(self) -> None:
        """What the layers give for silence, from which the state is counted.

        So a state of zeros means "it was silent before", as at the start of
        online_amt, and nobody else has to know these values.
        """
        with torch.no_grad():
            mel = self.mel(torch.zeros(1, WINDOW)).expand(1, 1, 5, MELS)
            first = self.first(mel)
            second = self.second(first)
        self.register_buffer("silent_mel", mel[:, :, :2].clone(), persistent=False)
        self.register_buffer("silent_first", first[:, :, :2].clone(), persistent=False)
        self.register_buffer("silent_second", second[:, :, :1].expand(-1, -1, 2, -1).clone(), persistent=False)

    def initial_state(self) -> dict[str, torch.Tensor]:
        return {
            "sound": torch.zeros(1, WINDOW - STEP),
            "mel": torch.zeros_like(self.silent_mel),
            "first": torch.zeros_like(self.silent_first),
            "second": torch.zeros_like(self.silent_second),
            "h": torch.zeros(2, 1, self.hidden),
            "c": torch.zeros(2, 1, self.hidden),
            "keys": torch.zeros(1, KEYS, dtype=torch.int64),
        }

    def mel(self, window: torch.Tensor) -> torch.Tensor:
        spectrum = torch.fft.rfft(window * self.window)
        magnitude = torch.sqrt(spectrum.real**2 + spectrum.imag**2)
        mel = magnitude @ self.mel_basis.T
        return torch.log(torch.clamp(mel, min=1e-5)).view(1, 1, 1, MELS)

    def first(self, x: torch.Tensor) -> torch.Tensor:
        return self.acoustic_model.cnn[0:3](x)

    def second(self, x: torch.Tensor) -> torch.Tensor:
        return self.acoustic_model.cnn[3:8](x)

    def third(self, x: torch.Tensor) -> torch.Tensor:
        return self.acoustic_model.cnn[8:13](x)

    def forward(self, samples, sound, mel, first, second, h, c, keys):
        """`samples` are the next 512 ones; the rest is the state.

        Gives the probability of each state for each key, 88 x 5, and the state.
        """
        window = torch.cat((sound, samples), dim=1)
        mels = torch.cat((mel + self.silent_mel, self.mel(window)), dim=2)
        firsts = torch.cat((first + self.silent_first, self.first(mels)), dim=2)
        seconds = torch.cat((second + self.silent_second, self.second(firsts)), dim=2)
        heard = self.acoustic_model.fc(self.third(seconds).transpose(1, 2).flatten(-2))

        before = self.class_embedding(keys).view(1, 1, 2 * KEYS)
        out, (h, c) = self.language_model(torch.cat((heard, before), dim=2), (h, c))
        probabilities = torch.softmax(self.language_post(out).view(KEYS, STATES), dim=1)
        # NOTE: online_amt counts strikes twice when it decides what the network
        # is told about the last step.
        weighted = torch.cat((probabilities[:, :STRUCK], 2 * probabilities[:, STRUCK:]), dim=1)
        return (
            probabilities,
            window[:, STEP:],
            mels[:, :, 1:] - self.silent_mel,
            firsts[:, :, 1:] - self.silent_first,
            seconds[:, :, 1:] - self.silent_second,
            h,
            c,
            torch.argmax(weighted, dim=1).view(1, KEYS),
        )
