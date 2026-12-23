import bpy
import bmesh
import math
import os
import numpy as np
from mathutils import Vector, Euler

OUT_DIR = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-pro-3d"
GLB_OUT = os.path.join(OUT_DIR, "public/models/guomen_bridge2_pro.glb")
RENDER_MAIN = os.path.join(OUT_DIR, "renders/guomen2_main.png")
RENDER_FRONT = os.path.join(OUT_DIR, "renders/guomen2_front.png")
TEX_DIR = os.path.join(OUT_DIR, "scripts/textures")
os.makedirs(TEX_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- 1. 生成高精细程序化纹理（全部使用 numpy，零外部依赖） ----------
def save_rgba_image(name, arr_rgba):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    # Blender image pixels are bottom-to-top flat float32
    flipped = np.flipud(arr_rgba).astype(np.float32).ravel()
    img.pixels.foreach_set(flipped)
    img.pack()
    return img


def make_granite_plaza_textures():
    """花岗岩分格广场铺装 BaseColor + Roughness 纹理"""
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w]
    tile = 64
    tx = xx // tile
    ty = yy // tile
    # Deterministic per-tile subtle shade variation
    rng = ((tx * 73856093) ^ (ty * 19349663)) % 256
    base = 0.74 + (rng / 255.0 - 0.5) * 0.08
    # Fine granite grain noise
    grain = (((xx * 127 + yy * 311) ^ (xx * 269 - yy * 181)) % 255) / 255.0
    val = np.clip(base + (grain - 0.5) * 0.045, 0.55, 0.92)

    # Seam lines
    seam = ((xx % tile) < 2) | ((yy % tile) < 2)
    val = np.where(seam, val * 0.68, val)

    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., 0] = val * 0.99
    rgba[..., 1] = val * 0.98
    rgba[..., 2] = val * 0.95

    # Roughness map (polished granite tiles slightly glossy, seams rough)
    rough = np.where(seam, 0.88, 0.36 + (grain - 0.5) * 0.14)
    r_rgba = np.ones((h, w, 4), dtype=np.float32)
    r_rgba[..., 0] = rough
    r_rgba[..., 1] = rough
    r_rgba[..., 2] = rough

    return save_rgba_image("PlazaGraniteColor", rgba), save_rgba_image("PlazaGraniteRough", r_rgba)


def make_asphalt_road_texture():
    """双向 6 车道跨境通关公路沥青与交通标线纹理"""
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w]
    grain = (((xx * 197 + yy * 353) ^ (xx * 71 + yy * 509)) % 255) / 255.0
    val = 0.14 + (grain - 0.5) * 0.045

    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., 0] = val
    rgba[..., 1] = val * 1.02
    rgba[..., 2] = val * 1.08

    # Double yellow centerline
    mid = w // 2
    yellow_mask = ((np.abs(xx - (mid - 8)) < 4) | (np.abs(xx - (mid + 8)) < 4))
    rgba[yellow_mask, 0] = 0.92
    rgba[yellow_mask, 1] = 0.68
    rgba[yellow_mask, 2] = 0.10

    # Dashed white lane dividers (6 lanes)
    dash = (yy % 128) < 62
    for lx in [170, 340, 684, 854]:
        m = (np.abs(xx - lx) < 4) & dash
        rgba[m, 0:3] = 0.92

    # Solid edge lines
    for lx in [26, w - 26]:
        m = np.abs(xx - lx) < 5
        rgba[m, 0:3] = 0.92

    return save_rgba_image("HighwayAsphalt", rgba)


