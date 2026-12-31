"""Gives the pawn (a statue from Meshy) a skeleton and cuts it down. Run: MESHOPT=/tmp/mo python3 tools/models/pawn.py <statue.glb> client/public/models/pawn.pack
Needs numpy, pillow, scipy, and meshoptimizer for simplify.mjs."""
import gzip, io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from glb import Read, Write
r = Read(sys.argv[1]); p = r.j['meshes'][0]['primitives'][0]; P, N, U = (r.get(p['attributes'][k]).astype('f8') for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); I = r.get(p['indices']).reshape(-1, 3).astype(int)
m = r.j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']; im = Image.open(io.BytesIO(r.view(r.j['images'][r.j['textures'][m]['source']]['bufferView']))).convert('RGB')
# He faces +z, two metres tall, standing unevenly, so left (x > 0) and right joints differ. name: parent, where the joint is
BONES = {'root': (None, (.1, 0, 0)), 'hips': ('root', (.12, 1.12, -.05)), 'spine': ('hips', (.10, 1.30, -.03)), 'chest': ('spine', (.07, 1.48, -.03)), 'head': ('chest', (.03, 1.70, .07))}
for s, v in (('R', ((-.11, 1.60, -.08), (-.05, 1.44, -.32), (-.27, 1.32, -.02), (-.34, 1.20, .08), (.04, 1.06, -.05), (-.04, .81, .01), (.07, .60, -.20), (.08, .15, -.17))),
             ('L', ((.25, 1.60, .08), (.28, 1.22, .14), (.22, .96, .19), (.18, .83, .20), (.23, 1.06, 0), (.30, .83, .12), (.27, .56, -.06), (.28, .14, -.01)))):
    for k, up, at_ in zip(('arm', 'fore', 'hand', 'claw', 'leg', 'shin', 'hock', 'foot'), ('chest', 'arm', 'fore', 'hand', 'hips', 'leg', 'shin', 'hock'), v): BONES[k + s] = (up if up in BONES else up + s, at_)
names = list(BONES); col = names.index; at = {k: np.array(v[1], 'f8') for k, v in BONES.items()}
ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def welded(P, I):
    _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); w = w.ravel(); t = w[I]; e = np.unique(np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); return w, e[e[:, 0] != e[:, 1]]
weld, e = welded(P, I); n = weld.max() + 1; V = np.zeros((n, 3)); V[weld] = P
graph = coo_matrix((np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) + 1e-9, (e[:, 0], e[:, 1])), (n, n)).tocsr()
def off(pts):
    """How far each point is from the line through these joints."""
    best = np.full(n, 9.)
    for a, b in zip(pts, pts[1:]): d = b - a; t = np.clip((V - a) @ d / (d @ d), 0, 1); best = np.minimum(best, np.linalg.norm(V - a - t[:, None] * d, axis=1))
    return best
# The hanging hand is right beside the thigh, so arms and legs are found by walking along the skin from their tips, never across the gap
def flood(seed, chain_, spare, wide, free=0):
    pts = [at[k] for k in chain_]; d = dijkstra(graph, False, np.flatnonzero(seed), min_only=True); long = sum(np.linalg.norm(b - a) for a, b in zip(pts, pts[1:]))
    return np.where((d < long + spare) & ((off(pts) < wide) | (d < free)), d - long, np.inf)
x, y, z = V.T; limbs = {}
for s in 'LR':
    limbs['arm' + s] = flood(np.linalg.norm(V - at['claw' + s], axis=1) < .06, [k + s for k in ('arm', 'fore', 'hand', 'claw')], .2, .1, .3)
    limbs['leg' + s] = flood((y < .03) & ((x > .18) == (s == 'L')), [k + s for k in ('leg', 'shin', 'hock', 'foot')], .4, .2)
    limbs['leg' + s][y > 1.12] = np.inf
D = np.array(list(limbs.values())); who = np.where(np.isfinite(D.min(0)), D.argmin(0), -1); mine = {k: who == i for i, k in enumerate(limbs)}
mine['legL'] |= (who < 0) & (y < .25) & (x > .18); mine['legR'] |= (who < 0) & (y < .25) & (x <= .18)
W = np.zeros((n, len(names)))
def chain(sel, links, width):
    """Along a limb each point belongs to the joint above it, blending across the joints. A plane halfway between two bones cuts the bend."""
    left = np.ones(sel.sum()); q = V[sel]
    for i, (a, b, w) in enumerate(zip(links, links[1:], width)):
        d1 = at[b] - at[a]; d2 = at[links[i + 2]] - at[b] if i + 2 < len(links) else d1
        h = d1 / np.linalg.norm(d1) + d2 / np.linalg.norm(d2); h /= np.linalg.norm(h); t = ease(-w, w, (q - at[b]) @ h); W[sel, col(a)] += left * (1 - t); left = left * t
    W[sel, col(links[-1])] += left
