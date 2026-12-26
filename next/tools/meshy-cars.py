"""Turns Gus's Meshy Mustang and Jeep (each split into nine parts) into the cars the game wants.
    python3 next/tools/meshy-cars.py mustang Mustang-widebody-parts.glb      writes models/mustang.glb      (jeep Jeep-widebody-parts.glb: models/jeep.glb)
    node next/tools/lite-models.mjs drive mustang && node next/tools/lite-models.mjs lite mustang
    python3 next/tools/meshy-cars.py mustang Mustang-widebody-parts.glb shade      puts the paint's fine detail on models/drive/mustang.glb
    node next/tools/pack.mjs models/mustang.glb models/drive/mustang.glb models/lite/mustang.glb
Meshy's split lost the smooth shading, so mend() works it out again. After that it goes as in c5-widebody.py: cut along the painted colours, new tyres and brakes."""
import sys
from pathlib import Path
from meshy_kit import *
from scipy.ndimage import map_coordinates

CAR, FILE = sys.argv[1], Path(sys.argv[2]); S = 2048; JEEP = CAR == 'jeep'
LENGTH, LIFT, TYRE = (4.85, .05, .352) if JEEP else (4.65, .05, .33)  # metres; how much higher the body sits than in the file; wheel radius
HUB = {'F': (.865, 1.473), 'R': (.870, -1.457)} if JEEP else {'F': (.865, 1.313), 'R': (.890, -1.277)}  # x and z of the wheel centres
LIPX = {'F': 1.032, 'R': 1.039} if JEEP else {'F': 1.022, 'R': 1.057}  # how far out the tyres come
PARTS = ['RL', 'RR', 'lamp', 'hood', 'fender', 'fender', 'FL', 'FR', 'body']; WHEELS = (0, 1, 6, 7)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# ---- Read. Faces without a place in the texture are the lids Meshy put on its cuts: they go, and the skin is whole again.
raw = FILE.read_bytes(); size = struct.unpack('<I', raw[12:16])[0]; gltf, blob = json.loads(raw[20:20 + size]), raw[28 + size:]
def accessor(i):
    a = gltf['accessors'][i]; v = gltf['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    return np.frombuffer(blob, {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
V, UV, F, part = [], [], [], []
for k, mesh in enumerate(gltf['meshes']):
    p = mesh['primitives'][0]; f = accessor(p['indices']).reshape(-1, 3).astype(int); F.append(f + sum(map(len, V))); V.append(accessor(p['attributes']['POSITION'])); UV.append(accessor(p['attributes']['TEXCOORD_0'])); part += [k] * len(f)
V, UV, F, part = np.concatenate(V).astype(float), np.concatenate(UV).astype(float), np.concatenate(F), np.array(part)
V = np.c_[V[:, 2], V[:, 1], -V[:, 0]] * LENGTH / np.ptp(V[:, 0]); V[:, 1] -= V[:, 1].min()  # x to the left, y up, z forwards
skin = np.ptp(UV[F], axis=1).max(1) > 1e-6; F, part = F[skin], part[skin]; UV = UV[F]
_, first, same = np.unique(np.round(V * 5e3).astype(int), axis=0, return_index=True, return_inverse=True); P, F = V[first], same.ravel()[F]
def picture(kind):
    m = gltf['materials'][0]; i = m['normalTexture'] if kind == 'normal' else m['pbrMetallicRoughness'][kind]; v = gltf['bufferViews'][gltf['images'][gltf['textures'][i['index']]['source']]['bufferView']]
    return cv2.imdecode(np.frombuffer(blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']], np.uint8), 1)[:, :, ::-1].astype(np.float32)
A, M = picture('baseColorTexture'), picture('metallicRoughnessTexture')

# ---- Mend: the direction of the surface at every spot of the texture
def mend():
    un = normals(P, F); N = np.zeros_like(P)
    for k in range(3):
        a, b = unit(P[F[:, (k + 1) % 3]] - P[F[:, k]]), unit(P[F[:, (k + 2) % 3]] - P[F[:, k]]); w = un * np.arccos(np.clip((a * b).sum(1), -1, 1))[:, None]
        for j in range(3): N[:, j] += np.bincount(F[:, k], w[:, j], len(P))
    N = unit(N); T = picture('normal') / 127.5 - 1; field, pos, have, which = np.zeros((S, S, 3), np.float32), np.zeros((S, S, 3), np.float32), np.zeros((S, S), bool), np.full((S, S), -1)
    for t in range(len(F)):
        h = spots(UV[t], S, .8)
        if h is None: continue
        y, x, b, c, _, _ = h; b, c = b[:, None], c[:, None]; p, q = P[F[t]], N[F[t]]; n = unit(q[0] * (1 - b - c) + q[1] * b + q[2] * c)
        e1, e2 = p[1] - p[0], p[2] - p[0]; (ax, ay), (bx, by) = UV[t][1] - UV[t][0], UV[t][2] - UV[t][0]; d = ax * by - ay * bx
        if abs(d) < 1e-14: continue
        du, dv = (e1 * by - e2 * ay) / d, (e2 * ax - e1 * bx) / d; m = T[y, x]
        field[y, x] = unit(unit(du - n * (n @ du)[:, None]) * m[:, :1] + unit(-dv - n * (n @ -dv)[:, None]) * m[:, 1:2] + n * m[:, 2:]); pos[y, x] = p[0] * (1 - b - c) + p[1] * b + p[2] * c; have[y, x] = True; which[y, x] = part[t]
    only = lambda a: np.where(have[..., None], unit(a), 0).astype(np.float32)
    f = field
    for colour, space, d in ((.16, 9, 21), (.12, 9, 21), (.08, 14, 31)): f = only(cv2.bilateralFilter(f, d, colour, space))
    # wide, gentle swells on big panels: smoothed at a quarter size, never across an edge
    q = S // 4; full = cv2.resize(have.astype(np.float32), (q, q), interpolation=cv2.INTER_AREA); low = unit(cv2.resize(f, (q, q), interpolation=cv2.INTER_AREA)).astype(np.float32); low[full < .5] = 0
    for _ in range(6): low = cv2.bilateralFilter(low, 31, .15, 12); low = np.where(full[..., None] >= .5, unit(low), 0).astype(np.float32)
    near = cv2.GaussianBlur((cv2.erode((cv2.resize(full, (S, S)) > .98).astype(np.uint8), np.ones((9, 9))) > 0).astype(np.float32), (0, 0), 3)[..., None]; f = only(f * (1 - near) + cv2.resize(low, (S, S)) * near)
    # where the surface really turns (panel gaps, badges, meshes) the sharp one stays
    keep = np.clip((np.linalg.norm(field - f, axis=2) - .15) / .12, 0, 1); _, piece, about, _ = cv2.connectedComponentsWithStats((keep > .3).astype(np.uint8)); keep[(np.maximum(about[:, 2], about[:, 3]) < 45)[piece]] = 0  # pits and pimples are too small to be a detail
    keep = cv2.GaussianBlur(keep, (0, 0), 1)[..., None]; f = only(f * (1 - keep) + only(cv2.GaussianBlur(field, (0, 0), 1.1)) * keep)
    X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
    def panel(m, along, deg=4):  # a big plain panel gets the smooth curve that fits it best
        nonlocal f
        o = [k for k in range(3) if k != along]; a, b, h = pos[..., o[0]][m], pos[..., o[1]][m], pos[..., along][m]; a, b = a - a.mean(), b - b.mean(); T_ = [(i, j) for i in range(deg + 1) for j in range(deg + 1 - i) if o[0] != 0 or i % 2 == 0]; B = np.stack([a ** i * b ** j for i, j in T_], 1); k = np.ones(len(a), bool)
        for _ in range(4): c = np.linalg.lstsq(B[k][::7], h[k][::7], rcond=None)[0]; e = np.abs(B @ c - h); k = e < max(.004, np.percentile(e[k], 90))
        v = np.zeros((len(a), 3)); v[:, o[0]] = -sum(q * i * a ** (i - 1) * b ** j for q, (i, j) in zip(c, T_) if i); v[:, o[1]] = -sum(q * j * a ** i * b ** (j - 1) for q, (i, j) in zip(c, T_) if j); v[:, along] = 1; v = unit(v); v *= np.sign((v * f[m]).sum(1))[:, None]
        ok, new = np.zeros((S, S), np.float32), np.zeros((S, S, 3), np.float32); new[m] = v; ok[m] = (np.linalg.norm(v - f[m], axis=1) < .17) & (e < .008); q = (cv2.GaussianBlur(cv2.morphologyEx(ok, cv2.MORPH_CLOSE, np.ones((9, 9))), (0, 0), 1.5) * m)[..., None]; f = only(f * (1 - q) + new * q)
    if JEEP: panel(have & (f[..., 1] > .93) & (Y > 1.36) & (np.abs(X) < .56) & (Z > -1.75) & (Z < .35), 1)
    else: panel(have & (f[..., 1] > .93) & (Y > 1.14) & (np.abs(X) < .5) & (Z > -.95) & (Z < .25), 1)
    return f, pos, have, which
fine, pos, have, which = mend()

def smooth_hood():
    """Meshy tore the Mustang's hood along the cut to the fenders. Its height as a picture (5 mm a dot), with narrow grooves filled, pimples cut off and the rest smoothed; the raised middle stays."""
    global P
    G, x0, z0 = .005, -.9, .85; shape = (280, 360); X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]; top = have & (Y > .60) & (np.abs(X) < .88) & (Z > .87) & (Z < 2.2) & (fine[..., 1] > .35)
    i, j = ((Z[top] - z0) / G).astype(int), ((X[top] - x0) / G).astype(int); h = np.full(shape, -1., np.float32); np.maximum.at(h, (i, j), Y[top]); full = h > 0
    for _ in range(12): near = cv2.dilate(h, np.ones((3, 3))); h = np.where(h > 0, h, near)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)); soft = cv2.morphologyEx(cv2.morphologyEx(h, cv2.MORPH_CLOSE, k), cv2.MORPH_OPEN, k); soft = cv2.GaussianBlur(soft, (0, 0), 4.5)
    gz, gx = np.gradient(soft, G); u = np.abs(np.arange(shape[1]) * G + x0)[None]; v = (np.arange(shape[0]) * G + z0)[:, None]; steep = cv2.dilate((np.hypot(gx, gz) > 1.1).astype(np.uint8), np.ones((3, 3))) > 0
    use_ = ((u > .26) & (u < .80) & (v > 1.02) & (v < np.minimum(2.12, 2.10 - (u - .42) * .95)) | (u < .30) & (v > 2.03) & (v < 2.15)) & ~steep; use_ = cv2.GaussianBlur((cv2.erode(use_.astype(np.uint8), np.ones((5, 5)))).astype(np.float32), (0, 0), 3)
    at = lambda im, x, z: map_coordinates(im.astype(float), [(z - z0) / G, (x - x0) / G], order=1, mode='nearest')
    def share(x, y, z): return at(use_, x, z) * (np.abs(y - at(soft, x, z)) < .035)
    t = have & (Y > .60) & (Z > .87) & (Z < 2.2) & (np.abs(X) < .88); w = share(X[t], Y[t], Z[t])[:, None]; n = unit(np.c_[-at(gx, X[t], Z[t]), np.ones(len(w)), -at(gz, X[t], Z[t])]); fine[t] = unit(fine[t] * (1 - w) + n * w)
    m = np.flatnonzero((P[:, 1] > .60) & (P[:, 2] > .87) & (P[:, 2] < 2.2) & (np.abs(P[:, 0]) < .88)); q = P[m]; w = share(q[:, 0], q[:, 1], q[:, 2]); P[m, 1] = q[:, 1] * (1 - w) + at(soft, q[:, 0], q[:, 2]) * w
    done = np.zeros_like(have); done[t] = share(X[t], Y[t], Z[t]) > .4; return done