def make_facade_plaque_texture():
    """使用 macOS 系统字体渲染高清金色「中华人民共和国 · 东兴口岸」铭牌纹理"""
    path = os.path.join(TEX_DIR, "guomen_plaque.png")
    # Try PIL or fallback to numpy rich red panel with gold framing
    try:
        from PIL import Image, ImageDraw, ImageFont
        W, H = 2048, 320
        im = Image.new("RGBA", (W, H), (146, 22, 22, 255))
        draw = ImageDraw.Draw(im)
        # Subtle vertical architectural panel seams
        for x in range(0, W, 64):
            draw.line([(x, 0), (x, H)], fill=(120, 16, 16, 255), width=2)
        # Gold top/bottom trim
        draw.rectangle([0, 0, W, 14], fill=(230, 182, 72, 255))
        draw.rectangle([0, H - 14, W, H], fill=(230, 182, 72, 255))
        font = None
        for fp in [
            "/System/Library/Fonts/STHeiti Medium.ttc",
            "/System/Library/Fonts/PingFang.ttc",
            "/System/Library/Fonts/Hiragino Sans GB.ttc",
        ]:
            if os.path.exists(fp):
                try:
                    font = ImageFont.truetype(fp, 128)
                    break
                except Exception:
                    pass
        text = "中 华 人 民 共 和 国 · 东 兴 口 岸"
        if font:
            bbox = draw.textbbox((0, 0), text, font=font)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            # Drop shadow
            draw.text(((W - tw) / 2 + 5, (H - th) / 2 - 8 + 5), text, font=font, fill=(65, 8, 8, 220))
            draw.text(((W - tw) / 2, (H - th) / 2 - 8), text, font=font, fill=(252, 214, 104, 255))
        im.save(path)
        img = bpy.data.images.load(path)
        img.pack()
        return img
    except Exception as e:
        print("PIL plaque fallback:", e)
        w, h = 1024, 160
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[..., 0] = 0.58
        rgba[..., 1] = 0.08
        rgba[..., 2] = 0.08
        rgba[:8, :, 0:3] = [0.92, 0.72, 0.25]
        rgba[-8:, :, 0:3] = [0.92, 0.72, 0.25]
        return save_rgba_image("GuomenPlaqueFallback", rgba)


# ---------- 2. 创建高精 PBR 材质库 ----------
def make_pbr_mat(name, color, roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_textured_mat(name, color_img, rough_img=None, roughness=0.5, metallic=0.0, uv_scale=(1.0, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = color_img
    nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        rtex.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], rtex.inputs["Vector"])
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


granite_col, granite_rough = make_granite_plaza_textures()
road_col = make_asphalt_road_texture()
plaque_img = make_facade_plaque_texture()

# 注意：Blender Shader 节点输入为 Linear RGB（不是 sRGB），必须使用正确的物理反射率区间避免过曝发粉
MAT_WHITE_ALU = make_pbr_mat("GuomenWhiteAluminum", (0.74, 0.76, 0.79), roughness=0.30, metallic=0.16)
MAT_RED_PANEL = make_pbr_mat("ChinaRedPanel", (0.34, 0.014, 0.014), roughness=0.34, metallic=0.14)
MAT_RED_DEEP = make_pbr_mat("ChinaRedDeep", (0.19, 0.007, 0.009), roughness=0.36, metallic=0.16)
MAT_GLASS = make_pbr_mat("CurtainGlass", (0.015, 0.055, 0.11), roughness=0.05, metallic=0.88)
MAT_MULLION = make_pbr_mat("DarkAluminumMullion", (0.045, 0.055, 0.07), roughness=0.30, metallic=0.84)
MAT_GOLD = make_pbr_mat("EmblemGold", (0.85, 0.48, 0.045), roughness=0.22, metallic=0.92, emission=(0.75, 0.42, 0.05), emission_strength=0.15)
MAT_STONE_BASE = make_pbr_mat("GranitePlinth", (0.28, 0.29, 0.31), roughness=0.56, metallic=0.04)
MAT_STEEL = make_pbr_mat("BrushedSteel", (0.58, 0.61, 0.64), roughness=0.24, metallic=0.88)
MAT_WARM_LED = make_pbr_mat("WarmArchLED", (1.0, 0.78, 0.42), roughness=0.2, emission=(1.0, 0.76, 0.38), emission_strength=2.4)
MAT_PLAZA = make_textured_mat("PlazaGranite", granite_col, granite_rough, uv_scale=(14.0, 11.0))
MAT_ROAD = make_textured_mat("HighwayAsphaltMat", road_col, roughness=0.78, uv_scale=(1.0, 5.0))
MAT_PLAQUE = make_textured_mat("GuomenPlaqueMat", plaque_img, roughness=0.28, metallic=0.22)
MAT_GRASS = make_pbr_mat("LushLawn", (0.032, 0.115, 0.024), roughness=0.88)
MAT_FOLIAGE = make_pbr_mat("SubtropicalFoliage", (0.022, 0.088, 0.022), roughness=0.68)
MAT_TRUNK = make_pbr_mat("TreeTrunk", (0.09, 0.06, 0.038), roughness=0.92)


# ---------- 3. 精细建筑建模辅助函数（自带倒角 Bevel） ----------
def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.08):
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


