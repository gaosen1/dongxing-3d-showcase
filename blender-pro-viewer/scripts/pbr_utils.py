import bpy
import bmesh
import math
import os
import numpy as np

ASSET_DIR = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-pro-3d/scripts/pbr_assets"


def _numpy_to_blender_image(name, arr_rgba, is_non_color=False):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    # Blender expects bottom-to-top flat float32
    flipped = np.flipud(arr_rgba).astype(np.float32).ravel()
    img.pixels.foreach_set(flipped)
    if is_non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img


def load_ai_pbr_material(
    name,
    albedo_filename,
    uv_scale=(1.0, 1.0),
    normal_strength=0.65,
    rough_min=0.42,
    rough_max=0.92,
    metallic=0.04,
):
    """
    加载 Nano Banana 生成的高清 Albedo 贴图，并用 numpy 自动推导 Normal Map + Roughness Map，
    构建完整 3 通道 PBR 材质（Albedo + Normal + Roughness），全部打包进 GLB。
    """
    full_path = os.path.join(ASSET_DIR, albedo_filename)
    albedo_img = bpy.data.images.load(full_path)
    # 适度缩放到 1024x1024 兼顾 4K 观感与网页加载速度
    if albedo_img.size[0] > 1024 or albedo_img.size[1] > 1024:
        albedo_img.scale(1024, 1024)
    albedo_img.pack()

    w, h = albedo_img.size[0], albedo_img.size[1]
    pix = np.array(albedo_img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    # Blender pixel array is bottom-to-top; flip to standard top-to-bottom for Sobel
    rgb = np.flipud(pix[..., :3])
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]

    # 1. Sobel 梯度推导法线贴图（砖缝与石材颗粒立体凹凸）
    dx = np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)
    dy = np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)
    strength = 4.2
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(lum)
    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    n_rgba = np.ones((h, w, 4), dtype=np.float32)
    n_rgba[..., 0] = (nx / norm_len) * 0.5 + 0.5
    n_rgba[..., 1] = (ny / norm_len) * 0.5 + 0.5
    n_rgba[..., 2] = (nz / norm_len) * 0.5 + 0.5
    normal_img = _numpy_to_blender_image(f"{name}_Normal", n_rgba, is_non_color=True)

    # 2. 粗糙度贴图（暗色砖缝更哑光，石材亮面略带抛光光泽）
    lum_norm = np.clip((lum - lum.min()) / (lum.max() - lum.min() + 1e-5), 0.0, 1.0)
    rough = rough_max - lum_norm * (rough_max - rough_min)
    r_rgba = np.ones((h, w, 4), dtype=np.float32)
    r_rgba[..., 0] = rough
    r_rgba[..., 1] = rough
    r_rgba[..., 2] = rough
    rough_img = _numpy_to_blender_image(f"{name}_Roughness", r_rgba, is_non_color=True)

    # 3. 搭建 Principled BSDF 节点树
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = albedo_img
    nt.links.new(mp.outputs["Vector"], tex_col.inputs["Vector"])
    nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])

    tex_r = nt.nodes.new("ShaderNodeTexImage")
    tex_r.image = rough_img
    nt.links.new(mp.outputs["Vector"], tex_r.inputs["Vector"])
    nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    tex_n = nt.nodes.new("ShaderNodeTexImage")
    tex_n.image = normal_img
    nt.links.new(mp.outputs["Vector"], tex_n.inputs["Vector"])

    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_realistic_palm_frond_material(name="RealisticPalmFrondMat"):
    """
    生成高精细羽状大王椰棕榈大叶 Alpha 透明贴图（512x1024 RGBA）：
    中心弧形叶柄 + 26 对锋利细长羽裂小叶 + 自然翠绿叶脉色差，彻底告别硬方块叶片！
    """
    w, h = 512, 1024
    yy, xx = np.mgrid[0:h, 0:w]
    u = (xx / (w - 1)) * 2.0 - 1.0  # -1 .. 1
    v = 1.0 - (yy / (h - 1))        # 0 (stem base) .. 1 (frond tip)

    abs_u = np.abs(u)
    rgba = np.zeros((h, w, 4), dtype=np.float32)

    # 1. 中心叶柄（底部粗、顶端收尖）
    stem_half_w = 0.036 * (1.0 - 0.72 * v)
    stem_mask = (abs_u < stem_half_w) & (v > 0.02) & (v < 0.97)

    # 2. 26 对向外斜伸的羽裂小叶（带轻微抛物线弧度与尖端收细）
    envelope = np.sin(np.clip((v - 0.06) / 0.92, 0.0, 1.0) * math.pi) ** 0.72
    leaflet_reach = 0.94 * envelope
    # 小叶沿斜向排列（向上倾斜）
    slant_v = v - abs_u * 0.24
    freq = 28.0
    phase = (slant_v * freq) % 1.0
    # 每片小叶在叶柄处宽、尖端收细成尖角
    rel_u = np.clip(abs_u / (leaflet_reach + 1e-5), 0.0, 1.0)
    blade_width = 0.44 * (1.0 - rel_u ** 1.35)
    leaflet_mask = (
        (abs_u <= leaflet_reach)
        & (abs_u >= stem_half_w * 0.6)
        & (v > 0.08)
        & (v < 0.96)
        & (np.abs(phase - 0.5) < blade_width)
    )

    alpha = np.where(stem_mask | leaflet_mask, 1.0, 0.0)

    # 自然热带翠绿到橄榄绿渐变 + 细微叶脉明暗
    vein = np.exp(-((np.abs(phase - 0.5)) ** 2) / 0.008) * 0.16
    tip_warm = rel_u * 0.12
    r = np.where(stem_mask, 0.12, 0.045 + tip_warm * 0.45 + vein * 0.25)
    g = np.where(stem_mask, 0.22, 0.185 + (1.0 - rel_u) * 0.08 + vein * 0.35)
    b = np.where(stem_mask, 0.045, 0.032 + vein * 0.08)

    rgba[..., 0] = np.clip(r, 0.0, 1.0)
    rgba[..., 1] = np.clip(g, 0.0, 1.0)
    rgba[..., 2] = np.clip(b, 0.0, 1.0)
    rgba[..., 3] = alpha

    img = _numpy_to_blender_image(f"{name}_RGBA", rgba, is_non_color=False)

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "OPAQUE"
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.45

    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.56
    bsdf.inputs["Metallic"].default_value = 0.0

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    return mat


