// The career in numbers: what cars and parts cost, what they do, and the events. Play money only.
export const START = { car: 'kaze', money: 1500 };
export const CAR_PRICES = { kaze: 9000, gt: 10000, suzume: 12000, c5: 14000, mustang: 16000, a80: 19000, charger: 22000, jeep: 24000, m4: 26000, tsubame: 34000, svj: 58000 }, SHOWROOM = { a80: 3, charger: 4, jeep: 4, m4: 5, tsubame: 8, svj: 12 }; // stars needed before the dealer will talk to you
// Each step of a part: price as a share of the car's price (plus a flat bit), and what it changes in the car's numbers.
export const PARTS = {
  engine: { name: 'Engine', cost: [.07, .12, .19], step: .06 }, // more torque at every rev
  tyres: { name: 'Tyres', cost: [.06, .1, .16], step: .025 }, // more grip, front and rear
  brakes: { name: 'Brakes', cost: [.04, .07, .11], step: .06 },
  weight: { name: 'Weight', cost: [.06, .11, .18], step: .03 }, // parts taken out
};
export const CLASSES = [['C', 0], ['B', 335], ['A', 385], ['S', 430]];
// kind: 'race' = finish in front of the others, 'time' = beat the medal times. stars: how many you need to enter.
// rules: most / least = class allowed, cars = only these. pay: first to last (race) or gold, silver, bronze, finished (time).
const race = (id, name, route, stars, level, rivals, pay, rules = {}, laps = 3) => ({ id, name, kind: 'race', place: route.split('/')[0], route: route.split('/')[1], stars, level, rivals, pay, rules, laps });
const run = (id, name, route, stars, pay, rules = {}) => ({ id, name, kind: 'time', place: route.split('/')[0], route: route.split('/')[1], stars, pay, rules });
export const EVENTS = [
  run('akagi-1', 'After the Rain', 'akagi/lap', 0, [3000, 2200, 1500, 600]),
  race('dallas-1', 'Dallas Street Opener', 'houston/dallas', 0, 'easy', ['gt', 'kaze', 'gt'], [3400, 2400, 1600, 900], { most: 'B' }),
  run('momiji-1', 'Momiji Climb', 'momiji/stage', 0, [3400, 2500, 1700, 700]),
  run('desert-1', 'Desert Run', 'desert/stage', 2, [3700, 2600, 1800, 700]),
  race('market-1', 'Market Square Night', 'houston/market', 4, 'easy', ['gt', 'c5', 'kaze', 'gt'], [4800, 3400, 2400, 1600, 1000]),
  race('sprint-1', 'Houston Sprint', 'houston/sprint', 6, 'medium', ['c5', 'gt', 'kaze', 'gt'], [6500, 4700, 3200, 2100, 1300], {}, false),
  race('akagi-2', 'Akagi Club Race', 'akagi/lap', 7, 'medium', ['c5', 'gt', 'kaze', 'c5'], [7300, 5200, 3600, 2300, 1400], { most: 'B' }),
  race('eado-1', 'EaDo Rumble', 'houston/eado', 9, 'medium', ['m4', 'c5', 'gt', 'c5'], [8800, 6400, 4400, 2900, 1700]),
  run('momiji-2', 'Momiji, Quick Cars Only', 'momiji/stage', 10, [8400, 6100, 4200, 1600], { least: 'B' }),
  race('circuit-1', 'Downtown Circuit', 'houston/circuit', 12, 'medium', ['m4', 'm4', 'c5', 'gt'], [10700, 7700, 5300, 3400, 2000]),
  run('desert-2', 'Desert Express', 'desert/stage', 13, [10400, 7500, 5200, 2000], { least: 'A' }),
  race('dallas-2', 'Dallas Street Masters', 'houston/dallas', 15, 'hard', ['m4', 'c5', 'm4', 'gt'], [12400, 8800, 6100, 3900, 2300]),
  race('market-2', 'Market Square Masters', 'houston/market', 16, 'hard', ['m4', 'm4', 'c5', 'm4'], [15000, 10800, 7400, 4800, 2900]),
  race('eado-2', 'EaDo Masters', 'houston/eado', 17, 'hard', ['svj', 'm4', 'm4', 'c5'], [18200, 13000, 9100, 5800, 3400]),
  race('final', 'Houston Grand Prix', 'houston/circuit', 18, 'hard', ['svj', 'svj', 'm4', 'm4'], [32500, 22100, 14300, 9100, 5200]),
];