def add_trapezoid_prism(name, bot_w, top_w, depth, height, loc, mat, bevel=0.12):
    """生成“下小上大”倒梯形建筑结构块（精准表达东兴二桥国门楼收分张力）"""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.location = loc

    bm = bmesh.new()
    bw, tw, hd = bot_w / 2.0, top_w / 2.0, depth / 2.0
    v0 = bm.verts.new((-bw, -hd, 0))
    v1 = bm.verts.new((bw, -hd, 0))
    v2 = bm.verts.new((bw, hd, 0))
    v3 = bm.verts.new((-bw, hd, 0))
    v4 = bm.verts.new((-tw, -hd, height))
    v5 = bm.verts.new((tw, -hd, height))
    v6 = bm.verts.new((tw, hd, height))
    v7 = bm.verts.new((-tw, hd, height))

    bm.faces.new((v0, v3, v2, v1))
    bm.faces.new((v4, v5, v6, v7))
    bm.faces.new((v0, v1, v5, v4))
    bm.faces.new((v1, v2, v6, v5))
    bm.faces.new((v2, v3, v7, v6))
    bm.faces.new((v3, v0, v4, v7))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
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


def add_cylinder(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_curtain_wall(prefix, center_x, y_front, z_bot, width, height, cols, rows):
    """精细幕墙：深色反光玻璃 + 外凸金属竖框/横框（Mullions）"""
    # Glass backing
    add_box(f"{prefix}_Glass", (width, 0.35, height), (center_x, y_front, z_bot + height / 2), MAT_GLASS, bevel=0.0)
    # Vertical mullions
    for i in range(cols + 1):
        x = center_x - width / 2 + (width / cols) * i
        add_box(f"{prefix}_VM_{i}", (0.18, 0.55, height + 0.1), (x, y_front - 0.12, z_bot + height / 2), MAT_MULLION, bevel=0.02)
    # Horizontal transoms
    for j in range(rows + 1):
        z = z_bot + (height / rows) * j
        add_box(f"{prefix}_HM_{j}", (width + 0.1, 0.52, 0.20), (center_x, y_front - 0.10, z), MAT_MULLION, bevel=0.02)


# ---------- 4. 建造口岸广场、6车道通关大道与查验岛 ----------
# 宽阔花岗岩广场
add_box("PlazaDeck", (136, 108, 1.2), (0, 0, -0.6), MAT_PLAZA, bevel=0.15)
# 广场四周石材压顶边界
add_box("PlazaBorder", (138, 110, 0.6), (0, 0, -0.9), MAT_STONE_BASE, bevel=0.1)

# 双向 6 车道跨境通关大道（沿 Y 轴穿过 34m 净宽国门通道）
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, 0.04))
road = bpy.context.active_object
road.name = "CrossBorderHighway"
road.scale = (31.0, 108.0, 1.0)
bpy.ops.object.transform_apply(scale=True)
road.data.materials.append(MAT_ROAD)

# 通道内 3 座现代查验安全岛 + 玻璃查验亭
for ix in [-9.8, 0.0, 9.8]:
    add_box(f"InspectIsland_{ix}", (2.1, 24.0, 0.32), (ix, 2.0, 0.16), MAT_STONE_BASE, bevel=0.06)
    add_box(f"BoothBase_{ix}", (1.7, 4.4, 1.1), (ix, 2.0, 0.85), MAT_WHITE_ALU, bevel=0.05)
    add_box(f"BoothGlass_{ix}", (1.55, 4.1, 1.5), (ix, 2.0, 2.1), MAT_GLASS, bevel=0.02)
    add_box(f"BoothRoof_{ix}", (2.2, 5.2, 0.25), (ix, 2.0, 2.95), MAT_RED_PANEL, bevel=0.04)


