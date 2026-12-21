"""Pakker Meshy-modellene til én lett fil for spillet, og én FBX for Unreal.
  - riktig størrelse (busken kommer 100 m høy fra Meshy), nedskalerte teksturer, grønnere lønn
  - lettere utgaver av trærne (<navn>_far) til skogen rundt parken
Bruk: python3 tools/blender/pack_props.py <mappe med glb-filer> src/assets/props.glb assets/unreal/props.fbx"""
import glob, io, json, os, struct, sys, tempfile
import bpy
import numpy as np
from PIL import Image

SRC, OUT, FBX = sys.argv[1:4]
HEIGHT = {'bush': 1.0, 'floodlight': 9.0}
TEX = {'oak_tree': 1024, 'maple_tree': 1024, 'bike_rack': 1024}
FAR = {'oak_tree': 0.36, 'maple_tree': 0.45}
tmp = tempfile.mkdtemp()

def texture(path, name):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n])
    bv = g['bufferViews'][g['images'][0]['bufferView']]; o = 28 + n + bv.get('byteOffset', 0)
    im = Image.open(io.BytesIO(b[o:o + bv['byteLength']])).convert('RGB')
    s = TEX.get(name, 512); im = im.resize((s, s), Image.LANCZOS)
    if name == 'maple_tree':   # gult løv -> friskt grønt, barken røres ikke
        a = np.asarray(im.convert('HSV')).astype(float)
        leaf = (a[..., 0] > 30) & (a[..., 0] < 80) & (a[..., 1] > 120)
        a[..., 0][leaf] = a[..., 0][leaf] + 13; a[..., 1][leaf] *= 0.72; a[..., 2][leaf] *= 0.62
        im = Image.fromarray(a.clip(0, 255).astype('uint8'), 'HSV').convert('RGB')
    p = os.path.join(tmp, name + '.jpg'); im.save(p, quality=84); return p

bpy.ops.wm.read_factory_settings(use_empty=True)
for path in sorted(glob.glob(os.path.join(SRC, '*.glb'))):
    name = os.path.basename(path)[:-4]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    ob = next(o for o in new if o.type == 'MESH')
    mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
    for o in new:
        if o is not ob: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    h = ob.dimensions.z
    if name in HEIGHT: ob.scale = [s * HEIGHT[name] / h for s in ob.scale]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']; bsdf.inputs['Metallic'].default_value = 0; bsdf.inputs['Roughness'].default_value = 0.85
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(texture(path, name)); t.image.pack()
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    ob.data.materials.clear(); ob.data.materials.append(m)
    ob.name = ob.data.name = name
    if name in FAR:
        f = ob.copy(); f.data = ob.data.copy(); f.name = f.data.name = name + '_far'; bpy.context.collection.objects.link(f)
        bpy.context.view_layer.objects.active = f
        d = f.modifiers.new('d', 'DECIMATE'); d.ratio = FAR[name]; bpy.ops.object.select_all(action='DESELECT'); f.select_set(True)
        bpy.ops.object.modifier_apply(modifier='d')
    if name == 'bench':
        top = [v.co.y for v in ob.data.vertices if v.co.z > 0.65]; print('benkrygg ved three-z =', -sum(top) / len(top))
for o in bpy.data.objects: print(f'{o.name:18}{sum(len(p.vertices) - 2 for p in o.data.polygons):6} trekanter', [round(x, 2) for x in o.dimensions])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_image_quality=84)
bpy.ops.export_scene.fbx(filepath=FBX, path_mode='COPY', embed_textures=True, apply_scale_options='FBX_SCALE_ALL')
