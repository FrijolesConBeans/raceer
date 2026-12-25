// "Bayou": an original American-style muscle coupe. Long hood, short deck, wide hips, a stepped pair of square lamps in each corner. Modelled entirely in code.
// The supercharger that comes through the hood is a piece of its own (bayou-blower.js), so the hood is whole without it.
import { buildLoft } from './loft.js';

// Cross-sections, nose to tail: z, then [x, y] of sill, lower side, waist, shoulder, deck edge, and centre height.
const body = [
  [2.42, [.77, .27], [.85, .34], [.88, .50], [.872, .70], [.72, .762], .772], [2.28, [.82, .20], [.90, .30], [.922, .50], [.915, .775], [.76, .822], .832],
  [2.0, [.84, .17], [.92, .28], [.935, .50], [.93, .828], [.75, .868], .885], [1.60, [.84, .16], [.925, .29], [.94, .52], [.936, .862], [.74, .896], .922],
  [1.0, [.84, .15], [.915, .27], [.905, .50], [.920, .886], [.74, .918], .945], [.45, [.84, .15], [.905, .265], [.880, .49], [.906, .900], [.76, .942], .955],
  [-.20, [.84, .15], [.905, .265], [.878, .49], [.908, .908], [.77, .955], .96], [-.80, [.85, .16], [.925, .28], [.910, .50], [.942, .936], [.77, .978], .985],
  [-1.30, [.85, .19], [.95, .32], [.96, .55], [.974, .962], [.76, 1.002], 1.012], [-1.80, [.81, .23], [.92, .35], [.938, .56], [.948, .958], [.74, 1.002], 1.012],
  [-2.18, [.77, .29], [.875, .39], [.89, .57], [.895, .935], [.72, .990], 1.0], [-2.32, [.73, .33], [.84, .42], [.86, .57], [.862, .905], [.70, .965], .975]];
// Glasshouse: z, then half-width at the base, half-width and height of the roof edge, centre height.
const cabin = [[.70, .64, .50, .925, .94], [.42, .73, .575, 1.03, 1.055], [.10, .765, .605, 1.180, 1.212], [-.20, .775, .612, 1.262, 1.298], [-.55, .77, .602, 1.280, 1.320], [-.90, .75, .575, 1.248, 1.288],
  [-1.25, .70, .525, 1.160, 1.195], [-1.58, .62, .455, 1.062, 1.088], [-1.85, .53, .38, .995, 1.012]];

export const buildBayou = lite => buildLoft({ name: 'Bayou', wheels: [[.80, 1.60], [-.80, 1.60], [.825, -1.30], [-.825, -1.30]], r: .357, arch: .405, body, cabin, from: 2.42, to: -2.32, nose: .09, tail: .06, flare: [.034, .046], open: [.52, -1.62, .87], beltline: .90, mirror: [.965, 1.015, .34], smooth: true, paint: 0xa66a12, metal: 0xb9bdc3, accent: 0x121316, details,
  wheel({ T, M, put, W }) { // five fat spokes
    for (let k = 0; k < 5; k++) { const g = new T.BoxGeometry(.05, .20, .085, 2, 5, 2), p = g.attributes.position; for (let n = 0; n < p.count; n++) { const t = p.getY(n) / .20 + .5; p.setXYZ(n, p.getX(n) * (1 - .3 * t) + W * (.60 + .16 * t * t), .055 + .205 * t, p.getZ(n) * (.62 + .75 * t * t)); } g.rotateX(k / 5 * Math.PI * 2); g.computeVertexNormals(); put(g, M.copper); }
  } }, lite);

