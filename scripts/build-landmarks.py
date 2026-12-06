# Genera i landmark architettonici di Trapani ed Erice in Blender 5.2 headless (ticket 18):
# - castello-venere.glb: Castello di Venere (Erice, mura bastionate normanne, torrioni, mastio gotico)
# - torri-balio.glb: Torri del Balio (Erice, 3 torri merlate con ponte ad arco)
# - duomo-erice.glb: Real Duomo di Erice + Torre Campanaria di Re Federico (pronao ogivale, rosone, torre merlata)
# - porta-trapani.glb: Porta Trapani (Erice, arco ogivale percorribile + bastioni merlati)
# - cattedrale-trapani.glb: Cattedrale di San Lorenzo (Corso V. Emanuele, facciata barocca a 3 archi + cupola maiolicata)
# - gesuiti-trapani.glb: Chiesa del Collegio dei Gesuiti (Corso V. Emanuele, facciata barocca a due ordini + volute + cupola)
# - funivia-stazione.glb: Stazione funivia Trapani-Erice (tetto curvo metallico + portale cabine)
# Milestone 5 (città realistica), misure dalle impronte OSM, facciata verso -Y (= +Z nel gioco):
# - purgatorio-trapani.glb: Chiesa delle Anime Sante del Purgatorio (facciata barocca a due ordini + cupola maiolicata)
# - agostino-trapani.glb: Chiesa di Sant'Agostino (gotica: rosone, portale ogivale, contrafforti)
# - badia-nuova-trapani.glb: Badia Nuova / Santa Maria del Soccorso (facciata barocca stretta + campanile)
# - senatorio-trapani.glb: Palazzo Senatorio (Cavarretta) con statue e orologi + Torre dell'Orologio
# Ogni GLB ha il suo sorgente .blend in assets/master/models/ (piano APK HD, docs/apk-hd-plan.md).
#
# Convenzione coordinate di gioco (come ligny.glb): Blender Z-up -> glTF Y-up automatico all'export.
# Un solo attributo colore attivo (COLOR_0) e un solo materiale per GLB, <= 3k triangoli ciascuno.
# Uso da WSL: "/mnt/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python scripts/build-landmarks.py </dev/null

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "src", "models"))
MASTER_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "assets", "master", "models"))


def srgb_to_linear(hex_str: str):
    h = hex_str.lstrip("#")
    r, g, b = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    def c(v): return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(r), c(g), c(b), 1.0)


