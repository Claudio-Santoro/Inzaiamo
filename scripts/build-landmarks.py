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
# Ticket 67 (Casa Santa e chiese maggiori), misure dalle impronte OSM, <= 2,5k triangoli ciascuno:
# - stadio-trapani.glb: Stadio Polisportivo Provinciale (tribuna coperta, gradinata, curva nord, 4 torri faro)
# - palailio-trapani.glb: PalaIlio (palazzetto quadrato con copertura piramidale ribassata)
# - annunziata-trapani.glb, san-nicolo-trapani.glb, san-domenico-trapani.glb, san-pietro-trapani.glb,
#   sacro-cuore-trapani.glb: Santuario dell'Annunziata, Basilica di San Nicolò, San Domenico, San Pietro, Sacro Cuore
# Ticket 71 (zona Via Fardella e viali), misure dalle aree OSM e proporzioni dalle foto Wikimedia Commons:
# - statua-ve2-trapani.glb: Monumento a Vittorio Emanuele II (Piazza Vittorio Emanuele, statua su piedistallo a gradoni)
# - tritone-trapani.glb: Fontana del Tritone (vasca ottagonale di ~20 m, scoglio con cavalli marini e tritone)
# - caduti-trapani.glb: Monumento ai Caduti (Piazza Vittorio Veneto: gruppo in bronzo, pilastro in pietra, tripode)
# - ausiliatrice-trapani.glb: Chiesa di Maria Ausiliatrice (Via Fardella: neogotica, campanile a vela, portale ogivale)
# Ogni GLB ha il suo sorgente .blend in assets/master/models/ (piano APK HD, docs/apk-hd-plan.md).
#
# Convenzione coordinate di gioco (come ligny.glb): Blender Z-up -> glTF Y-up automatico all'export.
# Un solo attributo colore attivo (COLOR_0) e un solo materiale per GLB, <= 3k triangoli ciascuno.
# Uso da WSL: "/mnt/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python scripts/build-landmarks.py </dev/null
# Solo alcuni: aggiungere "-- stadio palailio" (parte del nome della funzione build_...).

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

    def ogive(self, cx, cy, z0, w, h, depth, hex_col: str, side: bool = False):
        # apertura ogivale: rettangolo + punta triangolare, estrusa lungo Y (side: sui fianchi, estrusa lungo X)
        if side:
            self.box(cx, cy, z0 + h * 0.36, depth, w, h * 0.72, hex_col, jitter=0.0)
        else:
            self.box(cx, cy, z0 + h * 0.36, w, depth, h * 0.72, hex_col, jitter=0.0)
        hw, hd = w * 0.5, depth * 0.5
        zb, zt = z0 + h * 0.72, z0 + h
        pts = [(-hw, -hd, zb), (hw, -hd, zb), (0, -hd, zt), (-hw, hd, zb), (hw, hd, zb), (0, hd, zt)]
        if side:
            pts = [(-y, x, z) for x, y, z in pts]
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


# --- Ticket 67: Stadio Provinciale, PalaIlio e 5 chiese di Trapani -------------------------------------------------
# Misure dalle impronte OSM (rettangolo minimo), facciata verso -Y come gli altri. Le parti color LAMP (r = 1, senza
# variazione) si accendono di sera: landmarks.ts le riconosce dal colore e dà loro il glow.
LAMP = "#fffbe8"


def rose(b, cx, fy, cz, r, frame, dark, rays=6):
    # rosone: cornice, disco scuro, raggi e mozzo (come Sant'Agostino)
    b.disc(cx, fy, cz, r, 0.35, 24, frame)
    b.disc(cx, fy - 0.1, cz, r * 0.84, 0.3, 24, dark)
    for k in range(rays):
        b.boxy(cx, fy - 0.25, cz, 0.18, 0.25, r * 1.65, frame, ry=k * math.pi / rays)
    b.disc(cx, fy - 0.3, cz, r * 0.2, 0.3, 12, frame)


