// Every look you can buy for a car, as plain data. The shop reads names and prices here, cars/custom.js reads what to draw.
// flat: price in dollars. level: reputation level it unlocks at.
export const DEFAULT_LOOK = { paint: 'stock', finish: 'stock', rims: 'stock', rimColor: 'stock', tint: 'stock', glow: 'none', plate: '', spoiler: 'none', splitter: 'none', skirts: 'none', diffuser: 'none', dash: 'stock' };
const o = (id, name, flat, level = 1, more = {}) => ({ id, name, flat, level, ...more });

export const LOOKS_FOR_SALE = {
  paint: { name: 'Paint', options: [
    o('stock', 'Factory color', 0), o('bayou', 'Bayou black', 600, 1, { color: '#0b0c0f' }), o('chalk', 'Chalk', 600, 1, { color: '#d9d6cc' }),
    o('storm', 'Storm gray', 600, 1, { color: '#4d565f' }), o('brick', 'Fifth Ward red', 700, 1, { color: '#a3140f' }), o('navy', 'Ship Channel blue', 700, 1, { color: '#0f2f66' }),
    o('gulf', 'Gulf teal', 900, 3, { color: '#0e7f86' }), o('marigold', 'Marigold', 900, 3, { color: '#e39a0b' }), o('pine', 'Piney green', 900, 4, { color: '#12452c' }),
    o('burnt', 'Burnt orange', 1100, 5, { color: '#c2500c' }), o('sky', 'Clear sky', 1100, 5, { color: '#5aa7d6' }), o('plum', 'Midnight plum', 1400, 7, { color: '#3a1552' }),
    o('lime', 'Lime', 1400, 8, { color: '#8fc31a' }), o('rose', 'Azalea', 1400, 9, { color: '#d43d7d' }), o('sand', 'Desert sand', 1400, 10, { color: '#b99a6b' }), o('ice', 'Ice white', 1800, 12, { color: '#eef4f8' }),
  ] },
  finish: { name: 'Finish', options: [o('stock', 'Factory finish', 0), o('gloss', 'Gloss', 500), o('metallic', 'Metallic', 1200, 3), o('satin', 'Satin', 1800, 5), o('matte', 'Matte', 2200, 6), o('pearl', 'Pearl', 3500, 9), o('chrome', 'Chrome', 9000, 15)] },
  rims: { name: 'Wheels', options: [o('stock', 'Factory wheels', 0), o('five', 'Five spoke', 1400, 2), o('mesh', 'Mesh', 1900, 4), o('split', 'Split six', 2400, 6), o('turbine', 'Turbine', 3000, 8), o('dish', 'Deep dish', 3800, 11), o('swanga', 'Swangas', 6500, 13)] },
  rimColor: { name: 'Wheel color', options: [o('stock', 'Factory', 0), o('silver', 'Silver', 250, 1, { color: '#b9bec4' }), o('black', 'Black', 250, 1, { color: '#121316' }), o('bronze', 'Bronze', 400, 3, { color: '#8a5a2b' }), o('gold', 'Gold', 700, 6, { color: '#c89a3a' }), o('white', 'White', 400, 4, { color: '#e8e8e4' }), o('red', 'Red', 500, 5, { color: '#a81612' }), o('chrome', 'Chrome', 1600, 10, { color: '#eef1f4' })] },
  tint: { name: 'Window tint', options: [o('stock', 'Factory glass', 0), o('light', 'Light smoke', 200), o('dark', 'Dark smoke', 350, 2), o('limo', 'Limo black', 600, 4)] },
  glow: { name: 'Underglow', options: [o('none', 'None', 0), o('white', 'White', 900, 3, { color: '#dfe9ff' }), o('red', 'Red', 900, 3, { color: '#ff2a1c' }), o('blue', 'Blue', 900, 3, { color: '#2f6bff' }), o('green', 'Green', 1200, 5, { color: '#2bff6a' }), o('purple', 'Purple', 1500, 7, { color: '#a044ff' }), o('orange', 'Orange', 1500, 7, { color: '#ff7a1a' }), o('pink', 'Pink', 1800, 9, { color: '#ff4fae' })] },
  spoiler: { name: 'Spoiler', options: [o('none', 'Factory rear', 0), o('lip', 'Lip', 700, 2), o('duck', 'Ducktail', 1300, 4), o('street', 'Street wing', 2200, 6), o('gt', 'GT wing', 4200, 10)] },
  splitter: { name: 'Front splitter', options: [o('none', 'None', 0), o('street', 'Street lip', 800, 3), o('race', 'Race splitter', 2400, 8)] },
  skirts: { name: 'Side skirts', options: [o('none', 'None', 0), o('street', 'Street skirts', 800, 3), o('race', 'Race skirts', 2200, 8)] },
  dash: { name: 'Dashboard', options: [o('stock', 'Chrome dash', 0), o('walnut', 'Walnut dash', 2500)] }, // the Charger only. Gus made both
  diffuser: { name: 'Rear diffuser', options: [o('none', 'None', 0), o('street', 'Street diffuser', 900, 4), o('race', 'Race diffuser', 2600, 9)] },
};
export const PLATE_PRICE = 250, PLATE_MAX = 7; // letters, numbers and a space
export const lookOption = (slot, id) => LOOKS_FOR_SALE[slot]?.options.find(x => x.id === id);

// Looks not sold for a car: { slot: [ids] }. Only the A80 and the SVJ have windows that show a tint: the others leave the factory nearly black,
// so it would cost money and change nothing you can see.
export const unavailable = id => ({ ...(id !== 'a80' && id !== 'svj' && { tint: ['light', 'dark', 'limo'] }), ...(id !== 'charger' && { dash: ['walnut'] }) });
