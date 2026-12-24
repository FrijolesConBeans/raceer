// "Kaze" (wind): an original front-engine, rear-drive coupe, modelled entirely in code. Wheels sit where the 'kaze' physics puts them.
import { buildLoft } from './loft.js';

// Cross-sections, nose to tail: z, then [x, y] of sill, lower side, waist, shoulder, deck edge, and centre height.
const body = [
  [2.10, [.60, .205], [.715, .275], [.735, .40], [.705, .535], [.46, .605], .622], [1.96, [.735, .165], [.825, .26], [.84, .41], [.805, .60], [.54, .682], .697],
  [1.62, [.80, .14], [.88, .265], [.89, .44], [.875, .705], [.62, .79], .772], [1.153, [.82, .14], [.90, .28], [.91, .50], [.905, .80], [.66, .862], .828],
  [.70, [.83, .13], [.895, .255], [.868, .48], [.892, .822], [.70, .902], .882], [.20, [.83, .13], [.892, .25], [.850, .47], [.888, .838], [.74, .925], .925],
  [-.40, [.83, .13], [.895, .25], [.858, .47], [.902, .855], [.75, .940], .945], [-.90, [.84, .14], [.915, .265], [.905, .49], [.940, .872], [.75, .960], .968],
  [-1.333, [.84, .165], [.935, .30], [.945, .53], [.958, .880], [.75, .972], .985], [-1.75, [.80, .20], [.90, .32], [.915, .54], [.925, .868], [.73, .968], .982],
  [-2.00, [.74, .255], [.85, .355], [.868, .54], [.875, .838], [.71, .958], .974], [-2.14, [.67, .31], [.79, .395], [.812, .54], [.815, .79], [.66, .915], .938]];
// Glasshouse: z, then half-width at the base, half-width and height of the roof edge, centre height.
const cabin = [[.92, .60, .44, .885, .905], [.62, .715, .535, .985, 1.03], [.28, .765, .575, 1.115, 1.172], [-.06, .775, .580, 1.198, 1.262], [-.42, .770, .572, 1.222, 1.286], [-.80, .745, .545, 1.186, 1.254], [-1.18, .69, .49, 1.098, 1.164], [-1.52, .61, .415, 1.004, 1.055], [-1.82, .50, .33, .948, .975]];


export const buildZCoupe = lite => buildLoft({ name: 'Kaze', wheels: [[.818, 1.153], [-.818, 1.153], [.853, -1.333], [-.853, -1.333]], r: .377, arch: .425, body, cabin, from: 2.10, to: -2.14, nose: .20, tail: .13, flare: [.046, .052], open: [.80, -1.62, .8], beltline: .84, mirror: [.925, .975, .50], paint: 0x0d6470, metal: 0x8a4f27, details }, lite);

