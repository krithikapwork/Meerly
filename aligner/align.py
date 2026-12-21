#!/usr/bin/env python3
"""Meerly caption-audio aligner.

Forced-aligns known captions onto a full recording and emits Meerly
lines.txt times. Default acoustic model: chiranjeevisagi/wav2vec2-vedic-aligner
(ONNX int8), a wav2vec2-CTC model fine-tuned on chanted Sanskrit for forced
alignment of a known Devanagari transcript. CTC blank is <s> (id 0).

The acoustic model is pluggable: anything implementing EmissionsProvider
(audio float32 16 kHz mono -> per-frame log-probabilities + vocab + blank id)
can be dropped in, e.g. a Meta MMS forced aligner for Tamil later.
"""
import argparse
import json
import os
import subprocess
import sys
import unicodedata

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FRAME_SEC = 0.02  # wav2vec2 stride 320 samples @16kHz


# ---------------------------------------------------------------- audio
def decode_audio(path):
    """Decode any ffmpeg-readable file to 16 kHz mono float32."""
    import shutil
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg not found on PATH. On macOS: "
                         "brew install ffmpeg")
    cmd = ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", "16000",
           "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32).copy()
    if audio.size == 0:
        raise SystemExit(f"no audio decoded from {path}")
    return audio


def normalize(audio):
    return (audio - audio.mean()) / (audio.std() + 1e-7)


# ------------------------------------------------- emissions providers
class EmissionsProvider:
    """Interface: log_probs(audio) -> (frames x vocab) log probabilities."""
    vocab = {}
    blank_id = 0
    frame_sec = FRAME_SEC

    def log_probs(self, audio):
        raise NotImplementedError


class OnnxEmissionsProvider(EmissionsProvider):
    """wav2vec2-CTC ONNX model (default: vedic aligner int8)."""

    def __init__(self, model_path, vocab_path, chunk_sec=18.0):
        import onnxruntime as ort
        self.vocab = json.load(open(vocab_path, encoding="utf-8"))
        self.blank_id = self.vocab.get("<s>", 0)  # model-card quirk
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = max(1, (os.cpu_count() or 2) - 1)
        self.session = ort.InferenceSession(
            model_path, opts, providers=["CPUExecutionProvider"])
        self.input_names = [i.name for i in self.session.get_inputs()]
        self.chunk_sec = chunk_sec

    def _run(self, chunk):
        feed = {}
        for name in self.input_names:
            if name == "attention_mask":
                feed[name] = np.ones((1, len(chunk)), dtype=np.int64)
            else:
                feed[name] = chunk.reshape(1, -1).astype(np.float32)
        logits = self.session.run(None, feed)[0][0]  # frames x vocab
        logits = logits - logits.max(axis=1, keepdims=True)
        logp = logits - np.log(np.exp(logits).sum(axis=1, keepdims=True))
        return logp.astype(np.float64)

    def _split_points(self, audio):
        """Split long audio near quiet points so chunks stay <= ~chunk_sec.
        Training clips were capped at 16 s; chunking also bounds memory."""
        sr, limit = 16000, int(self.chunk_sec * 16000)
        if len(audio) <= limit:
            return [0, len(audio)]
        pts, start = [0], 0
        while len(audio) - start > limit:
            lo = start + int(limit * 0.7)
            hi = start + limit
            # quietest 0.2 s window in [lo, hi]
            win = 3200
            seg = audio[lo:hi]
            energy = np.convolve(seg ** 2, np.ones(win) / win, mode="valid")
            cut = lo + int(np.argmin(energy)) + win // 2
            pts.append(cut)
            start = cut
        pts.append(len(audio))
        return pts

    def log_probs(self, audio):
        audio = normalize(audio)
        pts = self._split_points(audio)
        parts = [self._run(audio[pts[i]:pts[i + 1]])
                 for i in range(len(pts) - 1)]
        return np.vstack(parts) if len(parts) > 1 else parts[0]


# ------------------------------------------------------------- text
def is_devanagari(text):
    dev = sum(1 for c in text if "\u0900" <= c <= "\u097f")
    letters = sum(1 for c in text if c.isalpha())
    return letters and dev / letters > 0.5


def to_devanagari(text):
    """Roman -> Devanagari for alignment only. Proper IAST (with diacritics)
    converts well; informal roman (Janmadhyasya) is best-effort only."""
    try:
        from indic_transliteration import sanscript
    except ImportError:
        return text
    scheme = sanscript.IAST if any(ord(c) > 127 for c in text) \
        else sanscript.ITRANS
    return sanscript.transliterate(text.lower(), scheme,
                                    sanscript.DEVANAGARI)


