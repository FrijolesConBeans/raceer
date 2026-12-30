// Every look you can buy for a car, as plain data. The shop reads names and prices here, cars/custom.js reads what to draw.
// flat: price in dollars. level: reputation level it unlocks at.
export const DEFAULT_LOOK = {
  paint: 'stock', finish: 'stock', hood: 'stock', roof: 'stock', fenders: 'stock', kit: 'stock', // colours
  rims: 'stock', rimColor: 'stock', tires: 'stock', caliper: 'stock', ride: 'stock', stance: 'stock', // wheels
  tint: 'stock', headlights: 'stock', taillights: 'stock', glow: 'none', smoke: 'stock', plate: '',
  spoiler: 'none', splitter: 'none', skirts: 'none', diffuser: 'none', scoop: 'none', flares: 'none', canards: 'none', exhaust: 'stock', // bolted on
  dash: 'stock',
};
const o = (id, name, flat, level = 1, more = {}) => ({ id, name, flat, level, ...more });
// A panel in its own colour. Carbon is drawn as a weave (cars/custom-paint.js).
const panel = (name, flat) => ({ name, options: [
  o('stock', 'Same as the car', 0), o('black', 'Gloss black', flat, 1, { color: '#08090b' }), o('white', 'White', flat, 1, { color: '#e6e5df' }), o('gray', 'Storm gray', flat, 2, { color: '#4d565f' }),
  o('red', 'Red', flat * 1.25, 3, { color: '#a3140f' }), o('blue', 'Blue', flat * 1.25, 3, { color: '#0f2f66' }), o('gold', 'Gold', flat * 1.5, 6, { color: '#b98a2e' }), o('carbon', 'Carbon fiber', flat * 4, 5),
] });

