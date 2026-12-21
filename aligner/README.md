# Meerly caption–audio aligner (local tool)

Maps known captions onto a full recording — **including recordings with
no pauses between lines** — and produces the files a Meerly lesson
folder needs: `lines.txt` (precise times), `captions.txt`,
`captions-devanagari.txt`, and tight cut line wavs `001.wav`, `002.wav`, …

This is a **local command-line tool**, not part of the Meerly web app.
It runs entirely on your computer: the audio never leaves your machine,
nothing is uploaded anywhere. Model weights are downloaded once by
`setup.sh` and are **not committed to git** (see `.gitignore`).

## Setup (once)

Needs Python 3.10+ and `ffmpeg`:

```bash
brew install ffmpeg        # macOS; Ubuntu: sudo apt install ffmpeg
git clone https://github.com/krithikapwork/Meerly.git
cd Meerly
./aligner/setup.sh
```

`setup.sh` creates `aligner/.venv`, installs the Python dependencies
(onnxruntime, numpy, indic-transliteration), and downloads the model
(122 MB) from Hugging Face into `aligner/model/`, verifying its size
and SHA-256. Re-running it skips anything already present.

If the scripts are not executable after cloning (some upload paths drop
the executable bit): `chmod +x aligner/setup.sh aligner/align`, or run
them as `bash aligner/setup.sh` / `bash aligner/align …`.

## Usage

```bash
# English captions for display + Devanagari for alignment (best accuracy)
./aligner/align prahlada.m4a captions.txt --devanagari captions-devanagari.txt

# Devanagari captions only
./aligner/align recording.wav captions-devanagari.txt

# Choose the output folder (default: aligner/out/)
./aligner/align recording.mp3 captions.txt --out ~/Desktop/kunti-out
```

Output folder contains `lines.txt`, `captions.txt`,
`captions-devanagari.txt` (if given), `wavs/001.wav…`, plus a sibling
`.zip` with the same files flattened — unzip that into the lesson
folder in Drive (`Meerly Lessons/<Lesson>/`), alongside the untouched
full recording. The full recording stays the source of truth; line
wavs are derived and can be regenerated any time by re-running this.

### Inputs

- **Audio:** wav/m4a/mp3, anything ffmpeg reads. A full recording with
  a clear pause after every line aligns best, but no-pause recordings
  work too (measured boundary error ≈0.04 s on a no-pause test).
- **Captions:** one caption per line, in order, copy-pasted from the
  internet and broken into lines. Blank line = that line has no
  caption (position kept). English transliteration and/or Devanagari;
  Devanagari is what the model was trained on and gives the best
  boundaries, so pass it with `--devanagari` when you can find it
  (same line count/order as the English file). Roman-only input is
  converted best-effort for alignment (proper IAST converts well;
  informal roman like `Janmadhyasya` converts poorly).

### Output `lines.txt`

```
Meerly full-song lesson
prahlada.m4a
0:03.62-0:09.38
0:09.91-0:15.86
```

Times are hundredths, tight on the voice (small cushion, pauses become
gaps between lines). Captions stay in `captions.txt`, line for line
with these times. The tool also prints what the model hears and a
per-line confidence; low-confidence lines are flagged for an ear check.

## Model and credits

Acoustic model:
[`chiranjeevisagi/wav2vec2-vedic-aligner`](https://huggingface.co/chiranjeevisagi/wav2vec2-vedic-aligner)
— wav2vec2-CTC fine-tuned on Vedavani (43.5 h chanted Sanskrit) plus
teacher recitations, for forced alignment of a known Devanagari
transcript. **Apache-2.0.** We run its ONNX int8 export (122 MB) on
CPU via onnxruntime; no PyTorch needed. CTC blank is `<s>` (id 0),
per the model card.

How it works: ffmpeg decodes to 16 kHz mono → model emits per-frame
(20 ms) character log-probabilities (long audio chunked at quiet
points into ≤18 s pieces) → CTC forced alignment (Viterbi) places
every caption character on the audio → each line's start/end is its
first/last aligned character, extended over the elongated final-vowel sustain to the following pause, plus cushion.

The acoustic model is pluggable: `EmissionsProvider` in `align.py` is
the interface (audio → frame log-probs + vocab + blank id).

## Measured results (Dec 2026)

- Dhyana slokam lines joined **with no pause**: boundary error ≈0.04 s.
- Prahlada full recording (verses 10–14 of Nrisimha Stuti, 5 slokas,
  2:18): 20 pada lines mapped, every start landing right after a
  pause, elongated final vowels kept whole.
- Runtime ≈0.4× realtime on a 4-CPU machine including model load;
  a 2-minute recording takes about a minute.

## Limits

- Chanting/recitation domain. Singing with heavy ornamentation,
  tanpura, echo, or multiple voices will degrade boundaries.
- Devanagari alignment text needed for best results; informal roman is
  best-effort. ॐ is mapped to ओ + ं; danda/punctuation dropped.
- Very long single lines (>~16 s) rely on chunk stitching.
- Confidence is mean character posterior; treat it as relative
  (correct lines scored 0.10–0.30 on Prahlada), not absolute.
- The original recording is never modified; only derived files are
  written.

## Future: Tamil and other languages (Meta MMS)

For Tamil slokas/simple songs, Meta's MMS forced aligner (MMS_FA) is
the candidate: 315M wav2vec2 CTC, 1130 languages including Tamil,
romanized input via uroman, ONNX exports exist. It would slot in as
another `EmissionsProvider`. **Licence warning:** MMS weights are
CC-BY-NC-4.0 (non-commercial only) — fine for a personal/free pilot,
but it cannot ship in a commercial Meerly. The vedic aligner is
Apache-2.0 and Sanskrit-chant-specialized, so it stays preferred for
slokas.

## Tests

Synthetic unit tests, no model or audio needed:

```bash
aligner/.venv/bin/python aligner/tests/test_align.py
```
