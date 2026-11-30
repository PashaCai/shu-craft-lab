"""Build the non-rotational lacquer models for 蜀作 · 髹 and export GLB + preview renders.
Run: blender --background --factory-startup --python make_models.py -- <out_models_dir> <out_preview_dir>
Units: 1 Blender unit = 1 cm. Z up in Blender (glTF exporter converts to Y up).
"""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT, PREV = argv[0], argv[1]
os.makedirs(OUT, exist_ok=True); os.makedirs(PREV, exist_ok=True)
random.seed(7)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

def mat(name, rgb, rough=0.4, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*rgb, 1)
    return m

def revolve_surface(name, nu, profile_of_u, close_start=True, close_end=True, mat_index_of_seg=None):
    """profile_of_u(u) -> list of (x, y, z) points; first/last may be axis points (closed)."""
    bm = bmesh.new()
    profiles = [profile_of_u(2 * math.pi * i / nu) for i in range(nu)]
    m = len(profiles[0])
    start = 1 if close_start else 0
    end = m - 1 if close_end else m
    rings = []
    for i in range(nu):
        rings.append([bm.verts.new(profiles[i][k]) for k in range(start, end)])
    pole_a = bm.verts.new(profiles[0][0]) if close_start else None
    pole_b = bm.verts.new(profiles[0][-1]) if close_end else None
    bm.verts.ensure_lookup_table()
    nring = end - start
    for i in range(nu):
        j = (i + 1) % nu
        for k in range(nring - 1):
            f = bm.faces.new((rings[i][k], rings[j][k], rings[j][k + 1], rings[i][k + 1]))
            if mat_index_of_seg: f.material_index = mat_index_of_seg(k + start)
        if close_start:
            f = bm.faces.new((pole_a, rings[j][0], rings[i][0]))
            if mat_index_of_seg: f.material_index = mat_index_of_seg(0)
        if close_end:
            f = bm.faces.new((rings[i][-1], rings[j][-1], pole_b))
            if mat_index_of_seg: f.material_index = mat_index_of_seg(m - 2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob

def select_only(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

def smart_uv(ob, margin=0.012):
    select_only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')

def shade(ob, angle=50):
    select_only(ob)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))

def export(ob, fname):
    select_only(ob)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname), export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT')

