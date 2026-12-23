import bpy
import bmesh
import math
import os
import sys
import numpy as np
from mathutils import Vector, Euler

sys.path.insert(0, "/Users/gaosen/.gemini/antigravity/scratch/dongxing-pro-3d/scripts")
from pbr_utils import add_curved_palm_tree, create_realistic_palm_frond_material, load_ai_pbr_material

OUT_DIR = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-pro-3d"
GLB_OUT = os.path.join(OUT_DIR, "public/models/guomen_bridge2_pro.glb")
RENDER_CHECK = os.path.join(OUT_DIR, "renders/guomen2_real_match.png")
os.makedirs(os.path.dirname(RENDER_CHECK), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def save_rgba_image(name, arr_rgba):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    flipped = np.flipud(arr_rgba).astype(np.float32).ravel()
    img.pixels.foreach_set(flipped)
    img.pack()
    return img


def make_asphalt_road_texture():
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w]
    grain = (((xx * 197 + yy * 353) ^ (xx * 71 + yy * 509)) % 255) / 255.0
    val = 0.13 + (grain - 0.5) * 0.04
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., 0] = val
    rgba[..., 1] = val * 1.02
    rgba[..., 2] = val * 1.08

    mid = w // 2
    yellow = (np.abs(xx - (mid - 8)) < 4) | (np.abs(xx - (mid + 8)) < 4)
    rgba[yellow, 0:3] = [0.92, 0.68, 0.10]

    dash = (yy % 128) < 60
    for lx in [170, 340, 684, 854]:
        rgba[(np.abs(xx - lx) < 4) & dash, 0:3] = 0.92
    for lx in [26, w - 26]:
        rgba[np.abs(xx - lx) < 5, 0:3] = 0.92
    return save_rgba_image("HighwayAsphalt", rgba)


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


def make_textured_mat(name, color_img, roughness=0.5, metallic=0.0, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = color_img
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


road_col = make_asphalt_road_texture()

# 严格还原实景照片配色（Linear RGB 校准）：
# 1. 中央巨型门框：庄重暖米白干挂花岗岩石材
MAT_PORTAL_STONE = make_pbr_mat("PortalCreamStone", (0.68, 0.65, 0.59), roughness=0.44, metallic=0.04)
MAT_PORTAL_TRIM = make_pbr_mat("PortalDarkStone", (0.42, 0.41, 0.39), roughness=0.50, metallic=0.06)
# 2. 两侧塔楼与悬挑双翼：深沉庄重的中国红
MAT_TOWER_RED = make_pbr_mat("GuomenTowerRed", (0.34, 0.014, 0.014), roughness=0.34, metallic=0.12)
MAT_TOWER_RED_DARK = make_pbr_mat("GuomenTowerRedDark", (0.20, 0.008, 0.010), roughness=0.38, metallic=0.14)
# 3. 两侧 2 层联检裙房：浅灰干挂石材
MAT_ANNEX_STONE = make_pbr_mat("AnnexGrayStone", (0.48, 0.49, 0.50), roughness=0.52, metallic=0.05)
# 4. 深色玻璃幕墙、金色国徽/立体大字、建筑轮廓暖金灯带、中华灯球
MAT_GLASS = make_pbr_mat("CurtainGlass", (0.012, 0.042, 0.085), roughness=0.05, metallic=0.88)
MAT_MULLION = make_pbr_mat("DarkAluminumMullion", (0.04, 0.048, 0.06), roughness=0.32, metallic=0.82)
MAT_GOLD = make_pbr_mat("EmblemGold", (0.85, 0.48, 0.045), roughness=0.22, metallic=0.92, emission=(0.72, 0.40, 0.04), emission_strength=0.16)
MAT_TEXT_RED = make_pbr_mat("TitleChinaRed", (0.42, 0.018, 0.018), roughness=0.28, metallic=0.25)
MAT_WARM_LED = make_pbr_mat("WarmArchLED", (1.0, 0.84, 0.52), roughness=0.2, emission=(1.0, 0.82, 0.46), emission_strength=2.6)
MAT_LAMP_GLOBE = make_pbr_mat("ZhonghuaLampGlobe", (1.0, 0.92, 0.76), roughness=0.15, emission=(1.0, 0.88, 0.65), emission_strength=2.2)
MAT_STEEL = make_pbr_mat("BrushedSteel", (0.58, 0.61, 0.64), roughness=0.24, metallic=0.88)
MAT_BLUE_RAIL = make_pbr_mat("PortBlueRail", (0.04, 0.16, 0.36), roughness=0.38, metallic=0.45)

# Nano Banana AI PBR 石材广场 + 弯曲羽状棕榈树
MAT_PLAZA = load_ai_pbr_material("PlazaGranite", "plaza_granite_albedo.jpg", uv_scale=(14.0, 11.0), normal_strength=0.68, rough_min=0.42, rough_max=0.88)
MAT_STONE_BASE = load_ai_pbr_material("GranitePlinth", "seawall_concrete_albedo.jpg", uv_scale=(2.5, 1.5), normal_strength=0.65, rough_min=0.55, rough_max=0.92)
MAT_ROAD = make_textured_mat("HighwayAsphaltMat", road_col, roughness=0.78, uv_scale=(1.0, 5.0))
MAT_GRASS = make_pbr_mat("LushLawn", (0.032, 0.115, 0.024), roughness=0.88)
MAT_FOLIAGE = create_realistic_palm_frond_material("SubtropicalFoliage")
MAT_TRUNK = make_pbr_mat("TreeTrunk", (0.09, 0.06, 0.038), roughness=0.92)


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = min(bevel, min(size) * 0.25)
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=18):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


