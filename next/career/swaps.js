// Engine swaps and drivetrain conversions for the Houston garage: what fits which car, what it costs, and what it does to the car. Always reversible: the stock
// equipment stays with the car. build.js calls applyEngine and applyDrive before any part goes on, so parts work on whatever engine is really in there.
import { CARS } from '../drive/cars.js';
import { heavier } from './build.js';

// kg of engine, and where it sits: share of the way from the middle of the car to the front axle (+) or the rear one (-).
const OWN = { gt: [165, .9], kaze: [165, .9], c5: [205, .7], m4: [210, .9], a80: [245, .95], suzume: [130, 1.1], tsubame: [200, -.75], charger: [330, .95], mustang: [230, .95], jeep: [290, .95], svj: [260, -.45] };
// from: whose engine it is. It brings that car's torque curve, redline, flywheel, sound and way of breathing.
export const ENGINES = {
  v8: { name: 'Corvette V8', from: 'c5', price: 9500, level: 4, about: 'Big, easy torque from low revs', but: 'Heavier nose, a lower redline, and the rear tires have to cope' },
  six: { name: 'A80 twin-turbo six', from: 'a80', price: 12000, level: 6, about: 'Pulls hard through the middle and loves more boost', but: 'The heaviest straight six there is, right over the nose' },
  blown: { name: 'Jeep supercharged V8', from: 'jeep', price: 26000, level: 10, about: 'Enormous torque, right now, at any revs', but: 'Very heavy. Without all-wheel drive it spins its tires in the first gears' },
};
// Only what makes a difference: every swap here is measured in tests/swaps.mjs.
const FITS = { gt: ['v8', 'six'], kaze: ['v8', 'six'], a80: ['blown'], c5: ['blown'], mustang: ['blown'], tsubame: ['blown'] };
const NO_ENGINE = { suzume: 'Its engine sits sideways. Nothing bigger fits', svj: 'The V12 is bolted into the frame. It stays', charger: 'It keeps its own V8. Step up to the supercharged one under Engine', jeep: 'It already has the biggest engine that fits', m4: 'Its own twin-turbo six already does more than any engine that fits' };
// front: share of the drive that goes to the front wheels.
export const DRIVES = {
  rwd: { name: 'Rear-wheel drive', front: 0, price: .10, level: 5, mass: -58, at: .85, eff: 1.03, about: 'All the power goes to the back: lighter, and it will slide on the gas', but: 'Slower off the line, and easy to spin' },
  awd: { name: 'All-wheel drive', front: .35, price: .16, level: 5, mass: 74, at: .35, eff: .965, about: 'Four wheels pulling: hard launches, and calm out of corners', but: 'Heavier, loses some power on the way, and hardly slides on the gas' },
};
const TURNS = { gt: 'awd', kaze: 'awd', a80: 'awd', m4: 'awd', mustang: 'awd', svj: 'rwd', jeep: 'rwd' };
const NO_DRIVE = { c5: 'Its gearbox sits at the back axle. There is no way to the front', suzume: 'Its engine drives the front wheels first. They can\'t be left out', charger: 'The old frame has no room for front shafts', tsubame: 'The engine already sits over the driven wheels. Front shafts would only slow it down' };
export const enginesFor = id => FITS[id] || [], drivesFor = id => TURNS[id] ? [TURNS[id]] : [], whyNot = { engine: id => NO_ENGINE[id] || '', drive: id => NO_DRIVE[id] || '' };
export const engineOf = (id, swap) => ENGINES[swap] && enginesFor(id).includes(swap) ? ENGINES[swap].from : id; // the car this engine comes from
// A supercharger goes on engines that breathe by themselves. The others have one, or a turbo, from the factory.
const FACTORY = { jeep: 'This engine has a supercharger from the factory', charger: 'Comes with the last Engine step on this car', a80: 'This engine has turbos from the factory', m4: 'This engine has turbos from the factory', suzume: 'This engine has a turbo from the factory' };
export const partProblem = (id, swap, key) => key === 'blower' ? FACTORY[engineOf(id, swap)] || '' : '';

export function applyEngine(c, id, swap) {
  const from = engineOf(id, swap); if (from === id) return; const E = CARS[from], [was, at] = OWN[id], reach = at > 0 ? c.wheelbase * (1 - c.wf) : c.wheelbase * c.wf;
  c.final *= E.redline / c.redline; // geared so that each gear still runs out at the same speed
  Object.assign(c, { torque: E.torque, rpm: [...E.rpm], tq: [...E.tq], redline: E.redline, Ie: E.Ie, voice: from }); heavier(c, OWN[from][0] - was, at * reach);
}
export function applyDrive(c, id, drive) {
  if (!drivesFor(id).includes(drive)) return; const D = DRIVES[drive]; c.front = D.front; c.eff *= D.eff; heavier(c, D.mass, D.at * c.wheelbase * (1 - c.wf));
}
