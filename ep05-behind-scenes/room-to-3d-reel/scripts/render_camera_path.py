#!/usr/bin/env python3
"""Animate a Blender camera on a smooth Catmull-Rom path (or beat-synced dialogue cuts)
and render numbered vertical 1080x1920 PNG frames.

Works headless with Cycles (auto-detected GPU or CPU) or Eevee (Blender 4.2+ and 5.x).
If CharA_Root and CharB_Root exist in the scene (as created by build_room_blockout.py),
adds subtle idle breathing, talking squash-and-stretch, eye blinks, and sparkle rotation.

Usage:
  # Show CLI options (works with python3 or blender):
  python3 render_camera_path.py --help
  blender -b --factory-startup -P render_camera_path.py -- --help

  # Render a 4-frame test sweep:
  blender -b --factory-startup --python-exit-code 1 -P render_camera_path.py -- \
    --blend ./room.blend --out ./frames --frames 48 --start 1 --end 4 --engine eevee --pct 50
"""
import argparse
import json
import math
import random
import sys
from pathlib import Path


def _extract_argv():
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1 :]
    return sys.argv[1:]


def parse_args():
    p = argparse.ArgumentParser(
        description="Animate a Blender camera along a Catmull-Rom spline (or lines.json beats) and render PNG frames."
    )
    p.add_argument("--blend", required=True, help="Input .blend scene file (e.g. from build_room_blockout.py).")
    p.add_argument("--out", default="frames", help="Output directory for numbered PNG frames (default: ./frames).")
    p.add_argument(
        "--lines",
        default=None,
        help="Optional lines.json from voice_timing.py to sync duration, speaker cuts, and talking animation.",
    )
    p.add_argument("--frames", type=int, default=96, help="Total frames in sweep mode when --lines is omitted (default: 96).")
    p.add_argument("--start", type=int, default=1, help="First frame to render, 1-based (default: 1).")
    p.add_argument("--end", type=int, default=0, help="Last frame to render (default: 0 = render to total_frames).")
    p.add_argument("--fps", type=int, default=24, help="Frame rate (default: 24).")
    p.add_argument("--width", type=int, default=1080, help="Render width in pixels (default: 1080).")
    p.add_argument("--height", type=int, default=1920, help="Render height in pixels (default: 1920).")
    p.add_argument("--pct", type=int, default=100, help="Resolution scale percentage (default: 100).")
    p.add_argument("--engine", choices=("cycles", "eevee"), default="cycles", help="Render engine (default: cycles).")
    p.add_argument("--device", choices=("auto", "gpu", "cpu"), default="auto", help="Cycles compute device (default: auto).")
    p.add_argument("--samples", type=int, default=24, help="Render samples (default: 24).")
    p.add_argument("--lens", type=float, default=22.0, help="Camera focal length in mm for sweep mode (default: 22.0).")
    p.add_argument("--fstop", type=float, default=2.8, help="Depth-of-field aperture f-stop (default: 2.8).")
    p.add_argument("--offset", type=float, default=0.05, help="Audio start offset in seconds for --lines mode (default: 0.05).")
    p.add_argument("--lead", type=float, default=0.10, help="Visual cut lead before speech in seconds (default: 0.10).")
    p.add_argument("--tail", type=float, default=1.0, help="Hold seconds after final spoken line (default: 1.0).")
    p.add_argument(
        "--show-path",
        action="store_true",
        help="Draw a glowing 3D Catmull-Rom curve tube and control spheres in the scene.",
    )
    return p.parse_args(_extract_argv())