class Builder:
    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new("Col")

    def _paint(self, faces, hex_col: str, jitter: float = 0.0):
        base = srgb_to_linear(hex_col)
        for fi, f in enumerate(faces):
            k = 1.0 + (((fi * 2654435761) & 255) / 255.0 - 0.5) * 2.0 * jitter
            c = (max(0.0, min(1.0, base[0] * k)), max(0.0, min(1.0, base[1] * k)), max(0.0, min(1.0, base[2] * k)), 1.0)
            for l in f.loops:
                l[self.col_layer] = c

    def box(self, cx, cy, cz, sx, sy, sz, hex_col: str, rz: float = 0.0, jitter: float = 0.04):
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Diagonal((sx, sy, sz, 1.0))
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(v in verts for v in f.verts)]
        self._paint(faces, hex_col, jitter)

    def boxy(self, cx, cy, cz, sx, sy, sz, hex_col: str, ry: float = 0.0, jitter: float = 0.04):
        # come box, ma ruotato attorno a Y: nel piano della facciata (raggi del rosone, volute)
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Diagonal((sx, sy, sz, 1.0))
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mat)
        verts = set(ret["verts"])
        self._paint([f for f in self.bm.faces if all(v in verts for v in f.verts)], hex_col, jitter)

    def disc(self, cx, cy, cz, r, depth, segs: int, hex_col: str):
        # disco nel piano della facciata (asse lungo Y): rosoni, orologi
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        ret = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=depth, matrix=mat)
        verts = set(ret["verts"])
        self._paint([f for f in self.bm.faces if all(v in verts for v in f.verts)], hex_col, 0.0)

    def ogive(self, cx, cy, z0, w, h, depth, hex_col: str):
        # apertura ogivale: rettangolo + punta triangolare, estrusa lungo Y
        self.box(cx, cy, z0 + h * 0.36, w, depth, h * 0.72, hex_col, jitter=0.0)
        hw, hd = w * 0.5, depth * 0.5
        zb, zt = z0 + h * 0.72, z0 + h
        pts = [(-hw, -hd, zb), (hw, -hd, zb), (0, -hd, zt), (-hw, hd, zb), (hw, hd, zb), (0, hd, zt)]
        vs = [self.bm.verts.new((cx + x, cy + y, z)) for x, y, z in pts]
        faces = [self.bm.faces.new((vs[0], vs[2], vs[1])), self.bm.faces.new((vs[3], vs[4], vs[5])),
                 self.bm.faces.new((vs[0], vs[3], vs[5], vs[2])), self.bm.faces.new((vs[1], vs[2], vs[5], vs[4]))]
        self._paint(faces, hex_col, 0.0)

    def cyl(self, cx, cy, cz, r1, r2, h, segs: int, hex_col: str, rz: float = 0.0, jitter: float = 0.03):
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rz, 4, "Z")
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=mat
        )
        verts = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(v in verts for v in f.verts)]
        self._paint(faces, hex_col, jitter)

    def dome(self, cx, cy, cz, r, h, segs: int, rings: int, hex_col: str, stripe_col: str | None = None):
        # Cupola a spicchi con eventuale alternanza maiolicata
        verts_grid = []
        for ir in range(rings + 1):
            phi = (ir / rings) * (math.pi * 0.5)
            rr = r * math.cos(phi)
            zz = cz + h * math.sin(phi)
            row = []
            for iseg in range(segs):
                a = (iseg / segs) * math.pi * 2.0
                row.append(self.bm.verts.new((cx + rr * math.cos(a), cy + rr * math.sin(a), zz)))
            verts_grid.append(row)
        c_main = srgb_to_linear(hex_col)
        c_alt = srgb_to_linear(stripe_col) if stripe_col else c_main
        for ir in range(rings):
            for iseg in range(segs):
                nseg = (iseg + 1) % segs
                v0, v1, v2, v3 = verts_grid[ir][iseg], verts_grid[ir][nseg], verts_grid[ir + 1][nseg], verts_grid[ir + 1][iseg]
                try:
                    f = self.bm.faces.new((v0, v1, v2, v3))
                    col = c_alt if (stripe_col and (iseg + ir) % 2 == 1) else c_main
                    for l in f.loops:
                        l[self.col_layer] = col
                except ValueError:
                    pass

    def gable_roof(self, cx, cy, cz, sx, sy, ridge_h, hex_col: str, along_x: bool = True, rz: float = 0.0):
        # Tetto a due falde (colmo lungo X o lungo Y)
        hx, hy = sx * 0.5, sy * 0.5
        rot = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rz, 4, "Z")
        if along_x:
            pts = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0), (-hx, 0, ridge_h), (hx, 0, ridge_h)]
            f_idx = [(0, 1, 5, 4), (2, 3, 4, 5), (3, 0, 4), (1, 2, 5)]
        else:
            pts = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0), (0, -hy, ridge_h), (0, hy, ridge_h)]
            f_idx = [(0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (2, 3, 5)]
        vs = [self.bm.verts.new(rot @ Vector(p)) for p in pts]
        faces = [self.bm.faces.new(tuple(vs[i] for i in fi)) for fi in f_idx]
        self._paint(faces, hex_col, 0.05)

    def merlons(self, x0, y0, x1, y1, z_base, step=1.8, w=0.85, thick=0.65, h=1.05, hex_col="#a69a84"):
        dx, dy = x1 - x0, y1 - y0
        L = math.hypot(dx, dy)
        if L < step:
            return
        ang = math.atan2(dy, dx)
        n = max(2, int(L / step))
        for i in range(n):
            f = (i + 0.5) / n
            self.box(x0 + dx * f, y0 + dy * f, z_base + h * 0.5, w, thick, h, hex_col, rz=ang)

    def merlon_rect(self, cx, cy, z_base, sx, sy, hex_col="#a69a84", step=1.7, h=1.05):
        hx, hy = sx * 0.5 - 0.35, sy * 0.5 - 0.35
        self.merlons(cx - hx, cy - hy, cx + hx, cy - hy, z_base, step=step, h=h, hex_col=hex_col)
        self.merlons(cx + hx, cy - hy, cx + hx, cy + hy, z_base, step=step, h=h, hex_col=hex_col)
        self.merlons(cx + hx, cy + hy, cx - hx, cy + hy, z_base, step=step, h=h, hex_col=hex_col)
        self.merlons(cx - hx, cy + hy, cx - hx, cy - hy, z_base, step=step, h=h, hex_col=hex_col)

    def export(self, filename: str):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        os.makedirs(MASTER_DIR, exist_ok=True)
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()

        # Un solo attributo colore attivo (evita COLOR_0 vuoto su glTF!)
        while len(mesh.color_attributes) > 1:
            mesh.color_attributes.remove(mesh.color_attributes[0])
        if mesh.color_attributes:
            mesh.color_attributes.active_color_index = 0
            mesh.color_attributes.render_color_index = 0

        mat = bpy.data.materials.new(self.name + "_Mat")
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = mesh.color_attributes[0].name if mesh.color_attributes else "Col"
        nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.88
        mesh.materials.append(mat)

        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)

        # sorgente master (.blend) accanto agli altri master HD; il GLB web va in src/models
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MASTER_DIR, filename.replace(".glb", ".blend")), copy=True)
        path = os.path.join(OUT_DIR, filename)
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_materials="EXPORT",
            export_normals=True,
            export_yup=True,
            export_apply=True,
        )
        tris = len(mesh.polygons)
        kb = os.path.getsize(path) / 1024.0
        print(f"EXPORTED {filename}: {tris} tris, {kb:.1f} KB")