# ---------- 5. 建造 68 米「振翅双翼」新国门大楼主体 ----------
# A. 左右对称双塔墩（中心 X = ±24.5m，内净距 35m，外总宽 64m，高 40m）
for side in (-1, 1):
    cx = side * 24.5
    tag = "L" if side == -1 else "R"

    # 1) 花岗岩阶梯基座（0~4.5m）
    add_box(f"TowerPlinth1_{tag}", (18.5, 19.5, 1.8), (cx, 0, 0.9), MAT_STONE_BASE, bevel=0.1)
    add_box(f"TowerPlinth2_{tag}", (16.8, 17.8, 2.7), (cx, 0, 3.15), MAT_STONE_BASE, bevel=0.1)

    # 2) 主塔中国红核心体（4.5m~42m）
    add_trapezoid_prism(f"TowerRedCore_{tag}", 13.8, 16.2, 13.2, 37.5, (cx, 0, 4.5), MAT_RED_PANEL, bevel=0.14)

    # 3) 国门白外骨骼立柱框（呈现“下小上大”微倾现代结构张力，精确收口在横梁底缘 Z=39m）
    for py in (-7.2, 7.2):
        # 外侧斜展白柱
        add_box(
            f"WhiteOuterCol_{tag}_{py}",
            (2.8, 2.2, 35.0),
            (cx + side * 7.6, py, 21.8),
            MAT_WHITE_ALU,
            rot=(0, -side * 0.045, 0),
            bevel=0.1,
        )
        # 内侧垂直白柱
        add_box(
            f"WhiteInnerCol_{tag}_{py}",
            (2.4, 2.2, 34.8),
            (cx - side * 6.8, py, 21.8),
            MAT_WHITE_ALU,
            bevel=0.1,
        )
        # 5 道横向白色腰线层间装饰梁
        for hz in [11.5, 18.5, 25.5, 32.5]:
            add_box(f"TowerBelt_{tag}_{py}_{hz}", (15.8, 1.6, 0.85), (cx + side * 0.4, py, hz), MAT_WHITE_ALU, bevel=0.06)

    # 4) 塔身前后精致玻璃幕墙与竖向金属格栅
    add_curtain_wall(f"TowerFrontGlass_{tag}", cx, -6.9, 6.5, 10.6, 31.5, cols=6, rows=6)
    add_curtain_wall(f"TowerBackGlass_{tag}", cx, 6.9, 6.5, 10.6, 31.5, cols=6, rows=6)

    # 5) 通道内侧巨型钢结构斜撑拱肋（严丝合缝卡在塔柱与横梁底面之间）
    add_box(
        f"ArchBrace_{tag}",
        (10.0, 11.4, 2.0),
        (cx - side * 9.8, 0, 34.4),
        MAT_WHITE_ALU,
        rot=(0, side * 0.64, 0),
        bevel=0.1,
    )
    add_box(
        f"ArchBraceRed_{tag}",
        (8.6, 11.8, 0.55),
        (cx - side * 9.8, 0, 33.8),
        MAT_RED_DEEP,
        rot=(0, side * 0.64, 0),
        bevel=0.05,
    )

# B. 大跨度中央主横梁（高 39m~53.5m，宽 70m，深 15.6m）
add_box("MainBridgeCore", (70.0, 14.8, 14.2), (0, 0, 46.1), MAT_RED_PANEL, bevel=0.16)
# 上下洁白铝板巨型挑檐框
add_box("MainBeamBottomTrim", (72.5, 16.6, 1.5), (0, 0, 39.2), MAT_WHITE_ALU, bevel=0.1)
add_box("MainBeamTopTrim", (74.0, 17.2, 1.6), (0, 0, 53.3), MAT_WHITE_ALU, bevel=0.1)
# 横梁底部嵌入式暖光灯带（照亮下方通关通道）
for ly in (-5.2, 0.0, 5.2):
    add_box(f"UnderpassLED_{ly}", (34.0, 0.45, 0.18), (0, ly, 38.35), MAT_WARM_LED, bevel=0.0)

# 左右两翼大面玻璃幕墙（避开中央 32m 铭牌+国徽区）
for side in (-1, 1):
    add_curtain_wall(f"SpanGlassF_{side}", side * 24.5, -7.65, 40.5, 16.5, 11.4, cols=8, rows=2)
    add_curtain_wall(f"SpanGlassB_{side}", side * 24.5, 7.65, 40.5, 16.5, 11.4, cols=8, rows=2)