# ---------- 1. 广场与 6 车道跨境公路 ----------
add_box("PlazaDeck", (156, 112, 1.2), (0, 0, -0.6), MAT_PLAZA, bevel=0.14)
add_box("PlazaBorder", (158, 114, 0.6), (0, 0, -0.9), MAT_STONE_BASE, bevel=0.1)

bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, 0.04))
road = bpy.context.active_object
road.name = "CrossBorderHighway"
road.scale = (31.0, 112.0, 1.0)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
road.data.materials.append(MAT_ROAD)

# 通道内 3 座查验安全岛 + 玻璃查验亭
for ix in [-9.8, 0.0, 9.8]:
    add_box(f"InspectIsland_{ix}", (2.0, 22.0, 0.30), (ix, 0.0, 0.15), MAT_PORTAL_TRIM, bevel=0.05)
    add_box(f"BoothBase_{ix}", (1.6, 4.0, 1.05), (ix, 0.0, 0.82), MAT_PORTAL_STONE, bevel=0.04)
    add_box(f"BoothGlass_{ix}", (1.45, 3.7, 1.45), (ix, 0.0, 2.05), MAT_GLASS, bevel=0.02)
    add_box(f"BoothRoof_{ix}", (2.1, 4.8, 0.25), (ix, 0.0, 2.88), MAT_TOWER_RED, bevel=0.04)


# ---------- 2. 中央巨型米白石材「门」字主框（严格还原真图！） ----------
for side in (-1, 1):
    px = side * 18.6
    add_box(f"PortalPillar_{side}", (5.2, 18.2, 46.5), (px, 0, 23.25), MAT_PORTAL_STONE, bevel=0.14)
    add_box(f"PortalPillarGroove_{side}", (0.6, 18.6, 44.0), (px + side * 0.9, 0, 23.0), MAT_PORTAL_TRIM, bevel=0.04)
    add_box(f"PortalVertLED_F_{side}", (0.32, 0.32, 46.2), (px + side * 2.55, -9.15, 23.2), MAT_WARM_LED, bevel=0.0)
    add_box(f"PortalVertLED_B_{side}", (0.32, 0.32, 46.2), (px + side * 2.55, 9.15, 23.2), MAT_WARM_LED, bevel=0.0)

add_box("PortalHeader", (42.4, 18.2, 15.5), (0, 0, 38.75), MAT_PORTAL_STONE, bevel=0.14)
add_box("PortalHeaderCap", (43.6, 19.0, 1.1), (0, 0, 46.8), MAT_PORTAL_TRIM, bevel=0.08)
add_box("PortalTopLED_F", (42.6, 0.32, 0.32), (0, -9.15, 46.3), MAT_WARM_LED, bevel=0.0)
add_box("PortalTopLED_B", (42.6, 0.32, 0.32), (0, 9.15, 46.3), MAT_WARM_LED, bevel=0.0)
add_box("PortalInnerLED_F", (32.4, 0.28, 0.28), (0, -9.15, 31.1), MAT_WARM_LED, bevel=0.0)
add_box("PortalInnerLED_B", (32.4, 0.28, 0.28), (0, 9.15, 31.1), MAT_WARM_LED, bevel=0.0)

# 门洞天花板：深凹「中国红井字藻井梁格」
add_box("SoffitBackplate", (32.2, 17.6, 0.6), (0, 0, 31.0), MAT_TOWER_RED_DARK, bevel=0.0)
for gx in range(-14, 15, 4):
    add_box(f"CofferedBeamX_{gx}", (0.55, 17.4, 1.1), (gx, 0, 30.35), MAT_TOWER_RED, bevel=0.04)
