// How a gun sits on a real VR gunstock: the six numbers, their steps and their words. Shared by the settings card and the headset.
/** How the gun sits on a real gunstock. Centimetres and degrees. */
export type Stock = { stockUp: number; stockSide: number; stockOut: number; stockTilt: number; stockAngle: number; stockRoll: number };
export type StockKey = keyof Stock;
/** plus and minus: what a number means in plain words. */
export const STOCK: { key: StockKey; name: string; step: number; most: number; unit: string; plus: string; minus: string }[] = [
  { key: "stockUp", name: "Up and down", step: 0.5, most: 20, unit: " cm", plus: "up", minus: "down" },
  { key: "stockSide", name: "Left and right", step: 0.5, most: 20, unit: " cm", plus: "right", minus: "left" },
  { key: "stockOut", name: "Forward and back", step: 0.5, most: 30, unit: " cm", plus: "forward", minus: "back" },
  { key: "stockTilt", name: "Tilt", step: 0.5, most: 60, unit: "°", plus: "muzzle up", minus: "muzzle down" },
  { key: "stockAngle", name: "Angle", step: 0.5, most: 60, unit: "°", plus: "muzzle right", minus: "muzzle left" },
  { key: "stockRoll", name: "Roll", step: 0.5, most: 90, unit: "°", plus: "leans right", minus: "leans left" },
];
export const stockWords = (key: StockKey, v: number) => { const r = STOCK.find((x) => x.key === key)!; return v ? `${Math.abs(v).toFixed(1)}${r.unit} ${v > 0 ? r.plus : r.minus}` : `0${r.unit}`; };
/** One step on, kept on the grid of steps and inside what a gunstock could need. */
export const nudge = (key: StockKey, v: number, by: number) => { const { step, most } = STOCK.find((x) => x.key === key)!; return Math.max(-most, Math.min(most, Math.round((Number.isFinite(v) ? v : 0) / step + by) * step)); };
