"""Makes the three files behind "Write the words" in OUT:
sanskrit-1.onnx, sanskrit-1.json and ort-1.31.1.wasm.

  pip install torch transformers onnx onnxruntime
  python3 tools/word-model.py OUT [FOLDER]   # FOLDER: the model, already downloaded
  npm pack onnxruntime-web@1.31.1   # copy dist/ort-wasm-simd-threaded.wasm
                                    # to OUT/ort-1.31.1.wasm

Upload them to models/ in the private bucket. After changing a file give it a
new name, here and in js/teach/writer.js, because devices keep the old one."""
import json, os, sys
import torch
from huggingface_hub import hf_hub_download
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import Wav2Vec2ForCTC

out = sys.argv[1]
NAME = sys.argv[2] if len(sys.argv) > 2 else "Harveenchadha/vakyansh-wav2vec2-sanskrit-sam-60"
os.makedirs(out, exist_ok=True)
model = Wav2Vec2ForCTC.from_pretrained(NAME, attn_implementation="eager").eval()


class Logits(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.model = model

    def forward(self, x):
        return self.model(x).logits


big = os.path.join(out, "big.onnx")
torch.onnx.export(Logits(), (torch.randn(1, 48000),), big, input_names=["x"], output_names=["y"],
                  dynamic_axes={"x": {1: "t"}, "y": {1: "f"}}, opset_version=17, dynamo=False)
quantize_dynamic(big, os.path.join(out, "sanskrit-1.onnx"), weight_type=QuantType.QUInt8,
                 op_types_to_quantize=["MatMul"])
os.remove(big)
vocab_file = os.path.join(NAME, "vocab.json") if os.path.isdir(NAME) else hf_hub_download(NAME, "vocab.json")
vocab = json.load(open(vocab_file, encoding="utf-8"))
letters = [""] * (max(vocab.values()) + 1)
for letter, i in vocab.items():
    letters[i] = "" if letter.startswith("<") else letter
json.dump(letters, open(os.path.join(out, "sanskrit-1.json"), "w", encoding="utf-8"), ensure_ascii=False)
