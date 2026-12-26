"""Turns Gus's Meshy C5 (one sealed skin with painted textures) into the parts the game wants.
    python3 next/tools/c5-widebody.py Raceer-C5-widebody_1.glb     writes models/c5.glb
    node next/tools/lite-models.mjs drive c5 && node next/tools/lite-models.mjs lite c5
    python3 next/tools/c5-widebody.py Raceer-C5-widebody_1.glb shade     puts the paint's fine detail on models/drive/c5.glb
    node next/tools/pack.mjs models/c5.glb models/drive/c5.glb models/lite/c5.glb
The skin is cut where the painted colours change: triangles near an edge are split small and then cut along it, so edges are smooth.
One rear wheel is straightened and used at all four corners, with a tyre, barrel and brakes turned new."""
import json, struct, sys
from pathlib import Path
import cv2, numpy as np
from scipy.optimize import least_squares
from meshy_kit import *

SIZE = 2.4       # the file is 1.9 long, the car 4.57 m
LIFT = .06       # the body sat on the ground; this is room to drive
TYRE = .33       # wheel radius
HUBS = {'FL': (.835, TYRE, 1.29), 'FR': (-.835, TYRE, 1.29), 'RL': (.895, TYRE, -1.378), 'RR': (-.895, TYRE, -1.378)}
OLD = {'FL': (.979, .305, 1.29, .0327), 'FR': (-.979, .305, 1.29, .0327), 'RL': (1.052, .3155, -1.378, .0578), 'RR': (-1.052, .3155, -1.378, .0578)}  # wheels in the file: middle of the lip, camber

# ---- Read
raw = Path(sys.argv[1]).read_bytes()
size = struct.unpack('<I', raw[12:16])[0]
gltf, blob = json.loads(raw[20:20 + size]), raw[28 + size:]
def view(i, more=0):
    v = gltf['bufferViews'][i]
    return blob[v.get('byteOffset', 0) + more:v.get('byteOffset', 0) + v['byteLength']]