function details({ T, M, add, both, area, stroke, curve, maps, mat, skin }) {
  // ---- roof, pillars: thick sail panels that run onto the deck
  area('roof', [[0, .02], [.34, .01], [.50, -.05], [.592, -.20], [.60, -.55], [.565, -.90], [.50, -1.06], [.30, -1.02], [0, -1.0]], M.paint, .007);
  stroke('roof', curve([[.70, .66], [.71, .42], [.665, .16], [.62, -.05], [.592, -.24]]), .042, M.paint, .010); stroke('roof', curve([[.525, -.92], [.505, -1.18], [.475, -1.45], [.48, -1.74]]), .17, M.paint, .010); area('pane', [[-.86, .91], [-.93, 1.05], [-1.02, 1.215], [-1.20, 1.165], [-1.56, 1.02], [-1.80, .93], [-1.78, .90]], M.paint, .008);
  stroke('pane', [[-.66, .97], [-.70, 1.24]], .020, M.black, .003); stroke('roof', curve([[0, .035], [.34, .025], [.52, -.04]]), .014, M.black, .006);

  // ---- panel gaps, and a crease that kicks up over the back wheel
  const gap = .0085; stroke('side', curve([[.52, .27], [.54, .55], [.53, .80], [.50, .925]]), gap, M.black); stroke('side', curve([[-.80, .955], [-.83, .80], [-.82, .52], [-.74, .28]]), gap, M.black); stroke('side', [[.52, .27], [.46, .225], [-.68, .225], [-.74, .28]], gap, M.black);
  stroke('top', curve([[0, 2.24], [.45, 2.23], [.70, 2.16], [.735, 1.6], [.735, 1.0], [.73, .62]]), gap, M.black); stroke('top', curve([[0, -2.20], [.50, -2.19], [.66, -2.12], [.67, -1.9], [.65, -1.72]]), gap, M.black);
  stroke('side', curve([[2.12, .70], [1.2, .715], [.2, .705], [-.55, .735], [-.95, .80]]), .008, M.gloss, .003); area('side', [[-.60, .86], [-.76, .865], [-.765, .838], [-.605, .833]], M.steel, .005);
  // ---- black stripes: two over the car, stopping short of the lamps
  for (const x of [.17]) { stroke('top', [[x, 2.36], [x, .72]], .20, M.accent, .007); stroke('roof', [[x, .0], [x, -.98]], .20, M.accent, .013); stroke('top', [[x, -1.86], [x, -2.24]], .20, M.accent, .007); }
  // ---- cowl vents
  for (let i = 0; i < 4; i++) stroke('top', [[.40, 1.34 - i * .055], [.60, 1.36 - i * .055]], .022, M.black, .004);

  // ---- face: one deep black mouth across the whole nose, square lamps, a steel blade below
  area('front', [[0, .705], [.80, .69], [.835, .655], [.815, .50], [.77, .475], [0, .475]], M.black, .004); stroke('front', curve([[0, .716], [.60, .710], [.815, .698], [.852, .655], [.83, .49]], 40), .012, M.steel, .009);
  for (let i = 0; i < 5; i++) stroke('front', [[0, .515 + i * .038], [.50 - i * .012, .515 + i * .038]], .008, M.gloss, .012);
  for (const [x, y, w] of [[.655, .535, .125], [.525, .515, .085]]) { const c = k => [[x - k, y - k], [x + w + k, y - k], [x + w + k, y + w * .82 + k], [x - k, y + w * .82 + k]]; area('front', c(.013), M.steel, .012); area('front', c(.002), M.gloss, .015); area('front', c(-.010), M.white, .018); } // the big lamp outside, a small one inside and lower
  { const s = new T.Shape([[-.80, 2.25], [-.76, 2.39], [-.40, 2.475], [0, 2.50], [.40, 2.475], [.76, 2.39], [.80, 2.25]].map(p => new T.Vector2(...p))); add(new T.ExtrudeGeometry(s, { depth: .075, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, .452, 0), M.steel); }
  area('front', [[0, .385], [.54, .385], [.62, .35], [.60, .315], [0, .315]], M.black, .014); stroke('front', [[0, .35], [.58, .35]], .009, M.gloss, .020); area('front', [[.66, .345], [.76, .35], [.755, .315], [.665, .31]], M.amber, .006);
  add(new T.BoxGeometry(1.42, .018, .22).translate(0, .205, 2.30), M.rubber); // chin

  // ---- flank: black sills, and a pipe down each side that ends before the back wheel
  area('side', [[1.16, .235], [1.12, .165], [-.86, .165], [-.89, .235]], M.black, .008); area('side', [[2.14, .60], [2.27, .60], [2.265, .572], [2.137, .572]], M.amber, .004);
  { const pipe = new T.CatmullRomCurve3([[.80, .27, 1.12], [.90, .225, .98], [.935, .195, .75], [.935, .19, .1], [.935, .19, -.62], [.965, .19, -.80]].map(p => new T.Vector3(...p))); both(new T.TubeGeometry(pipe, 40, .042, 12), M.steel); both(new T.CylinderGeometry(.056, .056, .95, 16).rotateX(Math.PI / 2).translate(.937, .19, .02), M.steel); both(new T.CircleGeometry(.034, 16).rotateY(Math.PI).translate(.966, .19, -.803), M.black);
    for (let i = 0; i < 7; i++) both(new T.BoxGeometry(.006, .02, .075).translate(.994, .19, .38 - i * .12), M.black); }

  // ---- tail: two long red bars a side on a black panel, steel blade
  area('back', [[0, .855], [.76, .845], [.80, .81], [.785, .66], [.74, .635], [0, .635]], M.black, .004); stroke('back', curve([[0, .866], [.60, .860], [.775, .852], [.818, .81], [.80, .65]], 40), .012, M.steel, .009);
  for (const y of [.685, .768]) { area('back', [[.29, y - .008], [.765, y - .008], [.765, y + .062], [.29, y + .062]], M.steel, .008); area('back', [[.30, y], [.755, y], [.755, y + .054], [.30, y + .054]], M.red, .012); }
  { const s = new T.Shape([[-.78, -2.20], [-.74, -2.33], [-.40, -2.40], [0, -2.42], [.40, -2.40], [.74, -2.33], [.78, -2.20]].map(p => new T.Vector2(...p))); add(new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, .595, 0), M.steel); }
  area('back', [[0, .825], [.20, .825], [.20, .70], [0, .70]], M.black, .006); area('back', [[0, .815], [.185, .815], [.185, .712], [0, .712]], mat(0xe9e4d4, .6, 0), .011); area('back', [[0, .46], [.62, .45], [.70, .36], [0, .345]], M.black, .004);
  { const rows = []; for (let i = 0; i <= 24; i++) { const x = .74 * i / 24, k = x / .74, y = (maps.top(x, -2.16) ?? .98) - .012, up = .060 * (1 - k ** 4) + .003; rows.push([[x, y, -2.10], [x, y + up * .55, -2.22], [x, y + up, -2.335 + .03 * k * k], [x, y + up - .018, -2.34 + .03 * k * k], [x, y - .06, -2.30 + .03 * k * k]]); } skin(rows, M.paint); } // a small lip at the end of the deck
  for (let i = -12; i <= 12; i++) { const x = i * .06, y = Math.min(maps.top(x - .03, .60) ?? .9, maps.top(x + .03, .60) ?? .9, maps.top(x, .60) ?? .9) - .03; add(new T.BoxGeometry(.062, .45, .02).translate(x, y - .225, .60), M.black); } // closes the gap between the dash and the hood, seen from the seat
}