def add_curved_palm_tree(scene, prefix, tx, ty, base_z, trunk_mat, frond_mat, height=7.6):
    """
    真实自然弧形弯曲的大王椰棕榈树：
    微弯分段树干 + 11 片带自然重力下垂弧度的细分羽状棕榈大叶面片！
    """
    # 微弯分段树干
    segs = 6
    sh = height / segs
    lean_x = math.sin(tx * 0.37) * 0.45
    lean_y = math.cos(ty * 0.37) * 0.45
    for s in range(segs):
        t0 = s / segs
        r = 0.29 - t0 * 0.11
        cx = tx + lean_x * (t0 ** 1.4)
        cy = ty + lean_y * (t0 ** 1.4)
        cz = base_z + s * sh + sh * 0.5
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=r, depth=sh + 0.15, location=(cx, cy, cz))
        tr = bpy.context.active_object
        tr.name = f"{prefix}_T{s}"
        tr.data.materials.append(trunk_mat)

    top_x = tx + lean_x
    top_y = ty + lean_y
    top_z = base_z + height

    # 11 片带真实重力弯曲弧度的羽状棕榈大叶
    num_fronds = 11
    for k in range(num_fronds):
        ang = (k / num_fronds) * math.pi * 2 + (tx % 1.0)
        tier = k % 2
        flen = 3.6 if tier == 0 else 2.9
        fwidth = 1.65 if tier == 0 else 1.35
        droop = 1.45 if tier == 0 else 0.75
        arch_lift = 0.75 if tier == 0 else 1.15

        mesh = bpy.data.meshes.new(f"{prefix}_F{k}")
        obj = bpy.data.objects.new(f"{prefix}_F{k}", mesh)
        scene.collection.objects.link(obj)

        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        rows = 6
        cols = 2
        grid = []
        for r_i in range(rows + 1):
            v = r_i / rows
            # 沿局部 +Y 伸出，带先扬后垂的自然抛物线弧度
            local_y = v * flen
            local_z = math.sin(v * math.pi * 0.78) * arch_lift - (v ** 2.1) * droop
            row_verts = []
            for c_i in range(cols + 1):
                u = c_i / cols  # 0, 0.5, 1
                local_x = (u - 0.5) * fwidth
                # 叶片横截面微 V 形折角（更立体）
                v_dip = -abs(u - 0.5) * 0.24
                row_verts.append(bm.verts.new((local_x, local_y, local_z + v_dip)))
            grid.append(row_verts)

        for r_i in range(rows):
            for c_i in range(cols):
                f = bm.faces.new((
                    grid[r_i][c_i],
                    grid[r_i][c_i + 1],
                    grid[r_i + 1][c_i + 1],
                    grid[r_i + 1][c_i],
                ))
                uvs = [
                    (c_i / cols, r_i / rows),
                    ((c_i + 1) / cols, r_i / rows),
                    ((c_i + 1) / cols, (r_i + 1) / rows),
                    (c_i / cols, (r_i + 1) / rows),
                ]
                for loop, uv in zip(f.loops, uvs):
                    loop[uv_layer].uv = uv

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()

        obj.location = (top_x, top_y, top_z)
        obj.rotation_euler = (0.0, 0.0, ang)
        obj.data.materials.append(frond_mat)