def build_stadio_trapani():
    # Stadio Polisportivo Provinciale (Casa Santa): tribuna coperta a ovest, gradinata scoperta a est e curva nord sulle
    # impronte OSM, 4 torri faro. Colori dalle foto Wikimedia Commons (2014-2016): gradinata a seggiolini azzurri su
    # alzate granata, curva nord granata con la scritta TRAPANI bianca e muretto granata, campo in sintetico senza pista. Coordinate locali del campo: x verso la gradinata, z lungo il campo (verso sud);
    # in Blender y = -z. La pista e il prato li disegna places.ts (ticket 66). I gradoni scendono a B0 sotto il piano
    # del campo: sotto lo stadio il terreno varia di 6 m.
    b = Builder("StadioProvinciale")
    CLS, CLS_D, CLS_L = "#ddd7cc", "#e6e0d5", "#e8e3da"  # muri esterni chiari: in ombra virano al grigio
    GRANATA, BIANCO, ROOF, DARK, METAL = "#9a3a46", "#ecebe6", "#d9dde0", "#26292c", "#8d949a"
    GRANATA_L, AZZURRO = "#b04f5a", "#7fb2e0"  # l'export glTF scurisce i colori: valori più chiari del vero
    B0 = -7.0

    def step(x0, x1, z0, z1, top, col):
        b.box((x0 + x1) / 2, -(z0 + z1) / 2, (B0 + top) / 2, abs(x1 - x0), abs(z1 - z0), top - B0, col)

    # tribuna coperta ovest: 8 gradoni da x -47 a -61, z -41..45, file di seggiolini granata e bianchi
    for k in range(8):
        x0 = -47 - k * 1.75
        x1, top = x0 - 1.75, 1.0 + k * 1.3
        step(x0, x1, -41, 45, top, CLS if k % 2 else CLS_L)
        b.box(x0 - 0.6, -2, top + 0.25, 0.55, 84, 0.5, GRANATA if k % 2 == 0 else GRANATA_L, jitter=0.02)
    b.box(-61.6, -2, (B0 + 14) / 2, 1.2, 86, 14 - B0, CLS_D)          # muro posteriore
    b.box(-53.5, -2, 16.6, 21, 90, 0.6, ROOF)                          # copertura a sbalzo
    b.box(-43.2, -2, 16.2, 0.5, 90, 1.2, GRANATA)                      # fascia frontale
    for z in (-40, -19, 2, 23, 44):
        b.box(-61.0, -z, 15.2, 0.6, 0.6, 2.6, METAL)
        b.boxy(-56.0, -z, 17.6, 11.0, 0.3, 0.3, METAL, ry=0.17)        # tiranti sopra la copertura
    for z in (-30, -8, 14, 36):
        b.box(-62.3, -z, 1.6, 0.3, 4.0, 3.2, DARK)                     # ingressi sul retro

    # gradinata est scoperta: 10 gradoni da x 56 a 84, z -51..25
    for k in range(10):
        x0 = 56 + k * 2.8
        top = 0.8 + k * 1.15
        step(x0, x0 + 2.8, -51, 25, top, GRANATA)
        for j in range(6):  # 6 settori di seggiolini, fra uno e l'altro la scaletta granata
            z0 = -50 + j * 12.33 + 0.7
            b.box(x0 + 1.2, -(z0 + 5.47), top + 0.2, 2.0, 10.9, 0.4, AZZURRO, jitter=0.02)
    b.box(55.6, 13, (B0 + 1.8) / 2, 0.6, 76, 1.8 - B0, GRANATA)  # muretto verso il campo
    b.box(84.4, 13, (B0 + 12.8) / 2, 0.8, 76, 12.8 - B0, CLS_D)

    # curva nord: anello attorno a (0, -41) da -124 a 0 gradi, più profonda a est come l'impronta OSM
    CZ, SEG, A0, A1 = -41.0, 12, -124.0, 0.0
    for i in range(SEG):
        deg = A0 + (A1 - A0) * (i + 0.5) / SEG
        a, da = math.radians(deg), math.radians((A1 - A0) / SEG)
        rz = math.atan2(-math.cos(a), -math.sin(a))  # asse X del box lungo la tangente

        def ring(r0, r1, top, col):
            rm = (r0 + r1) / 2
            b.box(rm * math.cos(a), -(CZ + rm * math.sin(a)), (B0 + top) / 2, rm * da * 1.06, r1 - r0, top - B0, col, rz=rz)

        for k in range(4):
            r0 = 50 + k * 2.2
            ring(r0, r0 + 2.2, 1.0 + k * 1.9, GRANATA)
            rm = r0 + 1.3
            lettera = k in (1, 2) and 2 <= i <= 9 and i % 2 == 0  # TRAPANI in bianco sui seggiolini, a blocchi
            b.box(rm * math.cos(a), -(CZ + rm * math.sin(a)), 1.0 + k * 1.9 + 0.2, rm * da * 0.96, 1.6, 0.4,
                  BIANCO if lettera else GRANATA_L, rz=rz, jitter=0.02)
        ring(58.8, 59.6, 9.5, CLS_D)
        ring(49.4, 50.0, 1.6, GRANATA)  # muretto granata verso il campo
        extra = max(0.0, (deg + 80) / 80) * 6.5
        if extra > 0.5:
            ring(59.6, 59.6 + extra, 7.5, CLS_D)  # servizi dietro la curva, fino al bordo OSM

    # 4 torri faro: fusto, telaio scuro, pannello di fari rivolto al centro del campo e striscia accesa in cima
    for x, z in ((-60, 44), (-60, -40), (82, 22), (38, -86)):
        bx, by = x, -z
        d = math.hypot(bx, by)
        ux, uy = -bx / d, -by / d
        rz = math.atan2(uy, ux)
        b.cyl(bx, by, (B0 + 44) / 2, 0.75, 0.45, 44 - B0, 8, METAL)
        b.box(bx, by, 44.6, 1.0, 7.6, 4.8, DARK, rz=rz)
        b.box(bx + ux * 0.6, by + uy * 0.6, 44.6, 0.3, 7.0, 4.2, LAMP, rz=rz, jitter=0.0)
        b.box(bx, by, 47.15, 1.0, 7.6, 0.3, LAMP, rz=rz, jitter=0.0)
    b.export("stadio-trapani.glb")