def build_castello_venere():
    # Castello di Venere (Erice): cinta bastionata normanna sulla rupe + torrioni + mastio centrale + cappella
    b = Builder("CastelloVenere")
    ST = "#9c907b"
    ST_DARK = "#7d7362"
    ST_LIGHT = "#b3a68f"
    ROOF = "#9b563a"
    WIN = "#232629"

    # Basamento roccioso/scarpa che ancora il castello alla rupe di Erice
    b.box(0, 0, -2.5, 58, 38, 7.0, ST_DARK)
    # Cortile interno sopraelevato
    b.box(0, 0, 1.5, 52, 33, 3.0, "#a79d88")
    # Cinta muraria perimetrale merlata (4 cortine)
    b.box(0, -16.5, 6.2, 54, 2.4, 9.6, ST)
    b.box(0, 16.5, 6.2, 54, 2.4, 9.6, ST)
    b.box(-26.5, 0, 6.2, 2.4, 34, 9.6, ST)
    b.box(26.5, 0, 6.2, 2.4, 34, 9.6, ST)
    b.merlon_rect(0, 0, 11.0, 54, 33, hex_col=ST_LIGHT, step=2.2, h=1.2)

    # 4 torrioni angolari merlati (più alti della cortina)
    for tx, ty, th in [(-26, -16, 16.5), (26, -16, 17.5), (26, 16, 15.5), (-26, 16, 16.0)]:
        b.box(tx, ty, th * 0.5, 9.2, 9.2, th, ST_LIGHT)
        b.box(tx, ty, 1.5, 10.2, 10.2, 3.6, ST_DARK)
        b.merlon_rect(tx, ty, th, 9.0, 9.0, hex_col=ST_LIGHT, step=2.0, h=1.25)

    # Mastio normanno centrale (icona del Castello di Venere)
    b.box(-4, 2, 11.0, 18.0, 14.0, 22.0, ST_LIGHT)
    b.box(-4, 2, 22.2, 18.8, 14.8, 0.9, ST_DARK)  # cornice marcapiano
    b.merlon_rect(-4, 2, 22.6, 18.4, 14.4, hex_col=ST_LIGHT, step=1.9, h=1.4)
    # Bifore gotiche scure sui fianchi del mastio
    for dy in (-7.1, 7.1):
        for dx in (-8, -4, 0):
            b.box(dx, 2 + dy, 15.5, 1.4, 0.3, 2.6, WIN)
    for dx in (-13.1, 5.1):
        for dy in (-1, 5):
            b.box(dx, dy, 15.5, 0.3, 1.4, 2.6, WIN)

    # Corpo palaziale interno con tetto in coppi
    b.box(13, -3, 7.0, 16.0, 11.5, 12.0, ST)
    b.gable_roof(13, -3, 13.0, 16.6, 12.1, 2.6, ROOF, along_x=True)

    # Portale normanno d'ingresso ad ovest
    b.box(-27.6, -2, 4.5, 1.4, 6.0, 8.2, ST_LIGHT)
    b.box(-28.1, -2, 3.0, 0.7, 3.4, 5.2, WIN)

    b.export("castello-venere.glb")


def build_torri_balio():
    # Torri del Balio (Erice): 3 torri merlate (una centrale alta e due laterali) collegate da ponte/cortina ad arco
    b = Builder("TorriBalio")
    ST = "#a3967f"
    ST_DARK = "#807563"
    ST_LIGHT = "#bab09b"
    WIN = "#222528"

    # Basamento
    b.box(0, 0, -1.5, 28, 13, 4.0, ST_DARK)
    # Cortina di collegamento merlata
    b.box(0, 0, 5.0, 24, 5.5, 9.5, ST)
    b.merlons(-10, -2.5, 10, -2.5, 9.75, step=1.6, h=1.0, hex_col=ST_LIGHT)
    b.merlons(-10, 2.5, 10, 2.5, 9.75, step=1.6, h=1.0, hex_col=ST_LIGHT)
    # Arco passante centrale
    b.box(0, 0, 2.6, 4.2, 6.0, 4.8, WIN)

    # Torre centrale dominante + 2 torri laterali merlate
    specs = [(0, 0, 8.2, 8.2, 19.5), (-11.5, 0.5, 6.8, 6.8, 15.0), (11.5, -0.5, 6.8, 6.8, 14.2)]
    for tx, ty, sx, sy, h in specs:
        b.box(tx, ty, h * 0.5, sx, sy, h, ST_LIGHT)
        b.box(tx, ty, h - 1.2, sx + 0.6, sy + 0.6, 0.7, ST_DARK)
        b.merlon_rect(tx, ty, h, sx + 0.3, sy + 0.3, hex_col=ST_LIGHT, step=1.5, h=1.15)
        for side in (-1, 1):
            b.box(tx, ty + side * (sy * 0.5 + 0.08), h * 0.68, 1.2, 0.2, 2.3, WIN)

    b.export("torri-balio.glb")