hood = np.zeros_like(have) if JEEP else smooth_hood()
if 'shade' in sys.argv:
    seen = have.astype(np.float32); base = unit(cv2.GaussianBlur(fine, (0, 0), 2) / np.maximum(cv2.GaussianBlur(seen, (0, 0), 2), 1e-4)[..., None])
    shade(Path(sys.argv[4]) if len(sys.argv) > 4 else Path(__file__).parents[2] / f'models/drive/{CAR}.glb', fine, base, have, 'Midnight black lacquer' if JEEP else 'Candy apple red'); sys.exit()

# Outlines measured from the pictures: the Jeep's side windows (z and y), and its lamps at the back (x and y).
WINDOWS = [[(-1.80, 1.11), (-1.76, 1.18), (-1.58, 1.405), (-1.52, 1.425), (-1.115, 1.438), (-1.185, 1.10)], [(-1.055, 1.42), (-1.03, 1.442), (-.43, 1.442), (-.412, 1.08), (-1.065, 1.095)], [(-.28, 1.442), (.02, 1.434), (.14, 1.405), (.50, 1.217), (.76, 1.055), (-.23, 1.052), (-.28, 1.35)]]
LAMP, LAMP_SIDE = [(.445, .955), (.52, 1.035), (1.1, 1.045), (1.1, .775), (.54, .765), (.465, .89)], [(-2.0, .985), (-2.03, 1.04), (-2.5, 1.045), (-2.5, .76), (-2.12, .765), (-2.03, .87)]
TIPS = [[(x + .062 * np.cos(a), .26 + .062 * np.sin(a)) for a in np.arange(20) / 20 * 2 * np.pi] for x in (.527, .650)]  # its four exhaust tips
def within(outlines, u, v):  # a picture as wide as the car, filled inside the outlines
    im = np.zeros((1000, 2600), np.uint8); [cv2.fillPoly(im, [np.int32((np.array(o) + [2.6, 0]) * 500)], 1) for o in outlines]; return im[np.clip((v * 500).astype(int), 0, 999), np.clip(((u + 2.6) * 500).astype(int), 0, 2599)] > 0