def build_palailio():
    # PalaIlio (Trapani, palazzetto dello sport): pianta quadrata 74 m, vetrate a nastro, copertura piramidale
    # ribassata con lucernario, ingresso con pensilina verso -Y.
    b = Builder("PalaIlio")
    CLS, CLS_D, GLASS, ROOF, ACC = "#ddd7cb", "#bab3a6", "#2c3d4a", "#aeb5bb", "#7b2230"
    b.box(0, 0, 4.5, 74, 74, 12, CLS)
    for s in (-1, 1):
        b.box(0, s * 37.05, 8.3, 66, 0.3, 2.4, GLASS, jitter=0.0)
        b.box(s * 37.05, 0, 8.3, 0.3, 66, 2.4, GLASS, jitter=0.0)
        for t in (-1, 1):
            b.box(s * 36.2, t * 36.2, 5.0, 3.4, 3.4, 13, CLS_D)        # pilastri d'angolo
    b.box(0, 0, 10.8, 75.2, 75.2, 0.6, CLS_D)
    b.cyl(0, 0, 14.6, 52.5, 12.0, 7.0, 4, ROOF, rz=math.pi / 4)
    b.box(0, 0, 18.4, 16, 16, 1.2, GLASS, jitter=0.0)
    b.box(0, -38.8, 4.4, 26, 4.0, 0.5, ACC)                              # pensilina
    b.box(0, -37.3, 2.0, 18, 0.4, 4.0, GLASS, jitter=0.0)
    for x in (-12, -4, 4, 12):
        b.box(x, -40.4, 2.1, 0.5, 0.5, 4.2, CLS_D)
    b.export("palailio-trapani.glb")


def build_annunziata_trapani():
    # Santuario dell'Annunziata / Madonna di Trapani (Casa Santa): impronta OSM 66 x 36 m. Facciata gotica in pietra
    # con portale ogivale strombato e grande rosone, campanile barocco a destra, cupola della Cappella della Madonna
    # sul retro e cappelle laterali più basse.
    b = Builder("AnnunziataTrapani")
    PIETRA, PL, PD, ROOF, DARK = "#d3b98c", "#e3cfa6", "#ad9468", "#9c5a3c", "#221c17"
    DOME, DOME2 = "#3f7a6a", "#d8b44c"
    fy = -32.2
    b.box(0, 1, 10, 20, 64, 20, PIETRA)
    b.gable_roof(0, 1, 20, 20.5, 64.5, 4.2, ROOF, along_x=False)
    for sx in (-1, 1):
        b.box(sx * 13, 3, 6.5, 6, 58, 13, PIETRA)
        b.box(sx * 13, 3, 13.2, 6.4, 58.4, 0.5, PD)
        b.box(sx * 13, fy + 2.4, 7, 6, 1.2, 14, PIETRA)
        for y in (-18, -6, 6, 18):
            b.ogive(sx * 16.05, y, 5, 1.2, 4.0, 0.3, DARK)
            b.ogive(sx * 10.05, y + 3, 14.2, 1.0, 3.2, 0.3, DARK)
        b.dome(sx * 13, -12, 13.4, 2.6, 2.8, 8, 3, DOME, DOME2)          # cupolette delle cappelle
    b.box(0, fy, 11.5, 21, 1.6, 23, PL)
    b.gable_roof(0, fy, 23, 21.4, 1.8, 5, PL, along_x=False)
    b.box(0, fy, 28.6, 0.6, 0.6, 1.8, PL)
    rose(b, 0, fy - 0.85, 15.5, 3.6, PL, DARK)
    for k, (w, h) in enumerate([(6.0, 8.4), (5.1, 7.6), (4.0, 6.6)]):
        b.ogive(0, fy - 1.1 + k * 0.22, 0, w, h, 0.5, PD if k == 1 else PL)
    b.ogive(0, fy - 0.5, 0, 3.0, 5.6, 0.5, DARK)
    # campanile barocco: fusto, cella campanaria aperta, tamburo e cupolino
    tx, ty = 15.0, -26.5
    b.box(tx, ty, 13.5, 6.0, 6.0, 27, PL)
    b.box(tx, ty, 27.3, 6.6, 6.6, 0.6, PD)
    b.box(tx, ty, 30.0, 5.4, 5.4, 4.8, PL)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        b.box(tx + dx * 2.72, ty + dy * 2.72, 30.0, 0.3 if dx else 1.6, 0.3 if dy else 1.6, 3.0, DARK)
    b.box(tx, ty, 32.6, 6.0, 6.0, 0.5, PD)
    b.dome(tx, ty, 32.8, 2.6, 3.0, 8, 3, DOME, DOME2)
    b.cyl(tx, ty, 36.5, 0.12, 0.05, 1.6, 4, PD)
    # Cappella della Madonna: tamburo con finestre, cupola maiolicata e lanterna
    b.cyl(0, 27, 22, 7.2, 7.2, 4.0, 12, PL)
    for k in range(6):
        a = k * math.pi / 3
        b.box(math.cos(a) * 7.2, 27 + math.sin(a) * 7.2, 22.2, 1.0, 1.0, 2.2, DARK, rz=a)
    b.dome(0, 27, 24, 7.0, 6.5, 14, 6, DOME, DOME2)
    b.cyl(0, 27, 31.4, 1.0, 0.8, 2.0, 8, PL)
    b.export("annunziata-trapani.glb")


