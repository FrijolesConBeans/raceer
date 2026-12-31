"""Packs Gus's BELOW-Arsenal guns into one small file: turned to point away from the holder, with 0,0,0 where the right hand closes on the grip,
a detailed and a light version of each, and smaller textures. Run: MESHOPT=<folder with meshoptimizer> python3 tools/models/guns.py <folder of .glb> client/public/models/guns.glb"""
import io, os, subprocess, sys
import numpy as np
from PIL import Image
from glb import Read, Write
# key: file, how far behind the muzzle the hand is, how high above the lowest point it is (cm), both read off a side view
GUNS = {'pistol': ('1911', 16.5, 9.1), 'revolver': ('Revolver', 22.6, 8.7), 'compact': ('Compact-SMG', 37.9, 6.8), 'smg': ('SMG', 43, 12.2), 'double': ('Double-Barrel', 81, 15), 'lmg': ('LMG', 68.8, 16.2), 'drum': ('Drum-LMG', 70.6, 19.4), 'rifle': ('Pan-LMG', 81.5, 9.7)}
# Whole pieces Gus wanted off, by where they sit in the original file: the pan with the bracket that held it, and the front sight. (x from, x to, higher than)
OFF = {'Pan-LMG': [(.12, .30, .197), (-.50, -.45, .155)]}
here = os.path.dirname(os.path.abspath(__file__)); o = Write(); j = o.j; j['images'] = []; j['textures'] = []; j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]; j['extensionsUsed'].append('EXT_texture_webp'); j['extensionsRequired'].append('EXT_texture_webp')
def fewer(P, U, I, target, error):
    open('/tmp/mesh.in', 'wb').write(np.uint32(len(P)).tobytes() + P.astype('<f4').tobytes() + U.astype('<f4').tobytes() + I.astype('<u4').tobytes()); subprocess.run(['node', f'{here}/simplify.mjs', '/tmp/mesh.in', '/tmp/mesh.out', str(target), str(error)], check=True); return np.fromfile('/tmp/mesh.out', '<u4')
def shells(P, I):
    _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); w = w.ravel(); lab = np.arange(w.max() + 1); T = w[I.reshape(-1, 3)]
    while True:
        new = lab.copy(); np.minimum.at(new, T.ravel(), np.repeat(lab[T].min(1), 3)); new = new[new]
        if (new == lab).all(): return lab[w]
        lab = new
def without(P, I, boxes):
    c = shells(P, I); gone = np.zeros(len(P), bool)
    for k in np.unique(c):
        s = c == k
        for a, b, low in boxes:
            if P[s, 0].min() > a and P[s, 0].max() < b and P[s, 1].min() > low: gone |= s
    return I.reshape(-1, 3)[~gone[I.reshape(-1, 3)].any(1)].ravel()
def picture(r, t, size, q):
    b = io.BytesIO(); Image.open(io.BytesIO(r.view(r.j['images'][r.j['textures'][t['index']]['source']]['bufferView']))).convert('RGB').resize((size, size), Image.LANCZOS).save(b, 'WEBP', quality=q, method=6)
    j['images'].append({'bufferView': o.raw(b.getvalue()), 'mimeType': 'image/webp'}); j['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(j['images']) - 1}}}); return {'index': len(j['textures']) - 1}
for key, (file, back, high) in GUNS.items():
    r = Read(f'{sys.argv[1]}/BELOW-{file}.glb'); prims = r.j['meshes'][0]['primitives']; left = min(r.get(p['attributes']['POSITION'])[:, 0].min() for p in prims); near, far, count = [], [], [0, 0]
    ends = np.vstack([r.get(p['attributes']['POSITION']) for p in prims]); ends = ends[ends[:, 0] < left + .04]; aside = (ends[:, 2].min() + ends[:, 2].max()) / 2 # the barrel goes in the middle, whatever hangs off the sides
    total = sum(r.j['accessors'][p['indices']]['count'] // 3 for p in prims)
    for p in prims:
        a = p['attributes']; P, N, U = (r.get(a[k]).astype('f8') for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); I = r.get(p['indices']).ravel(); m = r.j['materials'][p['material']]; pbr = m['pbrMetallicRoughness']; share = len(I) / 3 / total
        if file in OFF: I = without(P, I, OFF[file])
        # The muzzle was at -x. Now it is at -z, with x to the right
        P = np.stack([aside - P[:, 2], P[:, 1] - high / 100, P[:, 0] - left - back / 100], 1); N = np.stack([-N[:, 2], N[:, 1], N[:, 0]], 1)
        fine = fewer(P, U, I, 9000 * share, .02); used, fine = np.unique(fine, return_inverse=True); P, N, U = P[used], N[used], U[used]; light = fewer(P, U, fine, 2400 * share, .2)
        mat = {'name': m['name'], 'pbrMetallicRoughness': {'metallicFactor': pbr.get('metallicFactor', 1), 'roughnessFactor': pbr.get('roughnessFactor', 1)}}
        if 'baseColorFactor' in pbr: mat['pbrMetallicRoughness']['baseColorFactor'] = pbr['baseColorFactor']
        if 'baseColorTexture' in pbr: mat['pbrMetallicRoughness']['baseColorTexture'] = picture(r, pbr['baseColorTexture'], 1024, 74)
        if 'metallicRoughnessTexture' in pbr: mat['pbrMetallicRoughness']['metallicRoughnessTexture'] = picture(r, pbr['metallicRoughnessTexture'], 256, 70)
        if 'normalTexture' in m: mat['normalTexture'] = picture(r, m['normalTexture'], 512, 80)
        j['materials'].append(mat); at = {'POSITION': o.put(P, 5126, use=34962, limits=True), 'NORMAL': o.put(N, 5120, True, 34962), 'TEXCOORD_0': o.put(np.clip(U, 0, 1), 5123, True, 34962)}
        for prim, ix, k in ((near, fine, 0), (far, light, 1)): prim.append({'attributes': at, 'indices': o.put(ix, 5123, use=34963), 'material': len(j['materials']) - 1}); count[k] += len(ix) // 3
    for n, pr in ((key, near), (key + ':far', far)): j['meshes'].append({'name': n, 'primitives': pr}); j['nodes'].append({'name': n, 'mesh': len(j['meshes']) - 1}); j['scenes'][0]['nodes'].append(len(j['nodes']) - 1)
    print(key, total, '->', count)
print('bytes', o.save(sys.argv[2]))