def uv_stats(ob):
    me = ob.data
    uvl = me.uv_layers.active.data
    ratios = []
    for p in me.polygons:
        a3 = p.area
        pts = [uvl[li].uv for li in p.loop_indices]
        a2 = 0.0
        for i in range(1, len(pts) - 1):
            a2 += abs((pts[i] - pts[0]).cross(pts[i + 1] - pts[0])) / 2
        if a3 > 1e-6 and a2 > 0: ratios.append(a2 / a3)
    ratios.sort()
    med = ratios[len(ratios) // 2]
    spread = ratios[int(len(ratios) * 0.95)] / max(ratios[int(len(ratios) * 0.05)], 1e-9)
    used = sum(abs((Vector(uvl[p.loop_indices[i]].uv) - Vector(uvl[p.loop_indices[0]].uv)).cross(
        Vector(uvl[p.loop_indices[i + 1]].uv) - Vector(uvl[p.loop_indices[0]].uv))) / 2
        for p in me.polygons for i in range(1, len(p.loop_indices) - 1))
    return f'faces={len(me.polygons)} uv_used={used:.2f} density_spread_p5_p95={spread:.2f}'

def preview(ob, fname, checker=False, elev=28, azim=35):
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    scn.display.shading.light = 'STUDIO'
    scn.display.shading.color_type = 'TEXTURE' if checker else 'MATERIAL'
    scn.display.shading.show_cavity = True
    scn.display.shading.show_shadows = True
    scn.render.resolution_x, scn.render.resolution_y = 900, 640
    scn.render.film_transparent = False
    world = bpy.data.worlds.new('w'); scn.world = world
    world.color = (0.93, 0.91, 0.87)
    if checker:
        img = bpy.data.images.new('grid', 1024, 1024); img.generated_type = 'COLOR_GRID'
        cm = bpy.data.materials.new('checker'); cm.use_nodes = True
        tex = cm.node_tree.nodes.new('ShaderNodeTexImage'); tex.image = img
        cm.node_tree.links.new(tex.outputs['Color'], cm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        saved = [s.material for s in ob.material_slots]
        for s in ob.material_slots: s.material = cm
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    center = sum(bb, Vector()) / 8
    size = max((max(v[i] for v in bb) - min(v[i] for v in bb)) for i in range(3))
    cam_data = bpy.data.cameras.new('cam'); cam_data.lens = 70
    cam = bpy.data.objects.new('cam', cam_data); scn.collection.objects.link(cam)
    d = size * 2.6
    e, a = math.radians(elev), math.radians(azim)
    cam.location = center + Vector((d * math.cos(e) * math.sin(a), -d * math.cos(e) * math.cos(a), d * math.sin(e)))
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scn.camera = cam
    scn.render.filepath = os.path.join(PREV, fname)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    if checker:
        for s, m in zip(ob.material_slots, saved): s.material = m

report = []

# ---------------------------------------------------------------- 元宝 yuanbao (paintable carrier)
reset()
A_RIM, B_RIM = 4.0, 2.3
def R_ell(u):
    return 1.0 / math.sqrt((math.cos(u) / A_RIM) ** 2 + (math.sin(u) / B_RIM) ** 2)
def zr(u):
    return 1.8 + 1.85 * abs(math.cos(u)) ** 3.0      # low sides, high curled ends
def yb_profile(u):
    R, z_rim = R_ell(u), zr(u)
    ca, sa = math.cos(u), math.sin(u)
    end = abs(math.cos(u)) ** 3                      # 0 at sides, 1 at the two ends
    pts = [(0.0, 0.0)]
    for k in range(1, 8):                            # flat oval bottom
        s = 0.68 * k / 7; pts.append((s, 0.0))
    pts += [(0.72, 0.03), (0.75, 0.12)]              # rounded foot edge
    for k in range(1, 15):                           # outer wall, flaring like a boat
        w = k / 14
        s = 0.75 + (0.30 + 0.1 * end) * w ** 1.3
        z = 0.12 + (z_rim - 0.12) * w
        pts.append((s, z))
    lip = 1.05 + 0.1 * end
    pts += [(lip + 0.04, z_rim + 0.12), (lip + 0.01, z_rim + 0.27), (lip - 0.07, z_rim + 0.25), (lip - 0.12, z_rim + 0.1)]
    z_in = z_rim + 0.05
    s_in = lip - 0.12
    for k in range(1, 13):                           # inner slope down to the saddle
        w = k / 12
        s = s_in * (1 - w)
        z = z_in - (z_in - 1.55) * smoothstep(0, 1, w)
        pts.append((s, z))
    return [(s * R * ca, s * R * sa, z) for s, z in pts]
body = revolve_surface('yuanbao', 128, yb_profile)
bpy.ops.mesh.primitive_uv_sphere_add(segments=72, ring_count=36, radius=1.0, location=(0, 0, 1.85))
dome = bpy.context.active_object
dome.scale = (2.0, 1.5, 1.85)
bpy.ops.object.transform_apply(scale=True)
select_only(body)
mod = body.modifiers.new('u', 'BOOLEAN'); mod.operation = 'UNION'; mod.object = dome; mod.solver = 'EXACT'
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.data.objects.remove(dome)
# light cleanup
bm = bmesh.new(); bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(body.data); bm.free()
body.data.materials.append(mat('lacquer', (0.66, 0.2, 0.17), 0.35))
shade(body, 40)
smart_uv(body, 0.01)
report.append('yuanbao: ' + uv_stats(body))
export(body, 'yuanbao.glb')
preview(body, 'yuanbao.png')
preview(body, 'yuanbao-uv.png', checker=True)
preview(body, 'yuanbao-top.png', elev=70, azim=10)

# ---------------------------------------------------------------- 耳杯 ear cup (history)
reset()
EA, EB = 6.2, 4.0
def ec_R(u):
    return 1.0 / math.sqrt((math.cos(u) / EA) ** 2 + (math.sin(u) / EB) ** 2)
EC_PROFILE = [(0, 0), (0.5, 0), (0.56, 0.1), (0.66, 0.55), (0.8, 1.6), (0.92, 2.9), (0.99, 3.75),
              (1.0, 3.95), (0.985, 4.05), (0.962, 3.95),                       # lip (index 9 = last outer)
              (0.94, 3.6), (0.88, 2.8), (0.76, 1.6), (0.6, 0.62), (0.45, 0.42), (0, 0.38)]
INNER_START = 9
def ec_profile(u):
    R = ec_R(u); ca, sa = math.cos(u), math.sin(u)
    return [(s * R * ca, s * R * sa, z) for s, z in EC_PROFILE]
cup = revolve_surface('earcup', 128, ec_profile, mat_index_of_seg=lambda k: 1 if k >= INNER_START else 0)
cup.data.materials.append(mat('outer', (0.035, 0.03, 0.028), 0.3))
cup.data.materials.append(mat('inner', (0.55, 0.12, 0.09), 0.3))
# ears: crescent plates on the long sides (±y)
ears = []
for side in (1, -1):
    bm = bmesh.new()
    n = 40
    top, bot = [], []
    poly = []
    for k in range(n + 1):                       # outer arc
        t = -1 + 2 * k / n
        x = 3.3 * t
        y = side * (EB * math.sqrt(max(0, 1 - (x / EA) ** 2)) + 1.75 * (1 - t * t) ** 0.55 + 0.04)
        poly.append((x, y))
    for k in range(n, -1, -1):                   # inner arc (sits on the lip, slightly inside the rim)
        t = -1 + 2 * k / n
        x = 3.3 * t
        y = side * (EB * 0.975 * math.sqrt(max(0, 1 - (x / EA) ** 2)))
        poly.append((x, y))
    def ztop(x, y):
        rim_y = EB * math.sqrt(max(0, 1 - (x / EA) ** 2))
        return 4.05 + 0.18 * max(0.0, abs(y) - rim_y) / 1.6   # flush with the lip, gently lifting outward
    vt = [bm.verts.new((x, y, ztop(x, y))) for x, y in poly]
    vb = [bm.verts.new((x, y, ztop(x, y) - 0.26)) for x, y in poly]
    ft = bm.faces.new(vt); fb = bm.faces.new(list(reversed(vb)))
    for i in range(len(poly)):
        j = (i + 1) % len(poly)
        bm.faces.new((vt[i], vb[i], vb[j], vt[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[ft, fb])
    me = bpy.data.meshes.new('ear'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('ear', me); bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(cup.data.materials[0])
    ears.append(ob)
select_only(cup)
for e in ears: e.select_set(True)
bpy.context.view_layer.objects.active = cup
bpy.ops.object.join()
shade(cup, 35)
smart_uv(cup)
report.append('earcup: ' + uv_stats(cup))
export(cup, 'earcup.glb')
preview(cup, 'earcup.png')

# ---------------------------------------------------------------- 漆弓 bow (history)
reset()
bm = bmesh.new()
N, SEG, L = 160, 18, 64.0
rings = []
for i in range(N + 1):
    t = i / N
    x = (t - 0.5) * L
    z = 7.5 * (1 - (2 * t - 1) ** 2) - 1.2 * (abs(2 * t - 1) ** 6)      # gentle arc, slight recurve at tips
    # tangent for frame
    dt = 1e-3
    x2 = (t + dt - 0.5) * L; z2 = 7.5 * (1 - (2 * (t + dt) - 1) ** 2) - 1.2 * (abs(2 * (t + dt) - 1) ** 6)
    tan = Vector((x2 - x, 0, z2 - z)).normalized()
    nrm = Vector((-tan.z, 0, tan.x)); bin_ = Vector((0, 1, 0))
    r = 0.95 * (1 - 0.62 * abs(2 * t - 1) ** 1.4)
    if abs(t - 0.5) < 0.07: r *= 1.22 - 0.22 * (abs(t - 0.5) / 0.07) ** 2   # grip
    ring = []
    for s in range(SEG):
        a = 2 * math.pi * s / SEG
        off = nrm * math.cos(a) * r * 0.82 + bin_ * math.sin(a) * r      # slightly flattened D section
        ring.append(bm.verts.new(Vector((x, 0, z)) + off))
    rings.append(ring)
for i in range(N):
    for s in range(SEG):
        s2 = (s + 1) % SEG
        bm.faces.new((rings[i][s], rings[i][s2], rings[i + 1][s2], rings[i + 1][s]))
for ring in (rings[0], rings[-1]):
    c = bm.verts.new(sum((v.co for v in ring), Vector()) / SEG)
    for s in range(SEG):
        bm.faces.new((ring[s], ring[(s + 1) % SEG], c))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('bow'); bm.to_mesh(me); bm.free()
bow = bpy.data.objects.new('bow', me); bpy.context.scene.collection.objects.link(bow)
bow.data.materials.append(mat('lacquer', (0.09, 0.05, 0.035), 0.45))
shade(bow, 60)
smart_uv(bow)
report.append('bow: ' + uv_stats(bow))
export(bow, 'bow.glb')
preview(bow, 'bow.png', elev=15, azim=10)

# ---------------------------------------------------------------- 金沙残片 fragment (history)
reset()
RC = 9.0
bm = bmesh.new()
# broken-shard outline in flat (arc length, z) space: a few big straight-ish breaks with small chips
corners = []
for k in range(9):
    a = 2 * math.pi * (k + random.uniform(-0.25, 0.25)) / 9
    rr = random.uniform(2.4, 3.8)
    corners.append((rr * 1.1 * math.cos(a), 4.0 + rr * 0.9 * math.sin(a)))
outline = []
for i in range(len(corners)):
    (x1, z1), (x2, z2) = corners[i], corners[(i + 1) % len(corners)]
    steps = 10
    for s in range(steps):
        t = s / steps
        nx, nz = -(z2 - z1), (x2 - x1)
        ln = math.hypot(nx, nz) or 1
        chip = 0.08 * math.sin(t * math.pi * random.randint(2, 4)) + random.uniform(-0.05, 0.05)
        outline.append((x1 + (x2 - x1) * t + nx / ln * chip, z1 + (z2 - z1) * t + nz / ln * chip))
bm.free()
# cookie cutter: a prism extruded from the outline
cb = bmesh.new()
lo = [cb.verts.new((x, z, -1)) for x, z in outline]
hi = [cb.verts.new((x, z, 1)) for x, z in outline]
cb.faces.new(list(reversed(lo))); cb.faces.new(hi)
for i in range(len(outline)):
    j = (i + 1) % len(outline)
    cb.faces.new((lo[i], lo[j], hi[j], hi[i]))
bmesh.ops.recalc_face_normals(cb, faces=cb.faces)
cme = bpy.data.meshes.new('cutter'); cb.to_mesh(cme); cb.free()
cutter = bpy.data.objects.new('cutter', cme); bpy.context.scene.collection.objects.link(cutter)
# dense flat plate, intersected with the cutter -> clean grid interior, clean broken edge
bpy.ops.mesh.primitive_grid_add(x_subdivisions=140, y_subdivisions=140, size=10, location=(0, 4.0, 0))
frag = bpy.context.active_object
bpy.ops.object.transform_apply(location=True)
mod = frag.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'INTERSECT'; mod.object = cutter; mod.solver = 'EXACT'
select_only(frag)
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.data.objects.remove(cutter)
for v in frag.data.vertices:                         # wrap the flat shard onto a gently curved bowl wall
    s, z = v.co.x, v.co.y
    th = s / RC
    r = RC - 0.6 * ((z - 4) / 4) ** 2
    v.co = Vector((r * math.sin(th), -r * math.cos(th), z))
frag.name = 'fragment'
frag.data.materials.append(mat('paint', (0.5, 0.1, 0.07), 0.55))
frag.data.materials.append(mat('core', (0.16, 0.1, 0.07), 0.9))
sol = frag.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.4; sol.material_offset_rim = 1; sol.use_rim = True
select_only(frag)
bpy.ops.object.modifier_apply(modifier=sol.name)
# move to origin, lay it on its back like a find
bb = [Vector(c) for c in frag.bound_box]
ctr = sum(bb, Vector()) / 8
for v in frag.data.vertices: v.co -= ctr
shade(frag, 30)
smart_uv(frag)
report.append('fragment: ' + uv_stats(frag))
export(frag, 'fragment.glb')
preview(frag, 'fragment.png', elev=20, azim=0)

with open(os.path.join(PREV, 'report.txt'), 'w', encoding='utf-8') as f:
    f.write('\n'.join(report))
print('\n'.join(report))