def build_san_nicolo_trapani():
    # Basilica di San Nicolò (Trapani, centro storico): impronta OSM 53,5 x 30 m. Tre navate, facciata barocca a due
    # ordini con volute, portale e finestrone, campanile sul retro.
    b = Builder("SanNicoloTrapani")
    TUFO, TL, TD, ROOF, DARK = "#d5b680", "#e8d3a8", "#b0905e", "#a2583a", "#231d18"
    fy = -25.8
    b.box(0, 1, 9.5, 15, 52, 19, TUFO)
    b.gable_roof(0, 1, 19, 15.5, 52.5, 3.2, ROOF, along_x=False)
    for sx in (-1, 1):
        b.box(sx * 11, 1, 6, 7, 50, 12, TUFO)
        b.box(sx * 11, 1, 12.2, 7.4, 50.4, 0.4, TD)
        for y in (-15, -5, 5, 15):
            b.box(sx * 14.55, y, 8.0, 0.3, 1.4, 2.8, DARK)
            b.box(sx * 7.55, y, 15.5, 0.3, 1.4, 2.4, DARK)
    b.box(0, fy, 6.5, 28.5, 1.6, 13, TL)
    b.box(0, fy - 0.25, 13.3, 29.2, 2.1, 0.8, TD)
    b.box(0, fy, 17.2, 15.5, 1.4, 7.2, TL)
    b.gable_roof(0, fy, 20.8, 16.2, 1.8, 2.8, TL, along_x=False)
    for sx in (-1, 1):
        b.boxy(sx * 9.6, fy, 15.4, 4.6, 1.2, 1.1, TL, ry=sx * 0.5)
        b.box(sx * 12.6, fy - 0.2, 14.4, 0.9, 0.9, 1.4, TL)
        b.box(sx * 4.2, fy - 0.9, 3.2, 1.5, 0.35, 4.4, DARK)              # portali laterali
    for lx in (-13.6, -9.0, -2.6, 2.6, 9.0, 13.6):
        b.box(lx, fy - 0.95, 6.4, 0.75, 0.5, 12.4, TL)
    for lx in (-7.2, -2.6, 2.6, 7.2):
        b.box(lx, fy - 0.85, 17.0, 0.6, 0.45, 6.6, TL)
    b.box(0, fy - 0.9, 3.0, 2.8, 0.4, 6.0, DARK)
    b.box(0, fy - 1.05, 6.6, 3.8, 0.7, 0.8, TD)
    b.box(0, fy - 0.85, 17.0, 2.2, 0.4, 3.4, DARK)
    tx, ty = -11.5, 20.5
    b.box(tx, ty, 14, 5.0, 5.0, 28, TL)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        b.box(tx + dx * 2.27, ty + dy * 2.27, 25.5, 0.3 if dx else 1.4, 0.3 if dy else 1.4, 2.6, DARK)
    b.box(tx, ty, 28.2, 5.6, 5.6, 0.5, TD)
    b.cyl(tx, ty, 29.6, 2.4, 0.2, 2.6, 4, "#8d6e4c", rz=math.pi / 4)
    b.export("san-nicolo-trapani.glb")