def tokenize_line(text, vocab, unknown):
    """Caption text -> vocab token ids. Spaces become '|'."""
    text = unicodedata.normalize("NFC", text).strip()
    text = text.replace("\u0950", "ओ\u0902")          # ॐ -> ओ + ं
    text = text.replace("\u200c", "").replace("\u200d", "")
    ids = []
    for ch in text:
        if ch.isspace():
            if ids and ids[-1] != vocab["|"]:
                ids.append(vocab["|"])
        elif ch in vocab:
            ids.append(vocab[ch])
        elif ch not in "।॥.,!?;:'\"-–—()0123456789":
            unknown.add(ch)
    while ids and ids[-1] == vocab["|"]:
        ids.pop()
    return ids


# ------------------------------------------------- CTC forced alignment
def forced_align(logp, tokens, blank=0):
    """Viterbi CTC forced alignment.

    Returns list of (start_frame, end_frame_exclusive, mean_logprob)
    per token. Standard extended-sequence DP: blank, t1, blank, t2, ...
    """
    F = logp.shape[0]
    ext = [blank]
    for t in tokens:
        ext += [t, blank]
    S = len(ext)
    if F < len(tokens):
        raise ValueError("audio too short for transcript")
    NEG = -1e18
    dp = np.full((F, S), NEG)
    back = np.zeros((F, S), dtype=np.int8)  # 0 stay, 1 from s-1, 2 from s-2
    dp[0, 0] = logp[0, blank]
    if S > 1:
        dp[0, 1] = logp[0, ext[1]]
    for f in range(1, F):
        emit = logp[f, ext]
        stay = dp[f - 1]
        prev = np.empty(S); prev[0] = NEG; prev[1:] = dp[f - 1, :-1]
        skip = np.full(S, NEG)
        if S > 2:
            cand = dp[f - 1, :-2].copy()
            # cannot skip blank between identical tokens
            same = np.array([ext[s] == ext[s - 2] or ext[s] == blank
                             for s in range(2, S)])
            cand[same] = NEG
            skip[2:] = cand
        best = np.maximum(np.maximum(stay, prev), skip)
        back[f] = np.where(best == skip, 2, np.where(best == prev, 1, 0))
        dp[f] = best + emit
    # end in final blank or final token
    s = S - 1 if dp[F - 1, S - 1] >= dp[F - 1, S - 2] else S - 2
    path = np.zeros(F, dtype=int)
    for f in range(F - 1, -1, -1):
        path[f] = s
        s -= int(back[f, s]) if f > 0 else 0
    spans = []
    for i in range(len(tokens)):
        state = 2 * i + 1
        frames = np.where(path == state)[0]
        if len(frames) == 0:  # token squeezed out; place at nearest frame
            frames = np.array([min(F - 1, max(0, int(
                np.searchsorted(path, state))))])
        spans.append((int(frames[0]), int(frames[-1]) + 1,
                      float(logp[frames, tokens[i]].mean())))
    return spans


def greedy_decode(logp, vocab, blank=0):
    inv = {i: c for c, i in vocab.items()}
    out, prev = [], None
    for tok in np.argmax(logp, axis=1):
        if tok != prev and tok != blank:
            out.append(inv.get(int(tok), "?"))
        prev = tok
    return "".join(out).replace("|", " ").strip()


def extend_ends_over_sustain(results, audio, duration):
    """Elongated final vowels: the aligner ends a line at the last
    character's peak, but chanting sustains past it. Extend each end
    while the audio energy stays above a noise-relative threshold,
    stopping at a 0.2 s quiet run, the next line, or +1.5 s.
    Mutates results in place (entries are [start, end, conf] or None).
    """
    win = 320  # 20 ms at 16 kHz
    n = len(audio) // win
    if n == 0:
        return
    rms = np.sqrt((audio[:n * win].reshape(n, win) ** 2).mean(axis=1))
    thr = max(float(np.percentile(rms, 10)) * 3,
              float(np.percentile(rms, 90)) * 0.08)
    starts = [r[0] if r else None for r in results]
    for i, r in enumerate(results):
        if not r:
            continue
        next_start = next((s for s in starts[i + 1:] if s is not None),
                          duration)
        limit = min(next_start - 0.05, r[1] + 1.5, duration)
        last, quiet, f = r[1], 0, int(r[1] / 0.02)
        while f < n and f * 0.02 < limit:
            if rms[f] > thr:
                last, quiet = (f + 1) * 0.02, 0
            else:
                quiet += 1
                if quiet >= 10:  # 0.2 s of quiet: sustain is over
                    break
            f += 1
        r[1] = max(r[1], min(limit, last))


