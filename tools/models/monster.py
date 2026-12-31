"""Gives the monster (a statue from Meshy) a skeleton. Run: python3 tools/models/monster.py <statue.glb> client/public/models/monster.glb"""
import io, sys
import numpy as np
from PIL import Image
from glb import Read, Write
r = Read(sys.argv[1]); p = r.j['meshes'][0]['primitives'][0]; P, N, U = (r.get(p['attributes'][k]).astype('f8') for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')); I = r.get(p['indices']).reshape(-1, 3)
im = Image.open(io.BytesIO(r.view(r.j['images'][0]['bufferView']))).convert('RGB'); T = np.asarray(im).astype('f8'); C = T[np.clip((U[:, 1] * im.height).astype(int), 0, im.height - 1), np.clip((U[:, 0] * im.width).astype(int), 0, im.width - 1)]
# He faces +z, two metres tall. name: parent, where the joint is
BONES = {'root': (None, (0, 0, 0)), 'hips': ('root', (0, 1.25, -.08)), 'spine': ('hips', (0, 1.40, -.10)), 'chest': ('spine', (0, 1.56, -.06)), 'head': ('chest', (0, 1.74, .04))}
for s, m in (('L', 1), ('R', -1)):
    BONES.update({'arm' + s: ('chest', (.235 * m, 1.70, -.01)), 'fore' + s: ('arm' + s, (.355 * m, 1.34, -.23)), 'hand' + s: ('fore' + s, (.42 * m, .97, .01)), 'claw' + s: ('hand' + s, (.44 * m, .85, .06)),
                  'leg' + s: ('hips', (.13 * m, 1.12, -.05)), 'shin' + s: ('leg' + s, (.21 * m, .59, -.03)), 'foot' + s: ('shin' + s, (.285 * m, .13, -.19))})
BONES.update({'front': ('hips', (0, 1.2, .06)), 'back': ('hips', (0, 1.2, -.2))})
names = list(BONES); at = {k: np.array(v[1], 'f8') for k, v in BONES.items()}; W = np.zeros((len(P), len(names))); col = names.index
ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
x, y, z = P.T; ax = np.abs(x); red = (C[:, 0] > C[:, 1] * 1.6) & (C[:, 0] > 45)
arm = (ax > np.interp(y, [.6, .75, 1.0, 1.2, 1.4, 1.5, 1.6, 1.8], [.40, .30, .285, .265, .235, .205, .17, .17])) & (y > .68) & (y < 1.8) & (red | (y > 1.45))
leg = ~arm & (y < .72) & (red & (ax > .1)) | (y < .16); robe = None
# Colour alone misses shaded fingertips. Below the elbows his arms, legs and robe are separate shells, so each shell goes to whichever part most of it already is
_, weld = np.unique(np.round(P, 4), axis=0, return_inverse=True); weld = weld.ravel(); lab = np.arange(weld.max() + 1); tri = weld[I][(y[I] < 1.3).all(1)]
while True:
    m = lab[tri].min(1); new = lab.copy(); np.minimum.at(new, tri.ravel(), np.repeat(m, 3)); new = new[new]
    if (new == lab).all(): break
    lab = new
for c in np.unique(lab[weld[y < 1.3]]):
    s = (lab[weld] == c) & (y < 1.3); share = np.array([(arm & s).sum(), (leg & s).sum(), (~arm & ~leg & s).sum()]) / s.sum(); k = share.argmax()
    if s.sum() > 60: print('shell', s.sum(), 'arm leg robe', share.round(2), 'height', y[s].min().round(2), y[s].max().round(2))
    if share[k] > .6: arm[s] = k == 0; leg[s] = k == 1
robe = ~arm & ~leg & (y < 1.36) & ~(red & (y > 1.2))
def chain(who, links, width):
    """Along a limb each point belongs to the joint above it, blending across the joints. A plane halfway between two bones cuts the bend."""
    left = np.ones(who.sum()); q = P[who]
    for a, b, w in zip(links, links[1:], width):
        d1 = at[b] - at[a]; k = names.index(b) + 1; nxt = links[links.index(b) + 1] if links.index(b) + 1 < len(links) else None; d2 = (at[nxt] - at[b]) if nxt else d1
        n = d1 / np.linalg.norm(d1) + d2 / np.linalg.norm(d2); n /= np.linalg.norm(n); t = ease(-w, w, (q - at[b]) @ n); W[who, col(a)] += left * (1 - t); left = left * t
    W[who, col(links[-1])] += left
body = ~arm & ~leg & ~robe; head = ease(0, .11, (y - 1.72) * .7 + (z - .03) * .9)
low = 1 - ease(1.28, 1.44, y); mid = ease(1.28, 1.44, y) * (1 - ease(1.46, 1.62, y)); top = 1 - low - mid
for k, w in (('hips', low), ('spine', mid), ('chest', top)): W[body, col(k)] = (w * (1 - head))[body]
W[body, col('head')] = head[body]
for s, m in (('L', 1), ('R', -1)):
    side = x * m > 0; chain(arm & side, ['arm' + s, 'fore' + s, 'hand' + s, 'claw' + s], [.06, .04, .035]); chain(leg & side, ['leg' + s, 'shin' + s, 'foot' + s], [.06, .04])
    # The shoulder is shared with the chest
    a = arm & side; t = ease(-.05, .09, (P[a] - at['arm' + s]) @ ((at['fore' + s] - at['arm' + s]) / np.linalg.norm(at['fore' + s] - at['arm' + s]))); W[a] *= t[:, None]; W[a, col('chest')] += 1 - t
# The robe hangs from the hips. Further down it goes more with the legs, and with a front and a back flap that swing late
t = np.clip((1.25 - y) / 1.05, 0, 1) ** .8; lr = ease(-.16, .16, x); fb = ease(-.12, .1, z)
for k, w in (('hips', 1 - t * .95), ('legL', t * .45 * lr), ('legR', t * .45 * (1 - lr)), ('front', t * .5 * fb), ('back', t * .5 * (1 - fb))): W[robe, col(k)] = w[robe]
# Points that sit on the same spot move together, and neighbours are evened out so nothing creases
_, weld = np.unique(np.round(P, 4), axis=0, return_inverse=True); weld = weld.ravel(); n = weld.max() + 1; count = np.bincount(weld)[:, None]
w = np.zeros((n, len(names))); np.add.at(w, weld, W); w /= count; e = np.unique(np.sort(np.vstack([weld[I[:, a]] for a in (0, 1)] + [weld[I[:, 1]], weld[I[:, 2]]] + [weld[I[:, 2]], weld[I[:, 0]]]).reshape(3, 2, -1).transpose(0, 2, 1).reshape(-1, 2), axis=1), axis=0); e = e[e[:, 0] != e[:, 1]]
part = np.zeros(n, int); part[weld] = arm * 1 + leg * 2 + robe * 3; same = part[e[:, 0]] == part[e[:, 1]]; same |= np.isin(part[e], (0, 1)).all(1) | np.isin(part[e], (0, 3)).all(1); e = e[same]
for _ in range(4): s = w.copy(); c = np.ones((n, 1)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c
W = w[weld]; J = np.argsort(-W, 1)[:, :4]; Q = np.take_along_axis(W, J, 1); Q /= Q.sum(1, keepdims=True); q = np.floor(Q * 255).astype(int); q[:, 0] += 255 - q.sum(1)
o = Write(); j = o.j
for k, (up, _) in BONES.items(): j['nodes'].append({'name': k, 'translation': (at[k] - (at[up] if up else 0)).tolist(), **({'children': [names.index(c) for c in names if BONES[c][0] == k]} if any(BONES[c][0] == k for c in names) else {})})
inv = np.tile(np.eye(4), (len(names), 1, 1)); inv[:, 3, :3] = [-at[k] for k in names]
buf = io.BytesIO(); im.resize((1024, 1024), Image.LANCZOS).save(buf, 'JPEG', quality=84); j['images'] = [{'bufferView': o.raw(buf.getvalue()), 'mimeType': 'image/jpeg'}]; j['textures'] = [{'source': 0}]
j['materials'] = [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .75}, 'doubleSided': True}]
j['meshes'] = [{'name': 'monster', 'primitives': [{'attributes': {'POSITION': o.put(P, 5126, use=34962, limits=True), 'NORMAL': o.put(N, 5120, True, 34962), 'TEXCOORD_0': o.put(U, 5126, use=34962), 'JOINTS_0': o.put(J, 5121, use=34962), 'WEIGHTS_0': o.put(q / 255, 5121, True, 34962)}, 'indices': o.put(I.ravel(), 5123, use=34963), 'material': 0}]}]
j['skins'] = [{'joints': list(range(len(names))), 'skeleton': 0, 'inverseBindMatrices': o.put(inv, 5126)}]; j['nodes'].append({'name': 'monster', 'mesh': 0, 'skin': 0}); j['scenes'][0]['nodes'] = [0, len(names)]
print('arm', arm.sum(), 'leg', leg.sum(), 'robe', robe.sum(), 'body', body.sum(), 'bytes', o.save(sys.argv[2])); np.savez('/tmp/mon/parts.npz', part=arm * 1 + leg * 2 + robe * 3)
