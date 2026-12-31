"""Packs the Quaternius Ultimate Modular Men into one small file: one skeleton, a few moves, and every outfit cut into head, body, legs and feet.
Run: python3 tools/models/people.py "<pack>/Individual Characters/glTF" client/public/models/people.glb"""
import sys
import numpy as np
from glb import Read, Write
WHO = ['Casual_2', 'Casual_Hoodie', 'Worker', 'Swat', 'Adventurer', 'Punk', 'Suit', 'Farmer']; MOVES = ['Idle', 'Walk', 'Run', 'Run_Back', 'Run_Left', 'Run_Right', 'Interact', 'Death', 'HitRecieve']
rs = {w: Read(f'{sys.argv[1]}/{w}.gltf') for w in WHO}; r = rs[WHO[0]]; j = r.j; joints = j['skins'][0]['joints']; name = [j['nodes'][i]['name'] for i in joints]; inv = r.get(j['skins'][0]['inverseBindMatrices']).astype('f8').reshape(-1, 4, 4).transpose(0, 2, 1)
up = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}
def local(t, q, s):
    a, b, c, d = q; m = np.eye(4); m[:3, :3] = np.array([[1 - 2 * (b * b + c * c), 2 * (a * b - c * d), 2 * (a * c + b * d)], [2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d)], [2 * (a * c - b * d), 2 * (b * c + a * d), 1 - 2 * (a * a + b * b)]]) * np.array(s); m[:3, 3] = t; return m
rest = lambda x: (x.get('translation', [0, 0, 0]), x.get('rotation', [0, 0, 0, 1]), x.get('scale', [1, 1, 1]))
def pose(clip):
    trs = {i: list(rest(x)) for i, x in enumerate(j['nodes'])}; a = next(a for a in j['animations'] if a['name'] == clip)
    for c in a['channels']: trs[c['target']['node']][('translation', 'rotation', 'scale').index(c['target']['path'])] = r.get(a['samplers'][c['sampler']]['output'])[0]
    g = {}
    def go(i): return g.setdefault(i, (go(up[i]) if i in up else np.eye(4)) @ local(*trs[i]))
    return [go(i) for i in joints]
# Fingers are frozen in the grip they have when holding a gun, then follow the wrist
finger = lambda n: n.startswith(('Index', 'Middle', 'Ring', 'Pinky', 'Thumb')); G = pose('Idle_Gun'); fix = {}
for i, n in enumerate(name):
    if finger(n): w = name.index('Wrist.' + n[-1]); fix[i] = np.linalg.inv(inv[w]) @ np.linalg.inv(G[w]) @ G[i] @ inv[i]
keep = [i for i, n in enumerate(name) if not finger(n) and not n.startswith('PT')]; new = {i: k for k, i in enumerate(keep)}
for i, n in enumerate(name):
    if finger(n): new[i] = new[name.index('Wrist.' + n[-1])]
    elif n.startswith('PT'): new[i] = new[name.index('Foot.' + n[-1])]
