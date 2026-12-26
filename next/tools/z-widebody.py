"""Turns Gus's Meshy 350Z (one sealed skin with painted textures) into the parts the game wants. It is the 350Z of free roam; Rally keeps the older one.
    python3 next/tools/z-widebody.py Raceer-350Z-widebody_1.glb     writes models/gtwide.glb
    node next/tools/lite-models.mjs drive gtwide && node next/tools/lite-models.mjs lite gtwide
    python3 next/tools/z-widebody.py Raceer-350Z-widebody_1.glb shade     puts the paint's fine detail on models/drive/gtwide.glb
    node next/tools/pack.mjs models/gtwide.glb models/drive/gtwide.glb models/lite/gtwide.glb
It goes as in c5-widebody.py: cut along the painted colours, new tyres and brakes. The wheels' nine spokes were torn, so they are made again.
The file's tail lights are black like the paint, with only their outline pressed in, so they are cut along that outline."""
import sys
from pathlib import Path
from scipy.optimize import least_squares
from meshy_kit import *

SIZE, BACK, LIFT, TYRE = 2.3, .064, .06, .325  # the file is 1.9 long. BACK: puts the wheels where the driving has them. LIFT: how much higher the body sits than in the file
HUBS = {'FL': (.815, TYRE, 1.16), 'FR': (-.815, TYRE, 1.16), 'RL': (.84, TYRE, -1.3405), 'RR': (-.84, TYRE, -1.3405)}
OLD = {'FL': (.912, .314, 1.16, .05), 'FR': (-.912, .314, 1.16, .05), 'RL': (.950, .310, -1.3405, .045), 'RR': (-.950, .310, -1.3405, .045)}  # wheels in the file: middle of the lip, camber
LIP = {'F': .912, 'R': .942}  # how far out the tyres come
PAINT = 'Midnight black lacquer'; ROOT = Path(__file__).parents[2]

skin = Skin(Path(sys.argv[1]), SIZE); P, F, UV = skin.P, skin.F, skin.UV; P[:, 2] -= BACK; S = skin.paint.shape[0]
along = lambda p: -(p[:, 2] + BACK) / SIZE   # back into the file's own measures, which the outlines below are in: along the car (tail is plus),
high = lambda p: p[:, 1] / SIZE - .2597      # up,
wide = lambda p: np.abs(p[:, 0]) / SIZE      # and out from the middle
def texels(where):
    """The spots of the texture under these triangles."""
    out = np.zeros((S, S), bool)
    for t in np.flatnonzero(where):
        h = spots(UV[t], S, .8)
        if h: out[h[0], h[1]] = True
    return out
def outline(points, u, v):
    """How far inside an outline each point is, in the file's measures; minus is outside."""
    o = np.float32(points); out = np.full(len(u), -1.); near = np.flatnonzero((u > o[:, 0].min() - .05) & (u < o[:, 0].max() + .05) & (v > o[:, 1].min() - .05) & (v < o[:, 1].max() + .05))
    out[near] = [cv2.pointPolygonTest(o, (float(u[i]), float(v[i])), True) for i in near]; return out

if 'shade' in sys.argv:
    fine, base, some = skin.surface(); m = mids(P, F); name = texels((along(m) > .84) & (wide(m) < .14) & (high(m) > .055) & (high(m) < .115))  # the name pressed into the boot lid goes
    seen = (some & name).astype(np.float32); flat = cv2.GaussianBlur(fine * seen[..., None], (0, 0), 9) / np.maximum(cv2.GaussianBlur(seen, (0, 0), 9), 1e-4)[..., None]; flat /= np.maximum(np.linalg.norm(flat, axis=2), 1e-6)[..., None]
    fine[name & some] = flat[name & some]; shade(Path(sys.argv[3]) if len(sys.argv) > 3 else ROOT / 'models/drive/gtwide.glb', fine, base, some, PAINT); sys.exit()
use(skin.paint)

# ---- Wheels out
def to_wheel(p, name):
    """Into the frame of a wheel: x along its axle, out is plus."""
    x, y, z, camber = OLD[name]; s = np.sign(x); q = (p - [x, y, z]) * [s, 1, 1]; axle = np.array([1, camber, 0]) / np.hypot(1, camber)
    return np.c_[q @ axle, q @ [-axle[1], axle[0], 0], q[:, 2]]
