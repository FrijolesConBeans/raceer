// The Houston career in numbers: prices, levels, parts, police money and the events. Plain data, play money only.

export const START_MONEY = 1500;
export const SELL_SHARE = .55; // of what was paid for a car and its performance parts

export const CAR_PRICES = { kaze: 22000, gt: 23000, suzume: 24000, c5: 26000, mustang: 30000, a80: 36000, charger: 44000, jeep: 48000, m4: 52000, tsubame: 80000, svj: 190000 };
export const CAR_LEVELS = { kaze: 1, gt: 1, suzume: 1, c5: 3, mustang: 4, a80: 6, charger: 7, jeep: 8, m4: 9, tsubame: 12, svj: 17 };

// Reputation needed to reach each level: index 0 is level 1, the last is level 20.
export const LEVEL_REP = [0, 150, 350, 600, 900, 1300, 1800, 2400, 3100, 3900, 4800, 5800, 6900, 8100, 9400, 10800, 12300, 14000, 15800, 17800];

// Performance parts. price: share of the car's price plus a flat bit, per tier 1 to 3.
export const TIER_NAMES = ['Stock', 'Street', 'Sport', 'Race'];
export const TIER_LEVELS = [1, 1, 5, 10];
export const PART_FLAT = 500;
// about: what you notice. but: what it costs you, where there is something.
export const PART_LIST = {
  engine: { name: 'Engine', about: 'More pull at every rev', but: '', cost: [.06, .11, .18] },
  turbo: { name: 'Turbo', about: 'A big shove once it spins up', but: 'You wait for it, longer the bigger it is, and it is a little weaker off boost', cost: [.06, .11, .17] },
  blower: { name: 'Supercharger', about: 'Strong from low revs, with no waiting', but: 'Adds weight, and gives less at the top. It takes the turbo\'s place', cost: [.06, .11, .17] },
  cam: { name: 'Camshaft', about: 'Pulls harder and revs higher at the top, with a choppier idle', but: 'Weaker at low revs', cost: [.02, .04, .07] },
  gearbox: { name: 'Gearbox', about: 'Shifts faster, and shorter gears pull harder', but: 'Can cost top speed on the highway', cost: [.04, .07, .11] },
  tyres: { name: 'Tire grade', about: 'Wider tires of the same kind, the rear ones most', but: '', cost: [.05, .09, .14] },
  brakes: { name: 'Brakes', about: 'Bites sooner and stops shorter. A light press stays gentle', but: '', cost: [.03, .05, .08] },
  suspension: { name: 'Suspension grade', about: 'Better dampers: leans less and settles quicker', but: '', cost: [.03, .06, .09] },
  weight: { name: 'Weight', about: 'Parts taken out: quicker to speed up, turn and change direction', but: '', cost: [.05, .09, .14] },
  nitrous: { name: 'Nitrous', about: 'A burst of extra push that refills', but: 'It can light up the tires', cost: [.04, .07, .11] },
};
// What each tier changes is in build.js.
export const NITROUS = [null, { tank: 2.5, push: .3, refill: 30 }, { tank: 3.5, push: .45, refill: 25 }, { tank: 5, push: .6, refill: 20 }];

// Police. All by stars, index 0 to 5.
export const BOUNTY = {
  perSecond: [0, 6, 10, 15, 22, 30],
  newStar: [0, 0, 100, 200, 350, 500],
  moving: 12, // m/s: standing still or crawling earns nothing
  close: { metres: 30, speed: 18, times: 1.5 }, // near a patrol at speed pays more
  ram: { amount: 50, every: 5 },
  most: 20000,
  perRep: 25, // dollars of escaped bounty for one reputation
  fineShare: [0, .03, .05, .07, .09, .12],
  fineMost: [0, 500, 1000, 1800, 3000, 5000],
};