# 正立面中央：深红铝板铭牌底板 + 真 3D 立体挤出金色「中华人民共和国 · 东兴口岸」汉字 + 立体国徽
add_box("PlaqueBacking", (32.0, 15.6, 5.2), (0, 0, 43.2), MAT_RED_DEEP, bevel=0.08)
add_box("PlaqueGoldTop", (32.2, 15.8, 0.25), (0, 0, 45.85), MAT_GOLD, bevel=0.03)
add_box("PlaqueGoldBot", (32.2, 15.8, 0.25), (0, 0, 40.55), MAT_GOLD, bevel=0.03)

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

for sy, rot_z in [(-7.88, 0.0), (7.88, math.pi)]:
    bpy.ops.object.text_add(location=(0, sy, 42.3), rotation=(math.pi / 2, 0, rot_z))
    txt = bpy.context.active_object
    txt.data.body = "中华人民共和国 · 东兴口岸"
    txt.data.size = 2.05
    txt.data.space_character = 1.08
    txt.data.align_x = "CENTER"
    txt.data.extrude = 0.16
    txt.data.bevel_depth = 0.03
    if cn_font:
        txt.data.font = cn_font
    bpy.ops.object.convert(target="MESH")
    txt.data.materials.append(MAT_GOLD)

# 立体多层次金色国徽（正反双面，高悬于铭牌正上方 Z=49.3m）
for sy in (-7.75, 7.75):
    add_cylinder(f"EmblemOuter_{sy}", 2.65, 0.42, (0, sy, 49.4), MAT_GOLD, rot=(math.pi / 2, 0, 0), verts=36)
    add_cylinder(f"EmblemRedDisk_{sy}", 2.15, 0.48, (0, sy, 49.4), MAT_RED_DEEP, rot=(math.pi / 2, 0, 0), verts=36)
    add_cylinder(f"EmblemInnerGold_{sy}", 1.35, 0.56, (0, sy, 49.4), MAT_GOLD, rot=(math.pi / 2, 0, 0), verts=24)

# C. 顶部 360° 全景高空观光层（高 54m~59.5m，宽 66m）
add_box("ObsCore", (65.0, 14.0, 5.4), (0, 0, 56.8), MAT_GLASS, bevel=0.05)
# 细密观光层金属立柱格栅
for x in range(-32, 33, 4):
    add_box(f"ObsColF_{x}", (0.28, 0.45, 5.5), (x, -7.15, 56.8), MAT_WHITE_ALU, bevel=0.02)
    add_box(f"ObsColB_{x}", (0.28, 0.45, 5.5), (x, 7.15, 56.8), MAT_WHITE_ALU, bevel=0.02)
# 观光层内部柔和天花暖光板
add_box("ObsWarmCeiling", (62.0, 11.0, 0.22), (0, 0, 59.1), MAT_WARM_LED, bevel=0.0)

# D. 标志性 68m 级「振翅双翼」大悬挑屋冠（5 层逐级向外展开 + 两侧优雅上扬展翅）
wing_specs = [
    (74.0, 17.5, 1.15, 60.1, MAT_WHITE_ALU),
    (78.5, 18.6, 0.45, 61.0, MAT_RED_PANEL),
    (83.0, 19.6, 1.25, 62.1, MAT_WHITE_ALU),
    (87.5, 20.6, 0.45, 63.1, MAT_RED_PANEL),
    (91.5, 21.8, 1.45, 64.3, MAT_WHITE_ALU),
]
for idx, (w, d, h, z, m) in enumerate(wing_specs):
    add_box(f"RoofTier_{idx}", (w, d, h), (0, 0, z), m, bevel=0.14)

# 屋冠顶部中央收口（总高度精确达 68 米！）
add_trapezoid_prism("RoofCrownTop", 68.0, 56.0, 15.5, 3.0, (0, 0, 65.0), MAT_WHITE_ALU, bevel=0.18)
add_box("RoofCrownRedLine", (60.0, 16.0, 0.42), (0, 0, 66.2), MAT_RED_PANEL, bevel=0.04)