def build_duomo_erice():
    # Real Duomo di Erice + celebre Torre Campanaria di Re Federico (28 m, visibilissima da Porta Trapani!)
    b = Builder("DuomoErice")
    ST = "#a89b82"
    ST_DARK = "#827764"
    ST_LIGHT = "#c2b69c"
    ROOF = "#9b5538"
    WIN = "#1e2226"

    # Basamento per poggiare pulito sul pendio
    b.box(2, 0, -2.0, 36, 26, 4.0, ST_DARK)

    # 1) Torre Campanaria di Re Federico (lato ovest verso Porta Trapani, alta 28 m)
    tx, ty = -11.5, -5.5
    b.box(tx, ty, 14.0, 8.4, 8.4, 28.0, ST_LIGHT)
    b.box(tx, ty, 10.0, 8.8, 8.8, 0.6, ST_DARK)  # marcapiano 1
    b.box(tx, ty, 19.5, 8.8, 8.8, 0.6, ST_DARK)  # marcapiano 2
    b.box(tx, ty, 27.6, 9.0, 9.0, 0.8, ST_DARK)  # cornicione
    b.merlon_rect(tx, ty, 28.0, 8.6, 8.6, hex_col=ST_LIGHT, step=1.5, h=1.35)
    # Bifore gotiche su tutti e 4 i lati nella cella campanaria
    for s in (-1, 1):
        b.box(tx + s * 4.25, ty, 23.2, 0.25, 2.4, 3.8, WIN)
        b.box(tx + s * 4.30, ty, 23.2, 0.28, 0.25, 3.8, ST_LIGHT)  # colonnina centrale bifora
        b.box(tx, ty + s * 4.25, 23.2, 2.4, 0.25, 3.8, WIN)
        b.box(tx, ty + s * 4.30, 23.2, 0.25, 0.28, 3.8, ST_LIGHT)
        b.box(tx + s * 4.25, ty, 14.5, 0.25, 1.5, 2.5, WIN)
        b.box(tx, ty + s * 4.25, 14.5, 1.5, 0.25, 2.5, WIN)

    # 2) Corpo del Real Duomo (navata centrale + 2 navate laterali + tetti in coppi)
    cx, cy = 6.5, 1.5
    b.box(cx, cy, 7.5, 22.0, 15.0, 15.0, ST)
    b.gable_roof(cx, cy, 15.0, 22.8, 15.8, 3.8, ROOF, along_x=True)
    # Facciata gotica con timpano triangolare e rosone (rivolta verso -X / Porta Trapani)
    fx = cx - 11.2
    b.box(fx, cy, 8.2, 1.0, 15.6, 16.4, ST_LIGHT)
    b.gable_roof(fx, cy, 16.4, 1.3, 15.8, 4.0, ST_LIGHT, along_x=True)
    # Rosone circolare traforato
    b.cyl(fx - 0.5, cy, 12.2, 2.0, 2.0, 0.4, 12, ST_DARK)
    # Pronao porticato a 3 archi (icona del Duomo di Erice!)
    px = fx - 2.2
    b.box(px, cy, 6.2, 3.8, 12.4, 1.6, ST_LIGHT)
    b.gable_roof(px, cy, 7.0, 4.0, 12.6, 1.5, ROOF, along_x=False)
    for py in (-5.6, -2.0, 2.0, 5.6):
        b.box(px - 1.5, cy + py, 2.8, 0.9, 0.9, 5.6, ST_LIGHT)
    b.box(fx - 0.4, cy, 2.4, 0.5, 3.2, 4.6, "#3f291c")  # portale ligneo

    b.export("duomo-erice.glb")


def build_porta_trapani():
    # Porta Trapani (Erice): arco ogivale percorribile (luce libera 10 m x 6.5 m) tra due bastioni merlati normanni.
    # Locale: la strada passa lungo l'asse Y (in glTF lungo Z); i due bastioni stanno su -X e +X.
    b = Builder("PortaTrapani")
    ST = "#9e917a"
    ST_DARK = "#7d725f"
    ST_LIGHT = "#bab099"
    ARCH = "#c8bea6"

    # Due solidi bastioni laterali (luce libera centrale da x = -5.2 a +5.2 = 10.4 m!)
    for s in (-1, 1):
        b.box(s * 9.5, 0, 5.5, 8.6, 7.2, 13.0, ST)
        b.box(s * 9.5, 0, -1.0, 9.4, 8.0, 3.0, ST_DARK)  # scarpa che affonda pulita sul pendio
        b.merlon_rect(s * 9.5, 0, 12.0, 8.4, 7.0, hex_col=ST_LIGHT, step=1.7, h=1.15)
        # Brevi tratti di mura ciclopiche che si allargano ai fianchi
        b.box(s * 16.5, 0.5, 4.0, 6.0, 4.2, 10.0, ST_DARK)
        b.merlons(s * 13.8, -1.2, s * 19.2, -1.2, 9.0, step=1.8, h=1.0, hex_col=ST)

    # Sovrastruttura sopra il fornice (da z = 6.6 a 11.4: passaggio libero alto 6.6 m!)
    b.box(0, 0, 9.0, 11.4, 6.4, 4.8, ST_LIGHT)
    b.merlons(-5.0, -2.9, 5.0, -2.9, 11.4, step=1.6, h=1.1, hex_col=ST_LIGHT)
    b.merlons(-5.0, 2.9, 5.0, 2.9, 11.4, step=1.6, h=1.1, hex_col=ST_LIGHT)

    # Spalle smussate / archivolto ogivale stilizzato su fronte e retro
    for y_face in (-3.25, 3.25):
        b.box(0, y_face, 7.1, 10.6, 0.45, 0.85, ARCH)
        for s in (-1, 1):
            b.box(s * 4.5, y_face, 5.9, 1.8, 0.45, 2.0, ARCH, rz=s * 0.45)

    b.export("porta-trapani.glb")