for gy in [-6.5, -2.2, 2.2, 6.5]:
    add_box(f"CofferedBeamY_{gy}", (32.0, 0.55, 1.1), (0, gy, 30.35), MAT_TOWER_RED, bevel=0.04)
    add_box(f"CofferedLED_{gy}", (30.5, 0.22, 0.14), (0, gy, 29.75), MAT_WARM_LED, bevel=0.0)

# 米白门框正面 & 背面：金色国徽（上） + 庄严立体「中华人民共和国」大字（下）
cn_font = None
for fp in [
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
]:
    if os.path.exists(fp):
        try:
            cn_font = bpy.data.fonts.load(fp)
            break
        except Exception:
            pass

for sy, rot_z in [(-9.22, 0.0), (9.22, math.pi)]:
    add_cylinder(f"EmblemOuter_{sy}", 2.35, 0.36, (0, sy, 42.6), MAT_GOLD, rot=(math.pi / 2, 0, 0), verts=32)
    add_cylinder(f"EmblemRed_{sy}", 1.85, 0.42, (0, sy, 42.6), MAT_TOWER_RED, rot=(math.pi / 2, 0, 0), verts=32)
    add_cylinder(f"EmblemCenter_{sy}", 1.15, 0.48, (0, sy, 42.6), MAT_GOLD, rot=(math.pi / 2, 0, 0), verts=24)

    bpy.ops.object.text_add(location=(0, sy, 35.8), rotation=(math.pi / 2, 0, rot_z))
    txt = bpy.context.active_object
    txt.data.body = "中华人民共和国"
    txt.data.size = 3.15
    txt.data.space_character = 1.12
    txt.data.align_x = "CENTER"
    txt.data.extrude = 0.22
    txt.data.bevel_depth = 0.03
    if cn_font:
        txt.data.font = cn_font
    bpy.ops.object.convert(target="MESH")
    txt.data.materials.append(MAT_TEXT_RED)

# 门框正顶中央高耸国旗杆 + 飘扬五星红旗
add_cylinder("TopFlagPole", 0.14, 14.5, (0, 0, 54.0), MAT_STEEL, verts=12)
add_box("TopNationalFlag", (4.2, 0.18, 2.8), (2.15, 0, 59.5), MAT_TOWER_RED, bevel=0.02)