# 两侧凌空上翘的“大鹏展翅”翼尖（极具视觉张力）
for side in (-1, 1):
    # 主上翘白翼
    add_box(
        f"WingTipMain_{side}",
        (14.5, 20.8, 1.35),
        (side * 50.5, 0, 66.1),
        MAT_WHITE_ALU,
        rot=(0, -side * 0.24, 0),
        bevel=0.15,
    )
    # 下层红色翼肋
    add_box(
        f"WingTipRed_{side}",
        (13.0, 19.2, 0.55),
        (side * 49.5, 0, 64.9),
        MAT_RED_PANEL,
        rot=(0, -side * 0.24, 0),
        bevel=0.06,
    )
    # 翼下线形暖白洗墙灯带
    add_box(
        f"WingLED_{side}",
        (12.0, 0.35, 0.22),
        (side * 49.0, -9.2, 64.4),
        MAT_WARM_LED,
        rot=(0, -side * 0.24, 0),
        bevel=0.0,
    )


# ---------- 6. 广场配景：旗杆阵、流线高杆路灯、规整绿化花坛与精致树木 ----------
# 广场前侧 3 根不锈钢旗杆 + 红旗
for idx, (fx, fh) in enumerate([(-28.0, 16.0), (-24.5, 19.0), (-21.0, 16.0)]):
    add_cylinder(f"FlagPoleBase_{idx}", 0.55, 0.7, (fx, -32.0, 0.35), MAT_STONE_BASE, verts=16)
    add_cylinder(f"FlagPole_{idx}", 0.11, fh, (fx, -32.0, fh / 2 + 0.5), MAT_STEEL, verts=12)
    add_box(f"Flag_{idx}", (3.2, 0.08, 2.0), (fx + 1.65, -32.0, fh - 0.8), MAT_RED_PANEL, bevel=0.01)

# 广场两侧对称石材绿化花坛 + 精致南国大王椰/棕榈树（弯曲树干 + 舒展羽状叶片）
def add_palm_tree(prefix, tx, ty, height=8.5):
    segs = 5
    seg_h = height / segs
    for s in range(segs):
        r1 = 0.34 - s * 0.035
        add_cylinder(f"{prefix}_T{s}", r1, seg_h + 0.12, (tx, ty, 0.6 + s * seg_h + seg_h / 2), MAT_TRUNK, verts=10)
    top_z = 0.6 + height
    # 10 片四向舒展弧形棕榈大叶
    for k in range(10):
        ang = (k / 10.0) * math.pi * 2
        pitch = 0.32 if k % 2 == 0 else 0.58
        flen = 3.2 if k % 2 == 0 else 2.6
        fx = tx + math.cos(ang) * (flen * 0.52)
        fy = ty + math.sin(ang) * (flen * 0.52)
        fz = top_z + (0.25 if k % 2 == 0 else -0.35)
        add_box(
            f"{prefix}_F{k}",
            (flen, 0.72, 0.08),
            (fx, fy, fz),
            MAT_FOLIAGE,
            rot=(0.0, pitch, ang),
            bevel=0.02,
        )


for side in (-1, 1):
    for by in (-34.0, -18.0, 18.0, 34.0):
        px = side * 44.0
        add_box(f"PlanterBorder_{side}_{by}", (16.0, 8.5, 0.65), (px, by, 0.32), MAT_STONE_BASE, bevel=0.06)
        add_box(f"PlanterLawn_{side}_{by}", (15.0, 7.5, 0.72), (px, by, 0.36), MAT_GRASS, bevel=0.02)
        for ox in (-4.4, 4.4):
            add_palm_tree(f"Palm_{side}_{by}_{ox}", px + ox, by, height=7.8 if ox < 0 else 9.2)

# 迎宾大道两侧流线型现代路灯
for side in (-1, 1):
    for ly in [-42.0, -24.0, 24.0, 42.0]:
        lx = side * 17.5
        add_cylinder(f"LampPole_{side}_{ly}", 0.14, 9.5, (lx, ly, 4.75), MAT_STEEL, verts=10)
        add_box(f"LampArm_{side}_{ly}", (2.4, 0.18, 0.16), (lx - side * 1.1, ly, 9.4), MAT_STEEL, bevel=0.02)
        add_box(f"LampHead_{side}_{ly}", (0.95, 0.38, 0.14), (lx - side * 2.1, ly, 9.28), MAT_WARM_LED, bevel=0.02)


# 按材质合并静态网格，将 250+ Draw Call 压缩到 ~14 个，大幅降低网页端 GPU 占用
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
print("GUOMEN2_BUILD_OK:", GLB_OUT)
