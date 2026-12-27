"""Smaller versions of the network. export.py makes them; docs/NETWORK-SIZE.md
tells how they compare.

NOTE: Computing with 8 bits, a scale and a zero point is the scheme of Jacob et al.
(2018), as ONNX Runtime does it. See docs/REFERENCES.md.
"""

import tempfile
from collections.abc import Callable
from pathlib import Path

import numpy as np
import onnx
import onnxruntime
from onnx import TensorProto, helper, numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic

# The large layers, as the exporter calls them.
DENSE = "node_MatMul_43"  # 7296 x 1024, more than half of the file
LSTMS = ["node_LSTM_101", "node_LSTM_162"]
LAST = "node_MatMul_175"
LARGE = [DENSE, *LSTMS, LAST]
CONVOLUTIONS = ["node_Conv_272", "node_Conv_273"]

# Smaller ones are not worth it. The filters of the features stay as they are,
# too: they are mostly zeros, and all that follows depends on them.
SMALLEST = 10_000
KEEP = "permute"


def folded(model: onnx.ModelProto) -> onnx.ModelProto:
    """Without the detours by which the exporter hands the weights to the LSTM:
    otherwise, the tools do not see that they are constant."""
    with tempfile.TemporaryDirectory() as directory:
        before, after = Path(directory) / "before.onnx", Path(directory) / "after.onnx"
        onnx.save(model, before)
        options = onnxruntime.SessionOptions()
        options.graph_optimization_level = onnxruntime.GraphOptimizationLevel.ORT_ENABLE_BASIC
        options.optimized_model_filepath = str(after)
        # NOTE: It would make a Gemm of a MatMul and an Add, which the tools for 8
        # bits leave alone.
        onnxruntime.InferenceSession(
            before, options, providers=["CPUExecutionProvider"], disabled_optimizers=["MatMulAddFusion"]
        )
        return onnx.load(after)


def large(model: onnx.ModelProto) -> list[onnx.TensorProto]:
    return [
        tensor
        for tensor in model.graph.initializer
        if tensor.data_type == TensorProto.FLOAT and np.prod(tensor.dims) >= SMALLEST and tensor.name != KEEP
    ]


def stored_as_float16(model: onnx.ModelProto) -> onnx.ModelProto:
    """Half the size. ONNX Runtime makes 32 bits of it when it loads the file, so
    it computes as before."""
    casts = []
    for tensor in large(model):
        values = numpy_helper.to_array(tensor)
        name = tensor.name
        tensor.CopyFrom(numpy_helper.from_array(values.astype(np.float16), f"{name}_16"))
        casts.append(helper.make_node("Cast", [f"{name}_16"], [name], f"{name}_expand", to=TensorProto.FLOAT))
    for cast in reversed(casts):
        model.graph.node.insert(0, cast)
    return model


def stored_as_int8(model: onnx.ModelProto) -> onnx.ModelProto:
    """A quarter of the size, also expanded when loaded. Each output of a layer
    has a scale of its own."""
    nodes, scales = [], []
    for tensor in large(model):
        values = numpy_helper.to_array(tensor)
        name = tensor.name
        # Output channels are last in a MatMul, second in an LSTM, first in a Conv.
        axis = {2: 1, 3: 1, 4: 0}[values.ndim]
        others = tuple(i for i in range(values.ndim) if i != axis)
        scale = np.maximum(np.abs(values).max(axis=others, keepdims=True) / 127, 1e-12).astype(np.float32)
        tensor.CopyFrom(numpy_helper.from_array(np.round(values / scale).astype(np.int8), f"{name}_8"))
        scales.append(numpy_helper.from_array(scale, f"{name}_scale"))
        nodes += [
            helper.make_node("Cast", [f"{name}_8"], [f"{name}_whole"], f"{name}_expand", to=TensorProto.FLOAT),
            helper.make_node("Mul", [f"{name}_whole", f"{name}_scale"], [name], f"{name}_rescale"),
        ]
    model.graph.initializer.extend(scales)
    for node in reversed(nodes):
        model.graph.node.insert(0, node)
    return model


def computed_with_int8(
    model: onnx.ModelProto, nodes: list[str], per_channel: bool = False, weight_type: QuantType = QuantType.QInt8
) -> onnx.ModelProto:
    """ONNX Runtime computes these layers with whole numbers of 8 bits, whose
    scale it finds anew in each step."""
    with tempfile.TemporaryDirectory() as directory:
        before, after = Path(directory) / "before.onnx", Path(directory) / "after.onnx"
        onnx.save(model, before)
        quantize_dynamic(
            before,
            after,
            nodes_to_quantize=nodes,
            per_channel=per_channel,
            weight_type=weight_type,
        )
        return onnx.load(after)


VERSIONS: dict[str, Callable[[onnx.ModelProto], onnx.ModelProto]] = {
    "float32": lambda model: model,
    "stored-16": stored_as_float16,
    "stored-8": stored_as_int8,
    "dense-8": lambda model: computed_with_int8(model, [DENSE]),
    "lstm-8": lambda model: computed_with_int8(model, LSTMS),
    "large-8": lambda model: computed_with_int8(model, LARGE),
    "large-8-channel": lambda model: computed_with_int8(model, LARGE, per_channel=True),
    "large-8-unsigned": lambda model: computed_with_int8(model, LARGE, weight_type=QuantType.QUInt8),
    "all-8": lambda model: computed_with_int8(model, [*LARGE, *CONVOLUTIONS]),
}


# The one which the page loads.
CHOSEN = "stored-16"


def make(name: str, model: onnx.ModelProto) -> onnx.ModelProto:
    copy = onnx.ModelProto()
    copy.CopyFrom(model)
    smaller = VERSIONS[name](copy if name == "float32" else folded(copy))
    smaller.doc_string = model.doc_string
    return smaller