// ---- events. Money and reputation by place, as shares of the winner's.
export const PLACE_SHARE = [1, .72, .56, .45, .38, .33];
export const MEDAL_SHARE = [1, .68, .48, .2]; // gold, silver, bronze, finished
export const REPEAT_SHARE = .6; // a result no better than your best
export const CLEAN_SHARE = .1;

const pay = (cash, rep, shares) => ({ cash: shares.map(s => Math.round(cash * s / 50) * 50), rep: shares.map(s => Math.round(rep * s)) });
const cashFor = level => 2200 + 620 * (level - 1) + 18 * (level - 1) ** 2;
const repFor = level => 110 + 17 * level;

// Rivals as 'car:tier': the tier goes on engine, tyres, brakes and weight, and from tier 2 on turbo and gearbox too.
function rivals(list) {
  return list.split(' ').map(entry => {
    const [car, tier = '0'] = entry.split(':'), t = +tier, parts = {};
    if (t) for (const k of t > 1 ? ['engine', 'turbo', 'gearbox', 'tyres', 'brakes', 'weight'] : ['engine', 'tyres', 'brakes', 'weight']) parts[k] = t;
    return { car, parts };
  });
}
function race(id, name, route, level, skill, field, laps = 1, rules = {}) {
  return { id, name, kind: 'race', route, level, skill, laps, rules, rivals: rivals(field), pay: pay(cashFor(level) * (laps > 2 ? 1.15 : 1), repFor(level), PLACE_SHARE) };
}
// Drift targets come from node next/tools/drift-score.mjs houston: a computer slides the 350Z round each route, scored by race/drift.js (metres a
// second x degrees x seconds x a multiplier that climbs every 2 s). An ordinary driver in a stock car gets about 5,000, a practised one 13,000 to 16,000,
// so bronze needs no parts. The same driver with a full drift setup gets 22,000 to 26,000 and 50,000 to 67,000 on his best run: silver, and gold.
function drift(id, name, route, level, bronze, silver, gold) {
  return { id, name, kind: 'drift', route, level, laps: 1, rules: {}, rivals: [], target: { bronze, silver, gold }, pay: pay(cashFor(level) * .9, repFor(level) * .9, MEDAL_SHARE) };
}
// A pursuit job has no route: get the police to the asked number of stars, then lose them.
function pursuit(id, name, level, stars) {
  return { id, name, kind: 'pursuit', route: null, level, laps: 1, rules: {}, rivals: [], target: stars, pay: pay(cashFor(level) * (.7 + .1 * stars), repFor(level), [1]) };
}