# ---------------------------------------------------------------- main
def fmt_time(sec):
    m, s = divmod(max(0.0, sec), 60)
    return f"{int(m)}:{s:05.2f}"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("audio")
    ap.add_argument("captions", help="captions.txt, one caption per line "
                    "(Devanagari preferred; roman best-effort)")
    ap.add_argument("--align-captions",
                    help="separate alignment text (e.g. Devanagari) while "
                    "captions.txt stays transliteration for display; "
                    "same line count/order")
    ap.add_argument("--out", help="write Meerly lines.txt here")
    ap.add_argument("--wavs", help="directory to cut 001.wav, 002.wav ...")
    ap.add_argument("--model", default=os.path.join(
        HERE, "model", "model.int8.onnx"))
    ap.add_argument("--vocab", default=os.path.join(
        HERE, "model", "vocab.json"))
    ap.add_argument("--cushion", type=float, default=0.08,
                    help="seconds added each side of a line (default 0.08)")
    args = ap.parse_args(argv)

    display = open(args.captions, encoding="utf-8").read().split("\n")
    if display and display[-1] == "":
        display.pop()
    align_text = display
    if args.align_captions:
        align_text = open(args.align_captions,
                          encoding="utf-8").read().split("\n")
        if align_text and align_text[-1] == "":
            align_text.pop()
        if len(align_text) != len(display):
            raise SystemExit("--align-captions must have the same number "
                             "of lines as captions")
    align_text = [t if (not t.strip() or is_devanagari(t))
                  else to_devanagari(t) for t in align_text]

    for needed in (args.model, args.vocab):
        if not os.path.exists(needed):
            raise SystemExit(
                f"model file missing: {needed}\n"
                "Run ./aligner/setup.sh once to download it "
                "(model weights are not committed to git).")
    provider = OnnxEmissionsProvider(args.model, args.vocab)
    audio = decode_audio(args.audio)
    duration = len(audio) / 16000
    logp = provider.log_probs(audio)
    frame_sec = duration / logp.shape[0]
    print(f"audio {duration:.2f}s, {logp.shape[0]} frames "
          f"({frame_sec*1000:.0f} ms/frame)")
    print("model hears:", greedy_decode(logp, provider.vocab,
                                        provider.blank_id))

    unknown, per_line_tokens, all_tokens = set(), [], []
    for text in align_text:
        ids = tokenize_line(text, provider.vocab, unknown) \
            if text.strip() else []
        per_line_tokens.append(ids)
        all_tokens += ids
    if unknown:
        print("characters not in model vocab (dropped):",
              " ".join(sorted(unknown)), file=sys.stderr)
    if not all_tokens:
        raise SystemExit("no alignable caption text")

    spans = forced_align(logp, all_tokens, provider.blank_id)

    # per-caption start/end from first/last token
    results, pos = [], 0
    for i, ids in enumerate(per_line_tokens):
        if not ids:
            results.append(None)
            continue
        chunk = spans[pos:pos + len(ids)]
        pos += len(ids)
        start = chunk[0][0] * frame_sec
        end = chunk[-1][1] * frame_sec
        conf = float(np.exp(np.mean([c[2] for c in chunk])))
        results.append([start, end, conf])
    extend_ends_over_sustain(results, audio, duration)
    # blank captions: boundary point between neighbours (documented)
    for i, r in enumerate(results):
        if r is None:
            prev_end = next((results[j][1] for j in range(i - 1, -1, -1)
                             if results[j]), 0.0)
            next_start = next((results[j][0] for j in range(i + 1,
                               len(results)) if results[j]), duration)
            mid = (prev_end + next_start) / 2
            results[i] = [mid, mid, 0.0]
    # cushion, clamped so lines never overlap neighbours
    for i, r in enumerate(results):
        lo = 0.0 if i == 0 else (results[i - 1][1] + r[0]) / 2 \
            if r[0] > results[i - 1][1] else r[0]
        hi = duration if i == len(results) - 1 else \
            (r[1] + results[i + 1][0]) / 2 \
            if results[i + 1][0] > r[1] else r[1]
        r[0] = max(lo if i else 0.0, r[0] - args.cushion) if i else \
            max(0.0, r[0] - args.cushion)
        r[1] = min(hi, r[1] + args.cushion)

    print(f"\n{'line':<5}{'start':>8}{'end':>8}{'conf':>7}  caption")
    for i, (r, cap) in enumerate(zip(results, display), 1):
        flag = "  <-- low confidence" if 0 < r[2] < 0.05 else ""
        print(f"{i:<5}{r[0]:>8.2f}{r[1]:>8.2f}{r[2]:>7.2f}  {cap}{flag}")

    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            fh.write("Meerly full-song lesson\n")
            fh.write(os.path.basename(args.audio) + "\n")
            for r in results:
                fh.write(f"{fmt_time(r[0])}-{fmt_time(r[1])}\n")
        print("\nwrote", args.out)
    if args.wavs:
        os.makedirs(args.wavs, exist_ok=True)
        for i, r in enumerate(results, 1):
            out = os.path.join(args.wavs, f"{i:03d}.wav")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", args.audio,
                            "-ss", f"{r[0]:.3f}", "-to", f"{r[1]:.3f}",
                            "-ac", "1", "-ar", "16000", out], check=True)
        print("cut", len(results), "line wavs into", args.wavs)
    return results


if __name__ == "__main__":
    main()