def build_cattedrale_trapani():
    # Cattedrale di San Lorenzo (Trapani, Corso Vittorio Emanuele):
    # Facciata barocca in tufo dorato a 3 archi + timpano, corpo basilicale, campanile e cupola maiolicata!
    b = Builder("CattedraleTrapani")
    TUFO = "#d8ba84"
    TUFO_LIGHT = "#e8d2a8"
    TUFO_DARK = "#b49360"
    ROOF = "#a45a3a"
    DOME_G = "#d8b44c"   # maiolica giallo oro siciliana
    DOME_V = "#4f7c58"   # maiolica verde
    DARK = "#26211c"

    # Corpo basilicale sull'impronta OSM (~62 x 21 m): navata lungo X, facciata a -X sul Corso Vittorio Emanuele
    b.box(2, 0, 8.5, 52, 13, 17.0, TUFO)
    b.gable_roof(2, 0, 17.0, 52.5, 13.6, 3.0, ROOF, along_x=True)
    # Navate laterali più basse
    for sy in (-8.5, 8.5):
        b.box(2, sy, 5.5, 46, 4.0, 11.0, TUFO_DARK)
    # Transetto
    b.box(12, 0, 9.5, 13, 21, 19.0, TUFO)
    b.gable_roof(12, 0, 19.0, 13.5, 21.4, 2.8, ROOF, along_x=False)

    # Tamburo ottagonale + Cupola maiolicata (icona dello skyline del centro storico di Trapani)
    b.cyl(12, 0, 21.5, 5.8, 5.8, 5.0, 8, TUFO_LIGHT)
    b.dome(12, 0, 24.0, 5.5, 5.6, 12, 6, DOME_G, DOME_V)
    b.cyl(12, 0, 30.6, 1.1, 0.9, 2.4, 8, TUFO_LIGHT)  # lanterna
    b.cyl(12, 0, 32.6, 0.2, 0.05, 1.8, 6, DOME_G)

    # Facciata barocca sul Corso (-X)
    fx = -24.0
    b.box(fx, 0, 10.5, 2.4, 21.0, 21.0, TUFO_LIGHT)
    # Pronao a 3 archi (barocco trapanese) con 3 portali scuri in profondità
    b.box(fx - 2.6, 0, 8.6, 3.8, 19.0, 2.2, TUFO_LIGHT)
    for py in (-8.6, -3.0, 3.0, 8.6):
        b.box(fx - 4.0, py, 3.8, 1.3, 1.3, 7.6, TUFO_LIGHT)
    for py, pw, ph in [(-5.8, 3.2, 6.0), (0.0, 4.0, 6.8), (5.8, 3.2, 6.0)]:
        b.box(fx - 1.35, py, ph * 0.5, 0.5, pw, ph, DARK)
    # Ordine superiore con lesene, finestra centrale e timpano barocco
    b.box(fx - 1.2, 0, 15.0, 0.8, 3.2, 4.8, DARK)
    for py in (-7.0, -3.8, 3.8, 7.0):
        b.box(fx - 1.3, py, 14.5, 0.7, 0.8, 8.8, TUFO_LIGHT)
    b.gable_roof(fx - 0.3, 0, 21.0, 2.6, 16.0, 3.6, TUFO_LIGHT, along_x=True)

    # Campanile all'angolo della facciata
    b.box(fx + 2.5, -8.0, 14.5, 5.4, 5.4, 29.0, TUFO_LIGHT)
    b.box(fx + 2.5, -8.0, 22.0, 5.8, 5.8, 0.6, TUFO_DARK)
    b.dome(fx + 2.5, -8.0, 29.0, 2.5, 3.4, 8, 4, DOME_G, DOME_V)

    b.export("cattedrale-trapani.glb")


def build_gesuiti_trapani():
    # Chiesa del Collegio dei Gesuiti (Corso Vittorio Emanuele, Trapani):
    # Capolavoro barocco siciliano in tufo dorato a due ordini con grandi volute laterali, portale e cupola.
    b = Builder("CollegioGesuiti")
    TUFO = "#d6b67d"
    TUFO_LIGHT = "#e8d1a4"
    TUFO_DARK = "#b28f5b"
    ROOF = "#9e5739"
    DARK = "#241e19"

    # Corpo chiesa
    b.box(0, 1.5, 8.0, 22.0, 25.0, 16.0, TUFO)
    b.gable_roof(0, 1.5, 16.0, 22.5, 25.4, 3.5, ROOF, along_x=False)

    # Cupola barocca sul presbiterio
    b.cyl(0, 6.5, 19.5, 5.2, 5.2, 4.2, 8, TUFO_LIGHT)
    b.dome(0, 6.5, 21.6, 5.0, 4.8, 10, 5, "#b76944", "#d6a45c")
    b.cyl(0, 6.5, 27.2, 0.9, 0.8, 1.8, 8, TUFO_LIGHT)

    # Facciata barocca monumentale sul Corso (-Y)
    fy = -11.4
    b.box(0, fy, 6.5, 23.0, 1.8, 13.0, TUFO_LIGHT)      # primo ordine largo
    b.box(0, fy - 0.2, 13.2, 23.8, 2.2, 1.0, TUFO_DARK) # grande cornice marcapiano
    b.box(0, fy, 17.5, 14.5, 1.6, 8.2, TUFO_LIGHT)      # secondo ordine centrale
    b.gable_roof(0, fy, 21.6, 15.2, 2.0, 3.4, TUFO_LIGHT, along_x=False)
    # Volute barocche laterali di raccordo
    for sx in (-1, 1):
        b.box(sx * 9.0, fy, 15.4, 4.2, 1.4, 3.6, TUFO_LIGHT, rz=sx * -0.45)
        b.box(sx * 10.6, fy, 14.2, 1.2, 1.2, 1.8, TUFO_LIGHT)
    # Lesene binate + portale centrale + nicchie
    for lx in (-9.6, -5.8, -3.2, 3.2, 5.8, 9.6):
        b.box(lx, fy - 1.0, 6.5, 0.75, 0.5, 12.4, TUFO_LIGHT)
    for lx in (-6.2, -3.2, 3.2, 6.2):
        b.box(lx, fy - 0.9, 17.4, 0.7, 0.45, 7.6, TUFO_LIGHT)
    b.box(0, fy - 1.0, 3.2, 3.4, 0.5, 6.0, DARK)        # portale centrale
    b.box(0, fy - 1.1, 6.6, 4.2, 0.8, 0.9, TUFO_DARK)   # timpano portale
    b.box(0, fy - 0.95, 17.2, 2.6, 0.45, 3.8, DARK)     # finestrone centrale

    b.export("gesuiti-trapani.glb")


