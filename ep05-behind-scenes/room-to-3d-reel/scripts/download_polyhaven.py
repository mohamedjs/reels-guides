#!/usr/bin/env python3
"""Download CC0 PBR texture maps from the public Poly Haven API (stdlib only).

Downloads Diffuse (color), Roughness (or packed ARM), and OpenGL Normal (nor_gl)
maps ready for Blender's Principled BSDF, verifying MD5 hashes when provided.

Example:
  python3 download_polyhaven.py weathered_brown_planks --res 2k --out ./textures/wood
"""
import argparse
import hashlib
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

API_BASE = "https://api.polyhaven.com/files"
USER_AGENT = "room-to-3d-reel/1.0 (https://polyhaven.com)"

# Map role -> ordered candidate keys in Poly Haven's /files/<id> response
MAP_CANDIDATES = {
    "diffuse": ("Diffuse", "col", "col1", "BaseColor"),
    "rough": ("Rough", "rough"),
    "arm": ("arm",),
    "nor_gl": ("nor_gl", "Normal"),
}


def md5_file(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        sys.exit(f"ERROR: Poly Haven API returned HTTP {exc.code} for {url}")
    except urllib.error.URLError as exc:
        sys.exit(f"ERROR: Network failure contacting {url}: {exc.reason}")


def pick_map(files_json: dict, candidates: tuple, res: str, fmt: str):
    fmt_order = (fmt, "png", "jpg", "exr")
    for key in candidates:
        block = files_json.get(key)
        if not isinstance(block, dict):
            continue
        res_block = block.get(res)
        if not isinstance(res_block, dict):
            continue
        for ext in fmt_order:
            spec = res_block.get(ext)
            if isinstance(spec, dict) and "url" in spec:
                return key, ext, spec
    return None


def download_file(url: str, dest: Path, expected_md5: str | None, force: bool) -> str:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not force and dest.exists() and expected_md5 and md5_file(dest) == expected_md5:
        return "cached"

    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    h = hashlib.md5()
    try:
        with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
            while True:
                chunk = resp.read(1 << 18)
                if not chunk:
                    break
                out.write(chunk)
                h.update(chunk)
    except Exception as exc:
        tmp.unlink(missing_ok=True)
        sys.exit(f"ERROR: Failed downloading {url}: {exc}")

    got = h.hexdigest()
    if expected_md5 and got != expected_md5:
        tmp.unlink(missing_ok=True)
        sys.exit(f"ERROR: MD5 mismatch for {dest.name} (expected {expected_md5}, got {got})")

    tmp.replace(dest)
    return "downloaded"


def parse_args():
    p = argparse.ArgumentParser(
        description="Download free CC0 PBR texture maps from Poly Haven (Diffuse, Roughness/ARM, OpenGL Normal)."
    )
    p.add_argument(
        "asset_id",
        help="Poly Haven texture slug, e.g. 'weathered_brown_planks' or 'oak_veneer_01'.",
    )
    p.add_argument(
        "--res",
        default="2k",
        choices=("1k", "2k", "4k"),
        help="Texture resolution to download (default: 2k).",
    )
    p.add_argument(
        "--format",
        dest="fmt",
        default="jpg",
        choices=("jpg", "png"),
        help="Preferred image format with automatic fallback (default: jpg).",
    )
    p.add_argument(
        "--out",
        default=None,
        help="Output directory (default: ./textures/<asset_id>).",
    )
    p.add_argument(
        "--prefer-arm",
        action="store_true",
        help="Download packed ARM (AO/Roughness/Metallic) instead of separate Roughness.",
    )
    p.add_argument(
        "--list-maps",
        action="store_true",
        help="Print available top-level map keys for the asset and exit without downloading.",
    )
    p.add_argument(
        "--force",
        action="store_true",
        help="Re-download files even if they already exist with a matching MD5.",
    )
    return p.parse_args()


def main():
    args = parse_args()
    files_json = fetch_json(f"{API_BASE}/{args.asset_id}")

    if args.list_maps:
        print(f"Available keys for '{args.asset_id}':", ", ".join(sorted(files_json.keys())))
        return

    out_dir = Path(args.out) if args.out else Path("textures") / args.asset_id
    plan = []

    diff = pick_map(files_json, MAP_CANDIDATES["diffuse"], args.res, args.fmt)
    if not diff:
        sys.exit(f"ERROR: No Diffuse/Color map found at {args.res} for '{args.asset_id}'.")
    plan.append(("diffuse", diff))

    if args.prefer_arm:
        rough = pick_map(files_json, MAP_CANDIDATES["arm"], args.res, args.fmt) or pick_map(
            files_json, MAP_CANDIDATES["rough"], args.res, args.fmt
        )
        role = "arm" if rough and rough[0] == "arm" else "rough"
    else:
        rough = pick_map(files_json, MAP_CANDIDATES["rough"], args.res, args.fmt) or pick_map(
            files_json, MAP_CANDIDATES["arm"], args.res, args.fmt
        )
        role = "arm" if rough and rough[0] == "arm" else "rough"

    if rough:
        plan.append((role, rough))
    else:
        print("WARN: No Roughness or ARM map found; continuing without roughness map.")

    nor = pick_map(files_json, MAP_CANDIDATES["nor_gl"], args.res, args.fmt)
    if nor:
        plan.append(("nor_gl", nor))
    else:
        print("WARN: No OpenGL normal map (nor_gl) found; continuing without normal map.")

    print(f"Asset: {args.asset_id} ({args.res}, CC0 via Poly Haven) -> {out_dir}")
    for role, (api_key, ext, spec) in plan:
        dest = out_dir / f"{role}.{ext}"
        status = download_file(spec["url"], dest, spec.get("md5"), args.force)
        size_kb = dest.stat().st_size / 1024.0
        print(f"  [{status:10s}] {dest}  ({api_key}, {size_kb:.1f} KB)")

    if any(role == "arm" for role, _ in plan):
        print("Note: ARM map downloaded — connect its Green channel to Principled BSDF Roughness (Non-Color).")


if __name__ == "__main__":
    main()