facing = lambda q, F, name: normals(q, F) * np.sign(OLD[name][0])  # a mirrored wheel is inside out
ROUND = {}
for name in OLD:  # where a tyre really turns, and how it leans: a cylinder through its tread
    q = to_wheel(P, name); m, n = mids(q, F), facing(q, F, name); mr = np.hypot(m[:, 1], m[:, 2])
    t = (m[:, 0] > -.27) & (m[:, 0] < -.07) & (mr > .27) & (mr < .335) & (m[:, 1] < .12) & ((n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6) > .85); w = np.sqrt(areas(q, F[t])); m = m[t]
    v = least_squares(lambda v: (np.hypot(m[:, 1] - v[0] - v[3] * m[:, 0], m[:, 2] - v[1] - v[4] * m[:, 0]) - v[2]) * w / w.max(), [0, 0, .3, 0, 0], loss='soft_l1', f_scale=.002).x
    x, y, z, camber = OLD[name]; OLD[name] = (x, y + v[0], z + v[1], camber - v[3]); ROUND[name] = v[2]
    print(name, 'tyre', round(v[2], 4), 'at', np.round(OLD[name][1:3], 4), 'leans', round(np.degrees(camber - v[3]), 1))
keep = np.ones(len(F), bool); RIM = .242  # where the tyre starts
for name in OLD:
    q = to_wheel(P, name); r = np.hypot(q[:, 1], q[:, 2]); m = mids(q, F); mr = np.hypot(m[:, 1], m[:, 2]); n = facing(q, F, name); radial = (n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6)
    gone = (r[F].max(1) < ROUND[name] + .006) & (m[:, 0] > -.41) & (m[:, 0] < .035) & ~((mr > ROUND[name] - .03) & (radial < -.2))
    keep &= ~gone
# The file has rough seats and a dash of its own. The windows are too dark to see them, and from the seat they would be in the way of the game's cockpit (what is left near the windscreen, models.js cuts out from the seat).
q = P[F]; inside = lambda lo, hi: ((q > lo) & (q < hi)).all((1, 2)); keep &= ~(inside([-.735, .10, -1.30], [.735, .72, .66]) | inside([-.70, .60, -1.30], [.70, .84, .36]) | inside([-.60, .80, -1.0], [.60, 1.05, .20]))
F, UV = F[keep], UV[keep]

# ---- Colours: anything clearly lighter than the black paint is glass, a lamp or a plate
TAIL = lambda p: np.minimum.reduce([high(p) - .015, np.interp(along(p), [.75, .80, .825, .85], [.091, .086, .080, .080]) - high(p), wide(p) - np.interp(high(p), [.015, .04, .06, .08], [.210, .229, .244, .259]), along(p) - np.interp(high(p), [.015, .04, .055, .07, .09], [.800, .789, .781, .768, .757])])
light = lambda c: np.minimum(c.mean(-1), 60)
def red(f, p):  # the tail lights join in by their outline
    t = (along(p) > .72) & (wide(p) > .17) & (high(p) < .13) & (high(p) > -.03); f[t] = 28 + np.clip(TAIL(p[t]) * SIZE * 1500, -20, 20); return f
P, F, UV, other = carve(P, F, UV, light, 28, lambda p: (high(p) > -.02) | (along(p) < -.85) & (wide(p) < .2) | (along(p) > .85) & (wide(p) < .1), .008, red)
other = tidy(P, F, other, .0012)
m = mids(P, F); L, H, W = along(m), high(m), wide(m)
def lamp(p):  # the bright strip along a headlight's inner edge, and its three round lenses, seen from above
    a, w = along(p), np.where(high(p) > -.06, wide(p), 9); edge = np.interp(a, [-.835, -.80, -.72, -.62, -.585], [.207, .222, .242, .265, .272])
    strip = np.minimum.reduce([w - edge + .004, edge + .0085 - w, a + .82, -.592 - a]); return np.maximum.reduce([strip, *(r - np.hypot((a - x) * .8, w - y) for x, y, r in ((-.622, .2865, .0095), (-.695, .275, .0105), (-.755, .259, .0115)))])