def build_funivia_stazione():
    # Stazione Funivia Trapani-Erice (architettura moderna con tetto curvo metallico, pilastri e ingresso cabine).
    # Locale: le funi partono lungo l'asse +Y (in glTF -Z/+Z).
    b = Builder("FuniviaStazione")
    CONC = "#c8c2b4"
    CONC_DARK = "#8c877c"
    ROOF = "#4c5c6b"
    GLASS = "#2a4759"
    RED = "#c9332b"

    # Basamento che affonda nel pendio
    b.box(0, 0, -1.5, 16.0, 22.0, 4.0, CONC_DARK)
    # Corpo sala imbarchi + vetrate laterali
    b.box(0, 0, 3.2, 14.0, 19.0, 6.4, CONC)
    for sx in (-7.05, 7.05):
        b.box(sx, 0, 3.4, 0.25, 14.0, 3.4, GLASS)
    # Tettoia metallica spiovente/curva con striscia rossa della funivia
    b.box(0, 0, 6.8, 16.4, 23.0, 0.8, ROOF)
    b.gable_roof(0, 0, 7.2, 16.4, 23.0, 2.2, ROOF, along_x=False)
    b.box(0, 0, 6.45, 16.6, 23.2, 0.35, RED)
    # Portale di uscita funi e cabine
    b.box(0, 10.6, 4.2, 6.4, 1.2, 4.8, "#1e2226")

    b.export("funivia-stazione.glb")


def build_purgatorio_trapani():
    # Chiesa delle Anime Sante del Purgatorio (Trapani, custodisce i Misteri): impronta OSM 28 x 17,3 m, facciata
    # barocca in tufo a due ordini su Via San Francesco d'Assisi e grande cupola maiolicata sul presbiterio.
    b = Builder("PurgatorioTrapani")
    TUFO, TL, TD, ROOF, DARK = "#d4b47c", "#e6cfa2", "#b08d5a", "#a2583a", "#231d18"
    b.box(0, 1.0, 7.5, 16.5, 25.5, 15.0, TUFO)
    b.gable_roof(0, 1.0, 15.0, 17.0, 26.0, 3.0, ROOF, along_x=False)
    # cupola su tamburo con finestre, lanterna
    b.cyl(0, 7.5, 18.0, 5.0, 5.0, 4.0, 12, TL)
    for k in range(6):
        a = k * math.pi / 3
        b.box(math.cos(a) * 5.0, 7.5 + math.sin(a) * 5.0, 18.2, 0.9, 0.9, 2.2, DARK, rz=a)
    b.dome(0, 7.5, 20.0, 4.8, 5.0, 14, 6, "#4f7c58", "#d8b44c")
    b.cyl(0, 7.5, 25.8, 0.9, 0.7, 2.0, 8, TL)
    b.cyl(0, 7.5, 27.4, 0.15, 0.04, 1.4, 6, "#d8b44c")
    # facciata: primo ordine largo, cornicione, secondo ordine stretto con timpano, volute di raccordo
    fy = -12.6
    b.box(0, fy, 5.0, 17.3, 1.6, 10.0, TL)
    b.box(0, fy - 0.25, 10.3, 18.0, 2.1, 0.8, TD)
    b.box(0, fy, 14.2, 10.5, 1.4, 7.2, TL)
    b.gable_roof(0, fy, 17.8, 11.2, 1.8, 2.4, TL, along_x=False)
    for sx in (-1, 1):
        b.boxy(sx * 6.6, fy, 12.2, 3.4, 1.2, 1.1, TL, ry=sx * 0.55)
        b.box(sx * 8.2, fy - 0.2, 11.4, 0.9, 0.9, 1.4, TL)  # pinnacoli
    for lx in (-7.8, -5.2, -2.6, 2.6, 5.2, 7.8):
        b.box(lx, fy - 0.95, 4.9, 0.7, 0.5, 9.6, TL)
    for lx in (-4.6, -2.4, 2.4, 4.6):
        b.box(lx, fy - 0.85, 14.0, 0.6, 0.45, 6.6, TL)
    b.box(0, fy - 0.9, 2.9, 2.8, 0.4, 5.8, DARK)          # portale
    b.box(0, fy - 1.05, 6.3, 3.8, 0.7, 0.8, TD)           # timpano del portale
    b.box(0, fy - 0.85, 14.0, 2.2, 0.4, 3.4, DARK)        # finestrone
    for sx in (-1, 1):
        b.box(sx * 4.0, fy - 0.9, 3.4, 1.3, 0.35, 2.6, DARK)  # nicchie laterali
    # finestre alte sui fianchi
    for y in (-6.0, 0.0, 6.0):
        for sx in (-1, 1):
            b.box(sx * 8.3, y, 11.5, 0.3, 1.4, 2.6, DARK)
    b.export("purgatorio-trapani.glb")


