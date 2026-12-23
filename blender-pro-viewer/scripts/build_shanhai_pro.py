import bpy
import bmesh
import math
import os
import numpy as np
from mathutils import Vector, Euler

OUT_DIR = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-pro-3d"
GLB_OUT = os.path.join(OUT_DIR, "public/models/shanhai_plaza_pro.glb")
RENDER_MAIN = os.path.join(OUT_DIR, "renders/shanhai_pro_main.png")
RENDER_CLOSE = os.path.join(OUT_DIR, "renders/shanhai_pro_close.png")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def save_rgba_image(name, arr_rgba):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    flipped = np.flipud(arr_rgba).astype(np.float32).ravel()
    img.pixels.foreach_set(flipped)
    img.pack()
    return img


def make_plaza_stripe_texture():
    """还原航拍图中深浅条纹交替的大型花岗岩广场地砖纹理"""
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w]
    stripe = ((yy // 48) % 2)
    base = np.where(stripe == 0, 0.72, 0.62)
    # Stone tile grid
    tx, ty = xx // 32, yy // 32
    tile_var = (((tx * 19349663) ^ (ty * 83492791)) % 256) / 255.0
    grain = (((xx * 131 + yy * 277) ^ (xx * 43 + yy * 97)) % 255) / 255.0
    val = np.clip(base + (tile_var - 0.5) * 0.07 + (grain - 0.5) * 0.04, 0.45, 0.88)
    seam = ((xx % 32) < 1) | ((yy % 32) < 1)
    val = np.where(seam, val * 0.74, val)

    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., 0] = val * 0.99
    rgba[..., 1] = val * 0.98
    rgba[..., 2] = val * 0.96
    return save_rgba_image("ShanhaiPlazaPaving", rgba)


def make_pbr_mat(name, color, roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_textured_mat(name, img, roughness=0.52, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


paving_img = make_plaza_stripe_texture()

# Linear-calibrated PBR materials
MAT_PAVING = make_textured_mat("ShanhaiPavingMat", paving_img, roughness=0.54, uv_scale=(5.0, 5.0))
MAT_SEAWALL = make_pbr_mat("SeawallConcrete", (0.36, 0.37, 0.38), roughness=0.72)
MAT_MARBLE = make_pbr_mat("CenterMarbleDeck", (0.76, 0.73, 0.67), roughness=0.38)
MAT_RED_AXIS = make_pbr_mat("RedGraniteAxis", (0.32, 0.035, 0.035), roughness=0.40)
MAT_MAP_BORDER = make_pbr_mat("ChinaMapRelief", (0.14, 0.16, 0.20), roughness=0.45, metallic=0.35)

# 标志性“山海相连”雕塑红蓝金属烤漆（微高光清漆质感）
MAT_SCULPT_RED = make_pbr_mat("ShanhaiSculptureRed", (0.48, 0.022, 0.028), roughness=0.22, metallic=0.25)
MAT_SCULPT_BLUE = make_pbr_mat("ShanhaiSculptureBlue", (0.018, 0.26, 0.56), roughness=0.22, metallic=0.25)

MAT_RAIL = make_pbr_mat("WhiteStoneRail", (0.74, 0.75, 0.76), roughness=0.42)
MAT_STEEL = make_pbr_mat("StainlessSteel", (0.62, 0.65, 0.68), roughness=0.22, metallic=0.88)
MAT_GRASS = make_pbr_mat("ShanhaiHedge", (0.028, 0.11, 0.022), roughness=0.82)
MAT_PALM = make_pbr_mat("PalmLeaf", (0.024, 0.095, 0.020), roughness=0.65)
MAT_TRUNK = make_pbr_mat("PalmTrunk", (0.10, 0.068, 0.042), roughness=0.92)
MAT_VISITOR_WALL = make_pbr_mat("VisitorCenterWall", (0.68, 0.67, 0.64), roughness=0.52)
MAT_VISITOR_ROOF = make_pbr_mat("VisitorCenterRoof", (0.20, 0.21, 0.23), roughness=0.62)
MAT_GLASS = make_pbr_mat("VisitorGlass", (0.02, 0.07, 0.13), roughness=0.06, metallic=0.85)
MAT_BENCH = make_pbr_mat("WoodBench", (0.18, 0.09, 0.04), roughness=0.65)


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.05):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.25)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, r, h, loc, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_extruded_polygon(name, pts_2d, z_bot, height, mat, bevel=0.12):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)

    bm = bmesh.new()
    bot_verts = [bm.verts.new((x, y, z_bot)) for x, y in pts_2d]
    top_verts = [bm.verts.new((x, y, z_bot + height)) for x, y in pts_2d]
    bm.faces.new(list(reversed(bot_verts)))
    bm.faces.new(top_verts)
    n = len(pts_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot_verts[i], bot_verts[j], top_verts[j], top_verts[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Box-projected UVs for clean granite tiling
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x / 18.0, co.y / 18.0)

    bm.to_mesh(mesh)
    bm.free()

    if bevel > 0:
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    return obj


def add_beam_between(name, p1, p2, width, depth, mat, bevel=0.06):
    """使用局部 bmesh 精确构造两点之间的矩形梁，绝对不发生原点偏移"""
    v1, v2 = Vector(p1), Vector(p2)
    mid = (v1 + v2) * 0.5
    diff = v2 - v1
    length = diff.length
    if length < 1e-4:
        return None
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (width, depth, length)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    obj.location = mid
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(width, depth) * 0.25)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    return obj