o = Write(); out = o.j; out['materials'] = [{'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .95}}]; clean = lambda n: n.replace('.', '')
# The bones, straightened into one tree with nothing above it
glob = {}
def world(i): return glob.setdefault(i, (world(up[i]) if i in up else np.eye(4)) @ local(*rest(j['nodes'][i])))
for i in keep:
    n = j['nodes'][joints[i]]; t, q, s = rest(n); out['nodes'].append({'name': clean(name[i]), 'translation': list(t), 'rotation': list(q), 'scale': list(s), 'children': [new[joints.index(c)] for c in n.get('children', []) if c in joints and joints.index(c) in keep]})
for n in out['nodes']:
    if not n['children']: del n['children']
roots = [k for k in range(len(keep)) if not any(k in n.get('children', []) for n in out['nodes'])]; above = world(up[joints[keep[roots[0]]]]) if joints[keep[roots[0]]] in up else np.eye(4)
out['nodes'].append({'name': 'people', 'matrix': above.T.ravel().tolist(), 'children': roots}); out['scenes'][0]['nodes'] = [len(keep)]
out['skins'] = [{'joints': list(range(len(keep))), 'inverseBindMatrices': o.put(inv[keep].transpose(0, 2, 1), 5126)}]; tris = 0
for w in WHO:
    R = rs[w]
    for x in R.j['nodes']:
        if 'mesh' not in x or x['name'] in ('Backpack', 'Pistol'): continue
        kind = x['name'].split('_')[-1].replace('Pants', 'Legs').lower(); bits = {True: [], False: []}
        for p in R.j['meshes'][x['mesh']]['primitives']:
            a = p['attributes']; P, N = R.get(a['POSITION']).astype('f8'), R.get(a['NORMAL']).astype('f8'); J, V = R.get(a['JOINTS_0']).astype(int), R.get(a['WEIGHTS_0']).astype('f8'); V /= V.sum(1, keepdims=True); m = R.j['materials'][p['material']]
            P2, N2 = np.zeros_like(P), np.zeros_like(N); H = np.hstack([P, np.ones((len(P), 1))])
            for c in range(4):
                for b in np.unique(J[:, c]):
                    s = J[:, c] == b; M = fix.get(b, np.eye(4)); P2[s] += (H[s] @ M.T)[:, :3] * V[s, c:c + 1]; N2[s] += N[s] @ M[:3, :3].T * V[s, c:c + 1]
            N2 /= np.linalg.norm(N2, axis=1, keepdims=True); J2 = np.vectorize(new.get)(J); full = np.zeros((len(P), len(keep)))
            for c in range(4): np.add.at(full, (np.arange(len(P)), J2[:, c]), V[:, c])
            J3 = np.argsort(-full, 1)[:, :4]; V3 = np.take_along_axis(full, J3, 1); V3 /= V3.sum(1, keepdims=True); J3[V3 < 1e-4] = 0
            col = np.tile(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])[:3], (len(P), 1)); bits[m['name'].startswith('Skin')].append((P2, N2, J3, V3, col, R.get(p['indices']).ravel().astype(int)))
        rows = bits[True] + bits[False]; skin = sum(len(b[0]) for b in bits[True]); base = np.cumsum([0] + [len(b[0]) for b in rows]); P, N, J, V, col = (np.vstack([b[k] for b in rows]) for k in range(5)); I = np.concatenate([b[5] + n for b, n in zip(rows, base)]); tris += len(I) // 3
        q = np.floor(V * 255).astype(int); q[:, 0] += 255 - q.sum(1)
        out['meshes'].append({'name': f'{w}:{kind}', 'extras': {'skin': skin}, 'primitives': [{'attributes': {'POSITION': o.put(P, 5126, use=34962, limits=True), 'NORMAL': o.put(N, 5120, True, 34962), 'COLOR_0': o.put(col, 5123, True, 34962), 'JOINTS_0': o.put(J, 5121, use=34962), 'WEIGHTS_0': o.put(q / 255, 5121, True, 34962)}, 'indices': o.put(I, 5123, use=34963), 'material': 0}]})
        out['nodes'].append({'name': f'{w}:{kind}', 'mesh': len(out['meshes']) - 1, 'skin': 0}); out['scenes'][0]['nodes'].append(len(out['nodes']) - 1)
for a in j['animations']:
    if a['name'] not in MOVES: continue
    A = {'name': a['name'], 'channels': [], 'samplers': []}; times = {}
    for c in a['channels']:
        i = joints.index(c['target']['node']) if c['target']['node'] in joints else -1; path = c['target']['path']
        if i not in keep or path == 'scale': continue
        s = a['samplers'][c['sampler']]; v = r.get(s['output']).astype('f8'); t = r.get(s['input']); still = np.abs(v - v[0]).max() < 1e-4
        if still and np.abs(v[0] - rest(j['nodes'][joints[i]])[('translation', 'rotation').index(path)]).max() < 1e-4: continue
        if still: v, t = v[:1], t[:1]
        key = t.tobytes(); times.setdefault(key, None)
        if times[key] is None: times[key] = o.put(t, 5126, limits=True)
        A['samplers'].append({'input': times[key], 'output': o.put(v, 5122, True) if path == 'rotation' else o.put(v, 5126)}); A['channels'].append({'sampler': len(A['samplers']) - 1, 'target': {'node': new[i], 'path': path}})
    out['animations'].append(A)
print('bones', len(keep), [clean(name[i]) for i in keep], 'roots', roots, 'triangles', tris, 'bytes', o.save(sys.argv[2]))
