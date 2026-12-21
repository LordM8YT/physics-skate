"""Gjør Meshy-figuren klar for spillet: riktig høyde, myke normaler, mindre tekstur og vekter til de fysiske kroppsdelene.
Leddene (REST) er de samme som i src/skin.js. Lager også en rigget FBX for Unreal.
Bruk: python3 tools/blender/rig_skater.py <skater.glb> src/assets/skater.glb assets/unreal/skater.fbx"""
import io, json, struct, sys, tempfile, os
import numpy as np
from PIL import Image
SRC, OUT, FBX = sys.argv[1:4]; H = 1.78
BONES = ['pelvis', 'torso', 'head', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'uArmL', 'fArmL', 'uArmR', 'fArmR']
b = open(SRC, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); B = b[28 + n:]
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(B, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
pr = g['meshes'][0]['primitives'][0]; P = acc(pr['attributes']['POSITION']).astype(float); UV = acc(pr['attributes']['TEXCOORD_0']).astype('<f4'); I = acc(pr['indices']).astype('<u4').reshape(-1, 3)
s = H / np.ptp(P[:, 1]); P = (P - [0, P[:, 1].min(), 0]) * s
# Myke normaler: samme punkt på hver side av en teksturskjøt får samme normal
_, inv = np.unique(np.round(P, 4), axis=0, return_inverse=True); inv = inv.ravel()
fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros((inv.max() + 1, 3))
for k in range(3): np.add.at(N, inv[I[:, k]], fn)
N = N[inv]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
# Vekter: myk overgang ved hvert ledd
x, y, z = P.T; ax = abs(x); st = lambda v, a, c: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (c - a), 0, 1))
W = {k: np.zeros(len(P)) for k in BONES}
arm = st(ax, 0.15, 0.25) * (y > 1.24) * (y < 1.5); head = st(y, 1.475, 1.545) * (ax < 0.14); body = (1 - arm) * (1 - head)
up = st(y, 0.92, 1.1); leg = 1 - st(y, 0.76, 0.93)
W['head'] = head * (1 - arm); W['torso'] = body * up; W['pelvis'] = body * (1 - up) * (1 - leg)
fore = st(ax, 0.40, 0.50); shin = 1 - st(y, 0.42, 0.56); foot = 1 - st(y, 0.07, 0.13)
for S, side in (('L', st(x, -0.025, 0.025)), ('R', st(-x, -0.025, 0.025))):
    W['uArm' + S] = arm * (1 - fore) * side; W['fArm' + S] = arm * fore * side
    L = body * (1 - up) * leg * side; W['thigh' + S] = L * (1 - shin); W['shin' + S] = L * shin * (1 - foot); W['foot' + S] = L * shin * foot
M = np.stack([W[k] for k in BONES], 1); M /= M.sum(1, keepdims=True)
J = np.argsort(-M, 1)[:, :4]; V = np.take_along_axis(M, J, 1); V /= V.sum(1, keepdims=True)
bv = g['bufferViews'][g['images'][0]['bufferView']]; o = bv.get('byteOffset', 0)
im = Image.open(io.BytesIO(B[o:o + bv['byteLength']])).convert('RGB').resize((1024, 1024), Image.LANCZOS); f = io.BytesIO(); im.save(f, 'JPEG', quality=86)
parts, views, accs = b'', [], []
def put(data, ct, typ, target=None, mm=None):
    global parts
    parts += b'\0' * (-len(parts) % 4); views.append({'buffer': 0, 'byteOffset': len(parts), 'byteLength': len(data), **({'target': target} if target else {})}); parts += data
    if ct: accs.append({'bufferView': len(views) - 1, 'componentType': ct[0], 'count': ct[1], 'type': typ, **(mm or {})})
    return len(accs) - 1
nv = len(P); P4 = P.astype('<f4')
at = {'POSITION': put(P4.tobytes(), (5126, nv), 'VEC3', 34962, {'min': P4.min(0).tolist(), 'max': P4.max(0).tolist()}), 'NORMAL': put(N.astype('<f4').tobytes(), (5126, nv), 'VEC3', 34962),
      'TEXCOORD_0': put(UV.tobytes(), (5126, nv), 'VEC2', 34962), 'JOINTS_0': put(J.astype('<u2').tobytes(), (5123, nv), 'VEC4', 34962), 'WEIGHTS_0': put(V.astype('<f4').tobytes(), (5126, nv), 'VEC4', 34962)}
ix = put(I.tobytes(), (5125, I.size), 'SCALAR', 34963); put(f.getvalue(), None, None)
parts += b'\0' * (-len(parts) % 4)
doc = {'asset': {'version': '2.0', 'generator': 'rig_skater.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'skater'}], 'meshes': [{'primitives': [{'attributes': at, 'indices': ix, 'material': 0}]}],
       'materials': [{'name': 'skater', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.85}}], 'textures': [{'source': 0}], 'images': [{'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'}],
       'bufferViews': views, 'accessors': accs, 'buffers': [{'byteLength': len(parts)}]}
js = json.dumps(doc).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(parts)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(parts), b'BIN\0') + parts)
print('figur', nv, 'punkter', len(I), 'trekanter', os.path.getsize(OUT) // 1024, 'kB')
# --- Rigget FBX ---
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
Q = lambda p: (p[0], -p[2], p[1])
me = bpy.data.meshes.new('skater'); me.from_pydata([Q(p) for p in P], [], I.tolist()); ob = bpy.data.objects.new('skater', me); bpy.context.collection.objects.link(ob)
ul = me.uv_layers.new(name='uv'); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); uv = UV[li].copy(); uv[:, 1] = 1 - uv[:, 1]; ul.data.foreach_set('uv', uv.ravel())
for i, k in enumerate(BONES):
    vg = ob.vertex_groups.new(name=k)
    for v in np.nonzero(M[:, i] > 0.01)[0]: vg.add([int(v)], float(M[v, i]), 'REPLACE')
m = bpy.data.materials.new('skater'); m.use_nodes = True; p = os.path.join(tempfile.mkdtemp(), 'skater.jpg'); open(p, 'wb').write(f.getvalue())
t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p); m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); me.materials.append(m)
ad = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ad); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
E = {'pelvis': ((0, .92, -.01), (0, 1.0, -.02), None), 'torso': ((0, 1.0, -.02), (0, 1.44, -.05), 'pelvis'), 'head': ((0, 1.47, -.05), (0, 1.75, 0), 'torso')}
for S, q in (('L', 1), ('R', -1)): E.update({'thigh' + S: ((q * .1, .9, -.01), (q * .145, .49, -.02), 'pelvis'), 'shin' + S: ((q * .145, .49, -.02), (q * .165, .09, -.07), 'thigh' + S), 'foot' + S: ((q * .165, .09, -.07), (q * .2, .02, .1), 'shin' + S), 'uArm' + S: ((q * .19, 1.4, -.05), (q * .45, 1.37, -.07), 'torso'), 'fArm' + S: ((q * .45, 1.37, -.07), (q * .68, 1.375, -.05), 'uArm' + S)})
for k, (a, c, par) in E.items(): e = ad.edit_bones.new(k); e.head, e.tail = Q(a), Q(c); e.parent = ad.edit_bones[par] if par else None
bpy.ops.object.mode_set(mode='OBJECT'); ob.parent = ao; ob.modifiers.new('a', 'ARMATURE').object = ao
bpy.ops.export_scene.fbx(filepath=FBX, path_mode='COPY', embed_textures=True, add_leaf_bones=False, apply_scale_options='FBX_SCALE_ALL')