head = other & (L < -.56) & (H > -.06) & (W > .18); bulbs = lambda f, p: 50 + np.clip(lamp(p) * SIZE * 1500, -40, 40)
keep = ~head; P2, F2, UV2, bulb = carve(P, F[head], UV[head], light, 50, fine=.005, more=bulbs)
P, F, UV = P2, np.concatenate([F[keep], F2]), np.concatenate([UV[keep], UV2]); other = np.r_[other[keep], np.ones(len(F2), bool)]; kind = np.r_[np.full(keep.sum(), 'paint', 'U8'), np.where(bulb, 'head', 'trim')]
m, n = mids(P, F), normals(P, F); L, H, W = along(m), high(m), wide(m); free = other & (kind == 'paint')
def put(name, where): kind[free & where] = name
put('tail', TAIL(m) > -.002); put('glass', (H > .06) & (L > -.33) & (L < .72) & (W < .32)); put('trim', (H > .06) & (W >= .32) | (np.abs(L) > .85) & (H < .02) & (W < .2))
hole = [(-.205, -.115), (-.19, -.105), (.19, -.105), (.21, -.12), (.205, -.215), (.185, -.23), (-.185, -.23), (-.205, -.21)]  # the opening in the nose: what is behind it is dark
kind[(kind == 'paint') & (L < -.5) & (outline(hole, m[:, 0] / SIZE, H) > -.004) & ((n[:, 2] < .5) | (L > -.86))] = 'dark'
kind[(kind == 'paint') & (H < -.20) & (n[:, 1] < -.75)] = 'dark'  # the floor
for name in OLD:  # inside the arches
    q = to_wheel(P, name); w = mids(q, F); wn = facing(q, F, name); wr = np.hypot(w[:, 1], w[:, 2]); inward = (wn[:, 1] * w[:, 1] + wn[:, 2] * w[:, 2]) / np.maximum(wr, 1e-6)
    kind[(kind == 'paint') & (m[:, 0] * OLD[name][0] > 0) & (wr < .46) & (w[:, 0] > -.62) & (w[:, 0] < -.05) & ((inward < -.35) | (w[:, 0] < -.2) & (wr < .40)) & (m[:, 1] < .72)] = 'dark'
for eye, box in (([.36, .98, -.4], (.85, 1.3, -1.75, .75)), ([-.36, .98, -.4], (.85, 1.3, -1.75, .75)), ([0, .95, -.9], (.85, 1.3, -1.75, .3)), ([0, .72, -1.0], (.13, .84, -2.12, .5))):  # the inside of the roof, pillars and boot: dark, so that new paint doesn't colour the ceiling
    to = np.array(eye) - m; to /= np.linalg.norm(to, axis=1)[:, None]; x, y, z = np.abs(m[:, 0]), m[:, 1], m[:, 2]
    kind[(kind == 'paint') & (x < .71) & (y > box[0]) & (y < box[1]) & (z > box[2]) & (z < box[3]) & ((n * to).sum(1) > .08) & ((z < .1) | (n[:, 1] < -.1) | (y < .84))] = 'dark'
kind[(kind == 'paint') & (L > .78) & (np.hypot(W - .174, H + .195) < .029)] = 'pipe'
up, parts = np.array([0, LIFT, 0]), {}
def add(node, material, p, f, uv=None):
    if len(f): parts.setdefault(node, []).append((material, p, f, uv))
for name, node, material, uv in (('paint', 'Body', PAINT, 1), ('dark', 'Body', 'Recess shadow', 0), ('glass', 'Glass', 'Smoked graphite', 0), ('tail', 'Lamps', 'Tail light ruby', 0), ('head', 'Lamps', 'LED ivory headlamp', 0), ('pipe', 'Pipes', 'Aluminium', 0), ('trim', 'Trim', 'Painted trim', 1)):
    t = kind == name; add(node, material, P + up, F[t], UV[t] if uv else None)

