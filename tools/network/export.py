"""Makes the ONNX model for the browser from the original weights.

    .venv/bin/python tools/network/export.py

NOTE: The model contains the weights of online_amt, which are not under our
license: see public/network/NOTICE.md. It is in Git LFS, where every version
stays for good, so commit a new one only when it is needed.
"""

import onnx
import torch

from checkpoint import sha256
from paths import CHECKPOINT, MODEL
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


def main() -> None:
    model = StreamingTranscriber.load(CHECKPOINT)
    state = model.initial_state()
    MODEL.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        model,
        (torch.zeros(1, STEP), *state.values()),
        MODEL,
        dynamo=True,
        external_data=False,
        opset_version=20,
        # `src/hearing/network.ts` relies on these names: the output "next_x" is
        # the state "x" of the next step.
        input_names=["samples", *state],
        output_names=["probabilities", *(f"next_{name}" for name in state)],
    )
    exported = without_traces(onnx.load(MODEL))
    onnx.save(exported, MODEL)
    onnx.checker.check_model(MODEL, full_check=True)
    print("Operators:", ", ".join(sorted({node.op_type for node in exported.graph.node})))
    print(f"{MODEL}: {MODEL.stat().st_size / 1e6:.1f} MB, SHA-256 {sha256(MODEL)}")


if __name__ == "__main__":
    main()