# ---------- 1. 精确还原五边形圆角半岛广场（对照航拍轮廓） ----------
peninsula_pts = [
    (-46, -26),
    (34, -26),
    (48, -14),
    (52, 4),
    (45, 22),
    (28, 30),
    (-22, 28),
    (-44, 14),
]
# 底部混凝土海堤护岸
add_extruded_polygon("PeninsulaSeawall", peninsula_pts, -2.6, 2.5, MAT_SEAWALL, bevel=0.14)
# 顶部花岗岩条纹铺装广场面
add_extruded_polygon("PeninsulaDeck", peninsula_pts, -0.15, 0.35, MAT_PAVING, bevel=0.06)

# 沿半岛临海边缘排布白色亲水护栏立柱与横杆
n_pts = len(peninsula_pts)
for i in range(n_pts):
    p1 = Vector((*peninsula_pts[i], 0.25))
    p2 = Vector((*peninsula_pts[(i + 1) % n_pts], 0.25))
    # Skip southern road entry edge
    if i == 0:
        continue
    dist = (p2 - p1).length
    steps = max(2, int(dist / 3.2))
    for s in range(steps + 1):
        p = p1.lerp(p2, s / steps)
        # Leave opening for pier at northwest corner
        if math.hypot(p.x - (-22), p.y - 28) < 2.5:
            continue
        add_box(f"RailPost_{i}_{s}", (0.18, 0.18, 1.05), (p.x, p.y, 0.72), MAT_RAIL, bevel=0.02)
    add_beam_between(f"RailBar_{i}", (p1.x, p1.y, 1.18), (p2.x, p2.y, 1.18), 0.12, 0.12, MAT_STEEL, bevel=0.01)


# ---------- 2. 广场中央台阶基座 + 红色十字轴线 + 中国地图轮廓浮雕 ----------
# 红色石材十字中轴线（精准还原航拍视觉轴线）
add_box("RedAxisEW", (76.0, 1.45, 0.08), (0, 2.0, 0.24), MAT_RED_AXIS, bevel=0.02)
add_box("RedAxisNS", (1.45, 52.0, 0.08), (0, 2.0, 0.24), MAT_RED_AXIS, bevel=0.02)

# 三级汉白玉宽台阶中心平台
add_box("CenterStep1", (28.0, 24.0, 0.32), (0, 2.0, 0.36), MAT_MARBLE, bevel=0.04)
add_box("CenterStep2", (26.2, 22.2, 0.32), (0, 2.0, 0.68), MAT_MARBLE, bevel=0.04)
add_box("CenterPlatform", (24.4, 20.4, 0.34), (0, 2.0, 1.01), MAT_MARBLE, bevel=0.05)