def build_agostino_trapani():
    # Chiesa di Sant'Agostino (Trapani, XIV sec., Piazzetta Saturno): impronta OSM 35,6 x 13,4 m, facciata gotica
    # liscia con grande rosone traforato, portale ogivale strombato e contrafforti sui fianchi.
    b = Builder("AgostinoTrapani")
    PIETRA, PL, PD, ROOF, DARK = "#cdb68e", "#dfcca6", "#a98f66", "#9a5a3e", "#221c17"
    b.box(0, 0.5, 7.0, 13.0, 34.5, 14.0, PIETRA)
    b.gable_roof(0, 0.5, 14.0, 13.5, 35.0, 3.6, ROOF, along_x=False)
    fy = -17.4
    b.box(0, fy, 7.5, 13.4, 1.4, 15.0, PL)
    b.gable_roof(0, fy, 15.0, 13.6, 1.6, 3.8, PL, along_x=False)
    # rosone: cornice, disco scuro, 12 raggi e mozzo
    b.disc(0, fy - 0.75, 10.6, 2.9, 0.35, 24, PL)
    b.disc(0, fy - 0.85, 10.6, 2.45, 0.3, 24, DARK)
    for k in range(6):
        b.boxy(0, fy - 1.0, 10.6, 0.16, 0.25, 4.8, PL, ry=k * math.pi / 6)
    b.disc(0, fy - 1.05, 10.6, 0.55, 0.3, 12, PL)
    # portale ogivale strombato (tre ghiere che rientrano)
    for k, (w, h) in enumerate([(5.2, 7.4), (4.4, 6.6), (3.4, 5.6)]):
        b.ogive(0, fy - 1.1 + k * 0.22, 0, w, h, 0.5, PD if k == 1 else PL)
    b.ogive(0, fy - 0.5, 0, 2.6, 4.8, 0.5, DARK)
    # campaniletto a vela sul colmo della facciata
    b.box(0, fy, 20.0, 2.6, 0.9, 2.4, PL)
    b.box(0, fy - 0.5, 19.8, 1.0, 0.3, 1.3, DARK)
    # contrafforti e monofore ogivali sui fianchi
    for y in (-12.0, -5.5, 1.0, 7.5, 14.0):
        for sx in (-1, 1):
            b.box(sx * 6.9, y, 5.0, 1.0, 1.3, 10.0, PD)
    for y in (-8.8, -2.3, 4.2, 10.8):
        for sx in (-1, 1):
            b.ogive(sx * 6.55, y, 7.0, 1.1, 3.6, 0.3, DARK)
    b.export("agostino-trapani.glb")


def build_badia_nuova_trapani():
    # Badia Nuova / Santa Maria del Soccorso (Trapani): impronta OSM 30 x 9,8 m, facciata barocca stretta a due
    # ordini con portale a colonne, finestrone e fastigio, campanile sul retro.
    b = Builder("BadiaNuovaTrapani")
    TUFO, TL, TD, ROOF, DARK = "#d9bb86", "#ead6ae", "#b4925f", "#a45c3c", "#241e18"
    b.box(0, 0.6, 8.0, 9.6, 28.8, 16.0, TUFO)
    b.gable_roof(0, 0.6, 16.0, 10.0, 29.2, 2.6, ROOF, along_x=False)
    fy = -14.4
    b.box(0, fy, 6.0, 9.8, 1.4, 12.0, TL)
    b.box(0, fy - 0.2, 12.3, 10.4, 1.8, 0.7, TD)
    b.box(0, fy, 15.6, 7.2, 1.2, 6.0, TL)
    b.gable_roof(0, fy, 18.6, 7.8, 1.6, 2.0, TL, along_x=False)
    for sx in (-1, 1):
        b.boxy(sx * 4.3, fy, 13.8, 2.4, 1.0, 0.9, TL, ry=sx * 0.6)
        b.cyl(sx * 1.9, fy - 1.0, 3.2, 0.32, 0.28, 6.4, 8, TL)  # colonne del portale
        b.box(sx * 4.3, fy - 0.85, 6.0, 0.7, 0.45, 11.6, TL)    # lesene d'angolo
        b.box(sx * 3.0, fy - 0.85, 15.4, 0.5, 0.4, 5.4, TL)
    b.box(0, fy - 1.15, 6.8, 4.8, 0.8, 0.9, TD)   # trabeazione del portale
    b.box(0, fy - 0.8, 2.9, 2.4, 0.4, 5.8, DARK)
    b.box(0, fy - 0.8, 15.2, 1.8, 0.4, 3.2, DARK)
    b.disc(0, fy - 0.75, 9.3, 0.9, 0.3, 16, DARK)  # oculo
    # campanile sul retro con cella campanaria aperta e cupolino
    by = 12.5
    b.box(3.4, by, 11.0, 3.4, 3.4, 22.0, TL)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        b.box(3.4 + dx * 1.72, by + dy * 1.72, 20.2, 0.3 if dx else 1.2, 0.3 if dy else 1.2, 2.0, DARK)
    b.dome(3.4, by, 22.0, 1.9, 2.0, 8, 3, "#4f7c58", "#d8b44c")
    for y in (-8.0, -2.0, 4.0):
        for sx in (-1, 1):
            b.box(sx * 4.85, y, 10.5, 0.3, 1.3, 2.6, DARK)
    b.export("badia-nuova-trapani.glb")