# ---------- 3. 左右两座 7 层「中国红框架网格塔楼」+ 上部 2 层「红色阶梯外挑双翼」 ----------
for side in (-1, 1):
    tag = "L" if side == -1 else "R"
    tx = side * 28.2
    tw = 14.0
    td = 16.8
    lower_h = 36.0

    add_box(f"TowerGlassCore_{tag}", (tw - 0.9, td - 0.9, lower_h - 1.0), (tx, 0, lower_h / 2), MAT_GLASS, bevel=0.0)

    floor_zs = [0.8, 7.6, 14.4, 21.2, 28.0, 35.2]
    for fi, fz in enumerate(floor_zs):
        add_box(f"TowerBeam_{tag}_{fi}", (tw + 0.5, td + 0.5, 1.35), (tx, 0, fz), MAT_TOWER_RED, bevel=0.08)

    col_xs = [tx - tw / 2, tx - tw / 6, tx + tw / 6, tx + tw / 2]
    col_ys = [-td / 2, -td / 6, td / 6, td / 2]
    for ci, cx in enumerate(col_xs):
        for cy in (-td / 2, td / 2):
            add_box(f"TowerColFB_{tag}_{ci}_{cy}", (1.35, 1.35, lower_h), (cx, cy, lower_h / 2), MAT_TOWER_RED, bevel=0.08)
    for cj, cy in enumerate(col_ys):
        ox = tx + side * (tw / 2)
        add_box(f"TowerColSide_{tag}_{cj}", (1.35, 1.35, lower_h), (ox, cy, lower_h / 2), MAT_TOWER_RED, bevel=0.08)

    # 第 6 层：向外悬挑第一级「中国红展翅层」
    w6 = tw + 7.5
    x6 = side * (21.2 + w6 / 2)
    d6 = td + 2.4
    add_box(f"Wing6Soffit_{tag}", (w6 + 0.8, d6 + 0.8, 1.4), (x6, 0, 36.4), MAT_TOWER_RED, bevel=0.1)
    add_box(f"Wing6LED_{tag}", (w6 - 1.0, d6 - 1.0, 0.22), (x6, 0, 35.65), MAT_WARM_LED, bevel=0.0)
    add_box(f"Wing6Glass_{tag}", (w6 - 1.0, d6 - 1.0, 7.2), (x6, 0, 40.5), MAT_GLASS, bevel=0.0)
    for k in range(5):
        kx = (x6 - w6 / 2) + (w6 / 4) * k
        for cy in (-d6 / 2, d6 / 2):
            add_box(f"Wing6Col_{tag}_{k}_{cy}", (1.1, 1.1, 7.8), (kx, cy, 40.5), MAT_TOWER_RED, bevel=0.06)
    add_box(f"Wing6TopBeam_{tag}", (w6 + 1.0, d6 + 1.0, 1.35), (x6, 0, 44.5), MAT_TOWER_RED, bevel=0.1)

    # 第 7 层：向外悬挑第二级「巨型中国红大翼顶层」
    w7 = tw + 14.5
    x7 = side * (21.2 + w7 / 2)
    d7 = td + 4.8
    add_box(f"Wing7Soffit_{tag}", (w7 + 1.0, d7 + 1.0, 1.5), (x7, 0, 45.4), MAT_TOWER_RED, bevel=0.12)
    add_box(f"Wing7LED_{tag}", (w7 - 1.2, d7 - 1.2, 0.22), (x7, 0, 44.6), MAT_WARM_LED, bevel=0.0)
    add_box(f"Wing7Glass_{tag}", (w7 - 1.2, d7 - 1.2, 7.2), (x7, 0, 49.5), MAT_GLASS, bevel=0.0)
    for k in range(6):
        kx = (x7 - w7 / 2) + (w7 / 5) * k
        for cy in (-d7 / 2, d7 / 2):
            add_box(f"Wing7Col_{tag}_{k}_{cy}", (1.0, 1.0, 7.8), (kx, cy, 49.5), MAT_TOWER_RED, bevel=0.06)

    # 顶层巨型厚重「中国红平挑大屋檐」
    w_roof = w7 + 5.0
    x_roof = side * (21.2 + w_roof / 2)
    d_roof = d7 + 3.6
    add_box(f"WingRoofMain_{tag}", (w_roof, d_roof, 2.2), (x_roof, 0, 54.4), MAT_TOWER_RED, bevel=0.14)
    add_box(f"WingRoofCap_{tag}", (w_roof + 1.6, d_roof + 1.6, 0.85), (x_roof, 0, 55.8), MAT_TOWER_RED_DARK, bevel=0.1)
    add_box(f"WingRoofLED_F_{tag}", (w_roof + 0.6, 0.32, 0.32), (x_roof, -d_roof / 2 - 0.1, 55.4), MAT_WARM_LED, bevel=0.0)
    add_box(f"WingRoofLED_B_{tag}", (w_roof + 0.6, 0.32, 0.32), (x_roof, d_roof / 2 + 0.1, 55.4), MAT_WARM_LED, bevel=0.0)
    add_box(f"WingRoofLED_S_{tag}", (0.32, d_roof + 0.6, 0.32), (x_roof + side * (w_roof / 2 + 0.1), 0, 55.4), MAT_WARM_LED, bevel=0.0)

    # 两侧 2 层浅灰石材联检裙房
    ax = side * 49.5
    aw = 28.0
    ad = 20.0
    ah = 10.2
    add_box(f"AnnexBody_{tag}", (aw, ad, ah), (ax, 1.5, ah / 2), MAT_ANNEX_STONE, bevel=0.1)
    add_box(f"AnnexRoofTrim_{tag}", (aw + 1.2, ad + 1.2, 0.9), (ax, 1.5, ah + 0.45), MAT_PORTAL_TRIM, bevel=0.06)
    add_box(f"AnnexGlassF_{tag}", (aw - 2.4, 0.5, 6.8), (ax, 1.5 - ad / 2 - 0.05, 5.2), MAT_GLASS, bevel=0.0)
    add_box(f"AnnexGlassB_{tag}", (aw - 2.4, 0.5, 6.8), (ax, 1.5 + ad / 2 + 0.05, 5.2), MAT_GLASS, bevel=0.0)
    for p_i in range(6):
        px_a = (ax - aw / 2 + 1.5) + ((aw - 3.0) / 5) * p_i
        add_box(f"AnnexPilasterF_{tag}_{p_i}", (1.1, 0.9, ah), (px_a, 1.5 - ad / 2 - 0.15, ah / 2), MAT_ANNEX_STONE, bevel=0.04)
        add_box(f"AnnexPilasterB_{tag}_{p_i}", (1.1, 0.9, ah), (px_a, 1.5 + ad / 2 + 0.15, ah / 2), MAT_ANNEX_STONE, bevel=0.04)