# 简化高辨识度“中国地图”浮雕轮廓线（嵌于中心平台表面）
china_outline = [
    (-7.8, 3.8), (-6.4, 5.4), (-3.8, 4.8), (-1.2, 6.2), (2.2, 6.5),
    (5.8, 7.6), (8.4, 5.6), (6.5, 2.6), (7.6, 0.2), (6.2, -2.8),
    (3.2, -4.6), (0.2, -4.4), (-2.4, -5.2), (-5.2, -3.2), (-7.8, -0.4),
]
for idx in range(len(china_outline)):
    a = china_outline[idx]
    b = china_outline[(idx + 1) % len(china_outline)]
    add_beam_between(
        f"MapSeg_{idx}",
        (a[0], a[1] + 2.0, 1.24),
        (b[0], b[1] + 2.0, 1.24),
        0.34,
        0.22,
        MAT_MAP_BORDER,
        bevel=0.03,
    )


# ---------- 3. 核心标志：「山海相连」红蓝扭结冲天主雕塑（高约 22 米） ----------
# 蓝色（海洋）斜腿 + 紧贴中轴的冲天主峰
add_beam_between("BlueLeg", (-5.4, 0.8, 1.1), (-0.75, 2.0, 8.2), 2.3, 1.8, MAT_SCULPT_BLUE, bevel=0.14)
add_beam_between("BlueShaft", (-0.72, 2.0, 7.6), (-0.72, 2.0, 21.0), 1.6, 1.5, MAT_SCULPT_BLUE, bevel=0.12)
add_box("BlueTip", (1.58, 1.48, 2.4), (-0.72, 2.0, 21.4), MAT_SCULPT_BLUE, rot=(0.0, 0.35, 0.0), bevel=0.08)

# 红色（陆地山脉）斜腿 + 更高一头的冲天主峰
add_beam_between("RedLeg", (5.4, 3.2, 1.1), (0.75, 2.0, 8.2), 2.3, 1.8, MAT_SCULPT_RED, bevel=0.14)
add_beam_between("RedShaft", (0.72, 2.0, 7.6), (0.72, 2.0, 23.0), 1.65, 1.55, MAT_SCULPT_RED, bevel=0.12)
add_box("RedTip", (1.62, 1.52, 2.6), (0.72, 2.0, 23.4), MAT_SCULPT_RED, rot=(0.0, -0.35, 0.0), bevel=0.08)

# 核心“山海相连”红蓝立体缠绕环结（紧抱双柱）
bpy.ops.mesh.primitive_torus_add(
    major_radius=2.35,
    minor_radius=0.82,
    major_segments=36,
    minor_segments=16,
    location=(0.05, 2.0, 7.2),
    rotation=(math.radians(68), math.radians(-20), math.radians(12)),
)
knot_red = bpy.context.active_object
knot_red.name = "SculptureKnotRed"
knot_red.scale = (1.12, 0.92, 1.0)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
knot_red.data.materials.append(MAT_SCULPT_RED)

bpy.ops.mesh.primitive_torus_add(
    major_radius=2.2,
    minor_radius=0.74,
    major_segments=36,
    minor_segments=16,
    location=(-0.05, 2.0, 7.9),
    rotation=(math.radians(-62), math.radians(22), math.radians(-14)),
)
knot_blue = bpy.context.active_object
knot_blue.name = "SculptureKnotBlue"
knot_blue.scale = (1.06, 0.88, 1.0)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
knot_blue.data.materials.append(MAT_SCULPT_BLUE)


# ---------- 4. 西北角笔直入海「亲水长栈桥」（长 52 米 + 端头观海平台） ----------
pier_x = -22.0
pier_start_y = 27.5
pier_len = 52.0
add_box("PierDeck", (3.6, pier_len, 0.45), (pier_x, pier_start_y + pier_len / 2, 0.05), MAT_PAVING, bevel=0.05)
# 栈桥端头观海挑台
add_box("PierEndPlatform", (8.2, 6.2, 0.55), (pier_x, pier_start_y + pier_len + 2.8, 0.08), MAT_MARBLE, bevel=0.06)
# 栈桥下排桩柱与两侧精致护栏
for py in range(int(pier_start_y + 4), int(pier_start_y + pier_len + 2), 6):
    add_cylinder(f"PierPileL_{py}", 0.28, 3.2, (pier_x - 1.35, py, -1.5), MAT_SEAWALL, verts=10)
    add_cylinder(f"PierPileR_{py}", 0.28, 3.2, (pier_x + 1.35, py, -1.5), MAT_SEAWALL, verts=10)