# ---- What is paint, and what is not. Worked out as a picture (0 paint, 100 anything else), then the skin is cut along its edges.
X, Y, Z, AX = pos[..., 0], pos[..., 1], pos[..., 2], np.abs(pos[..., 0]); wheel = np.isin(which, WHEELS)
median = lambda a, k: cv2.medianBlur(np.uint8(np.clip(a, 0, 255)), k).astype(np.float32); lum = A.mean(2)
if JEEP:
    l, r, m = median(lum, 15), median(M[..., 1], 15), median(M[..., 2], 9)
    glass = have & ~wheel & (Y > .98) & ((l < 29) | (r < 36)) & (Z < 1.35)
    side = have & ~wheel & (AX > .55) & (Y > 1.03) & (np.abs(fine[..., 0]) > .6); window = within(WINDOWS, Z, Y); rear = have & (AX < .56) & (Y > 1.13) & (Y < 1.41) & (Z < -1.6); glass = (np.where(side, window, glass) | rear) & have
    lamps = ((Z > 1.8) & (Y > .76) & (Y < 1.0) & (AX > .55)) | ((Z < -1.95) & (Y > .78) & (Y < 1.10) & (AX > .42)); pipes = (Z < -2.0) & (Y < .42) & (m > 60)
    plain = have & ~wheel & ~glass & ~pipes & (r < 85) & (l < 95) & (m < 70) & ~((Z > 1.9) & (l < 22)); plain &= ~lamps | ((l > 30) & (l < 80) & (r > 38) & (r < 62) & (M[..., 2] < 50) & (np.abs(lum - l) < 12))
    plain = np.where(side, ~window, plain) & ~rear; plain &= ~(have & (Z < -1.99) & within([LAMP], AX, Y) & within([LAMP_SIDE], Z, Y)); plain &= ~(have & (Z < -2.05) & within(TIPS, AX, Y))
    slots = have & (AX < .47) & (Y > .68) & (Y < .88) & (Z > 1.0) & (fine[..., 1] < .55) & (median(lum, 7) < 33)
