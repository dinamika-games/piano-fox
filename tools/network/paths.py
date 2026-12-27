"""Where the tools keep their files, and what the files of others must be."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Git ignores what we download: of the network, only our export belongs in the
# repository, see docs/LICENSES.md.
DOWNLOADS = ROOT / "tools" / "network" / "downloads"
MODEL = ROOT / "public" / "network" / "piano.onnx"
# All versions of the network, to compare them; see shrink.py.
CANDIDATES = DOWNLOADS / "candidates"
REFERENCE = ROOT / "test" / "network-reference.json"

# The original repository, https://github.com/jdasam/online_amt (Jeong, 2020),
# at the commit which docs/LICENSES.md describes.
COMMIT = "ad12550909a1d86f699097d11885f427054a5ac2"

# The weights are in Git LFS, thus from another server.
CHECKPOINT = DOWNLOADS / "model-180000.pt"
CHECKPOINT_URL = f"https://media.githubusercontent.com/media/jdasam/online_amt/{COMMIT}/model-180000.pt"
CHECKPOINT_SHA256 = "54ab4907b517dbfa2dbbee834db18d31d103ee25d690860595181162d235e3a0"

# The code of online_amt, against which check.py compares ours. We only run it
# there, and do not keep it in our repository.
ORIGINAL = DOWNLOADS / "online_amt"
ORIGINAL_URL = f"https://raw.githubusercontent.com/jdasam/online_amt/{COMMIT}"
ORIGINAL_SHA256 = {
    "autoregressive/constants.py": "911d0546f78f1b74899e7b556c62e35677ff61d382064dcfc79fdd235d61b9a8",
    "autoregressive/mel.py": "546c549e75e3e1fe72fb49c272ed40dbad2ae1929243c5169585b6806ae3fdd5",
    "autoregressive/models.py": "9c60ccb749c4ebe5c296e69f66a6ccc97b4dd1bc7571607a24a5a9519b6f9f1e",
    "transcribe.py": "f068c6f166319e52559a4df46f6aeca313b75fa93844d2d4d118fb17d0de1f6b",
    "LICENSE": "ac167cd16f08e99d235791c4c4e67ae34eac9d7c4e4e72850d41736b199ef2ea",
}

# Tones of a real, acoustic upright piano: VSCO 2 Community Edition by Versilian
# Studios, sampled by Simon Dalzell of Ivy Audio. CC0,
# https://github.com/sgossner/VSCO-2-CE
SAMPLES = DOWNLOADS / "upright"
SAMPLES_URL = (
    "https://raw.githubusercontent.com/sgossner/VSCO-2-CE"
    "/52ceb8232052f43e60090dbdccc6eff7d0252ac2/Keys/Upright%20Piano"
)