def build_san_domenico_trapani():
    # Chiesa di San Domenico (Trapani, centro storico): impronta OSM 48 x 21 m. Facciata in pietra con il rosone
    # trecentesco e portale ad arco, cupola maiolicata sul presbiterio, campaniletto sul retro.
    b = Builder("SanDomenicoTrapani")
    PIETRA, PL, PD, ROOF, DARK = "#cbb48b", "#dcc9a3", "#a68d64", "#9a5a3e", "#221c17"
    fy = -23.2
    b.box(0, 1, 8, 20, 46, 16, PIETRA)
    b.gable_roof(0, 1, 16, 20.5, 46.5, 3.8, ROOF, along_x=False)
    b.box(0, fy, 9, 20.6, 1.4, 18, PL)
    b.gable_roof(0, fy, 18, 20.8, 1.6, 4.2, PL, along_x=False)
    rose(b, 0, fy - 0.75, 12.6, 3.0, PL, DARK, rays=8)
    b.box(0, fy - 0.8, 3.0, 3.4, 0.6, 6.0, PD)
    b.box(0, fy - 1.0, 2.8, 2.6, 0.4, 5.6, DARK)
    b.disc(0, fy - 0.9, 5.6, 1.3, 0.4, 12, DARK)
    for sx in (-1, 1):
        b.box(sx * 9.9, fy - 0.6, 9, 0.9, 0.6, 18, PD)                    # paraste d'angolo
        for y in (-14, -6, 2, 10):
            b.box(sx * 10.05, y, 11.0, 0.3, 1.3, 2.8, DARK)
    b.cyl(0, 13, 18.0, 5.4, 5.4, 4.0, 12, PL)
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        b.box(math.cos(a) * 5.4, 13 + math.sin(a) * 5.4, 18.2, 0.9, 0.9, 2.0, DARK, rz=a)
    b.dome(0, 13, 20, 5.2, 5.2, 14, 6, "#3f6f86", "#d8b44c")
    b.cyl(0, 13, 26.0, 0.9, 0.7, 1.8, 8, PL)
    b.box(7.5, 21, 12, 3.6, 3.6, 24, PL)
    b.box(7.5, 21, 22.3, 3.0, 3.8, 2.2, DARK)
    b.gable_roof(7.5, 21, 24, 4.0, 4.0, 1.6, ROOF)
    b.export("san-domenico-trapani.glb")


def build_san_pietro_trapani():
    # Chiesa di San Pietro (Trapani, quartiere San Pietro): impronta OSM 60 x 29,5 m. Tre navate, facciata
    # neoclassica a ordine gigante con frontone triangolare e tre portali, cupola su tamburo ottagonale all'incrocio.
    b = Builder("SanPietroTrapani")
    TUFO, TL, TD, ROOF, DARK = "#dcc39a", "#ece0c4", "#b59a70", "#a05a3c", "#231d18"
    fy = -29.4
    b.box(0, 1, 10, 14, 58, 20, TUFO)
    b.gable_roof(0, 1, 20, 14.5, 58.5, 3.4, ROOF, along_x=False)
    b.box(0, 8, 10, 28, 12, 20, TUFO)                                     # transetto
    b.gable_roof(0, 8, 20, 28.5, 12.5, 3.4, ROOF, along_x=True)
    for sx in (-1, 1):
        b.box(sx * 10.5, -6, 6.5, 7.5, 44, 13, TUFO)
        for y in (-24, -15, -6, 3):
            b.box(sx * 14.3, y, 8.0, 0.3, 1.4, 2.8, DARK)
    b.box(0, fy, 10, 28, 1.6, 20, TL)
    b.box(0, fy - 0.3, 20.4, 28.8, 2.2, 0.9, TD)
    b.gable_roof(0, fy, 20.8, 28.8, 2.0, 5.0, TL, along_x=False)
    for lx in (-13.0, -7.0, 7.0, 13.0):
        b.box(lx, fy - 1.0, 9.8, 1.4, 0.6, 19.4, TL)                     # paraste dell'ordine gigante
    b.box(0, fy - 0.9, 3.4, 3.4, 0.4, 6.8, DARK)
    b.box(0, fy - 1.1, 7.4, 4.6, 0.8, 0.9, TD)
    for sx in (-1, 1):
        b.box(sx * 10, fy - 0.9, 2.6, 2.0, 0.4, 5.2, DARK)
        b.box(sx * 10, fy - 0.9, 12.0, 1.6, 0.4, 3.0, DARK)
    b.disc(0, fy - 0.9, 14.6, 1.8, 0.4, 16, DARK)
    b.disc(0, fy - 0.9, 23.0, 1.0, 0.3, 12, TD)                           # oculo nel frontone
    b.cyl(0, 8, 22.5, 6.6, 6.6, 5.0, 8, TL, rz=math.pi / 8)
    for k in range(8):
        a = k * math.pi / 4
        b.box(math.cos(a) * 6.3, 8 + math.sin(a) * 6.3, 22.6, 1.0, 1.0, 2.6, DARK, rz=a + math.pi / 2)
    b.dome(0, 8, 25, 6.2, 6.0, 16, 6, "#b8693f", "#d9a45a")
    b.cyl(0, 8, 32.0, 1.0, 0.8, 2.2, 8, TL)
    b.export("san-pietro-trapani.glb")


