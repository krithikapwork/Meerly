#!/usr/bin/env bash
# One-time setup for the Meerly aligner (macOS / Linux).
# Creates aligner/.venv, installs Python deps, downloads the model
# (122 MB) from Hugging Face into aligner/model/. Idempotent:
# re-running skips anything already present.
set -euo pipefail
cd "$(dirname "$0")"

MODEL_BASE="https://huggingface.co/chiranjeevisagi/wav2vec2-vedic-aligner/resolve/main"
MODEL_SHA256="13dbf78e25a229e31dac7f5cde178cc22a903dbb0033123231f4b2e8275ebc96"
MODEL_SIZE=121992256

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 not found. Install Python 3.10+ (macOS: brew install python3)." >&2
  exit 1
fi
python3 - <<'PY'
import sys
if sys.version_info < (3, 10):
    sys.exit(f"Python 3.10+ required, found {sys.version.split()[0]}")
PY

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "WARNING: ffmpeg not found on PATH. The aligner needs it to decode audio."
  echo "  macOS:  brew install ffmpeg"
  echo "  Ubuntu: sudo apt install ffmpeg"
fi

if [ ! -x .venv/bin/python ]; then
  echo "Creating .venv ..."
  python3 -m venv .venv
fi
echo "Installing Python dependencies ..."
.venv/bin/pip install --quiet --upgrade pip
.venv/bin/pip install --quiet -r requirements.txt

mkdir -p model
download() {  # url dest
  if [ -s "$2" ]; then
    echo "Already have $2 (skipping download)"
  else
    echo "Downloading $2 ..."
    curl -L --fail --progress-bar "$1" -o "$2.part"
    mv "$2.part" "$2"
  fi
}
download "$MODEL_BASE/onnx/model.int8.onnx"    model/model.int8.onnx
download "$MODEL_BASE/onnx/vocab.json"         model/vocab.json
download "$MODEL_BASE/config.json"             model/config.json
download "$MODEL_BASE/onnx/processor_config.json" model/processor_config.json

# Verify the big file: size, and SHA-256 when a tool is available.
actual_size=$(wc -c < model/model.int8.onnx | tr -d ' ')
if [ "$actual_size" != "$MODEL_SIZE" ]; then
  echo "Model size mismatch: got $actual_size bytes, expected $MODEL_SIZE." >&2
  echo "Delete aligner/model/model.int8.onnx and re-run ./aligner/setup.sh" >&2
  exit 1
fi
if command -v shasum >/dev/null 2>&1; then
  actual_sha=$(shasum -a 256 model/model.int8.onnx | awk '{print $1}')
elif command -v sha256sum >/dev/null 2>&1; then
  actual_sha=$(sha256sum model/model.int8.onnx | awk '{print $1}')
else
  actual_sha=""
fi
if [ -n "$actual_sha" ] && [ "$actual_sha" != "$MODEL_SHA256" ]; then
  echo "Model SHA-256 mismatch (got $actual_sha)." >&2
  echo "Delete aligner/model/model.int8.onnx and re-run ./aligner/setup.sh" >&2
  exit 1
fi

echo
echo "Setup done. Align a lesson with:"
echo "  ./aligner/align recording.m4a captions.txt --devanagari captions-devanagari.txt"
echo "Output lands in aligner/out/ plus a zip ready for the Drive lesson folder."
