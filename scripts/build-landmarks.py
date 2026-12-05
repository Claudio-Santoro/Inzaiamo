# Genera i landmark architettonici di Trapani ed Erice in Blender 5.2 headless (ticket 18):
# - castello-venere.glb: Castello di Venere (Erice, mura bastionate normanne, torrioni, mastio gotico)
# - torri-balio.glb: Torri del Balio (Erice, 3 torri merlate con ponte ad arco)
# - duomo-erice.glb: Real Duomo di Erice + Torre Campanaria di Re Federico (pronao ogivale, rosone, torre merlata)
# - porta-trapani.glb: Porta Trapani (Erice, arco ogivale percorribile + bastioni merlati)
# - cattedrale-trapani.glb: Cattedrale di San Lorenzo (Corso V. Emanuele, facciata barocca a 3 archi + cupola maiolicata)
# - gesuiti-trapani.glb: Chiesa del Collegio dei Gesuiti (Corso V. Emanuele, facciata barocca a due ordini + volute + cupola)
# - funivia-stazione.glb: Stazione funivia Trapani-Erice (tetto curvo metallico + portale cabine)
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

    # Corpo basilicale (lungo X ~ 54 m, largo Y ~ 28 m, orientato lungo Corso V. Emanuele)
    b.box(2, 0, 8.5, 48, 22, 17.0, TUFO)
    b.gable_roof(2, 0, 17.0, 48.5, 22.6, 3.6, ROOF, along_x=True)
    # Navate laterali più basse
    for sy in (-13.5, 13.5):
        b.box(2, sy, 5.5, 42, 5.5, 11.0, TUFO_DARK)
    # Transetto
    b.box(12, 0, 9.5, 14, 34, 19.0, TUFO)
    b.gable_roof(12, 0, 19.0, 14.5, 34.4, 3.0, ROOF, along_x=False)

    # Tamburo ottagonale + Cupola maiolicata (icona dello skyline del centro storico di Trapani!)
    b.cyl(12, 0, 21.5, 6.8, 6.8, 5.0, 8, TUFO_LIGHT)
    b.dome(12, 0, 24.0, 6.5, 6.2, 12, 6, DOME_G, DOME_V)
    b.cyl(12, 0, 31.2, 1.2, 1.0, 2.4, 8, TUFO_LIGHT)  # lanterna
    b.cyl(12, 0, 33.2, 0.2, 0.05, 1.8, 6, DOME_G)

    # Facciata barocca rivolta sul Corso (-Y = nord/Corso V. Emanuele o -X: la facciata di San Lorenzo dà a nord-ovest/Corso!)
    # Mettiamo il pronao monumentale sul lato sud/nord (facciata lungo il lato ovest -X = -23, fronte piazza)
    fx = -23.0
    b.box(fx, 0, 10.5, 2.4, 24.0, 21.0, TUFO_LIGHT)
    # Pronao a 3 archi (barocco trapanese) con 3 portali scuri ombrosi in profondità
    b.box(fx - 2.6, 0, 8.6, 3.8, 20.0, 2.2, TUFO_LIGHT)
    for py in (-9.0, -3.2, 3.2, 9.0):
        b.box(fx - 4.0, py, 3.8, 1.3, 1.3, 7.6, TUFO_LIGHT)
    for py, pw, ph in [(-6.1, 3.4, 6.0), (0.0, 4.2, 6.8), (6.1, 3.4, 6.0)]:
        b.box(fx - 1.35, py, ph * 0.5, 0.5, pw, ph, DARK)
    # Ordine superiore con lesene, finestra centrale e timpano barocco
    b.box(fx - 1.2, 0, 15.0, 0.8, 3.2, 4.8, DARK)
    for py in (-7.5, -4.0, 4.0, 7.5):
        b.box(fx - 1.3, py, 14.5, 0.7, 0.8, 8.8, TUFO_LIGHT)
    b.gable_roof(fx - 0.3, 0, 21.0, 2.6, 17.5, 3.8, TUFO_LIGHT, along_x=True)

    # Campanile laterale (angolo nord-est della facciata)
    b.box(fx + 2.0, -13.5, 14.5, 6.2, 6.2, 29.0, TUFO_LIGHT)
    b.box(fx + 2.0, -13.5, 22.0, 6.6, 6.6, 0.6, TUFO_DARK)
    b.dome(fx + 2.0, -13.5, 29.0, 2.8, 3.6, 8, 4, DOME_G, DOME_V)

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


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    build_castello_venere()
    build_torri_balio()
    build_duomo_erice()
    build_porta_trapani()
    build_cattedrale_trapani()
    build_gesuiti_trapani()
    build_funivia_stazione()
    print("ALL LANDMARKS DONE.")