function details({ T, M, add, area, stroke, curve, maps, mat, skin }) {
  // ---- roof: a painted twin-bubble skin floating on the black glasshouse, with slim pillars
  area('roof', [[0, .02], [.30, .03], [.47, -.03], [.555, -.20], [.553, -.52], [.51, -.84], [.44, -1.10], [.30, -.98], [0, -.93]], M.paint, .007);
  stroke('roof', curve([[.655, .86], [.66, .62], [.615, .34], [.572, .08], [.548, -.14]]), .044, M.paint, .006); stroke('roof', curve([[.50, -.86], [.47, -1.12], [.45, -1.42], [.47, -1.66]]), .085, M.paint, .006);
  stroke('pane', [[-.52, .90], [-.56, 1.16]], .022, M.black, .003); stroke('roof', curve([[0, .035], [.30, .045], [.48, -.02]]), .014, M.black, .006); stroke('roof', [[0, -1.06], [.33, -1.10], [.41, -1.2]], .01, M.black, .004);

  // ---- panel gaps
  const gap = .0085; stroke('side', curve([[.60, .30], [.615, .55], [.60, .80], [.56, .895]]), gap, M.black); stroke('side', curve([[-.66, .915], [-.70, .80], [-.72, .55], [-.60, .34], [-.50, .235]]), gap, M.black); stroke('side', [[.60, .30], [.53, .222], [-.50, .235]], gap, M.black);
  stroke('top', curve([[0, 1.985], [.36, 1.955], [.585, 1.80], [.675, 1.40], [.695, 1.0], [.705, .80]]), gap, M.black); stroke('top', curve([[0, -1.93], [.38, -1.925], [.60, -1.88], [.64, -1.72], [.60, -1.50]]), gap, M.black);
  stroke('side', curve([[1.72, .665], [1.80, .55], [1.79, .36]]), gap, M.black); stroke('side', curve([[-1.78, .80], [-1.86, .66], [-1.80, .44]]), gap, M.black); stroke('top', curve([[.20, 1.86], [.235, 1.5], [.30, 1.1], [.40, .86]]), .012, M.gloss, .0018); // hood pressing line
  area('side', [[-.38, .755], [-.56, .762], [-.565, .735], [-.385, .728]], M.gloss, .005); area('top', [[.30, 1.30], [.44, 1.27], [.47, 1.02], [.35, 1.05]], M.black, .003); for (let i = 0; i < 4; i++) stroke('top', [[.315 + i * .008, 1.255 - i * .058], [.45 + i * .006, 1.228 - i * .058]], .02, M.gloss, .009);

  // ---- face: slim blade lamps in smoked glass, one wide low intake
  area('front', [[.335, .515], [.40, .575], [.60, .588], [.755, .612], [.775, .575], [.70, .525], [.52, .497], [.40, .492]], M.gloss, .004);
  stroke('front', curve([[.395, .557], [.55, .570], [.745, .594]]), .013, M.white, .008); for (let i = 0; i < 3; i++) area('front', [[.47 + i * .075, .515 + i * .007], [.515 + i * .075, .519 + i * .007], [.522 + i * .075, .545 + i * .008], [.477 + i * .075, .541 + i * .008]], M.white, .013);
  area('front', [[0, .405], [.42, .405], [.56, .36], [.60, .25], [.48, .222], [0, .222]], M.black, .003); for (let i = 0; i < 5; i++) stroke('front', [[0, .248 + i * .033], [.565 - Math.abs(i - 1) * .022, .248 + i * .033]], .010, M.gloss, .014);
  stroke('front', curve([[0, .418], [.43, .418], [.575, .37], [.622, .245]]), .012, M.copper, .008); area('front', [[.66, .43], [.735, .445], [.745, .29], [.675, .25]], M.black, .003); stroke('front', [[.70, .425], [.708, .275]], .012, M.gloss, .012); area('front', [[-.028, .650], [.028, .650], [.040, .632], [0, .598], [-.040, .632]], M.copper, .006, false);

  // ---- flank: air outlet behind the front wheel, black sills
  area('side', [[.655, .70], [.60, .72], [.47, .52], [.52, .46], [.625, .50]], M.black, .003); stroke('side', [[.628, .690], [.533, .478]], .012, M.copper, .010); area('side', [[1.72, .505], [1.80, .505], [1.79, .478], [1.715, .478]], M.amber, .004);
  area('side', [[.72, .235], [.66, .155], [.62, .135], [-.86, .145], [-.92, .165], [-.93, .245], [-.80, .222], [.60, .205]], M.black, .012);

  // ---- tail: a dark band with one unbroken light line, diffuser, centre exhausts
  area('back', [[0, .822], [.56, .815], [.765, .785], [.785, .70], [.70, .675], [0, .675]], M.gloss, .004); stroke('back', curve([[0, .770], [.55, .764], [.735, .740], [.752, .712]]), .016, M.red, .009); stroke('back', [[.60, .715], [.725, .705]], .022, M.red, .008); stroke('back', [[.44, .715], [.555, .715]], .018, M.white, .007);
  area('back', [[0, .475], [.50, .475], [.60, .43], [.655, .345], [0, .325]], M.black, .004); area('back', [[-.20, .655], [.20, .655], [.20, .555], [-.20, .555]], M.black, .005, false); area('back', [[-.185, .645], [.185, .645], [.185, .565], [-.185, .565]], mat(0xe9e4d4, .6, 0), .010, false);
  const pipe = (x) => { add(new T.CylinderGeometry(.052, .052, .16, 22, 1, true).rotateX(Math.PI / 2).translate(x, .392, -2.185), M.steel); add(new T.RingGeometry(.040, .054, 22).rotateY(Math.PI).translate(x, .392, -2.266), M.steel); add(new T.CircleGeometry(.041, 18).rotateY(Math.PI).translate(x, .392, -2.225), M.black); }; pipe(.085); pipe(-.085);
  for (const x of [-.46, -.28, .28, .46]) add(new T.BoxGeometry(.012, .13, .30).translate(x, .30, -2.03), M.gloss);
  { const rows = []; for (let i = 0; i <= 24; i++) { const x = .735 * i / 24, k = x / .735, y = (maps.top(x, -1.96) ?? .9) - .014, up = .072 * (1 - k ** 3.2) + .003; rows.push([[x, y, -1.93 + .1 * k * k], [x, y + up * .45, -2.05 + .1 * k * k], [x, y + up, -2.185 + .13 * k * k], [x, y + up - .016, -2.192 + .13 * k * k], [x, y - .05, -2.13 + .1 * k * k]]); } skin(rows, M.paint); } // ducktail
  { const s = new T.Shape([[-.70, 1.86], [-.62, 2.02], [-.30, 2.165], [0, 2.195], [.30, 2.165], [.62, 2.02], [.70, 1.86]].map(p => new T.Vector2(...p))); add(new T.ExtrudeGeometry(s, { depth: .016, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, .165, 0), M.rubber); } // splitter

}