def build_sacro_cuore_trapani():
    # Chiesa del Sacro Cuore (Via Fardella): impronta OSM 45,7 x 30,7 m. Facciata neoromanica a capanna con tre
    # portali e rosone, campanile a sinistra con la croce, intonaco chiaro e cornici bianche.
    b = Builder("SacroCuoreTrapani")
    INT, BIA, GR, ROOF, DARK = "#dcc4a2", "#efe8da", "#b9a283", "#a45d3e", "#22201d"
    fy = -22.2
    b.box(2, 1, 7, 24, 44, 14, INT)
    b.gable_roof(2, 1, 14, 24.5, 44.5, 4.2, ROOF, along_x=False)
    b.box(2, fy, 8.5, 24.6, 1.4, 17, INT)
    b.gable_roof(2, fy, 17, 24.8, 1.6, 5.2, INT, along_x=False)
    b.box(2, fy - 0.75, 12.4, 25.2, 0.6, 0.5, BIA)                       # cornice
    rose(b, 2, fy - 0.8, 15.2, 2.6, BIA, DARK, rays=8)
    for x, w, h in ((2, 3.4, 6.4), (-5.5, 2.2, 4.4), (9.5, 2.2, 4.4)):
        b.box(x, fy - 0.85, h / 2, w + 0.8, 0.5, h + 0.5, BIA)
        b.box(x, fy - 1.0, h / 2, w, 0.4, h, DARK)
        b.disc(x, fy - 0.95, h, w / 2, 0.4, 12, DARK)
    for y in (-14, -6, 2, 10, 18):
        for sx in (-1, 1):
            b.box(2 + sx * 12.05, y, 9.0, 0.3, 1.2, 3.2, DARK)
    tx, ty = -12.5, -18.5
    b.box(tx, ty, 13, 5.2, 5.2, 26, INT)
    for z in (8.5, 17.0):
        b.box(tx, ty, z, 5.5, 5.5, 0.4, BIA)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        b.box(tx + dx * 2.62, ty + dy * 2.62, 22.5, 0.3 if dx else 1.2, 0.3 if dy else 1.2, 3.4, DARK)
    b.cyl(tx, ty, 27.6, 3.4, 0.25, 3.2, 4, ROOF, rz=math.pi / 4)
    b.box(tx, ty, 30.2, 0.25, 0.25, 2.2, BIA)
    b.box(tx, ty, 30.6, 1.2, 0.25, 0.25, BIA)
    b.export("sacro-cuore-trapani.glb")


# --- Ticket 71: Piazza Vittorio Emanuele, Piazza Vittorio Veneto e Via Fardella ----------------------------------------
# Fronte verso -Y come gli altri (+Z nel gioco). Proporzioni dalle foto Wikimedia Commons citate in
# docs/research/71-fardella.md; colori presi dalle foto (marmo, bronzo, pietra di Custonaci, intonaco crema).

def lite(hex_str: str) -> str:
    # L'export glTF linearizza i colori due volte (#fffbe8 esce 1, 0,92, 0,62): codificati una volta in sRGB, a schermo
    # tornano quelli presi dalle foto.
    h = hex_str.lstrip("#")
    def e(v): return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
    return "#" + "".join(f"{round(min(1.0, e(int(h[i:i + 2], 16) / 255.0)) * 255):02x}" for i in (0, 2, 4))


def octagon(b, cx, cy, z0, r, h, hex_col, rot=0.0):
    # prisma ottagonale con un vertice sull'asse X (rot ruota attorno a Z)
    b.cyl(cx, cy, z0 + h / 2, r, r, h, 8, hex_col, rz=rot, jitter=0.02)


def figure(b, cx, cy, z0, h, col, cloak=None):
    # figura umana stilizzata in piedi, rivolta verso -Y: gambe, busto, braccia, testa (h = altezza totale)
    k = h / 1.8
    for sx in (-1, 1):
        b.box(cx + sx * 0.11 * k, cy, z0 + 0.42 * k, 0.17 * k, 0.2 * k, 0.84 * k, col)
    b.box(cx, cy, z0 + 1.15 * k, 0.46 * k, 0.26 * k, 0.66 * k, col)
    for sx in (-1, 1):
        b.box(cx + sx * 0.31 * k, cy, z0 + 1.12 * k, 0.12 * k, 0.14 * k, 0.6 * k, col)
    b.cyl(cx, cy, z0 + 1.6 * k, 0.12 * k, 0.11 * k, 0.32 * k, 8, col)
    if cloak:
        b.box(cx, cy + 0.2 * k, z0 + 0.82 * k, 0.62 * k, 0.12 * k, 1.3 * k, cloak)   # mantello sulle spalle


