# Ottimizzazione Porcedes hatchback (Meshy -> Blender -> src/models/porcedes.glb, ticket 23):
# - Orienta il muso su +Z glTF (-Y Blender), allinea passo (±1,35 m) e carreggiata (±0,85 m) a TUNE (src/car.ts)
# - Ritaglia nettamente le 4 ruote fisse cotte da Meshy (cilindro ellittico tarato sui passaruota bassi da hatchback)
# - Decima la scocca a ~12k triangoli preservando UV e normali, sigilla i 4 passaruota (WheelWells)
# - Genera la ruota sportiva sterzante separata (PorcedesWheel, r=0,36 m, w=0,26 m, 5 doppie razze + pinza rossa)
# - Ridimensiona e sostituisce le texture packed a 1024 (base/normal) e 512 (roughness/metallic) JPEG (~850 KB totali)
# Dopo: scripts/debadge-porcedes.py + scripts/glb-replace-images.mjs tolgono gli stemmi del marchio reale (obbligatorio).
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

IN_GLB = r"C:\Users\user\Downloads\Meshy_AI_porcedes_a_class_hatchback_20261204_image-to-3d-texture.glb"
OUT_GLB = os.environ.get(
    "PORCEDES_OUT",
    r"\\wsl.localhost\Ubuntu\home\cla_san\repo\workspaceVS\Inzaiamo\src\models\porcedes.glb",
)
TEX_DIR = r"C:\Users\user\AppData\Local\Temp\porcedes_tex"
os.makedirs(TEX_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
print("[1/6] Importing raw Meshy Porcedes GLB...", flush=True)
bpy.ops.import_scene.gltf(filepath=IN_GLB)

body = next(o for o in bpy.data.objects if o.type == 'MESH')
body.name = "PorcedesBody"

# Misure dal GLB grezzo (glTF Y-up -> Blender Z-up):
# - Front axle X = -0.5640, Rear axle X = +0.6005 -> wheelbase = 1.1645, XMID = +0.0182
# - S_XZ = 2.70 / 1.1645 = 2.3186 -> lunghezza 4,41 m, larghezza 1,84 m (senza specchietti)
# - Ground min Z = -0.3239; mappato a -0.72 con S_Y = 2.34 -> luce a terra ~15-18 cm e gap parafango pulito sopra r=0.36
RAW_XMID = 0.0182
RAW_GROUND = -0.3239
S_XZ = 2.3186
S_Y = 2.34

print("[2/6] Transforming & cutting out 4 baked wheels cleanly...", flush=True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

bm = bmesh.new()
bm.from_mesh(body.data)

for v in bm.verts:
    ox, oy, oz = v.co.x, v.co.y, v.co.z
    v.co.x = -oy * S_XZ
    v.co.y = (ox - RAW_XMID) * S_XZ
    v.co.z = (oz - RAW_GROUND) * S_Y - 0.72

# Taglio ellittico delle 4 ruote cotte da Meshy:
# Passo ±1.35 m, centro ruota z = -0.39 m. La ruota grezza scalata ha raggio ~0.345 m;
# tagliando (dy/0.395)^2 + (dz/0.375)^2 < 1 con |x| > 0.44 si rimuovono gomma e cerchio cotti senza intaccare i parafanghi.
WHEEL_Y = (-1.35, 1.35)
WHEEL_Z = -0.39
CUT_RY = 0.395
CUT_RZ = 0.375
CUT_X_MIN = 0.44

to_del = []
for f in bm.faces:
    c = f.calc_center_median()
    if abs(c.x) > CUT_X_MIN and c.z < WHEEL_Z + CUT_RZ:
        for wy in WHEEL_Y:
            dy = (c.y - wy) / CUT_RY
            dz = (c.z - WHEEL_Z) / CUT_RZ
            if dy * dy + dz * dz < 1.0:
                to_del.append(f)
                break
print(f"  Removing {len(to_del)} wheel faces out of {len(bm.faces)}...", flush=True)
bmesh.ops.delete(bm, geom=to_del, context='FACES')

# Rimuove eventuali frammenti isolati rimasti SOLO dentro la zona dei 4 passaruota.
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()
visited = set()
small_faces = []
for f in bm.faces:
    if f in visited:
        continue
    comp = []
    stack = [f]
    visited.add(f)
    while stack:
        cur = stack.pop()
        comp.append(cur)
        for e in cur.edges:
            for lf in e.link_faces:
                if lf not in visited:
                    visited.add(lf)
                    stack.append(lf)
    if len(comp) < 2500:
        avg = sum((cf.calc_center_median() for cf in comp), Vector()) / len(comp)
        near_wheel = abs(avg.x) > 0.40 and avg.z < -0.02 and any((avg.y - wy) ** 2 + (avg.z - WHEEL_Z) ** 2 < 0.46 ** 2 for wy in WHEEL_Y)
        if near_wheel:
            small_faces.extend(comp)
if small_faces:
    print(f"  Removing {len(small_faces)} wheel-zone fragment faces...", flush=True)
    bmesh.ops.delete(bm, geom=small_faces, context='FACES')

bm.to_mesh(body.data)
bm.free()
body.data.update()

print(f"[3/6] Decimating PorcedesBody from {len(body.data.polygons)} tris -> ~12000 tris...", flush=True)
target_tris = 12000
ratio = min(1.0, target_tris / max(1, len(body.data.polygons)))
mod = body.modifiers.new(name="Decimate", type='DECIMATE')
mod.decimate_type = 'COLLAPSE'
mod.ratio = ratio
mod.use_collapse_triangulate = True
mod.delimit = {'UV'}
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.ops.object.shade_smooth()
print(f"  After decimate: {len(body.data.polygons)} tris, {len(body.data.vertices)} verts", flush=True)

# 4) Sigilla i 4 passaruota (WheelWells) con gusci neri opachi interni (ben incassati nei parafanghi)
print("[4/6] Building sealed WheelWells & sporty PorcedesWheel...", flush=True)
well_mat = bpy.data.materials.new("WheelWell")
bsdf = well_mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (0.02, 0.02, 0.024, 1.0)
bsdf.inputs["Roughness"].default_value = 0.95

bm_w = bmesh.new()
SEG = 14
WRY = 0.375
WRZ = 0.365
for sx in (-1, 1):
    for wy in WHEEL_Y:
        x_in = sx * 0.45
        x_out = sx * 0.84
        ring_in = []
        ring_out = []
        for k in range(SEG + 1):
            ang = math.radians(15 + 150 * k / SEG)
            py = wy + math.cos(ang) * WRY
            pz = WHEEL_Z + math.sin(ang) * WRZ
            ring_in.append(bm_w.verts.new((x_in, py, pz)))
            ring_out.append(bm_w.verts.new((x_out, py, pz)))
        center_in = bm_w.verts.new((x_in, wy, WHEEL_Z + 0.06))
        for k in range(SEG):
            if sx > 0:
                bm_w.faces.new((ring_out[k], ring_out[k + 1], ring_in[k + 1], ring_in[k]))
                bm_w.faces.new((center_in, ring_in[k], ring_in[k + 1]))
            else:
                bm_w.faces.new((ring_in[k], ring_in[k + 1], ring_out[k + 1], ring_out[k]))
                bm_w.faces.new((center_in, ring_in[k + 1], ring_in[k]))

bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
wells_mesh = bpy.data.meshes.new("WheelWells")
bm_w.to_mesh(wells_mesh)
bm_w.free()
wells_obj = bpy.data.objects.new("WheelWells", wells_mesh)
wells_obj.data.materials.append(well_mat)
bpy.context.collection.objects.link(wells_obj)

# 5) Ruota sportiva PorcedesWheel (centrata in 0,0,0, asse lungo X, r=0.36, w=0.26, cerchio rivolto verso +X):
# pneumatico ribassato + cerchio 19" a 5 doppie razze tornite + disco forato e pinza freno rossa.
def make_mat(name, rgba, rough, metal):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m

m_tyre = make_mat("WheelTyre", (0.028, 0.030, 0.034, 1.0), 0.85, 0.0)
m_alloy = make_mat("WheelAlloy", (0.68, 0.70, 0.74, 1.0), 0.22, 0.90)     # lega diamantata chiara sportiva
m_barrel = make_mat("WheelBarrel", (0.05, 0.055, 0.06, 1.0), 0.50, 0.65)
m_rotor = make_mat("WheelRotor", (0.52, 0.53, 0.56, 1.0), 0.30, 0.90)
m_cap = make_mat("WheelCap", (0.08, 0.08, 0.09, 1.0), 0.32, 0.60)
m_caliper = make_mat("BrakeCaliper", (0.65, 0.05, 0.05, 1.0), 0.30, 0.25)  # pinza freno rossa sportiva

bm_wh = bmesh.new()
R_EXT, R_RIM, HW = 0.36, 0.245, 0.13
N_RAD = 28
profile = [
    (-HW + 0.018, R_RIM),
    (-HW + 0.002, R_RIM + 0.022),
    (-HW, R_RIM + 0.055),
    (-HW + 0.004, R_EXT - 0.018),
    (-HW + 0.020, R_EXT),
    (HW - 0.020, R_EXT),
    (HW - 0.004, R_EXT - 0.018),
    (HW, R_RIM + 0.055),
    (HW - 0.002, R_RIM + 0.022),
    (HW - 0.018, R_RIM),
]
rings = []
for px, pr in profile:
    ring = []
    for k in range(N_RAD):
        a = 2 * math.pi * k / N_RAD
        ring.append(bm_wh.verts.new((px, math.cos(a) * pr, math.sin(a) * pr)))
    rings.append(ring)
for i in range(len(rings)):
    r1 = rings[i]
    r2 = rings[(i + 1) % len(rings)]
    for k in range(N_RAD):
        f = bm_wh.faces.new((r1[k], r1[(k + 1) % N_RAD], r2[(k + 1) % N_RAD], r2[k]))
        f.material_index = 0

# Canale interno (barrel)
b_r1 = [bm_wh.verts.new((-HW + 0.024, math.cos(2*math.pi*k/N_RAD)*R_RIM, math.sin(2*math.pi*k/N_RAD)*R_RIM)) for k in range(N_RAD)]
b_r2 = [bm_wh.verts.new((HW - 0.024, math.cos(2*math.pi*k/N_RAD)*R_RIM, math.sin(2*math.pi*k/N_RAD)*R_RIM)) for k in range(N_RAD)]
for k in range(N_RAD):
    f = bm_wh.faces.new((b_r2[k], b_r2[(k+1)%N_RAD], b_r1[(k+1)%N_RAD], b_r1[k]))
    f.material_index = 2

# Disco freno grande sportivo (rotor)
res = bmesh.ops.create_cone(bm_wh, cap_ends=True, cap_tris=False, segments=22, radius1=0.195, radius2=0.195, depth=0.016,
                            matrix=Matrix.Translation((0.028, 0, 0)) @ Matrix.Rotation(math.pi/2, 4, 'Y'))
for f in set(f for v in res['verts'] for f in v.link_faces):
    f.material_index = 3

# Pinza freno rossa sportiva
res = bmesh.ops.create_cube(bm_wh, size=1.0,
                            matrix=Matrix.Translation((0.042, 0.145, 0.055)) @ Matrix.Diagonal((0.042, 0.070, 0.115, 1.0)))
for f in set(f for v in res['verts'] for f in v.link_faces):
    f.material_index = 5

# Bordo esterno cerchio diamantato
rim_prof = [
    (HW - 0.012, R_RIM),
    (HW - 0.012, R_RIM - 0.018),
    (HW - 0.044, R_RIM - 0.022),
    (HW - 0.044, R_RIM),
]
rrings = [[bm_wh.verts.new((px, math.cos(2*math.pi*k/N_RAD)*pr, math.sin(2*math.pi*k/N_RAD)*pr)) for k in range(N_RAD)] for px, pr in rim_prof]
for i in range(len(rrings)):
    r1, r2 = rrings[i], rrings[(i+1)%len(rrings)]
    for k in range(N_RAD):
        f = bm_wh.faces.new((r1[k], r1[(k+1)%N_RAD], r2[(k+1)%N_RAD], r2[k]))
        f.material_index = 1

# 5 doppie razze sportive a V (10 razze sottili in coppie)
for k in range(5):
    a_base = 2 * math.pi * k / 5
    for side in (-1, 1):
        a = a_base + side * 0.13
        res = bmesh.ops.create_cube(bm_wh, size=1.0)
        for v in res['verts']:
            t = v.co.z + 0.5  # 0 al mozzo -> 1 al bordo cerchio
            rad = 0.048 + t * (R_RIM - 0.062)
            w_sp = 0.020 + (1.0 - t) * 0.008
            vx = HW - 0.028 + v.co.x * 0.018 - t * 0.012
            vy = v.co.y * w_sp + side * (0.012 - t * 0.006)
            v.co = Vector((vx, vy * math.cos(a) - rad * math.sin(a), vy * math.sin(a) + rad * math.cos(a)))
        for f in set(f for v in res['verts'] for f in v.link_faces):
            f.material_index = 1

# Coprimozzo centrale sportivo
res = bmesh.ops.create_cone(bm_wh, cap_ends=True, cap_tris=False, segments=18, radius1=0.056, radius2=0.048, depth=0.036,
                            matrix=Matrix.Translation((HW - 0.028, 0, 0)) @ Matrix.Rotation(math.pi/2, 4, 'Y'))
for f in set(f for v in res['verts'] for f in v.link_faces):
    f.material_index = 4

bmesh.ops.recalc_face_normals(bm_wh, faces=bm_wh.faces)
wh_mesh = bpy.data.meshes.new("PorcedesWheel")
bm_wh.to_mesh(wh_mesh)
bm_wh.free()
wh_obj = bpy.data.objects.new("PorcedesWheel", wh_mesh)
for m in (m_tyre, m_alloy, m_barrel, m_rotor, m_cap, m_caliper):
    wh_obj.data.materials.append(m)
bpy.context.collection.objects.link(wh_obj)
bpy.context.view_layer.objects.active = wh_obj
bpy.ops.object.shade_smooth()

# 6) Ridimensiona e sostituisce le texture packed con JPEG mobile 1024/512
print("[5/6] Replacing packed textures with mobile 1024/512 JPEGs...", flush=True)
mat0 = body.data.materials[0] if body.data.materials else None
if mat0 and mat0.node_tree:
    img_nodes = {}
    img_role = {}
    for n in mat0.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            img_nodes.setdefault(n.image, []).append(n)
            role = img_role.get(n.image, 'base')
            for out in n.outputs:
                for lnk in out.links:
                    to_name = lnk.to_socket.name.lower()
                    to_type = lnk.to_node.type
                    if 'normal' in to_name or to_type == 'NORMAL_MAP':
                        role = 'normal'
                    elif 'rough' in to_name or 'metal' in to_name or to_type == 'SEPARATE_COLOR':
                        role = 'mr'
            img_role[n.image] = role

    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG'
    for old_img, nodes in img_nodes.items():
        role = img_role[old_img]
        sz = 512 if role == 'mr' else 1024
        cs = old_img.colorspace_settings.name
        orig = (old_img.size[0], old_img.size[1])
        old_img.scale(sz, sz)
        out_jpg = os.path.join(TEX_DIR, f"porcedes_{role}_{sz}.jpg")
        scene.render.image_settings.quality = 82 if role == 'base' else 78
        old_img.filepath_raw = out_jpg
        old_img.file_format = 'JPEG'
        old_img.save()
        new_img = bpy.data.images.load(out_jpg, check_existing=False)
        new_img.name = f"tex_{role}_{sz}"
        new_img.colorspace_settings.name = cs
        new_img.pack()
        for n in nodes:
            n.image = new_img
        bpy.data.images.remove(old_img)
        print(f"  Replaced {role}: {orig} -> {sz}x{sz} ({os.path.getsize(out_jpg)//1024} KB)", flush=True)

print("[6/6] Exporting porcedes.glb...", flush=True)
bpy.ops.object.select_all(action='DESELECT')
for o in (body, wh_obj, wells_obj):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_image_format='JPEG',
    export_image_quality=82,
    export_yup=True,
)
print("DONE! Output size:", os.path.getsize(OUT_GLB) // 1024, "KB", flush=True)