def build_senatorio_trapani():
    # Palazzo Senatorio (Palazzo Cavarretta, Trapani): chiude il Corso Vittorio Emanuele con la facciata barocca
    # a due ordini di colonne, attico con statue e due orologi; accanto la Torre dell'Orologio con la cella campanaria.
    # Facciata larga 12,4 m lungo X, profondità 7,8 m lungo Y (impronta OSM); torre a -X.
    b = Builder("SenatorioTrapani")
    MARMO, TL, TD, DARK, STAT = "#e9dfca", "#dcc59b", "#b59765", "#211b16", "#efe9dc"
    b.box(0, 0.5, 10.0, 12.4, 7.8, 20.0, TL)
    fy = -3.6
    # primo ordine: tre arcate scure e quattro colonne
    for x in (-3.9, 0.0, 3.9):
        b.box(x, fy - 0.3, 2.6, 2.6, 0.6, 5.2, DARK)
        b.disc(x, fy - 0.35, 5.2, 1.3, 0.55, 12, DARK)
    for x in (-5.9, -1.95, 1.95, 5.9):
        b.cyl(x, fy - 0.9, 3.4, 0.38, 0.34, 6.8, 10, MARMO)
    b.box(0, fy - 0.8, 7.3, 13.2, 1.2, 1.0, MARMO)   # trabeazione
    # secondo ordine: balcone continuo, tre finestre, colonne
    b.box(0, fy - 1.2, 8.1, 11.6, 1.4, 0.25, TD)
    for x in (-3.9, 0.0, 3.9):
        b.box(x, fy - 0.3, 10.6, 1.7, 0.5, 3.6, DARK)
        b.box(x, fy - 0.5, 12.8, 2.2, 0.6, 0.5, MARMO)
    for x in (-5.9, -1.95, 1.95, 5.9):
        b.cyl(x, fy - 0.9, 11.0, 0.32, 0.29, 5.4, 10, MARMO)
    b.box(0, fy - 0.8, 14.2, 13.2, 1.2, 0.9, MARMO)  # cornicione
    # attico con due orologi e statue sulla balaustra
    b.box(0, fy, 16.6, 10.0, 1.0, 3.8, MARMO)
    for x in (-2.6, 2.6):
        b.disc(x, fy - 0.55, 16.7, 1.15, 0.2, 20, "#3a3128")
        b.disc(x, fy - 0.68, 16.7, 0.95, 0.15, 20, "#f4efe2")
        b.boxy(x, fy - 0.8, 16.95, 0.12, 0.08, 0.6, DARK)
        b.boxy(x + 0.2, fy - 0.8, 16.7, 0.45, 0.08, 0.1, DARK)
    b.gable_roof(0, fy, 18.5, 5.0, 1.2, 1.6, MARMO, along_x=False)
    for x in (-5.6, -3.8, 3.8, 5.6):
        b.cyl(x, fy - 0.2, 15.4, 0.3, 0.3, 0.5, 8, MARMO)
        b.cyl(x, fy - 0.2, 16.4, 0.22, 0.28, 1.6, 8, STAT)
        b.cyl(x, fy - 0.2, 17.4, 0.18, 0.18, 0.4, 8, STAT)
    # Torre dell'Orologio: fusto, quadranti su due lati, cella campanaria aperta e cuspide
    tx, ty = -8.9, 1.8
    b.box(tx, ty, 10.5, 4.7, 6.2, 21.0, "#cfb487")
    b.box(tx, ty, 21.2, 5.1, 6.6, 0.5, TD)
    b.disc(tx, ty - 3.15, 18.0, 1.3, 0.2, 20, "#2f3a52")
    b.disc(tx, ty - 3.28, 18.0, 1.05, 0.15, 20, "#e8d58c")
    for dx, dy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        b.box(tx + dx * 2.0, ty + dy * 2.7, 22.6, 0.5, 0.5, 2.4, "#cfb487")
    b.box(tx, ty, 23.9, 4.9, 6.4, 0.4, TD)
    b.cyl(tx, ty, 25.0, 1.8, 0.1, 1.9, 4, "#8d6e4c", rz=math.pi / 4)
    b.export("senatorio-trapani.glb")


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    build_castello_venere()
    build_torri_balio()
    build_duomo_erice()
    build_porta_trapani()
    build_cattedrale_trapani()
    build_gesuiti_trapani()
    build_funivia_stazione()
    build_purgatorio_trapani()
    build_agostino_trapani()
    build_badia_nuova_trapani()
    build_senatorio_trapani()
    print("ALL LANDMARKS DONE.")
