// Where each car's hood, roof and front fenders are, read off the models' own panel gaps, so a panel in another colour ends where the panel does.
// Metres in the model: x from the middle, y up, z forwards.
// hood: its outline from the middle of the front edge round to the windscreen, as [half width, z]. Up to seven points, z falling.
// door: z of the gap between fender and door at y = .3, .55 and .8. front: the same for the gap towards the bumper.
// seam: below this height the bumper reaches back to the wheel arch, at z = arch. roof: [lowest y, rear end, half width].
// scoop: [z of the back, z of the front, half width] of the free part of the hood. vents: [x, z] of the left one.
export const ZONES = {
  kaze: { hood: [[0, 1.985], [.36, 1.955], [.51, 1.885], [.60, 1.77], [.675, 1.40], [.695, 1.0], [.705, .70]], door: [.6, .615, .6], front: [1.79, 1.8, 1.62], roof: [1.0, -1.62, .85], scoop: [1.14, 1.72, .17], vents: [.42, 1.55] },
  suzume: { hood: [[0, 1.70], [.42, 1.66], [.55, 1.58], [.63, 1.45], [.67, 1.2], [.68, .98], [.68, .8]], door: [.74, .76, .74], front: [1.42, 1.5, 1.58], roof: [1.09, -1.95, .85], scoop: [1.2, 1.6, .23], vents: [.42, 1.35] },
  tsubame: { hood: [[0, 1.80], [.30, 1.78], [.42, 1.74], [.53, 1.64], [.60, 1.50], [.625, 1.3], [.62, 1.0]], door: [.98, 1.0, .91], front: [1.86, 1.9, 1.96], roof: [.95, -.62, .85], scoop: [1.40, 1.76, .14] },
  gt: { hood: [[0, 2.05], [.46, 2.01], [.80, 1.72], [.86, 1.45], [.85, 1.0], [.80, .7]], door: [.66, .62, .6], front: [1.6, 1.68, 1.76], roof: [1.1, -1.72, .84], scoop: [1.22, 1.78, .24], vents: [.46, 1.42] },
  gtwide: { hood: [[0, 1.90], [.3, 1.86], [.49, 1.80], [.545, 1.55], [.625, 1.25], [.67, 1.0], [.70, .62]], door: [.5, .56, .51], front: [1.75, 1.75, 1.78], seam: .475, arch: 1.5, roof: [1.02, -1.5, .85], scoop: [1.1, 1.6, .22], vents: [.45, 1.2] },
  c5: { hood: [[0, 1.90], [.2, 1.885], [.5, 1.72], [.505, 1.46], [.80, 1.44], [.79, 1.0], [.77, .65]], door: [.46, .44, .42], front: [1.66, 1.64, 1.75], seam: .49, arch: 1.66, roof: [.95, -1.9, .85], scoop: [1.0, 1.66, .24], vents: [.56, 1.15] },
  mustang: { hood: [[0, 2.17], [.35, 2.13], [.55, 2.0], [.64, 1.8], [.65, 1.4], [.64, .95]], door: [.76, .76, .73], front: [1.84, 1.84, 1.84], seam: .56, arch: 1.70, roof: [1.1, -1.55, .85], scoop: [1.45, 2.05, .2], vents: [.42, 1.25] },
  jeep: { hood: [[0, 2.13], [.5, 2.07], [.62, 1.9], [.73, 1.55], [.79, 1.2], [.80, 1.05]], door: [.88, .885, .86], front: [1.92, 1.92, 1.92], seam: .72, arch: 1.9, roof: [1.47, -2.2, .85], scoop: [1.35, 1.95, .2], vents: [.5, 1.5] },
  a80: { hood: [[0, 2.06], [.38, 2.04], [.79, 1.9], [.755, 1.77], [.70, 1.4], [.655, 1.07], [.62, .7]], door: [.62, .665, .665], front: [1.95, 1.95, 1.95], seam: .49, arch: 1.58, roof: [1.0, -1.64, .84], scoop: [1.44, 1.95, .24] },
  m4: { hood: [[0, 2.29], [.45, 2.26], [.64, 2.16], [.65, 2.0], [.636, 1.85], [.65, 1.55], [.62, .7]], door: [.805, .805, .8], front: [1.835, 1.835, 1.9], roof: [1.06, -1.85, .85], scoop: [1.0, 1.58, .25], vents: [.535, 1.35] },
  svj: { hood: [[0, 2.1], [.56, 2.06], [.60, 1.85], [.65, 1.5], [.68, 1.1], [.69, .95]], door: [.94, .94, .91], front: [1.72, 1.78, 1.84], scoop: [1.44, 1.9, .2], vents: [.4, 1.62] },
  charger: { hood: [[0, 2.62], [.66, 2.6], [.68, 2.45], [.71, 2.25], [.73, 1.75], [.72, 1.3], [.705, .8]], door: [.735, .755, .775], front: [2.7, 2.7, 2.7], roof: [1.08, -1.95, .85], vents: [.52, 1.55] },
  charger67: { hood: [[0, 2.62], [.665, 2.6], [.68, 2.45], [.70, 2.0], [.705, 1.6], [.70, 1.0], [.70, .8]], door: [.73, .752, .775], front: [2.7, 2.7, 2.7], roof: [1.08, -1.95, .85], scoop: [1.2, 1.95, .27], vents: [.5, 1.5] },
};
// Half the width of the hood at z.
export function hoodWidth(id, z) {
  const H = ZONES[id].hood;
  if (z >= H[0][1]) return 0;
  for (let i = 1; i < H.length; i++) if (z >= H[i][1]) return H[i][0] + (H[i - 1][0] - H[i][0]) * (z - H[i][1]) / (H[i - 1][1] - H[i][1] || 1);
  return H.at(-1)[0];
}
