#!/usr/bin/env python3
"""Starter Blender Python room blockout + low-poly characters + night lighting.

Builds a parametric room, desk with optional Poly Haven PBR wood textures,
two expressive low-poly desk characters (CharA and CharB), night-time area
lights, and a vertical 1080x1920 camera. Saves a self-contained .blend file
and can optionally render a quick preview PNG.

Usage:
  # Show CLI options (works with python3 or blender):
  python3 build_room_blockout.py --help
  blender -b --factory-startup -P build_room_blockout.py -- --help

  # Build room.blend + preview frame:
  blender -b --factory-startup --python-exit-code 1 -P build_room_blockout.py -- \
    --out ./room.blend --render-preview ./preview.png --engine eevee
"""
import argparse
import math
import sys
from pathlib import Path


def _extract_argv():
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1 :]
    return sys.argv[1:]


def parse_args():
    p = argparse.ArgumentParser(
        description="Build a parametric 3D room, desk, two low-poly characters, and night lighting in Blender."
    )
    p.add_argument("--width", type=float, default=3.4, help="Room width along X in meters (default: 3.4).")
    p.add_argument("--depth", type=float, default=3.9, help="Room depth along Y in meters (default: 3.9).")
    p.add_argument("--height", type=float, default=2.88, help="Room height along Z in meters (default: 2.88).")
    p.add_argument("--out", default="room_blockout.blend", help="Output .blend path (default: room_blockout.blend).")
    p.add_argument(
        "--wood-dir",
        default=None,
        help="Optional directory with Poly Haven maps (diffuse.*, rough.* or arm.*, nor_gl.*) for the desk top.",
    )
    p.add_argument(
        "--render-preview",
        default=None,
        help="Optional PNG path to render a single verification still right after building.",
    )
    p.add_argument(
        "--engine",
        choices=("cycles", "eevee"),
        default="cycles",
        help="Render engine configured in the saved .blend (default: cycles).",
    )
    p.add_argument(
        "--device",
        choices=("auto", "gpu", "cpu"),
        default="auto",
        help="Cycles compute device (default: auto-detect GPU with CPU fallback).",
    )
    p.add_argument("--samples", type=int, default=24, help="Render samples for preview/default scene (default: 24).")
    p.add_argument("--pct", type=int, default=50, help="Resolution percentage for preview render (default: 50).")
    return p.parse_args(_extract_argv())