def build_statua_ve2_trapani():
    # Monumento a Vittorio Emanuele II (Giovanni Duprè, 1882): re in piedi in uniforme col mantello, piedistallo di
    # marmo con lapide e corona di bronzo, su tre gradoni ottagonali. Commons: "Trapani - Monumento Vittorio Emanuele II".
    b = Builder("StatuaVE2Trapani")
    MAR, MAR2, LAP, BRZ = lite("#dcd8cd"), lite("#cfcabd"), lite("#e9e4d6"), lite("#3d3a2e")
    for i, (r, z) in enumerate(((3.7, 0.0), (3.15, 0.34), (2.6, 0.68))):
        octagon(b, 0, 0, z, r, 0.34, MAR2 if i % 2 else MAR, rot=math.pi / 8)
    b.box(0, 0, 1.02 + 0.45, 3.0, 3.0, 0.9, MAR)
    b.box(0, 0, 1.92 + 1.4, 2.2, 2.2, 2.8, MAR)
    b.box(0, -1.12, 3.3, 1.3, 0.06, 1.3, LAP)                   # lapide sul fronte
    b.box(0, 0, 4.72 + 0.22, 2.7, 2.7, 0.44, MAR2)              # cornice
    b.box(0, 0, 5.16 + 0.25, 2.0, 2.0, 0.5, MAR)
    b.box(0, 0, 5.5, 2.15, 2.15, 0.2, BRZ)                     # corona d'alloro in bronzo
    figure(b, 0, 0, 5.66, 3.3, lite("#ebe7dc"), cloak=lite("#e2ddd0"))
    b.box(0.55, -0.15, 6.4, 0.16, 0.16, 1.3, lite("#ebe7dc"))          # sciabola appoggiata
    b.export("statua-ve2-trapani.glb")


def build_tritone_trapani():
    # Fontana del Tritone (Piazza Vittorio Emanuele): vasca ottagonale di ~20 m (area OSM 561245814, lato 8 m) col bordo
    # basso in pietra grigia, acqua verde oliva, scoglio al centro con due cavalli marini impennati e il tritone.
    # Commons: "Trapani - Fontana Via Giovan Battista Fardella - panoramio" (1 e 2).
    b = Builder("TritoneTrapani")
    RIM, WAT, ROCK, MOSS, STA = lite("#b9b4a8"), lite("#6e7440"), lite("#8b8270"), lite("#5d6a3c"), lite("#d5cfc1")
    R, side = 10.3, 2 * 10.3 * math.sin(math.pi / 8)
    for k in range(8):
        a = math.pi / 8 + k * math.pi / 4                           # metà lato
        rm = R * math.cos(math.pi / 8) - 0.35
        b.box(rm * math.cos(a), rm * math.sin(a), 0.36, 0.7, side + 0.3, 0.72, RIM, rz=a)
    octagon(b, 0, 0, 0.0, R - 0.6, 0.42, WAT)
    b.cyl(0, 0, 0.42 + 0.7, 3.6, 2.2, 1.4, 9, ROCK, jitter=0.08)
    b.cyl(0.4, 0.3, 1.82 + 0.5, 2.0, 1.1, 1.0, 7, MOSS, jitter=0.1)
    for sx in (-1, 1):                                          # cavalli marini impennati verso il fronte
        cx = sx * 1.5
        b.box(cx, -0.8, 2.3, 0.9, 2.0, 0.9, STA, rz=sx * 0.25)    # corpo
        b.boxy(cx, -1.9, 3.0, 0.7, 0.8, 1.6, STA, ry=sx * 0.2)   # petto e collo
        b.box(cx, -2.3, 3.9, 0.5, 0.9, 0.55, STA)                 # testa
        b.box(cx, 0.6, 1.7, 0.55, 1.6, 0.5, STA, rz=-sx * 0.5)    # coda di pesce
    figure(b, 0, 0.4, 2.3, 2.6, STA)
    b.box(0.45, 0.35, 5.0, 0.15, 0.15, 1.0, STA)                 # braccio alzato con la conchiglia
    b.export("tritone-trapani.glb")


def build_caduti_trapani():
    # Monumento ai Caduti (Antonio Ugo, Piazza Vittorio Veneto davanti alla Questura): tre gradoni e basamento in pietra
    # chiara, gruppo in bronzo con la Vittoria alata che sorregge il caduto, alto pilastro con fregi e tripode in
    # bronzo in cima. Commons: "Monumento caduti trapaniTP.jpg" (CC0).
    b = Builder("CadutiTrapani")
    PIE, PIE2, BRZ = lite("#e0d2b0"), lite("#d3c39f"), lite("#4b4636")
    for i, (w, z) in enumerate(((6.6, 0.0), (5.6, 0.42), (4.6, 0.84))):
        b.box(0, 0, z + 0.21, w, w, 0.42, PIE2 if i % 2 else PIE)
    b.box(0, 0, 1.26 + 0.45, 3.7, 3.7, 0.9, PIE)
    b.box(0, 0.35, 2.16 + 1.1, 2.9, 2.2, 2.2, PIE2)              # dado col gruppo davanti
    b.box(0, -0.95, 2.16 + 0.12, 2.2, 0.8, 0.24, BRZ)              # base del gruppo
    b.box(0.15, -1.0, 3.3, 0.7, 0.6, 2.0, BRZ, rz=0.2)              # Vittoria
    b.box(-0.35, -1.1, 2.8, 0.55, 0.5, 1.5, BRZ, rz=-0.5)           # il caduto sorretto
    for sx in (-1, 1):
        b.boxy(sx * 1.0, -0.9, 4.3, 1.6, 0.12, 0.7, BRZ, ry=-sx * 0.45)   # ali
    b.box(0, 0.35, 4.36 + 4.3, 1.45, 1.45, 8.6, PIE)               # pilastro
    for z in (6.0, 7.0):
        b.box(0, 0.35, z, 1.65, 1.65, 0.3, PIE2)                  # fregi
    b.box(0, 0.35, 12.96 + 0.3, 1.9, 1.9, 0.6, PIE2)                # capitello
    b.box(0, 0.35, 13.56 + 0.35, 1.3, 1.3, 0.7, PIE)
    for k in range(3):                                            # tripode
        a = k * 2 * math.pi / 3
        b.box(0.45 * math.cos(a), 0.35 + 0.45 * math.sin(a), 14.26 + 0.6, 0.12, 0.12, 1.2, BRZ)
    b.cyl(0, 0.35, 15.6, 0.45, 0.65, 0.6, 10, BRZ)
    b.export("caduti-trapani.glb")


