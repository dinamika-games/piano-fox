"""Makes the ONNX model for the browser from the original weights.

    .venv/bin/python tools/network/export.py            # the one which the page loads
    .venv/bin/python tools/network/export.py float32    # another version in its place
    .venv/bin/python tools/network/export.py --all      # all versions, to compare them

The versions are those of shrink.py. With --all, they go to
tools/network/downloads/candidates/, which Git ignores.

NOTE: The model contains the weights of online_amt, which are not under our
license: see public/network/NOTICE.md. It is in Git LFS, where every version
stays for good, so commit a new one only when it is needed.
"""

import argparse
import tempfile
from pathlib import Path

import onnx
import torch

from checkpoint import sha256
from paths import CANDIDATES, CHECKPOINT, MODEL
from shrink import CHOSEN, VERSIONS, make
from streaming import STEP, StreamingTranscriber


def without_traces(model: onnx.ModelProto) -> onnx.ModelProto:
    """The exporter writes down where in the code each part comes from, with the
    directories of this computer. That is nobody's business."""
    graph = model.graph
    for part in (*graph.node, *graph.input, *graph.output, *graph.value_info, *graph.initializer, graph):
        part.ClearField("metadata_props")
        part.ClearField("doc_string")
    model.ClearField("metadata_props")
    model.doc_string = (
        "The network of online_amt (Jeong, 2020), as one step of 32 ms for live sound. "
        "Weights: https://github.com/jdasam/online_amt, MIT, Copyright (c) 2025 Dasaem Jeong; "
        "trained on MAESTRO v2.0.0 (CC BY-NC-SA 4.0). Not under the MIT license of Piano Fox, see NOTICE.md."
    )
    return model


def full() -> onnx.ModelProto:
    """With the weights as they are, in 32 bits."""
    model = StreamingTranscriber.load(CHECKPOINT)
    state = model.initial_state()
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "full.onnx"
        torch.onnx.export(
            model,
            (torch.zeros(1, STEP), *state.values()),
            path,
            dynamo=True,
            external_data=False,
            opset_version=20,
            # `src/hearing/network.ts` relies on these names: the output "next_x" is
            # the state "x" of the next step.
            input_names=["samples", *state],
            output_names=["probabilities", *(f"next_{name}" for name in state)],
        )
        return without_traces(onnx.load(path))


def save(model: onnx.ModelProto, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, path)
    onnx.checker.check_model(path, full_check=True)
    print(f"{path}: {path.stat().st_size / 1e6:.1f} MB, SHA-256 {sha256(path)}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("version", nargs="?", choices=VERSIONS, default=CHOSEN)
    parser.add_argument("--all", action="store_true")
    arguments = parser.parse_args()
    model = full()
    if arguments.all:
        for name in VERSIONS:
            save(make(name, model), CANDIDATES / f"{name}.onnx")
    else:
        save(make(arguments.version, model), MODEL)


if __name__ == "__main__":
    main()