else:
    plain = have & ~wheel & ((median(np.clip(A[..., 0] - A[..., 1], 0, 255), 5) > 60) | hood); glass = have & ~plain & (Y > .80); slots = np.zeros_like(have)
label = np.where(plain & ~slots, 0, 100).astype(np.float32); label[~have] = 50; label = cv2.GaussianBlur(np.where(have, label, 0), (0, 0), 1.5) / np.maximum(cv2.GaussianBlur(have.astype(np.float32), (0, 0), 1.5), .05)
use(np.dstack([label, lum, median(M[..., 2], 5)]))
body = ~np.isin(part, WHEELS); wheels = {PARTS[k]: F[part == k] for k in WHEELS}
Q, G, U, other = carve(P, F[body], UV[body], lambda c: c[..., 0], 50, fine=.008); other = tidy(Q, G, other, .0012 if JEEP else .0035)
if not JEEP:  # a straight inner edge for the lamps at the back
    inner = lambda f, p: np.where((p[:, 2] < -1.95) & (p[:, 1] > .5) & (p[:, 1] < .9), 50 + (np.abs(p[:, 0]) - .33) * 1000, 0.)
    Q, g, u, _ = carve(Q, G[other], U[other], lambda c: c[..., 0], 50, fine=.01, more=inner); keep = ~other; G, U, other = np.concatenate([G[keep], g]), np.concatenate([U[keep], u]), np.r_[np.zeros(keep.sum(), bool), np.ones(len(g), bool)]
