#!/usr/bin/env python3
"""Align a script JSON against a single voice-over take using faster-whisper
and RMS silence-gap snapping, producing lines.json with start/end seconds.

Supports English, Arabic (with letter & diacritic normalization), and any other
language supported by Whisper.

Usage:
  python3 voice_timing.py --script ./voice.json --audio ./vo.wav --lang en --out ./lines.json
"""
import argparse
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path


def normalize_word(text: str) -> str:
    t = text.lower().replace("colour", "color")
    t = re.sub(r"[\u064b-\u065f\u0640]", "", t)  # Arabic diacritics & tatweel
    t = re.sub(r"[إأآا]", "ا", t).replace("ى", "ي").replace("ة", "ه")
    return re.sub(r"[^a-z0-9\u0621-\u064a]", "", t)


def parse_args():
    p = argparse.ArgumentParser(
        description="Find start/end timestamps (seconds) for every script line in a voice-over WAV using faster-whisper."
    )
    p.add_argument(
        "--script",
        required=True,
        help="Path to voice.json: [{\"id\": \"hook\", \"speaker\": \"CharA\", \"text\": \"...\"}, ...].",
    )
    p.add_argument(
        "--audio",
        required=True,
        help="Path to recorded voice-over audio (WAV/MP3/M4A — anything FFmpeg can decode).",
    )
    p.add_argument(
        "--out",
        default="lines.json",
        help="Output path for timed lines.json (default: ./lines.json).",
    )
    p.add_argument(
        "--lang",
        default="en",
        help="ISO-639-1 language code for Whisper, e.g. 'en' or 'ar' (default: en).",
    )
    p.add_argument(
        "--model",
        default=None,
        help="faster-whisper model name (default: 'small.en' for English, 'large-v3-turbo' for other languages).",
    )
    p.add_argument(
        "--device",
        default="cpu",
        choices=("cpu", "cuda", "auto"),
        help="Inference device for faster-whisper (default: cpu).",
    )
    p.add_argument(
        "--compute-type",
        default="int8",
        help="CTranslate2 compute_type (default: int8 for CPU; use float16 on CUDA).",
    )
    p.add_argument(
        "--silence-db",
        type=float,
        default=-45.0,
        help="RMS silence threshold in dBFS for snapping line edges (default: -45.0).",
    )
    return p.parse_args()


def main():
    args = parse_args()

    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError as exc:
        sys.exit(
            f"ERROR: Missing dependency ({exc.name}). Install with: pip install faster-whisper numpy"
        )

    script_path = Path(args.script)
    audio_path = Path(args.audio)
    out_path = Path(args.out)

    if not script_path.exists():
        sys.exit(f"ERROR: Script file not found: {script_path}")
    if not audio_path.exists():
        sys.exit(f"ERROR: Audio file not found: {audio_path}")

    lines = json.loads(script_path.read_text(encoding="utf-8"))
    if not isinstance(lines, list) or not lines:
        sys.exit("ERROR: --script JSON must be a non-empty array of line objects.")

    model_name = args.model or ("small.en" if args.lang == "en" else "large-v3-turbo")

    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(audio_path),
                "-ac",
                "1",
                "-ar",
                "16000",
                "-f",
                "s16le",
                "-",
            ],
            capture_output=True,
            check=True,
        )
    except FileNotFoundError:
        sys.exit("ERROR: ffmpeg not found on PATH. Install FFmpeg first.")
    except subprocess.CalledProcessError as exc:
        sys.exit(f"ERROR: ffmpeg failed decoding {audio_path}: {exc.stderr.decode(errors='replace')}")

    samples = np.frombuffer(proc.stdout, np.int16).astype(np.float32) / 32768.0
    if samples.size == 0:
        sys.exit(f"ERROR: Decoded audio is empty: {audio_path}")

    prompt = " ".join(str(item.get("text", "")) for item in lines)[:600]
    whisper = WhisperModel(model_name, device=args.device, compute_type=args.compute_type)
    segments, _ = whisper.transcribe(
        samples,
        language=args.lang,
        word_timestamps=True,
        beam_size=5,
        initial_prompt=prompt,
    )

    heard = [w for seg in segments for w in (seg.words or [])]
    want = [
        (i, normalize_word(tok))
        for i, item in enumerate(lines)
        for tok in str(item.get("text", "")).split()
        if normalize_word(tok)
    ]

    matcher = difflib.SequenceMatcher(
        None,
        [w for _, w in want],
        [normalize_word(w.word) for w in heard],
        autojunk=False,
    )
    matched = {
        blk.a + k: heard[blk.b + k]
        for blk in matcher.get_matching_blocks()
        for k in range(blk.size)
    }

    print("Heard:", "".join(w.word for w in heard).strip())
    print(f"Matched {len(matched)}/{len(want)} words across {samples.size / 16000.0:.2f} s")

    # Detect silence gaps (10 ms RMS frames below threshold for >= 120 ms)
    frame_len = 160  # 10 ms at 16 kHz
    trimmed = samples[: (samples.size // frame_len) * frame_len].reshape(-1, frame_len)
    rms = np.sqrt(np.mean(trimmed ** 2, axis=1))
    quiet = rms < (10.0 ** (args.silence_db / 20.0))

    gaps = []
    start_idx = None
    for idx, is_q in enumerate(list(quiet) + [False]):
        if is_q and start_idx is None:
            start_idx = idx
        elif not is_q and start_idx is not None:
            if idx - start_idx >= 12:
                gaps.append((start_idx / 100.0, idx / 100.0))
            start_idx = None

    timed = []
    for i, item in enumerate(lines):
        word_indices = [k for k, (line_idx, _) in enumerate(want) if line_idx == i]
        got = [matched[k] for k in word_indices if k in matched]
        line_id = item.get("id", f"line_{i + 1:02d}")
        if not got:
            sys.exit(f"ERROR: Line '{line_id}' was not heard at all — check the recording or script spelling.")
        if word_indices[0] not in matched or word_indices[-1] not in matched:
            print(f"CHECK edges of '{line_id}' (first or last word differed from Whisper transcript)")

        entry = dict(item)
        entry["id"] = line_id
        entry["start"] = round(float(got[0].start), 3)
        entry["end"] = round(float(got[-1].end), 3)

        if i > 0:
            prev = timed[i - 1]
            near = [g for g in gaps if g[1] > prev["end"] - 0.15 and g[0] < entry["start"] + 0.35]
            if near:
                best = min(near, key=lambda g: abs(g[1] - entry["start"]))
                entry["start"] = round(max(0.0, best[1] - 0.02), 3)
                prev["end"] = round(min(max(prev["end"], best[0] + 0.02), entry["start"]), 3)

        timed.append(entry)

    for entry in timed:
        print(f"{entry['start']:6.2f} -> {entry['end']:6.2f}  {entry['id']:12s}  {entry.get('text', '')}")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(timed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
