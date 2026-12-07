# Toglie gli stemmi del marchio reale dalla Porcedes (CLAUDE.md: niente marchi senza licenza), sulle texture di
# src/models/porcedes.glb: stella nel cerchio sul baule, sua impronta sulla targa, stemma tondo sul cofano.
# La "P" sulla calandra è la marca inventata e resta. Da rilanciare dopo scripts/optimize-porcedes.py:
#   blender -b --python scripts/debadge-porcedes.py   →  JPEG puliti in DEBADGE_OUT
#   node scripts/glb-replace-images.mjs src/models/porcedes.glb <DEBADGE_OUT>/base.jpg <DEBADGE_OUT>/normal.jpg
# Ogni stemma: un raggio dalla vista frontale/posteriore trova il punto; le facce entro R vengono ridipinte nella
# texture base col colore mediano delle facce attorno (anello R…1,8R) e nella normal map con la normale piatta.
import bpy, os, statistics
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GLB = os.environ.get("PORCEDES_GLB", r"\\wsl.localhost\Ubuntu\home\cla_san\repo\workspaceVS\Inzaiamo\src\models\porcedes.glb")
OUT = os.environ.get("DEBADGE_OUT", os.path.join(os.environ.get("TEMP", "."), "porcedes-debadge"))  # da WSL: WSLENV=DEBADGE_OUT/p
# (origine del raggio, direzione, raggio dello stemma in m): coordinate Blender, muso verso -Y
SPOTS = [
    ((0.0, 6.0, 0.199), (0, -1, 0), 0.11),    # stella nel cerchio sul baule (col suo anello)
    ((0.0, 6.0, 0.039), (0, -1, 0), 0.085),   # impronta della stella sulla targa
    ((0.0, -6.0, 0.061), (0, 1, 0), 0.085),   # stemma tondo sul cofano (col suo contorno)
]
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
body = next(o for o in bpy.data.objects if o.type == 'MESH' and 'Wheel' not in o.name)
me = body.data
mw = body.matrix_world
verts = [mw @ v.co for v in me.vertices]
polys = [list(p.vertices) for p in me.polygons]
bvh = BVHTree.FromPolygons(verts, polys)
uvl = me.uv_layers.active.data

mat = me.materials[0]
base = normal = None
for n in mat.node_tree.nodes:
    if n.type != 'TEX_IMAGE' or not n.image: continue
    for l in n.outputs[0].links:
        if l.to_node.type == 'NORMAL_MAP': normal = n.image
        elif l.to_node.type == 'BSDF_PRINCIPLED' and 'Base' in l.to_socket.name: base = n.image
print("base", base.name, base.size[:], "normal", normal.name if normal else None)
W, H = base.size
bp = list(base.pixels)
NW, NH = normal.size
npx = list(normal.pixels)

def face_uvs(p):
    return [uvl[li].uv.copy() for li in me.polygons[p].loop_indices]
def sample(px, w, h, uv):
    x = min(w - 1, max(0, int(uv.x % 1 * w))); y = min(h - 1, max(0, int(uv.y % 1 * h)))
    o = (y * w + x) * 4
    return px[o:o + 3]
def fill_tri(px, w, h, tri, col):
    xs = [t.x % 1 * w for t in tri]; ys = [t.y % 1 * h for t in tri]
    x0, x1 = int(min(xs)) - 1, int(max(xs)) + 2; y0, y1 = int(min(ys)) - 1, int(max(ys)) + 2
    (ax, ay), (bx, by), (cx, cy) = zip(xs, ys)
    den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy) or 1e-9
    for y in range(max(0, y0), min(h, y1)):
        for x in range(max(0, x0), min(w, x1)):
            X, Y = x + 0.5, y + 0.5
            l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / den
            l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / den
            if min(l1, l2, 1 - l1 - l2) >= -0.08:  # margine di mezzo texel: niente bordi dello stemma rimasti
                o = (y * w + x) * 4
                px[o:o + 3] = col

centers = [mw @ p.center for p in me.polygons]
for origin, d, R in SPOTS:
    hit, nrm, idx, dist = bvh.ray_cast(Vector(origin), Vector(d))
    if hit is None:
        print("nessun punto per", origin); continue
    inner = [i for i, c in enumerate(centers) if (c - hit).length < R]
    ring = [i for i, c in enumerate(centers) if R <= (c - hit).length < R * 1.8]
    cols = [sample(bp, W, H, sum(face_uvs(i), Vector((0, 0))) / len(face_uvs(i))) for i in ring]
    col = [statistics.median(c[k] for c in cols) for k in range(3)]
    print(f"stemma a {tuple(round(v, 3) for v in hit)}: {len(inner)} facce, colore {tuple(round(v, 3) for v in col)}")
    for i in inner:
        uv = face_uvs(i)
        for k in range(1, len(uv) - 1):
            fill_tri(bp, W, H, (uv[0], uv[k], uv[k + 1]), col)
            fill_tri(npx, NW, NH, (uv[0], uv[k], uv[k + 1]), [0.5, 0.5, 1.0])

bpy.context.scene.render.image_settings.file_format = 'JPEG'
for img, px, name, q in ((base, bp, 'base', 82), (normal, npx, 'normal', 78)):
    img.pixels = px
    bpy.context.scene.render.image_settings.quality = q
    img.filepath_raw = os.path.join(OUT, name + '.jpg'); img.file_format = 'JPEG'
    img.save()  # save() e non save_render(): niente trasformazione colore della scena sui texel
print("DONE", OUT)
