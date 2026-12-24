// The racing line on a course you plot: made a little at a time, the same as all at once, on the road, slow where the corner is.
import assert from 'node:assert/strict';
import { createPlace } from '../places/houston.js';
import { coursePlace, createCourse } from '../core/course.js';
import { CARS } from '../drive/cars.js';
import { racingLine, speedPlan, tracing } from '../race/line.js';

const city = createPlace(), course = createCourse(city.streets); course.from(-24, 105); const v0 = course.version; course.add(300, -200); assert.ok(course.version > v0 && course.line.length > 2);
const { place, all } = coursePlace(course.line, city), steps = tracing(place, false); let n = 0, r, slow = 0; do { const t = performance.now(); r = steps.next(); slow = Math.max(slow, performance.now() - t); n++; } while (!r.done); const L = r.value;
assert.ok(all && n > 500, 'in many small steps'); assert.deepEqual(racingLine(place, false).x, L.x); assert.equal(racingLine(place, false), racingLine(place, false), 'remembered');
let off = 0; for (let i = 0; i < L.n; i++) if (city.nearest(L.x[i], L.z[i]).edge > -.8) off++; assert.ok(off / L.n < .02, `${off} of ${L.n} points at the edge`); const v = speedPlan(L, CARS.m4, 'street', .97); assert.ok(Math.min(...v) < 20 && Math.max(...v) > 40);
course.add(2300, 400); course.add(-600, -400); const far = coursePlace(course.line, city); assert.ok(!far.all && far.place.centerline.length < 1300, 'a long course is done in parts'); assert.equal(coursePlace([{ x: 0, z: 0 }, { x: 3, z: 0 }], city).place, null); console.log('line ok', L.n, 'points,', n, 'steps, slowest', slow.toFixed(1), 'ms');