m, n = mids(Q, G), normals(Q, G); x, y, z = np.abs(m[:, 0]), m[:, 1], m[:, 2]; colour = look(U.mean(1)); bright, metal = colour[:, 1], colour[:, 2]
print('colour cut', other.sum(), 'of', len(G))
dark = (n[:, 1] < -.75) & (y < (.32 if JEEP else .22)) & ~other  # the floor
for k, (hx, hz) in HUB.items():  # and inside the arches
    d = np.hypot(y - TYRE, z - hz); inward = (n[:, 1] * (y - TYRE) + n[:, 2] * (z - hz)) / np.maximum(d, 1e-6); dark |= (d < TYRE + np.where((y > .55) & JEEP, .20, .15)) & (x > .35) & (x < LIPX[k] + .01) & ((inward < -.45) | (x < .62) & (d < TYRE + .05)) & (y < (.95 if JEEP else .8))
kind = np.where(dark, 'dark', np.where(other, 'trim', 'paint')).astype('U8'); free = other & ~dark
def put(name, where): kind[free & where] = name
if JEEP:
    put('glass', (y > .95) & (z < .98) & (x < .86) & ((bright < 75) | within(WINDOWS, z, y) | (z < -1.6))); put('tail', (z < -1.98) & (y > .74) & (y < 1.055) & (x > .43)); put('head', (z > 1.75) & (y > .74) & (y < 1.02) & (x > .52) & (bright > 75)); put('pipe', (z < -2.0) & (y < .34) & (y > .18) & (x > .44) & (x < .74) & within(TIPS, x, y)); put('dark', (x < .47) & (y > .66) & (y < .90) & (z > 1.0) & (n[:, 1] < .55))
else:
    put('glass', (y > .80) & (x < .80) & (z < .86) & (z > -1.75)); put('tail', (z < -1.95) & (y > .55) & (y < .85) & (x > .33)); put('head', (z > 1.55) & (y > .50) & (y < .75) & (x > .44)); put('pipe', (z < -2.0) & (y < .25) & (x > .55))
