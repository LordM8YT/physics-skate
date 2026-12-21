"""
Bygger ekte 3D-modeller av skatepark-elementene i Blender, ut fra tools/blender/layout.json
(målene som spillet selv bruker til kollisjon). Resultatet er én glb-fil der hver node heter
det samme som elementet i park.kit.

Modellene får:
  - avrundede kanter (bevel) og myke normaler på overgangene
  - stålkant (coping) på quarter pipes og bank, vinkeljern på ledger/bokser/trapp
  - runde/firkantede rails med stolper og fotplater
  - stålplate der rampene møter bakken
  - bakt ambient occlusion (Cycles) i vertex-farge "AO"

Bruk (Blender 4.2+ eller `pip install bpy`):
  python3 tools/blender/build_kit.py tools/blender/layout.json src/assets/park-kit.glb
  blender -b -P tools/blender/build_kit.py -- tools/blender/layout.json src/assets/park-kit.glb
"""
import json, math, sys
import bpy, bmesh
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
LAYOUT, OUT = argv[0], argv[1]
FBX = len(argv) > 2 and argv[2] == '--fbx'   # også .fbx (Unreal)
AO_SAMPLES = 24
MAX_EDGE = 0.45   # lengste kant før AO-oppdeling (meter)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Three (x, y, z) med y opp  ->  Blender (x, -z, y) med z opp. glTF-eksporten gjør det motsatte.
def W(x, y, z):
    return Vector((x, -z, y))

MATS = {}
def mat(name, color, metal=0.0, rough=0.8):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    MATS[name] = m
    return m

for n, c, me, r in [('ramp', (0.7, 0.69, 0.66), 0, 0.85), ('rampSide', (0.62, 0.61, 0.58), 0, 0.9),
                    ('concrete', (0.65, 0.64, 0.61), 0, 0.9), ('coping', (0.85, 0.87, 0.89), 0.9, 0.3),
                    ('steel', (0.16, 0.17, 0.19), 0.8, 0.35), ('rail', (0.09, 0.1, 0.11), 0.7, 0.35),
                    ('darkMetal', (0.18, 0.19, 0.21), 0.7, 0.5), ('plate', (0.6, 0.62, 0.65), 0.85, 0.45),
                    ('paint', (0.95, 0.76, 0.19), 0, 0.6), ('paintBlue', (0.18, 0.5, 0.85), 0, 0.6)]:
    mat(n, c, me, r)


def new_obj(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    for m in mats: me.materials.append(MATS[m])
    return ob


def densify(bm, on=True):
    """Deler lange kanter så den bakte skyggen får nok punkter (ikke nødvendig på smale metalldeler)."""
    for _ in range(7 if on else 0):
        long = [e for e in bm.edges if e.calc_length() > MAX_EDGE]
        if not long: break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])


def finish(ob, bevel=0.012, angle=35, smooth=True):
    """Myke normaler + avrundede kanter (bare skarpe kanter rundes, ikke selve overgangen)."""
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    if smooth:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    if bevel > 0:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle)
        b.harden_normals = True
        bpy.ops.object.modifier_apply(modifier='bevel')
    return ob


def prism(name, pts, width, pos, rotY, top_mat='ramp', side_mat='rampSide', skip_ground=True):
    """Ekstruderer en 2D-profil (lokal XY) langs Z, akkurat som profile() i park.js."""
    c, s = math.cos(rotY), math.sin(rotY)
    def P(px, py, z):
        return W(pos['x'] + px * c + z * s, pos['y'] - 0.002 + py, pos['z'] - px * s + z * c)
    bm = bmesh.new()
    n = len(pts)
    A = [bm.verts.new(P(px, py, -width / 2)) for px, py in pts]
    B = [bm.verts.new(P(px, py, width / 2)) for px, py in pts]
    # Retning: polygonet kan gå med eller mot klokka; sørg for at flatene peker ut
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    flip = area < 0
    for i in range(n):
        j = (i + 1) % n
        if skip_ground and pts[i][1] < 1e-4 and pts[j][1] < 1e-4: continue   # bunnflaten synes aldri
        q = [A[i], A[j], B[j], B[i]]
        f = bm.faces.new(q[::-1] if flip else q); f.material_index = 0
    ca = bm.faces.new(A if not flip else A[::-1]); ca.material_index = 1
    cb = bm.faces.new(B[::-1] if not flip else B); cb.material_index = 1
    bm.normal_update()
    # De to endeflatene må peke utover langs ekstruderingen
    ax = Vector(P(0, 0, 1) - P(0, 0, 0)).normalized()
    if ca.normal.dot(ax) > 0: ca.normal_flip()
    if cb.normal.dot(ax) < 0: cb.normal_flip()
    densify(bm)
    return new_obj(name, bm, [top_mat, side_mat])