def smootherstep(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * u * (u * (u * 6.0 - 15.0) + 10.0)


def catmull_rom(pts, u: float):
    n = len(pts) - 1
    if u <= 0.0:
        return pts[0].copy()
    if u >= 1.0:
        return pts[-1].copy()
    s = u * n
    i = min(int(s), n - 1)
    t = s - i
    p0 = pts[max(0, i - 1)]
    p1 = pts[i]
    p2 = pts[min(n, i + 1)]
    p3 = pts[min(n, i + 2)]
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def main():
    args = parse_args()

    try:
        import bmesh
        import bpy
        from mathutils import Vector
    except ImportError:
        sys.exit("ERROR: Run this script inside Blender: blender -b --factory-startup -P render_camera_path.py -- ...")

    blend_path = Path(args.blend).resolve()
    if not blend_path.exists():
        sys.exit(f"ERROR: Blend file not found: {blend_path}")

    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    sc = bpy.context.scene
    objs = bpy.data.objects
    col = sc.collection

    # ---------------- render engine configuration
    try:
        bpy.ops.preferences.addon_enable(module="cycles")
    except Exception:
        pass

    if args.engine == "eevee":
        engines = [e.identifier for e in sc.render.bl_rna.properties["engine"].enum_items]
        for cand in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
            if cand in engines:
                sc.render.engine = cand
                break
        if hasattr(sc, "eevee") and hasattr(sc.eevee, "taa_render_samples"):
            sc.eevee.taa_render_samples = max(16, args.samples)
    else:
        sc.render.engine = "CYCLES"
        use_gpu = False
        chosen_backend = None
        if args.device in ("auto", "gpu"):
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for backend in ("OPTIX", "CUDA", "METAL", "HIP", "ONEAPI"):
                try:
                    prefs.compute_device_type = backend
                    prefs.refresh_devices()
                    devs = [d for d in prefs.devices if d.type == backend]
                    if devs:
                        for d in prefs.devices:
                            d.use = d.type == backend
                        use_gpu = True
                        chosen_backend = backend
                        break
                except Exception:
                    continue
        if use_gpu:
            sc.cycles.device = "GPU"
            sc.cycles.use_denoising = True
            try:
                sc.cycles.denoiser = "OPTIX" if chosen_backend == "OPTIX" else "OPENIMAGEDENOISE"
            except Exception:
                pass
            print(f"Cycles GPU enabled ({chosen_backend})")
        else:
            sc.cycles.device = "CPU"
            sc.cycles.use_denoising = True
            try:
                sc.cycles.denoiser = "OPENIMAGEDENOISE"
            except Exception:
                pass
            print("Cycles using CPU")
        sc.cycles.samples = args.samples
        sc.cycles.use_adaptive_sampling = True
        sc.cycles.adaptive_threshold = 0.03
        sc.cycles.max_bounces = 4
        sc.cycles.use_animated_seed = True
        sc.render.use_persistent_data = True

    sc.render.resolution_x = args.width
    sc.render.resolution_y = args.height
    sc.render.resolution_percentage = args.pct
    sc.render.fps = args.fps
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.compression = 15

    def key(obj, path, frame, val):
        setattr(obj, path, val)
        obj.keyframe_insert(data_path=path, frame=frame)

    def get_fcurves(obj):
        if not obj.animation_data or not obj.animation_data.action:
            return []
        act = obj.animation_data.action
        if hasattr(act, "fcurves"):
            return list(act.fcurves)
        out = []
        for layer in getattr(act, "layers", []):
            for strip in getattr(layer, "strips", []):
                for bag in getattr(strip, "channelbags", []):
                    out.extend(bag.fcurves)
        return out

    # ---------------- determine timeline & anchor center
    lines = []
    if args.lines:
        lines = json.loads(Path(args.lines).read_text(encoding="utf-8"))
        if not lines:
            sys.exit("ERROR: --lines JSON array is empty.")
        total_sec = float(lines[-1]["end"]) + args.offset + args.tail
        total_frames = max(2, int(math.ceil(total_sec * args.fps)))
    else:
        total_frames = max(2, args.frames)

    sc.frame_start = 1
    sc.frame_end = total_frames

    char_a = objs.get("CharA_Root")
    char_b = objs.get("CharB_Root")
    if char_a and char_b:
        mid = (char_a.matrix_world.translation + char_b.matrix_world.translation) * 0.5
        anchor = Vector((mid.x, mid.y, mid.z + 0.09))
    else:
        anchor = Vector((0.28, 1.46, 0.85))

    # ---------------- optional character animation
    rnd = random.Random(7)
    speaker_by_frame = {}
    speaker_names = []
    for item in lines:
        sp = item.get("speaker", "")
        if sp and sp not in speaker_names:
            speaker_names.append(sp)
        sf = max(1, int(round((float(item["start"]) + args.offset) * args.fps)) + 1)
        ef = max(sf + 1, int(round((float(item["end"]) + args.offset) * args.fps)) + 1)
        for f in range(sf, min(ef, total_frames) + 1):
            speaker_by_frame[f] = sp

    slot_map = {}
    if char_a:
        slot_map[speaker_names[0] if len(speaker_names) >= 1 else "CharA"] = {
            "root": char_a,
            "body": objs.get("CharA_Body"),
            "eyes": objs.get("CharA_Eyes"),
            "phase": 0.0,
        }
    if char_b:
        slot_map[speaker_names[1] if len(speaker_names) >= 2 else "CharB"] = {
            "root": char_b,
            "body": objs.get("CharB_Body"),
            "eyes": objs.get("CharB_Eyes"),
            "phase": 1.7,
        }

    for sp_name, info in slot_map.items():
        body = info["body"]
        eyes = info["eyes"]
        if body:
            z0 = body.location.z
            f = 1
            while f <= total_frames:
                if speaker_by_frame.get(f) == sp_name:
                    s = 1.0 + rnd.uniform(0.03, 0.07)
                    key(body, "scale", f, (2.0 - s * 0.98, 2.0 - s * 0.98, s))
                    key(body, "location", f, (0.0, 0.0, z0 + (s - 1.0) * 0.05))
                    key(body, "rotation_euler", f, (rnd.uniform(-0.04, 0.04), 0.0, rnd.uniform(-0.05, 0.05)))
                    f += rnd.choice((4, 5, 6))
                else:
                    br = 1.0 + 0.015 * math.sin(f / args.fps * 2.0 * math.pi / 2.4 + info["phase"])
                    key(body, "scale", f, (1.0, 1.0, br))
                    key(body, "location", f, (0.0, 0.0, z0))
                    key(body, "rotation_euler", f, (0.0, 0.0, 0.0))
                    f += 12
        if eyes:
            key(eyes, "scale", 1, (1.0, 1.0, 1.0))
            f = rnd.randint(24, 60)
            while f < total_frames - 4:
                key(eyes, "scale", f - 1, (1.0, 1.0, 1.0))
                key(eyes, "scale", f + 1, (1.0, 1.0, 0.12))
                key(eyes, "scale", f + 3, (1.0, 1.0, 1.0))
                f += rnd.randint(55, 95)

    spark = objs.get("CharB_Spark")
    if spark:
        key(spark, "rotation_euler", 1, (0.0, 0.0, 0.0))
        key(spark, "rotation_euler", total_frames, (0.0, math.radians(12.0 * total_frames / args.fps), 0.0))
        for fc in get_fcurves(spark):
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"

    # ---------------- smooth Catmull-Rom control points around the desk anchor
    pos_pts = [
        anchor + Vector((-0.52, -0.92, 0.24)),
        anchor + Vector((-0.16, -0.98, 0.14)),
        anchor + Vector((0.20, -0.96, 0.14)),
        anchor + Vector((0.52, -0.86, 0.22)),
    ]
    tgt_pts = [
        anchor + Vector((-0.12, 0.0, 0.0)),
        anchor + Vector((-0.04, 0.0, 0.0)),
        anchor + Vector((0.04, 0.0, 0.0)),
        anchor + Vector((0.12, 0.0, 0.0)),
    ]

    cam_prop = None
    if args.show_path:
        def make_emit_mat(name, color, strength, metal=0.0):
            m = bpy.data.materials.new(name)
            if m.node_tree is None:
                m.use_nodes = True
            b = m.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = (*color, 1.0)
            b.inputs["Metallic"].default_value = metal
            if strength > 0:
                b.inputs["Emission Color"].default_value = (*color, 1.0)
                b.inputs["Emission Strength"].default_value = strength
            return m

        cu = bpy.data.curves.new("CatmullPath", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.006
        cu.bevel_resolution = 4
        cu.use_fill_caps = True
        sp = cu.splines.new("POLY")
        segs = 60
        sp.points.add(segs - 1)
        for i in range(segs):
            pt = catmull_rom(pos_pts, i / (segs - 1))
            sp.points[i].co = (pt.x, pt.y, pt.z, 1.0)
        c_obj = bpy.data.objects.new("CatmullPath_Viz", cu)
        c_obj.data.materials.append(make_emit_mat("Path_Curve", (1.0, 0.48, 0.16), 16.0))
        col.objects.link(c_obj)

        mat_node = make_emit_mat("Path_Node", (0.30, 0.82, 1.0), 20.0)
        for idx, pt in enumerate(pos_pts):
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.016)
            me = bpy.data.meshes.new(f"PathNode_{idx}")
            bm.to_mesh(me)
            bm.free()
            no = bpy.data.objects.new(f"PathNode_{idx}", me)
            no.location = pt
            no.data.materials.append(mat_node)
            col.objects.link(no)

        # Stylized 3D camera prop riding along the curve (lens faces local -Z)
        cam_prop = bpy.data.objects.new("CamProp_Root", None)
        cam_prop.location = pos_pts[0]
        cam_prop.rotation_mode = "QUATERNION"
        col.objects.link(cam_prop)

        mat_body = make_emit_mat("CamProp_Body", (0.14, 0.16, 0.22), 0.0, metal=0.6)
        mat_rec = make_emit_mat("CamProp_Rec", (1.0, 0.20, 0.18), 24.0)

        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.08, 0.06, 0.10), verts=bm.verts)
        me = bpy.data.meshes.new("CamProp_BodyMesh")
        bm.to_mesh(me)
        bm.free()
        body_obj = bpy.data.objects.new("CamProp_Body", me)
        body_obj.location = (0, 0, 0.02)
        body_obj.data.materials.append(mat_body)
        body_obj.parent = cam_prop
        col.objects.link(body_obj)

        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.020, radius2=0.032, depth=0.048)
        me = bpy.data.meshes.new("CamProp_LensMesh")
        bm.to_mesh(me)
        bm.free()
        lens_obj = bpy.data.objects.new("CamProp_Lens", me)
        lens_obj.location = (0, 0, -0.052)
        lens_obj.data.materials.append(mat_body)
        lens_obj.parent = cam_prop
        col.objects.link(lens_obj)

        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.009)
        me = bpy.data.meshes.new("CamProp_RecMesh")
        bm.to_mesh(me)
        bm.free()
        rec_obj = bpy.data.objects.new("CamProp_Rec", me)
        rec_obj.location = (0.03, 0.028, -0.02)
        rec_obj.data.materials.append(mat_rec)
        rec_obj.parent = cam_prop
        col.objects.link(rec_obj)

    # ---------------- animated camera + target
    cam_data = bpy.data.cameras.new("PathCam")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 24.0
    cam_data.clip_start = 0.01
    cam_data.lens = args.lens
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = args.fstop
    cam = bpy.data.objects.new("PathCam", cam_data)
    col.objects.link(cam)
    sc.camera = cam

    tgt = bpy.data.objects.new("PathCam_Target", None)
    col.objects.link(tgt)
    cam_data.dof.focus_object = tgt
    trk = cam.constraints.new("TRACK_TO")
    trk.target = tgt
    trk.track_axis = "TRACK_NEGATIVE_Z"
    trk.up_axis = "UP_Y"

    if args.show_path and cam_prop is not None:
        # Overview vantage watching the 3D camera prop glide along the glowing Catmull-Rom path
        cam_data.lens = 18.0
        overview_start = anchor + Vector((-0.62, -1.65, 0.62))
        overview_end = anchor + Vector((-0.36, -1.60, 0.56))
        overview_look = anchor + Vector((0.0, -0.45, 0.08))
        for f in range(1, total_frames + 1):
            u = smootherstep((f - 1) / max(1, total_frames - 1))
            prop_pos = catmull_rom(pos_pts, u)
            prop_tgt = catmull_rom(tgt_pts, u)
            key(cam_prop, "location", f, prop_pos)
            key(cam_prop, "rotation_quaternion", f, (prop_tgt - prop_pos).normalized().to_track_quat("-Z", "Y"))
            key(cam, "location", f, overview_start.lerp(overview_end, u))
            key(tgt, "location", f, overview_look)
    elif lines and char_a and char_b:
        # Beat-synced dialogue shots with subtle slow push on every beat
        def speaker_cam(root_obj, dist=0.52, height=0.16, lens=28.0):
            rz = root_obj.rotation_euler.z * 0.72
            front = Vector((math.sin(rz), -math.cos(rz), 0.0))
            pos = root_obj.matrix_world.translation + front * dist
            pos.z = root_obj.matrix_world.translation.z + height
            look = root_obj.matrix_world.translation + Vector((0.0, 0.0, 0.09))
            return pos, look, lens

        two_pos = anchor + Vector((0.0, -0.82, 0.14))
        for idx, item in enumerate(lines):
            v_start = 1 if idx == 0 else max(1, int(round((float(item["start"]) + args.offset - args.lead) * args.fps)) + 1)
            if idx + 1 < len(lines):
                nxt_start = max(v_start + 1, int(round((float(lines[idx + 1]["start"]) + args.offset - args.lead) * args.fps)) + 1)
                v_end = max(v_start + 1, nxt_start - 1)
            else:
                v_end = total_frames

            sp_name = item.get("speaker", "")
            if idx == 0 or idx == len(lines) - 1 or sp_name not in slot_map:
                p0, t0, lens = two_pos, anchor, 18.0
            else:
                p0, t0, lens = speaker_cam(slot_map[sp_name]["root"])
            p1 = p0 + (t0 - p0) * 0.05

            key(cam, "location", v_start, p0)
            key(tgt, "location", v_start, t0)
            cam_data.lens = lens
            cam_data.keyframe_insert("lens", frame=v_start)

            key(cam, "location", v_end, p1)
            key(tgt, "location", v_end, t0)
            cam_data.lens = lens
            cam_data.keyframe_insert("lens", frame=v_end)

        for obj in (cam, tgt, cam_data):
            for fc in get_fcurves(obj):
                for j, kp in enumerate(fc.keyframe_points):
                    kp.interpolation = "LINEAR" if j % 2 == 0 else "CONSTANT"
    else:
        # Smooth Catmull-Rom spline camera glide across all frames
        for f in range(1, total_frames + 1):
            u = smootherstep((f - 1) / max(1, total_frames - 1))
            key(cam, "location", f, catmull_rom(pos_pts, u))
            key(tgt, "location", f, catmull_rom(tgt_pts, u))

    # ---------------- render requested frame range
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    render_start = max(1, args.start)
    render_end = total_frames if args.end <= 0 else min(total_frames, args.end)
    if render_end < render_start:
        sys.exit(f"ERROR: --end ({render_end}) is less than --start ({render_start}).")

    sc.frame_start = render_start
    sc.frame_end = render_end
    sc.render.filepath = str(out_dir / "frame_")
    print(f"Rendering frames {render_start}..{render_end} of {total_frames} -> {out_dir}")
    bpy.ops.render.render(animation=True)
    print(f"Done: rendered {render_end - render_start + 1} frame(s) to {out_dir}")


if __name__ == "__main__":
    main()