# ---- Wheels
flip = lambda pf: (pf[0], pf[1][:, ::-1])
def wheel(name):
    R, T, D = RIM, TYRE, .27 if name[0] == 'F' else .31; out = HUBS[name]; s = np.sign(out[0]); at = np.array([LIP[name[0]] - abs(out[0]), 0, 0]); node = ('10 spoke ' + name, out)
    def put(material, pf):
        p, f = pf[0] + at, pf[1]
        if s < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
        add(node, material, p, f)
    tyre = [(-.004, R - .003), (.0015, R + .012), (.0, R + .024), (-.008, R + .038), (-.021, T - .016), (-.036, T - .006), (-.055, T), (-D + .055, T), (-D + .034, T - .006), (-D + .02, T - .016), (-D + .006, R + .034), (-D, R + .01), (-D + .01, R - .02)]
    put('Pearl alloy', flip(turned([(-.075, R - .022), (-.045, R - .016), (-.016, R - .008), (-.002, R)])))
    for i in range(9): put('Pearl alloy', spoke((i + .25) / 9 * 2 * np.pi, 9, .045, R - .012, .044, .020, -.118, -.036, .030))
    put('Pearl alloy', flip(turned([(-.112, 0), (-.112, .024), (-.117, .030), (-.117, .062), (-.124, .070), (-.165, .074)][::-1], 40)))
    for i in range(5): a = i / 5 * 2 * np.pi; p, f = turned([(-.110, 0), (-.110, .007), (-.118, .0075)][::-1], 10); put('Brake rotor', flip((p + [0, np.cos(a) * .046, np.sin(a) * .046], f)))
    put('Sport rubber', flip(turned(tyre[:6]))); put('Tread', flip(turned(tyre[5:9]))); put('Sport rubber', flip(turned(tyre[8:]))); put('Inner barrel', flip(turned([(-D + .01, R - .02), (-D + .03, R - .034), (-.10, R - .026), (-.075, R - .022)])))
    b, r = -.19, R - .055; put('Brake rotor', flip(turned([(b, 0), (b, r * .5), (b - .011, r * .52), (b - .011, r), (b - .033, r), (b - .033, .06)][::1], 48))); put('Brake caliper', block(.45, 1.55, r * .64, r + .016, b - .049, b + .004))
    a = np.linspace(-.35, np.pi + .35, 25); x, y, z, _ = OLD[name]; ring = lambda d: np.c_[np.full(25, LIP[name[0]] - d), np.sin(a) * .345 + TYRE, np.cos(a) * .365 + z]; i = np.arange(24)  # a liner over the tyre: the skin was open where the wheel grew out of it
    add('Body', 'Recess shadow', np.r_[ring(.42), ring(.05)] * [s, 1, 1], (lambda f: f if s > 0 else f[:, ::-1])(np.r_[np.c_[i, i + 1, i + 26], np.c_[i, i + 26, i + 25]]))
for name in HUBS: wheel(name)

# ---- The picture for what keeps its painted look: plates without the name on them, headlights without the rainbow
m0 = mids(skin.P, skin.F); UV = skin.UV; art = cv2.imdecode(np.frombuffer(skin.picture[0], np.uint8), 1).astype(np.float32); L, H, W = along(m0), high(m0), wide(m0)
grey = art.mean(2, keepdims=True); plates = texels((L < -.86) & (np.abs(m0[:, 0] / SIZE - .088) < .080) & (np.abs(H + .148) < .046) | (L > .85) & (W < .085) & (np.abs(H + .016) < .041)); lamps = texels((L < -.56) & (L > -.86) & (W > .18) & (H > -.07) & (H < .1))
art = np.where(plates[..., None], 58, art); art = np.where(lamps[..., None], np.clip(cv2.GaussianBlur(grey, (0, 0), 1.2)[..., None] * .62, 10, 150), art); side = texels((W >= .36) & (np.abs(L) < .5)); art = np.where(side[..., None], np.minimum(grey, 60), art)
MATERIALS = {PAINT: ((.016, .017, .020), .22, .5), 'Recess shadow': ((.0021, .0021, .0033), .8, .02), 'Smoked graphite': ((.0116, .0144, .0307), .14, .32), 'Tail light ruby': ((.665, .0024, .011), .175, .27), 'LED ivory headlamp': ((.74, .75, .79), .16, .53),
    'Aluminium': ((.468, .509, .591), .22, .8), 'Painted trim': None, 'Pearl alloy': ((.78, .78, .77), .3, .15), 'Sport rubber': ((.005, .0055, .0104), .64, .015), 'Tread': ((.0023, .0026, .005), .75, 0), 'Inner barrel': ((.30, .30, .31), .38, .4), 'Brake rotor': ((.122, .125, .145), .4, .71), 'Brake caliper': ((.267, .005, .017), .35, .4)}
write(Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'models/gtwide.glb', parts, MATERIALS, [cv2.imencode('.png', np.uint8(np.clip(art, 0, 255)))[1].tobytes(), skin.picture[1]])