up = np.array([0, LIFT, 0]); parts = {}; PAINT = 'Midnight black lacquer' if JEEP else 'Candy apple red'
def add(node, material, p, f, uv=None):
    if len(f): parts.setdefault(node, []).append((material, p, f, uv))
for name, node, material, uv in (('paint', 'Body', PAINT, 1), ('dark', 'Body', 'Recess shadow', 0), ('glass', 'Glass', 'Smoked graphite', 0), ('tail', 'Lamps', 'Tail light ruby', 0), ('head', 'Lamps', 'LED ivory headlamp', 0), ('pipe', 'Pipes', 'Aluminium', 0), ('trim', 'Trim', 'Painted trim', 1)):
    t = kind == name; add(node, material, Q + up, G[t], U[t] if uv else None)

# ---- Wheels
def flip(pf): return pf[0], pf[1][:, ::-1]
def spoke(a, n, r0, r1, w0, w1, x0, x1, deep):
    """One spoke at angle a: from r0 to r1, w wide, its face from x0 to x1."""
    p = []; steps = 7
    for i in range(steps):
        t = i / (steps - 1); r, w, fx = r0 + (r1 - r0) * t, w0 + (w1 - w0) * t, x0 + (x1 - x0) * t ** 1.6
        for u, back in ((-1, 1), (-.72, 0), (.72, 0), (1, 1)): p.append([fx - back * .012, r * np.cos(a) - u * w / 2 * np.sin(a), r * np.sin(a) + u * w / 2 * np.cos(a)])
        for u in (1, -1): p.append([fx - deep, r * np.cos(a) - u * w / 2 * np.sin(a), r * np.sin(a) + u * w / 2 * np.cos(a)])
    f = [[i * 6 + j, i * 6 + (j + 1) % 6, i * 6 + 6 + (j + 1) % 6] for i in range(steps - 1) for j in range(6)] + [[i * 6 + j, i * 6 + 6 + (j + 1) % 6, i * 6 + 6 + j] for i in range(steps - 1) for j in range(6)]
    return np.array(p), np.array(f)[:, ::-1]
RIM = .262 if JEEP else .236  # where the tyre starts
if JEEP:  # his own six spokes, from the left rear wheel
    f = F[part == 1]; q = P[f] - [0, .348, -1.457]; q[..., 0] -= 1.039; r = np.hypot(q[..., 1], q[..., 2]); mr = q.mean(1); own = q[(r.max(1) < .268) & (mr[:, 0] > -.185) & (mr[:, 0] < .02) & ~((mr[:, 0] < -.150) & (r.max(1) < .10))]