def accessor(i):
    a, n = gltf['accessors'][i], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[gltf['accessors'][i]['type']]
    return np.frombuffer(view(a['bufferView'], a.get('byteOffset', 0)), {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']], a['count'] * n).reshape(-1, n)
prim = gltf['meshes'][0]['primitives'][0]
file, file_n, F = accessor(prim['attributes']['POSITION']), accessor(prim['attributes']['NORMAL']), accessor(prim['indices']).reshape(-1, 3).astype(int)
file_uv, file_F = accessor(prim['attributes']['TEXCOORD_0']).astype(float), F
UV = file_uv[F]     # per corner: the texture has seams
place = np.unique(np.round(file * 2e4).astype(int), axis=0, return_index=True, return_inverse=True)
P, F = file[place[1]].astype(float) * SIZE, place[2].ravel()[F]
P = np.c_[P[:, 2], P[:, 1] - P[:, 1].min(), -P[:, 0]]                  # x to the left, y up, z forwards
mat = gltf['materials'][0]['pbrMetallicRoughness']
picture = [view(gltf['images'][gltf['textures'][mat[k]['index']]['source']]['bufferView']) for k in ('baseColorTexture', 'metallicRoughnessTexture')]
paint = cv2.imdecode(np.frombuffer(picture[0], np.uint8), 1)[:, :, ::-1].astype(np.float32)
paint = cv2.GaussianBlur(paint, (0, 0), 1)

def surface():
    """The file's bumps lean on its own corners, which a lighter copy no longer has. So: the whole normal of every spot of the texture, in the car's space."""
    im = cv2.imdecode(np.frombuffer(view(gltf['images'][gltf['textures'][gltf['materials'][0]['normalTexture']['index']]['source']]['bufferView']), np.uint8), 1)[:, :, ::-1].astype(np.float32) / 127.5 - 1
    S = im.shape[0]; out = np.zeros((S, S, 3), np.float32); have = np.zeros((S, S), np.uint8); turn = lambda a: np.c_[a[:, 2], a[:, 1], -a[:, 0]]
    pos, nor = turn(file).astype(float), turn(file_n).astype(float)
    for t in file_F:
        h = spots(file_uv[t], S, .8); p = pos[t]
        if h is None: continue
        yi, xi, b, c, inside, (ax, ay, bx, by, det) = h; free = inside | (have[yi, xi] == 0); yi, xi, b, c, inside = yi[free], xi[free], b[free], c[free], inside[free]
        bb, cc = b[:, None], c[:, None]; n = nor[t[0]] * (1 - bb - cc) + nor[t[1]] * bb + nor[t[2]] * cc; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
        e1, e2 = p[1] - p[0], p[2] - p[0]; du, dv = (e1 * by - e2 * ay) / det, (e2 * ax - e1 * bx) / det; sq = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
        T = sq(du - n * (n @ du)[:, None]); B = sq(-dv - n * (n @ -dv)[:, None]); m = im[yi, xi]
        out[yi, xi] = sq(T * m[:, :1] + B * m[:, 1:2] + n * m[:, 2:]); have[yi, xi] = np.maximum(have[yi, xi], 1 + inside)
    seen = (have > 0).astype(np.float32); some = seen > 0
    def soft(a, by):
        a = cv2.GaussianBlur(a * seen[..., None], (0, 0), by) / np.maximum(cv2.GaussianBlur(seen, (0, 0), by), 1e-4)[..., None]; return a / np.maximum(np.linalg.norm(a, axis=2), 1e-6)[..., None]
    return soft(out, .8), soft(out, 2), some
if 'shade' in sys.argv: shade(Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).parents[2] / 'models/drive/c5.glb', *surface(), 'Candy apple red'); sys.exit()
use(paint)

def to_wheel(p, name):
    """Into the frame of a wheel: x along its axle, out is plus."""
    x, y, z, camber = OLD[name]; s = np.sign(x)
    q = (p - [x, y, z]) * [s, 1, 1]; axle = np.array([1, camber, 0]) / np.hypot(1, camber)
    return np.c_[q @ axle, q @ [-axle[1], axle[0], 0], q[:, 2]]

def facing(q, F, name): return normals(q, F) * np.sign(OLD[name][0])  # a mirrored wheel is inside out
def middle(name):
    """Where a tyre really turns, and how it leans: a cylinder through its tread."""
    q = to_wheel(P, name); m, n = mids(q, F), facing(q, F, name); mr = np.hypot(m[:, 1], m[:, 2])
    t = (m[:, 0] > -.24) & (m[:, 0] < -.08) & (mr > .275) & (mr < .345) & ((n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6) > .85); w = np.sqrt(areas(q, F[t])); m = m[t]
    off = lambda v: (np.hypot(m[:, 1] - v[0] - v[3] * m[:, 0], m[:, 2] - v[1] - v[4] * m[:, 0]) - v[2])
    v = least_squares(lambda v: off(v) * w / w.max(), [0, 0, .31, 0, 0], loss='soft_l1', f_scale=.002).x; return v
ROUND = {}
for name in OLD:
    dy, dz, R, lean, toe = middle(name); x, y, z, camber = OLD[name]; OLD[name] = (x, y + dy, z + dz, camber - lean); ROUND[name] = R  # the axle runs outwards and down
    print(name, 'tyre', round(R, 4), 'at', np.round([y + dy, z + dz], 4), 'leans', round(np.degrees(camber - lean), 1), 'toe', round(np.degrees(toe), 1))
# ---- Wheels out
rim = None; keep = np.ones(len(F), bool)
for name in OLD:
    q = to_wheel(P, name); r = np.hypot(q[:, 1], q[:, 2]); deep = -.40 if name[0] == 'R' else -.36
    m = mids(q, F); mr = np.hypot(m[:, 1], m[:, 2]); n = facing(q, F, name)
    radial = (n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6)
    edge = ROUND[name] + .005
    side = np.interp(ROUND[name] - mr, [-.01, .007, .017, .027, .047, .067], [-.05, -.045, -.03, -.008, .012, .022]) + .012; side[mr < ROUND[name] - .045] = .04  # how far out the tyre comes: beyond that it is fender
    gone = (r[F].max(1) < edge) & (m[:, 0] > deep) & (m[:, 0] < side) & ~((mr > edge - .03) & (radial < -.2))
    if name == 'RL':
        t = gone & (r[F].max(1) < .2435) & (m[:, 0] > -.126)
        rim = (q[F[t]] * (TYRE / ROUND['RL']), None)
    keep &= ~gone
F, UV = F[keep], UV[keep]

# ---- Colours
def ovals(P):  # the four round lamps at the back, measured from the red: above zero inside
    return np.max([100 * (1 - np.hypot((np.abs(P[:, 0]) - x) / .1125, (P[:, 1] - .669) / .0745)) for x in (.710, .435)], 0)
QUARTER = np.float32([(-1.5, .86), (-1.45, 1.0), (-1.0, 1.06), (-.985, 1.047), (-.935, .99), (-.905, .89), (-.885, .777), (-1.185, .807), (-1.42, .845)])  # side window behind the door, z and y. On the right the picture is too dark to find it
def add_window(f, P):
    near = np.flatnonzero((P[:, 0] < -.35) & (np.abs(P[:, 2] + 1.2) < .4) & (P[:, 1] > .7))
    d = np.array([cv2.pointPolygonTest(QUARTER, (float(P[i, 2]), float(P[i, 1])), True) for i in near]); f[near] = np.maximum(f[near], 45 + np.clip(d * 3000, -40, 40))
    t = P[:, 2] < -1.95; f[t] = np.maximum(f[t], 45 + np.clip(ovals(P[t]) * 2, -45, 40)); return f
bright = lambda c: np.minimum(c.mean(-1), 100)
red = lambda c: np.clip(c[..., 0] - c[..., 1], 0, 160)
P, F, UV, light = carve(P, F, UV, bright, 45, lambda p: ~((p[:, 1] < .5) & (np.abs(p[:, 0]) > .6) & (np.minimum(np.abs(p[:, 2] - 1.29), np.abs(p[:, 2] + 1.378)) < .36))
    & ~((np.abs(p[:, 0]) > .7) & (np.abs(p[:, 2] + 1.06) < .16) & (np.abs(p[:, 1] - .66) < .105)), more=add_window)  # not in the arches, nor the fuel door
light = tidy(P, F, light, .0009)
tail = lambda p: (p[:, 2] < -1.95) & (p[:, 1] > .57)
# the lamps: red inside the light parts at the back
P2, F2, UV2, ruby = carve(P, F[light], UV[light], red, 50, tail, .006)
ruby = tidy(P2, F2, ruby, .0006)
# the red has a painted shadow along the bottom: cut again along the ovals themselves
def oval(f, P): t = P[:, 2] < -1.95; o = ovals(P[t]); f[t] = np.where(o > -40, 50 + o, f[t]); return f
P2, F2, UV2, ruby = carve(P, F[light], UV[light], red, 50, tail, .006, oval)
ruby = tidy(P2, F2, ruby, .0006)
P2 = P2.copy()
parts = {}
def add(node, name, P, F, UV=None):
    if len(F): parts.setdefault(node, []).append((name, P, F, UV))
m = mids(P2, F2); ax = np.abs(m[:, 0]); c = look(UV2.mean(1)); lum = c.mean(-1)
glass = ~ruby & (m[:, 1] > .68) & (m[:, 2] < .85) & (m[:, 2] > -1.75) & (ax < .86)
LIP = [.5, .52, .58, .64, .70, .76, .82, .90], [1.90, 1.89, 1.88, 1.865, 1.85, 1.83, 1.79, 1.72]  # x and z of the edge under the headlights' lids
def pocket(m, n): a = np.abs(m[:, 0]); return (a > .485) & (a < .91) & (m[:, 1] > .487) & (m[:, 1] < .59) & (m[:, 2] < np.interp(a, *LIP) - .02) & (m[:, 2] > 1.35) & (a < .85) & (n[:, 1] < .5)
popup = ~ruby & pocket(m, normals(P2, F2))
marker = (m[:, 2] < -1.6) & (m[:, 1] > .45) & (m[:, 1] < .6) & (ax > .85)
pipe = ~ruby & (m[:, 2] < -1.8) & (m[:, 1] < .24) & (ax < .24) & (lum > 60)
trim = ~(ruby | glass | popup | marker | pipe)
m1, n1 = mids(P, F), normals(P, F); a1 = np.abs(m1[:, 0])
# dark places: the floor and inside the wheel arches
floor = (m1[:, 1] < .13) & (n1[:, 1] < -.6) & (m1[:, 2] < 2.0) | (m1[:, 1] < .17) & (n1[:, 1] < -.9)
def arches(P, F):
    m, n = mids(P, F), normals(P, F); out = np.zeros(len(F), bool)
    for name in OLD:
        q = to_wheel(P, name); w = mids(q, F); wn = facing(q, F, name); wr = np.hypot(w[:, 1], w[:, 2]); inward = (wn[:, 1] * w[:, 1] + wn[:, 2] * w[:, 2]) / np.maximum(wr, 1e-6)
        out |= (wr < .47) & (w[:, 0] > -.65) & (w[:, 0] < .06) & ((inward < -.45) | (w[:, 0] < -.30) & (wr < .40) & (inward < .3) & (m[:, 1] < .5)) & (m[:, 1] < .56) & (np.abs(m[:, 2] - OLD[name][2]) < .40) & ((m[:, 1] < .5) | (m[:, 2] < 1.40)) & (m[:, 0] * OLD[name][0] > 0)
        out |= (wr < ROUND[name] + .03) & (w[:, 0] > -.65) & (w[:, 0] < -.07) & (m[:, 0] * OLD[name][0] > 0)  # what is left under the fender's lip
    return out
arch = arches(P, F); well = arches(P2, F2) & ~(ruby | glass | popup | marker | pipe)
dark = (floor | arch | pocket(m1, n1)) & ~light
up = np.array([0, LIFT, 0])
dark |= ~light & (m1[:, 2] < -1.8) & (m1[:, 1] < .27) & (a1 < .28)  # behind and inside the pipes
add('Body', 'Candy apple red', P + up, F[~light & ~dark], UV[~light & ~dark])
add('Body', 'Recess shadow', P + up, F[dark])
add('Body', 'Recess shadow', P2 + up, F2[well])
add('Glass', 'Smoked graphite', P2 + up, F2[glass])
add('Lamps', 'Tail light ruby', P2 + up, F2[ruby & ~marker])
add('Body', 'Recess shadow', P2 + up, F2[popup])
for s in (1, -1):  # the lamp itself: a rounded lens that follows the sweep of the nose
    u, v = np.meshgrid(np.linspace(-1, 1, 17), np.linspace(-1, 1, 7)); x = .665 + .135 * u * (1 - .10 * v ** 4); y = .531 + .034 * v * (1 - .12 * u ** 6); z = np.interp(x, *LIP) - .055 + .012 * (1 - u ** 2) + .010 * (1 - v ** 2)
    i = (np.arange(6)[:, None] * 17 + np.arange(16)).ravel(); q = np.c_[i, i + 1, i + 18]; f = np.r_[q, np.c_[i, i + 18, i + 17]]
    add('Lamps', 'LED ivory headlamp', np.c_[s * x.ravel(), y.ravel(), z.ravel()] + up, f if s > 0 else f[:, ::-1])
add('Lamps', 'Side marker', P2 + up, F2[marker])
add('Pipes', 'Aluminium', P2 + up, F2[pipe])
add('Trim', 'Painted trim', P2 + up, F2[trim & ~well], UV2[trim & ~well])

for name, (x, y, z, camber) in OLD.items():  # a liner over each tyre: the skin was open where the wheel grew out of it
    a = np.linspace(-.35, np.pi + .35, 25); inner, outer = .44, .05
    p = np.concatenate([np.c_[np.full(25, abs(x) - k), np.sin(a) * (.664 - LIFT - y) + y, np.cos(a) * .35 + z] for k in (inner, outer)]); i = np.arange(24)
    f = np.r_[np.c_[i, i + 1, i + 26], np.c_[i, i + 26, i + 25]]
    if x < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
    add('Body', 'Recess shadow', p + up, f)
# ---- One wheel
L = .2475 * TYRE / ROUND['RL']
def wheel(name):
    front = name[0] == 'F'; W = .275 if front else .315; out = HUBS[name]; lip = (.979 if front else 1.052) - abs(out[0]); node = '10 spoke ' + name
    tyre = [(-.004, L - .003), (.0035, L + .012), (.002, L + .026), (-.007, L + .042), (-.021, TYRE - .017), (-.036, TYRE - .006), (-.055, TYRE), (-W + .055, TYRE), (-W + .034, TYRE - .006), (-W + .02, TYRE - .017), (-W + .006, L + .036), (-W, L + .01), (-W + .01, L - .02)]
    barrel = [(-W + .01, L - .02), (-W + .03, L - .036), (-.13, L - .024), (-.108, L - .012)]
    rotor = [(-.150, .158), (-.150, .083), (-.143, .08), (-.143, .0), ]
    disc = [(-.172, .06), (-.172, .160), (-.150, .160), (-.150, .083), (-.139, .079), (-.139, 0)]
    at = np.array([lip, 0, 0]); s = np.sign(out[0])
    def put(mat, p, f, node=node):
        p = p + at
        if s < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
        add((node, out), mat, p, f)
    flip = lambda pf: (pf[0], pf[1][:, ::-1])
    n = len(rim[0]); put('Titanium silver', rim[0].reshape(-1, 3), np.arange(n * 3).reshape(-1, 3)); put('Titanium silver', *flip(turned([(-.034, .2325 * TYRE / ROUND['RL']), (-.016, .2395 * TYRE / ROUND['RL']), (-.002, .2445 * TYRE / ROUND['RL']), (-.002, L)])))
    put('Sport rubber', *flip(turned(tyre[:6]))); put('Tread', *flip(turned(tyre[5:9]))); put('Sport rubber', *flip(turned(tyre[8:])))
    put('Inner barrel', *flip(turned(barrel)))
    put('Brake rotor', *flip(turned(disc[::-1], 48)))
    put('Brake caliper', *block(.45, 1.55, .105, .178, -.188, -.134))
for name in HUBS: wheel(name)

# ---- Write
MATERIALS = {  # linear colour, roughness, metalness: the same as on the C5 before
    'Candy apple red': ((.509, 0, .0075), .24, .62), 'Recess shadow': ((.0021, .0021, .0033), .8, .02), 'Smoked graphite': ((.0116, .0144, .0307), .19, .32),
    'Tail light ruby': ((.665, .0024, .011), .175, .27), 'LED ivory headlamp': ((.74, .75, .79), .16, .53), 'Side marker': ((.55, .004, .008), .2, .2),
    'Aluminium': ((.468, .509, .591), .22, .8), 'Painted trim': None, 'Titanium silver': ((.55, .56, .58), .27, .72), 'Sport rubber': ((.005, .0055, .0104), .64, .015),
    'Tread': ((.0023, .0026, .005), .75, 0), 'Inner barrel': ((.05, .052, .058), .38, .6), 'Brake rotor': ((.122, .125, .145), .4, .71), 'Brake caliper': ((.267, .005, .017), .35, .4)}
write(Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parents[2] / 'models/c5.glb', parts, MATERIALS, picture)