def main():
    args = parse_args()

    try:
        import bmesh
        import bpy
        from mathutils import Vector
    except ImportError:
        sys.exit("ERROR: Run this script inside Blender: blender -b --factory-startup -P build_room_blockout.py -- ...")

    # Reset to a clean empty scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    root_col = sc.collection

    # ---------------- render engine & color management
    def configure_render():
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

        sc.render.resolution_x = 1080
        sc.render.resolution_y = 1920
        sc.render.resolution_percentage = args.pct
        sc.render.fps = 24
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.compression = 15

        try:
            sc.view_settings.view_transform = "AgX"
            sc.view_settings.look = "AgX - Punchy"
        except Exception:
            sc.view_settings.view_transform = "Filmic"
        sc.view_settings.exposure = -1.6

        world = bpy.data.worlds.new("NightWorld")
        sc.world = world
        if world.node_tree is None:
            world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs["Color"].default_value = (0.012, 0.018, 0.045, 1.0)
            bg.inputs["Strength"].default_value = 0.03

    configure_render()

    # ---------------- material helpers
    def make_mat(name, color, rough=0.6, metal=0.0, emit=0.0, sss=0.0):
        m = bpy.data.materials.new(name)
        if m.node_tree is None:
            m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if sss > 0 and "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = sss
        if emit > 0:
            bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emit
        return m

    def make_checker_floor(name="Mat_FloorChecker"):
        m = bpy.data.materials.new(name)
        if m.node_tree is None:
            m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tc = nt.nodes.new("ShaderNodeTexCoord")
        chk = nt.nodes.new("ShaderNodeTexChecker")
        chk.inputs["Scale"].default_value = 9.0
        chk.inputs["Color1"].default_value = (0.72, 0.70, 0.68, 1.0)
        chk.inputs["Color2"].default_value = (0.08, 0.08, 0.09, 1.0)
        nt.links.new(tc.outputs["Object"], chk.inputs["Vector"])
        nt.links.new(chk.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.35
        return m

    def find_tex(folder: Path, prefix: str):
        for ext in ("png", "jpg", "jpeg", "exr"):
            p = folder / f"{prefix}.{ext}"
            if p.exists():
                return p
        matches = sorted(folder.glob(f"*{prefix}*.*"))
        return matches[0] if matches else None

    def make_pbr_wood(name, wood_dir: str | None):
        if not wood_dir:
            return make_mat(name, (0.34, 0.21, 0.12), rough=0.48)
        folder = Path(wood_dir)
        diff_p = find_tex(folder, "diffuse") or find_tex(folder, "diff")
        if not diff_p:
            print(f"WARN: No diffuse map found in {folder}; using solid wood fallback.")
            return make_mat(name, (0.34, 0.21, 0.12), rough=0.48)

        m = bpy.data.materials.new(name)
        if m.node_tree is None:
            m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]

        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.6, 1.6, 1.6)
        nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

        def load_img(path: Path, non_color: bool):
            node = nt.nodes.new("ShaderNodeTexImage")
            node.image = bpy.data.images.load(str(path.resolve()), check_existing=True)
            if non_color:
                node.image.colorspace_settings.name = "Non-Color"
            node.projection = "BOX"
            node.projection_blend = 0.2
            nt.links.new(mp.outputs["Vector"], node.inputs["Vector"])
            return node

        diff = load_img(diff_p, non_color=False)
        nt.links.new(diff.outputs["Color"], bsdf.inputs["Base Color"])

        rough_p = find_tex(folder, "rough")
        arm_p = find_tex(folder, "arm")
        if rough_p:
            rn = load_img(rough_p, non_color=True)
            nt.links.new(rn.outputs["Color"], bsdf.inputs["Roughness"])
        elif arm_p:
            an = load_img(arm_p, non_color=True)
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(an.outputs["Color"], sep.inputs["Color"])
            nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

        nor_p = find_tex(folder, "nor_gl") or find_tex(folder, "normal")
        if nor_p:
            nn = load_img(nor_p, non_color=True)
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = 0.85
            nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

        print(f"Applied Poly Haven PBR maps from {folder}")
        return m

    # ---------------- geometry helpers
    def make_empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
        e = bpy.data.objects.new(name, None)
        e.location = loc
        e.rotation_euler = rot
        if parent:
            e.parent = parent
        root_col.objects.link(e)
        return e

    def add_box(name, size, loc, mat=None, parent=None, rot=(0, 0, 0), bevel=0.0, sub=0, flat=True):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel > 0:
            bmesh.ops.bevel(
                bm,
                geom=list(bm.edges),
                offset=min(bevel, min(size) * 0.25),
                segments=2,
                affect="EDGES",
                clamp_overlap=True,
            )
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(name, me)
        obj.location = loc
        obj.rotation_euler = rot
        if mat:
            obj.data.materials.append(mat)
        if parent:
            obj.parent = parent
        if sub > 0:
            mod = obj.modifiers.new("Subsurf", "SUBSURF")
            mod.levels = mod.render_levels = sub
        root_col.objects.link(obj)
        for p in obj.data.polygons:
            p.use_smooth = not flat
        return obj

    def add_ico(name, radius, loc, scale, mat, parent=None, sub=2, flat=True):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        obj = bpy.data.objects.new(name, me)
        obj.location = loc
        obj.scale = scale
        obj.data.materials.append(mat)
        if parent:
            obj.parent = parent
        root_col.objects.link(obj)
        for p in obj.data.polygons:
            p.use_smooth = not flat
        return obj

    def add_light(name, kind, loc, rot, energy, color, size=0.5, parent=None):
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if kind == "AREA":
            ld.size = size
        else:
            ld.shadow_soft_size = size
        obj = bpy.data.objects.new(name, ld)
        obj.location = loc
        obj.rotation_euler = rot
        if parent:
            obj.parent = parent
        root_col.objects.link(obj)
        return obj

    # ---------------- 1. room shell
    W, D, H = args.width, args.depth, args.height
    HX, HY = W / 2.0, D / 2.0
    t = 0.10

    mat_wall = make_mat("Mat_Wall", (0.58, 0.56, 0.53), rough=0.82)
    mat_ceil = make_mat("Mat_Ceiling", (0.85, 0.85, 0.84), rough=0.88)
    mat_floor = make_checker_floor()
    mat_panel = make_mat("Mat_AcousticPanel", (0.09, 0.10, 0.12), rough=0.72)
    mat_white = make_mat("Mat_WhiteWood", (0.86, 0.86, 0.85), rough=0.45)
    mat_dark = make_mat("Mat_DarkMetal", (0.07, 0.08, 0.10), rough=0.38, metal=0.6)
    mat_wood = make_pbr_wood("Mat_DeskWood", args.wood_dir)
    mat_screen = make_mat("Mat_MonitorScreen", (0.14, 0.24, 0.42), rough=0.2, emit=6.5)
    mat_cyan_led = make_mat("Mat_CyanLED", (0.18, 0.82, 1.0), rough=0.2, emit=40.0)
    mat_warm_led = make_mat("Mat_WarmLED", (1.0, 0.56, 0.22), rough=0.2, emit=35.0)
    mat_window = make_mat("Mat_NightWindow", (0.08, 0.16, 0.48), rough=0.1, emit=0.7)

    shell = make_empty("Room_Shell")
    add_box("Floor", (W, D, t), (0, 0, -t / 2), mat_floor, shell)
    add_box("Ceiling", (W, D, t), (0, 0, H + t / 2), mat_ceil, shell)
    add_box("Wall_Back", (W + 2 * t, t, H), (0, HY + t / 2, H / 2), mat_wall, shell)
    add_box("Wall_Front", (W + 2 * t, t, H), (0, -HY - t / 2, H / 2), mat_wall, shell)
    add_box("Wall_Left", (t, D, H), (-HX - t / 2, 0, H / 2), mat_wall, shell)
    add_box("Wall_Right", (t, D, H), (HX + t / 2, 0, H / 2), mat_wall, shell)
    # Night window on back-left wall
    add_box("Window_Frame", (0.95, 0.06, 1.10), (-HX + 0.72, HY - 0.02, 1.65), mat_white, shell, bevel=0.008)
    add_box("Window_Glass", (0.84, 0.03, 0.98), (-HX + 0.72, HY - 0.005, 1.65), mat_window, shell)

    # ---------------- 2. modular desk setup (centered along back-right wall)
    desk_y = HY - 0.34
    desk_x = 0.28
    desk_z = 0.755
    desk_root = make_empty("DeskSetup_Root", (desk_x, desk_y, 0.0))

    # Desk top + 4 angled legs
    add_box("Desk_Top", (1.24, 0.62, 0.035), (0, 0, desk_z - 0.0175), mat_wood, desk_root, bevel=0.006, flat=False)
    for sx in (-0.54, 0.54):
        for sy in (-0.24, 0.24):
            add_box(f"Desk_Leg_{sx:+.2f}_{sy:+.2f}", (0.045, 0.045, desk_z - 0.035), (sx, sy, (desk_z - 0.035) / 2), mat_dark, desk_root)

    # 27" monitor on stand
    add_box("Mon_StandBase", (0.24, 0.16, 0.012), (0, 0.20, desk_z + 0.006), mat_dark, desk_root, bevel=0.003)
    add_box("Mon_StandNeck", (0.045, 0.025, 0.26), (0, 0.24, desk_z + 0.14), mat_dark, desk_root)
    add_box("Mon_Bezel", (0.62, 0.024, 0.36), (0, 0.22, desk_z + 0.36), mat_dark, desk_root, bevel=0.005)
    add_box("Mon_Screen", (0.59, 0.006, 0.33), (0, 0.206, desk_z + 0.36), mat_screen, desk_root)

    # Side laptop (angled slightly toward the desk center)
    lap = make_empty("Laptop_Root", (-0.42, 0.06, desk_z), rot=(0, 0, math.radians(24)), parent=desk_root)
    add_box("Laptop_Base", (0.31, 0.21, 0.012), (0, 0, 0.006), mat_dark, lap, bevel=0.003)
    add_box("Laptop_Lid", (0.31, 0.010, 0.20), (0, 0.10, 0.105), mat_dark, lap, rot=(math.radians(-16), 0, 0), bevel=0.003)
    add_box("Laptop_Screen", (0.29, 0.004, 0.18), (0, 0.094, 0.105), mat_screen, lap, rot=(math.radians(-16), 0, 0))

    # Acoustic wall panels + floating shelf + LED strips behind the desk
    for i in range(4):
        px = -0.45 + i * 0.30
        add_box(f"Acoustic_Panel_{i}", (0.26, 0.025, 0.92), (px, 0.31, 1.38), mat_panel, desk_root, bevel=0.004)
    add_box("Wall_Shelf", (1.10, 0.18, 0.03), (0.0, 0.24, 1.72), mat_white, desk_root, bevel=0.004)
    add_box("LED_Cyan", (0.016, 0.016, 0.88), (-0.60, 0.31, 1.38), mat_cyan_led, desk_root)
    add_box("LED_Warm", (1.06, 0.014, 0.012), (0.0, 0.26, 1.70), mat_warm_led, desk_root)

    # ---------------- 3. secondary room furniture (clean clearances, zero overlaps)
    furn = make_empty("RoomFurniture_Root")
    add_box("Wardrobe_Body", (0.58, 1.00, 2.15), (HX - 0.32, HY - 0.56, 1.075), mat_white, furn, bevel=0.01)
    add_box("SideShelf_Body", (0.36, 0.85, 1.15), (-HX + 0.22, HY - 1.15, 0.575), mat_white, furn, bevel=0.008)

    # ---------------- 4. simple low-poly desk characters
    chars = make_empty("Characters_Root")
    mat_orange = make_mat("CharA_Orange", (0.95, 0.40, 0.15), rough=0.62, sss=0.08)
    mat_orange_dk = make_mat("CharA_OrangeDark", (0.78, 0.28, 0.10), rough=0.70)
    mat_blue = make_mat("CharB_Blue", (0.24, 0.46, 0.98), rough=0.52, sss=0.08)
    mat_spark = make_mat("CharB_Spark", (0.64, 0.58, 1.0), rough=0.35, emit=3.5)
    mat_eye = make_mat("Char_Eye", (0.015, 0.015, 0.02), rough=0.32)

    # CharA (left side of desk, facing CharB)
    char_a = make_empty("CharA_Root", (desk_x - 0.18, desk_y - 0.14, desk_z), rot=(0, 0, math.radians(60)), parent=chars)
    body_a = make_empty("CharA_Body", (0, 0, 0.085), parent=char_a)
    add_ico("CharA_Core", 0.060, (0, 0, 0), (1.0, 0.86, 1.0), mat_orange, body_a, sub=2, flat=True)
    for i in range(8):
        ang = i * math.pi / 4.0 + 0.2
        add_ico(f"CharA_Lobe{i}", 0.033, (0.055 * math.cos(ang), 0.0, 0.055 * math.sin(ang)), (1.0, 0.94, 1.0), mat_orange, body_a, sub=1, flat=True)
    for k, fx in enumerate((-0.022, 0.022)):
        add_ico(f"CharA_Foot{k}", 0.016, (fx, -0.005, 0.012), (1.1, 1.35, 0.7), mat_orange_dk, char_a, sub=1, flat=True)
    eyes_a = make_empty("CharA_Eyes", (0, -0.052, 0.008), parent=body_a)
    for k, ex in enumerate((-0.020, 0.020)):
        add_box(f"CharA_Eye{k}", (0.0105, 0.008, 0.021), (ex, 0, 0), mat_eye, eyes_a, sub=1, flat=False)

    # CharB (right side of desk, facing CharA)
    char_b = make_empty("CharB_Root", (desk_x + 0.18, desk_y - 0.14, desk_z), rot=(0, 0, math.radians(-60)), parent=chars)
    body_b = make_empty("CharB_Body", (0, 0, 0.070), parent=char_b)
    add_ico("CharB_Blob", 0.068, (0, 0, 0), (1.0, 0.92, 0.95), mat_blue, body_b, sub=2, flat=True)
    for k, fx in enumerate((-0.024, 0.024)):
        add_ico(f"CharB_Foot{k}", 0.017, (fx, -0.008, 0.010), (1.1, 1.3, 0.6), mat_blue, char_b, sub=1, flat=True)
    spark = make_empty("CharB_Spark", (0, 0, 0.095), parent=body_b)
    for k in range(4):
        ang = k * math.pi / 2.0
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.011, radius2=0.0, depth=0.032)
        me = bpy.data.meshes.new(f"CharB_SparkRay{k}")
        bm.to_mesh(me)
        bm.free()
        ray = bpy.data.objects.new(f"CharB_SparkRay{k}", me)
        direction = Vector((math.cos(ang), 0.0, math.sin(ang)))
        ray.location = direction * 0.016
        ray.rotation_mode = "QUATERNION"
        ray.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction)
        ray.scale = (1.0, 0.45, 1.0)
        ray.data.materials.append(mat_spark)
        ray.parent = spark
        root_col.objects.link(ray)
    add_ico("CharB_SparkCore", 0.009, (0, 0, 0), (1.0, 0.6, 1.0), mat_spark, spark, sub=1, flat=True)
    eyes_b = make_empty("CharB_Eyes", (0, -0.062, 0.006), parent=body_b)
    for k, ex in enumerate((-0.023, 0.023)):
        add_box(f"CharB_Eye{k}", (0.0105, 0.008, 0.021), (ex, 0, 0), mat_eye, eyes_b, sub=1, flat=False)

    # ---------------- 5. night lighting
    lights = make_empty("NightLights_Root")
    add_light("Night_Fill", "AREA", (0.0, -0.2, H - 0.18), (0, 0, 0), 3.0, (0.52, 0.62, 1.0), 2.0, lights)
    add_light("Desk_Warm_Key", "AREA", (desk_x + 0.55, desk_y - 0.65, 1.55), (math.radians(52), 0, math.radians(135)), 40.0, (1.0, 0.72, 0.45), 0.55, lights)
    add_light("Desk_Cyan_Rim", "AREA", (desk_x - 0.65, desk_y - 0.30, 1.48), (math.radians(58), 0, math.radians(-120)), 32.0, (0.28, 0.78, 1.0), 0.50, lights)
    add_light("Screen_Spill", "AREA", (desk_x, desk_y + 0.06, desk_z + 0.30), (math.radians(82), 0, math.radians(180)), 14.0, (0.55, 0.74, 1.0), 0.55, lights)
    add_light("CharA_Rim", "POINT", (desk_x - 0.18, desk_y - 0.28, desk_z + 0.24), (0, 0, 0), 6.5, (1.0, 0.58, 0.30), 0.06, lights)
    add_light("CharB_Rim", "POINT", (desk_x + 0.18, desk_y - 0.28, desk_z + 0.24), (0, 0, 0), 6.5, (0.38, 0.56, 1.0), 0.06, lights)

    # ---------------- 6. default vertical camera
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 24.0
    cam_data.lens = 17.5
    cam_data.clip_start = 0.01
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = 2.8
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    cam_obj.location = (desk_x, desk_y - 0.96, desk_z + 0.22)
    root_col.objects.link(cam_obj)

    tgt = make_empty("PreviewCam_Target", (desk_x, desk_y - 0.14, desk_z + 0.09))
    cam_data.dof.focus_object = tgt
    trk = cam_obj.constraints.new("TRACK_TO")
    trk.target = tgt
    trk.track_axis = "TRACK_NEGATIVE_Z"
    trk.up_axis = "UP_Y"
    sc.camera = cam_obj

    if args.wood_dir:
        try:
            bpy.ops.file.pack_all()
        except Exception:
            pass

    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_path))
    print(f"Saved Blender scene: {out_path}")

    if args.render_preview:
        prev_path = Path(args.render_preview).resolve()
        prev_path.parent.mkdir(parents=True, exist_ok=True)
        sc.render.filepath = str(prev_path)
        bpy.ops.render.render(write_still=True)
        print(f"Rendered preview frame: {prev_path}")


if __name__ == "__main__":
    main()