def build(name):
    W = .30 if JEEP or name[0] == 'R' else .27; hx, hz = HUB[name[0]]; s = 1 if name[1] == 'L' else -1; at = np.array([LIPX[name[0]] - hx, 0, 0]); node = ('10 spoke ' + name, (s * hx, TYRE, hz)); L, T = RIM, TYRE
    def put(material, pf):
        p, f = pf[0] + at, pf[1]
        if s < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
        add(node, material, p, f)
    tyre = [(-.004, L - .003), (.0015, L + .012), (.0, L + .026), (-.008, L + .042), (-.021, T - .017), (-.036, T - .006), (-.055, T), (-W + .055, T), (-W + .034, T - .006), (-W + .02, T - .017), (-W + .006, L + .036), (-W, L + .01), (-W + .01, L - .02)]
    metal = 'Titanium silver' if JEEP else 'Gunmetal forged spokes'
    if JEEP: put(metal, (own.reshape(-1, 3), np.arange(len(own) * 3).reshape(-1, 3))); put(metal, flip(turned([(-.030, L - .010), (-.012, L - .004), (-.002, L)]))); put('Inner barrel', flip(turned([(-W + .01, L - .02), (-W + .03, L - .030), (-.15, L - .022)])))
    else:
        put(metal, flip(turned([(-.075, L - .030), (-.055, L - .026), (-.030, L - .012), (-.010, L - .006), (-.002, L)])))
        for k in range(10): put(metal, spoke(k / 10 * 2 * np.pi, 10, .052, L - .014, .034, .021, -.034, -.022, .030))
        put(metal, flip(turned([(-.026, 0), (-.026, .030), (-.030, .040), (-.032, .066), (-.040, .074), (-.075, .078)][::-1], 40))); put('Inner barrel', flip(turned([(-W + .01, L - .02), (-W + .03, L - .036), (-.10, L - .034), (-.072, L - .030)])))
    put('Sport rubber', flip(turned(tyre[:6]))); put('Tread', flip(turned(tyre[5:9]))); put('Sport rubber', flip(turned(tyre[8:])))
    b = -.185 if JEEP else -.125; r = L - .052
    put('Brake rotor', flip(turned([(b, 0), (b, r * .5), (b - .011, r * .52), (b - .011, r), (b - .033, r), (b - .033, .06)], 48))); put('Brake caliper', block(.45, 1.55, r * .64, r + .016, b - .049, b + .004))
    # a liner over the tyre, closed on the inside: the skin is open where the wheel was
    a = np.linspace(-.4, np.pi + .4, 25); tall, long = (.425, .47) if JEEP else (.372, .405); ring = lambda d: np.c_[np.full(25, LIPX[name[0]] - d), np.sin(a) * tall + TYRE, np.cos(a) * long + hz]
    p = np.concatenate([ring(.40), ring(.15), [[LIPX[name[0]] - .40, TYRE - .1, hz]]]); i = np.arange(24); f = np.r_[np.c_[i, i + 1, i + 26], np.c_[i, i + 26, i + 25], np.c_[i + 1, i, np.full(24, 50)]]
    add('Body', 'Recess shadow', p * [s, 1, 1], f if s > 0 else f[:, ::-1])
for name in ('FL', 'FR', 'RL', 'RR'): build(name)
# a plain wall behind the engine: from the seat you would look through the empty front of the car
z, top, half = (1.10, 1.045, .80) if JEEP else (.97, .87, .80); u = np.linspace(-1, 1, 13); p = np.r_[np.c_[u * half, top - (.06 if JEEP else .15) * u ** 2, np.full(13, z)], np.c_[u * half, np.full(13, .35), np.full(13, z)]]; i = np.arange(12); f = np.r_[np.c_[i, i + 13, i + 14], np.c_[i, i + 14, i + 1]]
add('Body', 'Recess shadow', p + up, f)

MATERIALS = {
    PAINT: ((.024, .025, .029), .22, .5) if JEEP else ((.60, .012, .008), .24, .5), 'Recess shadow': ((.0021, .0021, .0033), .8, .02), 'Smoked graphite': ((.0116, .0144, .0307) if not JEEP else (.006, .0065, .008), .12, .32),
    'Tail light ruby': ((.665, .0024, .011), .175, .27), 'LED ivory headlamp': ((.74, .75, .79), .16, .53), 'Aluminium': ((.468, .509, .591), .22, .8), 'Painted trim': None,
    'Titanium silver': ((.42, .39, .34), .3, .75), 'Gunmetal forged spokes': ((.045, .047, .052), .3, .75), 'Sport rubber': ((.005, .0055, .0104), .64, .015), 'Tread': ((.0023, .0026, .005), .75, 0), 'Inner barrel': ((.05, .052, .058), .38, .6), 'Brake rotor': ((.122, .125, .145), .4, .71), 'Brake caliper': ((.267, .005, .017), .35, .4)}
trimA, trimM = A.copy(), M.copy()
if JEEP: trimA[(Z > 1.9) & (lum < 22)] = 6
png = lambda a: cv2.imencode('.png', np.uint8(np.clip(a, 0, 255))[:, :, ::-1])[1].tobytes()
write(Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).parents[2] / f'models/{CAR}.glb', parts, {k: v for k, v in MATERIALS.items() if v is None or any(k == q[0] for l in parts.values() for q in l)}, [png(trimA), png(trimM)])