for side in (-1, 1):
    rx = pier_x + side * 1.65
    add_beam_between(f"PierRail_{side}", (rx, pier_start_y, 1.15), (rx, pier_start_y + pier_len, 1.15), 0.1, 0.1, MAT_STEEL, bevel=0.01)
    for py in range(int(pier_start_y + 2), int(pier_start_y + pier_len), 4):
        add_box(f"PierPost_{side}_{py}", (0.15, 0.15, 0.95), (rx, py, 0.7), MAT_RAIL, bevel=0.02)


# ---------- 5. 右侧弧形绿篱花坛 + 亚热带棕榈树阵 + 游客服务中心 ----------
def add_palm_tree(prefix, tx, ty, height=7.2):
    segs = 4
    sh = height / segs
    for s in range(segs):
        r = 0.28 - s * 0.03
        add_cylinder(f"{prefix}_T{s}", r, sh + 0.1, (tx, ty, 0.2 + s * sh + sh / 2), MAT_TRUNK, verts=10)
    tz = 0.2 + height
    for k in range(9):
        ang = (k / 9.0) * math.pi * 2
        pitch = 0.34 if k % 2 == 0 else 0.58
        flen = 2.8 if k % 2 == 0 else 2.2
        add_box(
            f"{prefix}_F{k}",
            (flen, 0.62, 0.07),
            (tx + math.cos(ang) * flen * 0.5, ty + math.sin(ang) * flen * 0.5, tz + (0.2 if k % 2 == 0 else -0.3)),
            MAT_PALM,
            rot=(0, pitch, ang),
            bevel=0.02,
        )


# 标志性右侧新月弧形绿篱带（对应航拍图右侧弯月绿植）
for i in range(13):
    ang = math.radians(-68 + i * 11.5)
    hx = 18.0 + math.cos(ang) * 18.5
    hy = 2.0 + math.sin(ang) * 20.5
    add_box(f"ArcCurb_{i}", (3.2, 2.4, 0.45), (hx, hy, 0.4), MAT_SEAWALL, rot=(0, 0, ang), bevel=0.05)
    add_box(f"ArcHedge_{i}", (3.0, 2.0, 1.35), (hx, hy, 1.05), MAT_GRASS, rot=(0, 0, ang), bevel=0.18)

# 弧形外侧整齐南国棕榈树阵（避开东南角游客中心建筑）
palm_coords = [
    (44, -9), (46, -1), (45, 8), (41, 16), (34, 23),
    (22, -21), (-34, -18), (-38, -8), (-36, 4),
]
for idx, (px, py) in enumerate(palm_coords):
    add_palm_tree(f"ShanhaiPalm_{idx}", px, py, height=6.4 + (idx % 3) * 0.9)

# 东南角现代游客服务中心建筑（对应航拍图右下角灰白建筑）
vx, vy = 32.0, -16.5
add_box("VisitorBody", (12.5, 8.2, 4.4), (vx, vy, 2.4), MAT_VISITOR_WALL, rot=(0, 0, math.radians(-14)), bevel=0.08)
add_box("VisitorGlassF", (9.6, 8.4, 2.8), (vx, vy, 2.1), MAT_GLASS, rot=(0, 0, math.radians(-14)), bevel=0.02)
add_box("VisitorRoof", (13.8, 9.4, 0.65), (vx, vy, 4.9), MAT_VISITOR_ROOF, rot=(0, 0, math.radians(-14)), bevel=0.06)

# 广场休闲木质长椅
for bx, by in [(-14, 18), (0, 20), (14, 18), (-16, -14), (16, -14)]:
    add_box(f"Bench_{bx}_{by}", (2.6, 0.65, 0.48), (bx, by, 0.45), MAT_BENCH, bevel=0.03)


# 按材质合并静态网格，将 220+ Draw Call 压缩到 ~15 个，大幅降低网页端 GPU 占用
by_mat = {}
for obj in list(bpy.context.scene.objects):
    if obj.type == "MESH" and obj.data.materials:
        m = obj.data.materials[0].name
        by_mat.setdefault(m, []).append(obj)

bpy.ops.object.select_all(action="DESELECT")
for m_name, objs in by_mat.items():
    if len(objs) <= 1:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = f"Merged_{m_name}"

print("Merged mesh count:", len([o for o in bpy.context.scene.objects if o.type == "MESH"]))

bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format="GLB",
    export_yup=True,
    export_image_format="JPEG",
    export_jpeg_quality=90,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)
print("SHANHAI_PRO_BUILD_OK:", GLB_OUT)