body = who < 0; body &= ~(mine['legL'] | mine['legR']); head = ease(0, .1, (y - 1.71) * .7 + (z - .07) * .9)
low = 1 - ease(1.24, 1.36, y); top = ease(1.42, 1.54, y)
for k, w in (('hips', low), ('spine', 1 - low - top), ('chest', top)): W[body, col(k)] = (w * (1 - head))[body]
W[body, col('head')] = head[body]
def share(sel, first, second, into, a, b):
    """The top of a limb is shared with the trunk."""
    d = at[second] - at[first]; t = ease(a, b, (V[sel] - at[first]) @ (d / np.linalg.norm(d))); t = 1 - (1 - t) * W[sel, col(first)]  # only the first bone's own: a hand held back past the shoulder stays a hand
    W[sel] *= t[:, None]; W[sel, col(into)] += 1 - t
for s in 'LR':
    chain(mine['arm' + s], [k + s for k in ('arm', 'fore', 'hand', 'claw')], [.06, .045, .03]); share(mine['arm' + s], 'arm' + s, 'fore' + s, 'chest', -.05, .11)
    chain(mine['leg' + s], [k + s for k in ('leg', 'shin', 'hock', 'foot')], [.06, .05, .05]); share(mine['leg' + s], 'leg' + s, 'shin' + s, 'hips', -.07, .1)
# Cut down. The points that stay are some of the old ones, so they keep their weights
with tempfile.TemporaryDirectory() as tmp:
    a, b = os.path.join(tmp, 'in'), os.path.join(tmp, 'out'); open(a, 'wb').write(np.uint32(len(P)).tobytes() + P.astype('<f4').tobytes() + U.astype('<f4').tobytes() + I.astype('<u4').tobytes())
    subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'simplify.mjs'), a, b, '5000', '0.05'], check=True, env={'MESHOPT': '/tmp/mo', **os.environ}); I = np.fromfile(b, '<u4').reshape(-1, 3).astype(int)
used, I = np.unique(I, return_inverse=True); I = I.reshape(-1, 3); P, N, U, W = P[used], N[used], U[used], W[weld[used]]; part = (who + 1)[weld[used]]
# Points that sit on the same spot move together, and neighbours are evened out so nothing creases
weld, e = welded(P, I); n = weld.max() + 1; w = np.zeros((n, len(names))); np.add.at(w, weld, W); w /= np.bincount(weld)[:, None]; kind = np.zeros(n, int); kind[weld] = part; e = e[(kind[e[:, 0]] == kind[e[:, 1]]) | (kind[e] == 0).any(1)]
for _ in range(2): s = w.copy(); c = np.ones((n, 1)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c
W = w[weld]; J = np.argsort(-W, 1)[:, :4]; Q = np.take_along_axis(W, J, 1); Q /= Q.sum(1, keepdims=True); q = np.floor(Q * 255).astype(int); q[:, 0] += 255 - q.sum(1)
# Centred under the hips, so he turns about himself
mid = np.array((.1, 0, 0)); P = P - mid; at = {k: v - mid for k, v in at.items()}
o = Write(); j = o.j
for k, (up, _) in BONES.items(): j['nodes'].append({'name': k, 'translation': (at[k] - (at[up] if up else 0)).tolist(), **({'children': [col(c) for c in names if BONES[c][0] == k]} if any(BONES[c][0] == k for c in names) else {})})
inv = np.tile(np.eye(4), (len(names), 1, 1)); inv[:, 3, :3] = [-at[k] for k in names]
buf = io.BytesIO(); im.resize((1024, 1024), Image.LANCZOS).save(buf, 'JPEG', quality=84); j['images'] = [{'bufferView': o.raw(buf.getvalue()), 'mimeType': 'image/jpeg'}]; j['textures'] = [{'source': 0}]
j['materials'] = [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .75}, 'doubleSided': True}]
j['meshes'] = [{'name': 'pawn', 'primitives': [{'attributes': {'POSITION': o.put(P, 5126, use=34962, limits=True), 'NORMAL': o.put(N, 5120, True, 34962), 'TEXCOORD_0': o.put(U, 5126, use=34962), 'JOINTS_0': o.put(J, 5121, use=34962), 'WEIGHTS_0': o.put(q / 255, 5121, True, 34962)}, 'indices': o.put(I.ravel(), 5123, use=34963), 'material': 0}]}]
j['skins'] = [{'joints': list(range(len(names))), 'skeleton': 0, 'inverseBindMatrices': o.put(inv, 5126)}]; j['nodes'].append({'name': 'pawn', 'mesh': 0, 'skin': 0}); j['scenes'][0]['nodes'] = [0, len(names)]
with tempfile.TemporaryDirectory() as tmp: f = os.path.join(tmp, 'glb'); o.save(f); open(sys.argv[2], 'wb').write(gzip.compress(open(f, 'rb').read(), 9, mtime=0))
print('triangles', len(I), 'points', len(P), 'pack bytes', os.path.getsize(sys.argv[2]), {k: int(v.sum()) for k, v in mine.items()})
