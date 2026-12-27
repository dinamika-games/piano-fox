"""Reads the weights of online_amt without running code from the file.

NOTE: The checkpoint is a pickle, which can run any code when it is loaded. The
usual protection, `torch.load(..., weights_only=True)`, refuses this file, as it
is in the format from before PyTorch 1.6. So we give PyTorch an unpickler which
knows only the four harmless names which the file contains, and refuses all
others. This is the way which the documentation of Python recommends:
https://docs.python.org/3/library/pickle.html#restricting-globals
"""

import hashlib
import pickle
from collections import OrderedDict
from pathlib import Path
from types import SimpleNamespace

import torch

from paths import CHECKPOINT_SHA256

ALLOWED = {
    ("collections", "OrderedDict"): OrderedDict,
    ("torch._utils", "_rebuild_tensor_v2"): torch._utils._rebuild_tensor_v2,
    ("torch", "FloatStorage"): torch.FloatStorage,
    ("torch", "LongStorage"): torch.LongStorage,
}


class RestrictedUnpickler(pickle.Unpickler):
    def find_class(self, module, name):
        try:
            return ALLOWED[module, name]
        except KeyError:
            raise pickle.UnpicklingError(f"Not allowed in a checkpoint: {module}.{name}") from None


def restricted_load(file, **options):
    return RestrictedUnpickler(file, **options).load()


def sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def load_checkpoint(path: Path) -> dict:
    if sha256(path) != CHECKPOINT_SHA256:
        raise SystemExit(f"{path} is not the file we know. Get it with fetch.py.")
    return torch.load(
        path,
        map_location="cpu",
        weights_only=False,
        pickle_module=SimpleNamespace(
            __name__="restricted", Unpickler=RestrictedUnpickler, load=restricted_load
        ),
    )