def tube(name, a, b, r, m='rail', seg=16, square=False):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    if square:
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector((v.co.x * 2 * r, v.co.y * 2 * r, v.co.z * d.length))
    else:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized())
    for v in bm.verts:
        v.co = rot @ v.co + (a + b) / 2
    # Litt oppdeling langs røret, ellers blir den bakte skyggen én farge per ende
    long = [e for e in bm.edges if e.calc_length() > 1.0]
    if long: bmesh.ops.subdivide_edges(bm, edges=long, cuts=max(1, int(d.length / 1.0)))
    return new_obj(name, bm, [m])


def block(name, cx, cy, cz, sx, sy, sz, m='concrete', top=None):
    """Boks i three-koordinater (senter + størrelse). Bunnflaten fjernes."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = W(cx + v.co.x * sx, cy + v.co.z * sy, cz + v.co.y * -sz)
    bm.normal_update()
    for f in list(bm.faces):
        if f.normal.z < -0.9 and f.calc_center_median().z < 0.01: bm.faces.remove(f)
        elif top and f.normal.z > 0.9: f.material_index = 1
    densify(bm)
    return new_obj(name, bm, [m, top or m])


def strip(name, path, width, axis, thick=0.004, m='plate'):
    """Tynn plate som følger en linje (liste med punkter i three-koord.) og er `width` bred langs `axis`."""
    bm = bmesh.new()
    axis = Vector(axis).normalized()
    rows = []
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized()
        nrm = axis.cross(t).normalized()
        if nrm.y < 0: nrm = -nrm
        p = p + nrm * 0.002
        rows.append([bm.verts.new(W(*(p + axis * s * width / 2 + nrm * h))) for s in (-1, 1) for h in (0, thick)])
    for i in range(len(rows) - 1):
        r0, r1 = rows[i], rows[i + 1]
        for (a, b) in [(0, 2), (1, 3), (0, 1), (2, 3)]:
            try: bm.faces.new([r0[a], r1[a], r1[b], r0[b]])
            except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    densify(bm, False)
    return new_obj(name, bm, [m])


def profile_world(pts, pos, rotY):
    c, s = math.cos(rotY), math.sin(rotY)
    return [(pos['x'] + px * c, pos['y'] + py, pos['z'] - px * s) for px, py in pts]


def surface_run(pts):
    """Punktene som utgjør kjøreflaten: fra start til første loddrette fall / tilbake til bakken."""
    run = [pts[0]]
    for i in range(1, len(pts)):
        if abs(pts[i][0] - pts[i - 1][0]) < 1e-6: break
        run.append(pts[i])
    return run


def along(run, length, from_end=False):
    """Første/siste `length` meter av en linje."""
    seq = run[::-1] if from_end else run
    out, acc = [seq[0]], 0
    for i in range(1, len(seq)):
        seg = math.dist(seq[i], seq[i - 1])
        if acc + seg >= length:
            t = (length - acc) / seg
            out.append(tuple(seq[i - 1][k] + (seq[i][k] - seq[i - 1][k]) * t for k in range(len(seq[i]))))
            break
        out.append(seq[i]); acc += seg
    return out


def qp_points(R, H, deck, N=48):
    top = math.acos(max(-1, 1 - min(H, R) / R))
    pts = [(-R * math.sin(a), R - R * math.cos(a)) for a in (i / N * top for i in range(N + 1))]
    lipX = -R * math.sin(top)
    if H > R:
        pts.append((-R, H))
    backX = (-R if H > R else lipX) - deck
    pts += [(backX, H), (backX, 0)]
    return pts


def angle_iron(name, a, b, out, m, size=0.05, t=0.006):
    """L-profil langs en kant fra a til b (three-koord.). `out` peker ut fra boksen (horisontalt)."""
    a, b, out = Vector(a), Vector(b), Vector(out).normalized()
    up = Vector((0, 1, 0))
    parts = []
    mid, L = (a + b) / 2, (b - a).length
    d = (b - a).normalized()
    # topp-del (ligger på toppen, innover fra kanten) og side-del (ned langs siden)
    for (c, sx, sy, sz) in [(mid - out * (size / 2 - 0.001) + up * (-t / 2 + 0.001), L, t, size),
                            (mid + out * (0.001 + t / 2) - up * (size / 2 - 0.001), L, size, t)]:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            p = c + d * v.co.x * sx + up * v.co.z * sy + out * v.co.y * sz
            v.co = W(*p)
        long = [e for e in bm.edges if e.calc_length() > 1.0]
        if long: bmesh.ops.subdivide_edges(bm, edges=long, cuts=max(1, int(L / 1.0)))
        parts.append(new_obj(name, bm, [m]))
    return parts


def join(name, objs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name; ob.data.name = name
    return ob


# ------------------------------------------------------------------------------------------
layout = json.load(open(LAYOUT))
built = []
for e in layout:
    t, p, eid = e['type'], e['params'], e['id']
    parts = []
    if t == 'quarter':
        pts = qp_points(p['R'], p['H'], p['deck'])
        rot = math.pi if p['dir'] > 0 else 0
        pos = {'x': p['x0'], 'y': 0, 'z': p['z0']}
        parts.append(finish(prism(eid, pts, p['width'], pos, rot)))
        z0, w, lx, H = p['z0'], p['width'], p['lipX'], p['H']
        parts.append(finish(tube(eid, W(lx, H, z0 - w / 2), W(lx, H, z0 + w / 2), 0.033, 'coping', 20), bevel=0))
        run = profile_world(surface_run(pts), pos, rot)
        parts.append(finish(strip(eid, along(run, 0.35), w, (0, 0, 1)), bevel=0, smooth=False))
    elif t == 'profile':
        pts = [tuple(q) for q in p['pts']]
        pos = p['pos']
        parts.append(finish(prism(eid, pts, p['width'], pos, p['rotY'])))
        c, s = math.cos(p['rotY']), math.sin(p['rotY'])
        axis = (s, 0, c)
        run = profile_world(surface_run(pts), pos, p['rotY'])
        if p.get('plate'):
            parts.append(finish(strip(eid, along(run, 0.3), p['width'], axis), bevel=0, smooth=False))
        if p.get('lipPlate'):
            parts.append(finish(strip(eid, along(run, 0.25, True)[::-1], p['width'], axis), bevel=0, smooth=False))
        if p.get('coping'):
            a, b, r = p['coping']
            parts.append(finish(tube(eid, W(*a), W(*b), r + 0.01, 'coping', 20), bevel=0))
    elif t == 'box':
        cx, cz, lx, wz, h = p['cx'], p['cz'], p['lenX'], p['widZ'], p['h']
        top = 'ramp' if p['top'] == 'ramp' else None
        parts.append(finish(block(eid, cx, h / 2, cz, lx, h, wz, 'concrete', top), bevel=0.01))
        for i, sgn in enumerate((-1, 1)):
            if not p['edges'][i]: continue
            z = cz + sgn * wz / 2
            parts += [finish(o, bevel=0.002, smooth=False) for o in
                      angle_iron(eid, (cx - lx / 2, h, z), (cx + lx / 2, h, z), (0, 0, sgn), p['edge'])]
    elif t == 'stairs':
        x0, x1, zTop, sh, sd, n = p['x0'], p['x1'], p['zTop'], p['stepH'], p['stepD'], p['steps']
        topH, w, cx = sh * n, x1 - x0, (x0 + x1) / 2
        parts.append(finish(block(eid, cx, topH / 2, zTop - 2, w, topH, 4), bevel=0.01))
        fronts = [(zTop, topH)]
        for i in range(n - 1):
            hh = topH - sh * (i + 1)
            parts.append(finish(block(eid, cx, hh / 2, zTop + sd * (i + 0.5), w, hh, sd), bevel=0.01))
            fronts.append((zTop + sd * (i + 1), hh))
        for z, hh in fronts:
            parts += [finish(o, bevel=0.002, smooth=False) for o in
                      angle_iron(eid, (x0, hh, z), (x1, hh, z), (0, 0, 1), 'steel', size=0.04)]
    elif t == 'rail':
        a, b, r = Vector(p['a']), Vector(p['b']), p['r']
        sq = p['shape'] == 'square'
        parts.append(finish(tube(eid, W(*a), W(*b), r, 'rail', 20, sq), bevel=0.004 if sq else 0, angle=50))
        for tt in p['posts']:
            q = a.lerp(b, tt)
            parts.append(finish(tube(eid, W(q.x, 0, q.z), W(q.x, q.y - r * 0.6, q.z), 0.024, 'rail', 12, sq), bevel=0.003 if sq else 0, angle=50))
            parts.append(finish(block(eid, q.x, 0.005, q.z, 0.16, 0.01, 0.16, 'darkMetal'), bevel=0.002))
    elif t == 'pyramid':
        cx, cz, top, h, bl = p['cx'], p['cz'], p['top'], p['h'], p['bl']
        T, Bh = top / 2, top / 2 + bl
        bm = bmesh.new()
        tv = [bm.verts.new(W(cx + sx * T, h - 0.002, cz + sz * T)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        bv = [bm.verts.new(W(cx + sx * Bh, -0.002, cz + sz * Bh)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        bm.faces.new(tv)
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new([bv[i], bv[j], tv[j], tv[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            if f.normal.z < 0: f.normal_flip()
        densify(bm)
        parts.append(finish(new_obj(eid, bm, ['ramp']), angle=20))
        for sx, sz in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            out = Vector((sx, 0, sz))
            foot = Vector((cx, 0, cz)) + out * Bh
            up = Vector((cx, h, cz)) + out * T
            path = along([tuple(foot), tuple(up)], 0.3)
            parts.append(finish(strip(eid, path, 2 * Bh - 0.6, (abs(sz), 0, abs(sx))), bevel=0, smooth=False))
    if parts:
        built.append((eid, parts))

print('bygget', len(built), 'elementer')

# --- Bakt ambient occlusion (Cycles) -------------------------------------------------------
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.002))
ground = bpy.context.active_object; ground.name = '__ground'
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = AO_SAMPLES
if scene.world is None:
    scene.world = bpy.data.worlds.new('World')
scene.world.light_settings.distance = 0.6
all_parts = [o for _, ps in built for o in ps]
for ob in all_parts:
    ca = ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.render_color_index = ob.data.color_attributes.find('AO')
for o in bpy.context.selected_objects: o.select_set(False)
for ob in all_parts: ob.select_set(True)
bpy.context.view_layer.objects.active = all_parts[0]
scene.render.bake.target = 'VERTEX_COLORS'
bpy.ops.object.bake(type='AO')
# Litt mykere skygge (AO 0..1 -> 0.45..1), så det passer med resten av belysningen
for ob in all_parts:
    a = ob.data.color_attributes['AO']
    for d in a.data:
        v = 0.45 + 0.55 * d.color[0]
        d.color = (v, v, v, 1)
bpy.data.objects.remove(ground)

for eid, ps in built:
    join(eid, ps)

for o in scene.objects: o.select_set(True)
kw = dict(filepath=OUT, export_format='GLB', use_selection=False, export_yup=True, export_apply=True,
          export_texcoords=False, export_normals=True, export_materials='EXPORT')
props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
if 'export_vertex_color' in props: kw['export_vertex_color'] = 'ACTIVE'
else: kw['export_colors'] = True
bpy.ops.export_scene.gltf(**kw)
print('skrev', OUT)
if FBX:
    fbx = OUT.rsplit('.', 1)[0] + '.fbx'
    bpy.ops.export_scene.fbx(filepath=fbx, use_selection=False, apply_scale_options='FBX_SCALE_ALL', colors_type='LINEAR')
    print('skrev', fbx)
