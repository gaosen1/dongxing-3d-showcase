import bpy
import bmesh
import math
from mathutils import Vector

SRC = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-shanhai-real3d/public/models/shanhai_plaza.glb"
DST = "/Users/gaosen/.gemini/antigravity/scratch/dongxing-3d-sandtable/public/models/shanhai_plaza_clean.glb"

# 1. Reset empty scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# 2. Import GLB
bpy.ops.import_scene.gltf(filepath=SRC)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
print(f"Imported {len(meshes)} mesh objects")

for obj in meshes:
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Apply transforms so coordinates are in world space (Blender Z-up)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Compute horizontal bounding center
    verts = [v.co for v in obj.data.vertices]
    xs = [v.x for v in verts]
    ys = [v.y for v in verts]
    zs = [v.z for v in verts]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    rx = (max(xs) - min(xs)) * 0.5
    ry = (max(ys) - min(ys)) * 0.5
    max_r = max(rx, ry)
    print(f"Before trim: verts={len(verts)}, center=({cx:.3f},{cy:.3f}), radius={max_r:.3f}, z=[{min(zs):.3f},{max(zs):.3f}]")

    # Trim outer jagged baked-water skirt beyond 76% radial distance from center
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    cutoff = max_r * 0.76
    to_delete = [v for v in bm.verts if math.hypot(v.co.x - cx, v.co.y - cy) > cutoff]
    bmesh.ops.delete(bm, geom=to_delete, context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()

    # Recenter X/Y to 0 and ground base to Z=0
    verts2 = [v.co for v in obj.data.vertices]
    if verts2:
        xs2 = [v.x for v in verts2]
        ys2 = [v.y for v in verts2]
        zs2 = [v.z for v in verts2]
        # Use 12th percentile of Z as ground reference so the plaza deck sits cleanly at Z=0
        zs_sorted = sorted(zs2)
        ground_z = zs_sorted[int(len(zs_sorted) * 0.15)]
        ncx = (min(xs2) + max(xs2)) * 0.5
        ncy = (min(ys2) + max(ys2)) * 0.5
        for v in obj.data.vertices:
            v.co.x -= ncx
            v.co.y -= ncy
            v.co.z -= ground_z
        obj.data.update()
        print(f"After trim: verts={len(verts2)}, ground_z={ground_z:.3f}")

# 3. Export clean GLB (Y-up standard for Three.js)
bpy.ops.export_scene.gltf(
    filepath=DST,
    export_format='GLB',
    export_yup=True,
    export_image_format='JPEG',
    export_jpeg_quality=85,
)
print("EXPORT_DONE:", DST)
