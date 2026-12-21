import bpy, sys, collections
src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=src)
sc = bpy.context.scene
root = bpy.data.objects['DUSK | M4 GTS']
wheels = [o for o in sc.objects if 'Split 10 spoke' in o.name and o.type == 'EMPTY']
keep = {'Steering wheel', 'Wheel pad'}
# 1. text badges -> mesh
for o in [o for o in sc.objects if o.type == 'FONT']:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
# 2. apply modifiers, decimate the heavy panels
def tri(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for o in [o for o in sc.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('mod fail', o.name, m.name, e)
    t = tri(o)
    if t > 1200 and o.name.split('.')[0] not in keep:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = 0.35 if t > 20000 else 0.5
        bpy.ops.object.modifier_apply(modifier='dec')
# 3. join by material: body (everything not under a wheel) and each wheel group
def group_of(o):
    p = o
    while p.parent and p.parent not in wheels: p = p.parent
    return p.parent if p.parent in wheels else root
buckets = collections.defaultdict(list)
for o in [o for o in sc.objects if o.type == 'MESH']:
    if o.name.split('.')[0] in keep: continue
    mat = o.material_slots[0].material.name if o.material_slots and o.material_slots[0].material else '-'
    buckets[(group_of(o).name, mat)].append(o)
for (g, mat), objs in buckets.items():
    if len(objs) < 2: continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = (g.split(' |')[0] if g != root.name else 'Body') + ' ' + mat
meshes = [o for o in sc.objects if o.type == 'MESH']
print('meshes', len(meshes), 'tris', sum(tri(o) for o in meshes)); print('fonts', [o.name for o in meshes if 'M4' in o.name or 'GTS' in o.name or 'registration' in o.name])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_cameras=False, export_lights=False)