export const EVENTS = [
  race('congress-1', 'Congress Warm Up', 'congress', 1, 'easy', 'kaze gt suzume'),
  race('rusk-1', 'Rusk After Dark', 'rusk', 1, 'easy', 'gt suzume kaze'),
  race('canal-1', 'Canal Night Run', 'canal', 1, 'easy', 'kaze gt kaze'),
  drift('switch-1', 'Capitol Sideways', 'switch', 2, 5000, 20000, 45000),
  race('lamar-1', 'Lamar Lot Meet', 'lamar', 2, 'easy', 'gt kaze suzume gt', 2),
  race('cross-1', 'Crosstown Dare', 'cross', 3, 'easy', 'kaze suzume gt c5'),
  pursuit('heat-1', 'Loud Pipes', 3, 1),
  race('skyline-1', 'Skyline Shakedown', 'skyline', 4, 'easy', 'c5 gt suzume'),
  race('avenida-1', 'Avenida Cruise Night', 'avenida', 4, 'easy', 'gt:1 kaze:1 c5 suzume:1', 2),
  race('sprint-1', 'Downtown Dash', 'sprint', 5, 'easy', 'c5 c5:1 kaze:1', 1, { most: 'C' }),
  drift('zigzag-1', 'Eastside Smoke', 'zigzag', 5, 5000, 25000, 55000),
  race('prairie-1', 'Prairie Street Scrap', 'prairie', 6, 'easy', 'c5 a80:1 suzume:1 c5', 2),
  pursuit('heat-2', 'Two Star Night', 6, 2),
  race('market-1', 'Market Square Meet', 'market', 7, 'easy', 'c5 a80:1 c5 c5', 2),
  race('congress-2', 'Congress Payback', 'congress', 7, 'easy', 'a80 c5:1 c5'),
  race('commerce-1', 'Commerce After Hours', 'commerce', 8, 'easy', 'a80 c5:1 m4 c5', 2),
  drift('slide-1', 'Texas Tail Out', 'slide', 8, 4000, 12000, 30000),
  race('dallas-1', 'Dallas Street Throwdown', 'dallas', 9, 'easy', 'm4 a80:1 c5:1 a80', 2, { most: 'B' }),
  pursuit('heat-3', 'Wanted on the East End', 9, 3),
  race('canal-2', 'Ship Channel Money Run', 'canal', 10, 'easy', 'a80 c5:1 a80'),
  race('chartres-1', 'Chartres Street Kings', 'chartres', 10, 'easy', 'm4 a80 a80 c5:2', 2),
  race('circuit-1', 'Downtown Night Cup', 'circuit', 11, 'easy', 'm4 m4:1 a80:1 a80', 2),
  race('eado-1', 'EaDo Block Party', 'eado', 11, 'easy', 'a80:2 a80:1 m4:1 m4', 3),
  drift('switch-2', 'Capitol Sideways Finals', 'switch', 12, 14000, 35000, 60000),
  race('rusk-2', 'Rusk Rematch', 'rusk', 12, 'easy', 'c5:1 mustang:2 a80:1'),
  pursuit('heat-4', 'Four Star Fugitive', 12, 4),
  race('lamar-2', 'Lamar Grudge Match', 'lamar', 13, 'easy', 'm4:2 m4:1 a80:3 a80:2', 3, { least: 'B' }),
  race('cross-2', 'Crosstown High Stakes', 'cross', 13, 'medium', 'a80:1 c5:1 m4'),
  race('avenida-2', 'Avenida Invitational', 'avenida', 14, 'easy', 'tsubame:3 tsubame:2 m4:3 m4:2', 3),
  race('skyline-2', 'Skyline Pink Slip Night', 'skyline', 14, 'medium', 'tsubame m4:1 m4:1', 1, { least: 'B' }),
  drift('zigzag-2', 'Eastside Smoke Finals', 'zigzag', 15, 16000, 40000, 65000),
  race('sprint-2', 'Downtown Dash Elite', 'sprint', 15, 'medium', 'tsubame m4:1 m4'),
  race('prairie-2', 'Prairie Street Royale', 'prairie', 15, 'easy', 'tsubame m4:2 tsubame m4:1', 3),
  pursuit('heat-5', 'Most Wanted in Houston', 16, 5),
  race('market-2', 'Market Square Masters', 'market', 16, 'easy', 'tsubame:2 tsubame:1 m4:2 m4:2', 2),
  race('commerce-2', 'Commerce Class A Showdown', 'commerce', 17, 'medium', 'm4:1 a80:3 tsubame m4', 3, { most: 'A' }),
  race('chartres-2', 'Chartres Midnight Crown', 'chartres', 17, 'easy', 'svj:1 svj:1 tsubame:3 tsubame:2', 3),
  drift('slide-2', 'Texas Tail Out Finals', 'slide', 18, 12000, 30000, 50000),
  race('dallas-2', 'Dallas Street Bosses', 'dallas', 18, 'easy', 'svj:1 svj tsubame:3 tsubame:2', 3),
  race('eado-2', 'EaDo Last Call', 'eado', 19, 'easy', 'svj:2 svj:1 svj tsubame:3', 3),
  race('circuit-2', 'King of Houston', 'circuit', 20, 'medium', 'tsubame:3 tsubame:3 tsubame:3 tsubame:3', 2, { least: 'S' }),
];