# ---------- 4. 广场配景：多球「中华灯」、蓝色护栏与南国棕榈树 ----------
def add_zhonghua_lamp(prefix, lx, ly, h=12.5):
    add_cylinder(f"{prefix}_Base", 0.72, 1.4, (lx, ly, 0.7), MAT_PORTAL_TRIM, verts=12)
    add_cylinder(f"{prefix}_Pole", 0.24, h, (lx, ly, h / 2 + 0.8), MAT_TOWER_RED, verts=12)
    add_cylinder(f"{prefix}_Ring", 0.42, 0.5, (lx, ly, h + 0.4), MAT_GOLD, verts=12)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.58, location=(lx, ly, h + 1.35))
    top_s = bpy.context.active_object
    top_s.name = f"{prefix}_TopGlobe"
    top_s.data.materials.append(MAT_LAMP_GLOBE)
    for k in range(6):
        ang = (k / 6.0) * math.pi * 2
        gx = lx + math.cos(ang) * 1.45
        gy = ly + math.sin(ang) * 1.45
        add_box(f"{prefix}_Arm{k}", (1.45, 0.12, 0.12), (lx + math.cos(ang) * 0.72, ly + math.sin(ang) * 0.72, h + 0.35), MAT_GOLD, rot=(0, 0, ang), bevel=0.01)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.42, location=(gx, gy, h + 0.65))
        gs = bpy.context.active_object
        gs.name = f"{prefix}_Globe{k}"
        gs.data.materials.append(MAT_LAMP_GLOBE)


for side in (-1, 1):
    for ly in (-42.0, -24.0, 24.0, 42.0):
        add_zhonghua_lamp(f"ZH_{side}_{ly}", side * 18.2, ly, h=12.2)

for side in (-1, 1):
    rx = side * 16.0
    add_box(f"PortRailBar_{side}", (0.16, 106.0, 0.14), (rx, 0, 1.15), MAT_BLUE_RAIL, bevel=0.02)
    for ry in range(-50, 52, 6):
        add_box(f"PortRailPost_{side}_{ry}", (0.16, 0.16, 1.2), (rx, ry, 0.6), MAT_BLUE_RAIL, bevel=0.02)

for side in (-1, 1):
    for by in (-36.0, 36.0):
        px = side * 46.0
        add_box(f"PlanterBorder_{side}_{by}", (20.0, 9.5, 0.65), (px, by, 0.32), MAT_STONE_BASE, bevel=0.06)
        add_box(f"PlanterLawn_{side}_{by}", (19.0, 8.5, 0.72), (px, by, 0.36), MAT_GRASS, bevel=0.02)
        for ox in (-6.0, 0.0, 6.0):
            add_curved_palm_tree(scene, f"Palm_{side}_{by}_{ox}", px + ox, by, 0.6, MAT_TRUNK, MAT_FOLIAGE, height=7.8 + (abs(ox) * 0.18))


# ---------- 5. 渲染蓝调夜景审校图（直接对照实景照片）+ 按材质合批导出 Draco 14-bit GLB ----------
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.view_settings.view_transform = "AgX"

world = bpy.data.worlds.new("GuomenCheckWorld")
scene.world = world
world.use_nodes = True
wn = world.node_tree
wn.nodes.clear()
bg = wn.nodes.new("ShaderNodeBackground")
bg.inputs["Color"].default_value = (0.02, 0.05, 0.18, 1.0)
bg.inputs["Strength"].default_value = 0.85
wout = wn.nodes.new("ShaderNodeOutputWorld")
wn.links.new(bg.outputs["Background"], wout.inputs["Surface"])

sun_data = bpy.data.lights.new("Sun", type="SUN")
sun_data.energy = 1.15
sun_obj = bpy.data.objects.new("Sun", sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(-38)), "XYZ")

cam_data = bpy.data.cameras.new("PreviewCam")
cam_data.lens = 30
cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj
cam_obj.location = Vector((66, -86, 20))
cam_obj.rotation_euler = (Vector((4, 0, 27)) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

scene.render.filepath = RENDER_CHECK
bpy.ops.render.render(write_still=True)

bpy.data.objects.remove(cam_obj, do_unlink=True)
bpy.data.objects.remove(sun_obj, do_unlink=True)

# 按材质合并静态网格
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
    export_image_format="AUTO",
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14,
)
print("GUOMEN2_REAL_REBUILD_OK:", GLB_OUT)