export const LOOKS_FOR_SALE = {
  paint: { name: 'Paint', options: [
    o('stock', 'Factory color', 0), o('bayou', 'Bayou black', 600, 1, { color: '#0b0c0f' }), o('chalk', 'Chalk', 600, 1, { color: '#d9d6cc' }),
    o('storm', 'Storm gray', 600, 1, { color: '#4d565f' }), o('brick', 'Fifth Ward red', 700, 1, { color: '#a3140f' }), o('navy', 'Ship Channel blue', 700, 1, { color: '#0f2f66' }),
    o('gulf', 'Gulf teal', 900, 3, { color: '#0e7f86' }), o('marigold', 'Marigold', 900, 3, { color: '#e39a0b' }), o('pine', 'Piney green', 900, 4, { color: '#12452c' }),
    o('burnt', 'Burnt orange', 1100, 5, { color: '#c2500c' }), o('sky', 'Clear sky', 1100, 5, { color: '#5aa7d6' }), o('plum', 'Midnight plum', 1400, 7, { color: '#3a1552' }),
    o('lime', 'Lime', 1400, 8, { color: '#8fc31a' }), o('rose', 'Azalea', 1400, 9, { color: '#d43d7d' }), o('sand', 'Desert sand', 1400, 10, { color: '#b99a6b' }), o('ice', 'Ice white', 1800, 12, { color: '#eef4f8' }),
  ] },
  finish: { name: 'Finish', options: [o('stock', 'Factory finish', 0), o('gloss', 'Gloss', 500), o('metallic', 'Metallic', 1200, 3), o('satin', 'Satin', 1800, 5), o('matte', 'Matte', 2200, 6), o('pearl', 'Pearl', 3500, 9), o('chrome', 'Chrome', 9000, 15)] },
  hood: panel('Hood color', 400),
  roof: panel('Roof color', 400),
  fenders: panel('Fender color', 500),
  kit: { name: 'Body kit color', options: [o('stock', 'Black', 0), o('body', 'Same as the car', 500, 1), ...panel('', 400).options.filter(p => !['stock', 'black'].includes(p.id))] }, // everything bolted on
  rims: { name: 'Wheels', options: [o('stock', 'Factory wheels', 0), o('five', 'Five spoke', 1400, 2), o('mesh', 'Mesh', 1900, 4), o('split', 'Split six', 2400, 6), o('turbine', 'Turbine', 3000, 8), o('steel', 'Steelies', 700, 1), o('ten', 'Ten spoke', 1700, 3), o('cross', 'Cross lace', 2600, 7), o('aero', 'Aero disc', 3400, 9), o('dish', 'Deep dish', 3800, 11), o('swanga', 'Swangas', 6500, 13)] },
  rimColor: { name: 'Wheel color', options: [o('stock', 'Factory', 0), o('silver', 'Silver', 250, 1, { color: '#b9bec4' }), o('black', 'Black', 250, 1, { color: '#121316' }), o('bronze', 'Bronze', 400, 3, { color: '#8a5a2b' }), o('gold', 'Gold', 700, 6, { color: '#c89a3a' }), o('white', 'White', 400, 4, { color: '#e8e8e4' }), o('red', 'Red', 500, 5, { color: '#a81612' }), o('chrome', 'Chrome', 1600, 10, { color: '#eef1f4' })] },
  tires: { name: 'Tire lettering', options: [o('stock', 'Plain black', 0), o('white', 'White letters', 300, 1, { color: '#ecebe6' }), o('red', 'Red letters', 350, 2, { color: '#d3221a' }), o('yellow', 'Yellow letters', 350, 3, { color: '#f0c419' }), o('band', 'Whitewalls', 600, 5, { color: '#eceae2' })] },
  caliper: { name: 'Brake calipers', options: [o('stock', 'Factory', 0), o('red', 'Red', 300, 1, { color: '#c01a12' }), o('yellow', 'Yellow', 300, 1, { color: '#f2b90c' }), o('blue', 'Blue', 350, 2, { color: '#1550c8' }), o('black', 'Black', 250, 1, { color: '#15161a' }), o('green', 'Acid green', 450, 5, { color: '#79c51c' }), o('orange', 'Orange', 450, 6, { color: '#ee5a10' }), o('gold', 'Gold', 700, 9, { color: '#c89a3a' })] },
  ride: { name: 'Ride height', /* drop: metres. In the career the car really sits there: career/build.js */ options: [o('stock', 'Factory height', 0), o('low', 'Lowered', 700, 2, { drop: .02 }), o('lower', 'Low', 1300, 5, { drop: .038 }), o('slam', 'Slammed', 2400, 9, { drop: .056 }), o('lift', 'Lifted', 1100, 4, { drop: -.05 })] },
  stance: { name: 'Wheel stance', options: [o('stock', 'Factory', 0), o('flush', 'Flush', 500, 2, { out: .022 }), o('wide', 'Wide', 1200, 5, { out: .05 }), o('camber', 'Cambered', 1400, 7, { out: .02, camber: 4.5 }), o('show', 'Show camber', 2600, 11, { out: .035, camber: 9 })] },
  headlights: { name: 'Headlights', options: [o('stock', 'Factory', 0), o('yellow', 'Yellow', 300, 1, { color: '#ffc21a' }), o('ice', 'Ice blue', 450, 3, { color: '#6fb6ff' }), o('violet', 'Violet', 700, 6, { color: '#a35cff' }), o('green', 'Green', 700, 7, { color: '#4dff6e' }), o('red', 'Red', 900, 10, { color: '#ff2a1c' })] },
  taillights: { name: 'Taillights', options: [o('stock', 'Factory', 0), o('smoked', 'Smoked', 400, 2, { color: '#4a0a08' }), o('amber', 'Amber', 450, 4, { color: '#ff7a12' }), o('ice', 'Ice blue', 700, 7, { color: '#4a9dff' }), o('violet', 'Violet', 700, 8, { color: '#9b45ff' }), o('white', 'White', 800, 10, { color: '#f0f2ff' })] },
  smoke: { name: 'Tire smoke', options: [o('stock', 'White', 0), o('black', 'Black', 500, 3, { color: '#2a2a2e' }), o('red', 'Red', 900, 4, { color: '#e0392b' }), o('blue', 'Blue', 900, 4, { color: '#3b7be8' }), o('green', 'Green', 900, 6, { color: '#54cf5a' }), o('purple', 'Purple', 1200, 8, { color: '#9a55e6' }), o('pink', 'Pink', 1200, 9, { color: '#f070b4' }), o('gold', 'Gold', 1800, 12, { color: '#e8b13c' })] },
  tint: { name: 'Window tint', options: [o('stock', 'Factory glass', 0), o('light', 'Light smoke', 200), o('dark', 'Dark smoke', 350, 2), o('limo', 'Limo black', 600, 4)] },
  glow: { name: 'Underglow', options: [o('none', 'None', 0), o('white', 'White', 900, 3, { color: '#dfe9ff' }), o('red', 'Red', 900, 3, { color: '#ff2a1c' }), o('blue', 'Blue', 900, 3, { color: '#2f6bff' }), o('green', 'Green', 1200, 5, { color: '#2bff6a' }), o('purple', 'Purple', 1500, 7, { color: '#a044ff' }), o('orange', 'Orange', 1500, 7, { color: '#ff7a1a' }), o('pink', 'Pink', 1800, 9, { color: '#ff4fae' })] },
  spoiler: { name: 'Spoiler', options: [o('none', 'Factory rear', 0), o('lip', 'Lip', 700, 2), o('duck', 'Ducktail', 1300, 4), o('street', 'Street wing', 2200, 6), o('gt', 'GT wing', 4200, 10)] },
  splitter: { name: 'Front splitter', options: [o('none', 'None', 0), o('street', 'Street lip', 800, 3), o('race', 'Race splitter', 2400, 8)] },
  skirts: { name: 'Side skirts', options: [o('none', 'None', 0), o('street', 'Street skirts', 800, 3), o('race', 'Race skirts', 2200, 8)] },
  scoop: { name: 'Hood scoop', options: [o('none', 'Factory hood', 0), o('street', 'Hood scoop', 900, 2), o('cowl', 'Cowl hood', 1500, 4), o('ram', 'Twin ram air', 1900, 6), o('vents', 'Heat vents', 1300, 5)] },
  flares: { name: 'Fender flares', options: [o('none', 'Factory fenders', 0), o('street', 'Street flares', 1600, 4), o('race', 'Wide body', 4800, 10)] },
  canards: { name: 'Canards', options: [o('none', 'None', 0), o('street', 'Single canards', 600, 3), o('race', 'Double canards', 1400, 8)] },
  exhaust: { name: 'Exhaust tips', options: [o('stock', 'Factory tips', 0), o('twin', 'Big twins', 600, 1), o('quad', 'Quads', 1100, 4), o('cannon', 'Single cannon', 900, 3), o('burnt', 'Burnt titanium', 2400, 8)] },
  dash: { name: 'Dashboard', options: [o('stock', 'Chrome dash', 0), o('walnut', 'Walnut dash', 2500)] }, // the Charger only. Gus made both
  diffuser: { name: 'Rear diffuser', options: [o('none', 'None', 0), o('street', 'Street diffuser', 900, 4), o('race', 'Race diffuser', 2600, 9)] },
};
export const PLATE_PRICE = 250, PLATE_MAX = 7; // letters, numbers and a space
export const lookOption = (slot, id) => LOOKS_FOR_SALE[slot]?.options.find(x => x.id === id);

// Looks not sold for a car: { slot: [ids] }.
// Tint: only the A80 and the SVJ have windows that show one. The others leave the factory nearly black, so it would cost money and change nothing you can see.
// The 350Z's fenders are wide already. The SVJ has no roof, and the Tsubame's and the A80's hoods are full of factory vents already.
const all = slot => LOOKS_FOR_SALE[slot].options.slice(1).map(x => x.id);
export const unavailable = id => ({ ...(id !== 'a80' && id !== 'svj' && { tint: ['light', 'dark', 'limo'] }), ...(id !== 'charger' && { dash: ['walnut'] }), ...(id === 'svj' && { roof: all('roof') }), ...(id === 'jeep' && { spoiler: ['lip', 'duck', 'street'] }), ...(id === 'gt' && { flares: all('flares') }), ...(id === 'tsubame' && { scoop: ['vents'] }), ...(id === 'a80' && { scoop: ['vents', 'cowl'] }) });