def build_ausiliatrice_trapani():
    # Chiesa di Maria Santissima Ausiliatrice (Salesiani, Via Fardella): impronta OSM 128961188 40,9 x 10,2 m. Neogotica,
    # intonaco crema su zoccolo di pietra, facciata a capanna con campanile a vela e campana, portale ogivale con lunetta
    # a mosaico blu, nicchia con la statua; fianco con finestre ogivali incorniciate. Commons: "Trapani - Via Fardella -
    # Oratorio - panoramio".
    b = Builder("AusiliatriceTrapani")
    INT, BIA, ZOC, ROOF, DARK, BLU = lite("#e3d5b8"), lite("#efe9dc"), lite("#d6d1c4"), lite("#a45d3e"), lite("#26231f"), lite("#3d5fa8")
    L, W, H = 40.4, 10.0, 13.0
    fy = -L / 2
    b.box(0, 0, H / 2, W, L, H, INT)
    b.box(0, 0, 0.6, W + 0.2, L + 0.2, 1.2, ZOC)                     # zoccolo
    b.gable_roof(0, 0.6, H, W + 0.4, L - 1.2, 2.6, ROOF, along_x=False)
    b.box(0, fy + 0.3, (H + 3.4) / 2, W + 0.6, 0.9, H + 3.4, INT)      # facciata a capanna
    b.gable_roof(0, fy + 0.3, H + 3.4, W + 0.8, 1.0, 2.2, INT, along_x=False)
    for sx in (-1, 1):
        b.box(sx * (W / 2 + 0.1), fy + 0.2, (H + 3.4) / 2, 0.8, 1.2, H + 3.4, BIA)   # paraste d'angolo
        b.ogive(sx * 3.2, fy - 0.3, 5.5, 1.2, 4.6, 0.3, DARK)                # finestre alte
    b.box(0, fy - 0.2, 3.4, 2.9, 0.5, 6.8, BIA)                            # cornice del portale
    b.box(0, fy - 0.35, 2.0, 2.0, 0.4, 4.0, DARK)
    b.ogive(0, fy - 0.3, 4.0, 2.0, 2.4, 0.42, BLU)                          # lunetta a mosaico
    b.ogive(0, fy - 0.25, 8.6, 1.3, 2.8, 0.3, BIA)                          # nicchia con la statua
    b.box(0, fy - 0.45, 9.6, 0.5, 0.4, 1.5, lite("#f4f0e6"))
    b.box(0, fy + 0.3, H + 6.0, 2.6, 1.1, 5.0, INT)                         # campanile a vela
    b.ogive(0, fy - 0.3, H + 4.4, 1.2, 2.4, 0.4, DARK)
    b.cyl(0, fy + 0.3, H + 5.2, 0.35, 0.5, 0.7, 8, lite("#6b5a3a"))                # campana
    b.gable_roof(0, fy + 0.3, H + 8.5, 2.8, 1.2, 1.6, BIA, along_x=False)
    b.box(0, fy + 0.3, H + 10.6, 0.25, 0.25, 1.4, BIA)                     # croce
    b.box(0, fy + 0.3, H + 10.8, 0.8, 0.25, 0.22, BIA)
    for y in range(-14, 19, 5):                                            # fianchi: finestre ogivali
        for sx in (-1, 1):
            b.ogive(sx * (W / 2 + 0.1), y, 2.8, 1.1, 2.4, 0.32, DARK, side=True)
    b.box(0, 0, H - 0.4, W + 0.5, L - 0.5, 0.5, BIA)                         # cornicione
    b.export("ausiliatrice-trapani.glb")


if __name__ == "__main__":
    # Senza argomenti rigenera tutto; con "-- nome ..." solo i landmark indicati (es. -- stadio palailio).
    import sys
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, fn in list(globals().items()):
        if name.startswith("build_") and callable(fn) and (not only or any(o in name for o in only)):
            fn()
    print("ALL LANDMARKS DONE.")
