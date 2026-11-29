import { polarSpeed } from './polar.js';
import { raceWeather, createRace, advanceRace, GUN, HALF_LINE, MILE, ORIGIN } from './race.js';
import { canonicalCourse } from './scenarios.js';
import { compass } from './course.js';
import { RAD, bound, signed } from './simulation.js';

// Reachable positions under the J/80 polar. For each compass direction,
// integrate the best projected velocity over the SAME race clock. Combining
// headings allows lossless tacks/gybes; the reference has perfect foresight.
const normals = Array.from({ length: 72 }, (_, i) => ({
  angle: i * 5,
  east: Math.sin(i * 5 * RAD),
  north: Math.cos(i * 5 * RAD),
}));
const projections = new Map();
function polarProjections(knots) {
  if (projections.has(knots)) return projections.get(knots);
  const speeds = Array.from({ length: 91 }, (_, i) => (polarSpeed(knots, i * 2) * 1852) / 3600);
  const table = speeds.map((_, i) => {
    let best = 0;
    for (let h = 0; h < speeds.length; h++) best = Math.max(best, speeds[h] * Math.cos((h - i) * 2 * RAD));
    return best;
  });
  projections.set(knots, table);
  return table;
}
function expand(reach, wind) {
  const low = Math.floor(wind.speed),
    mix = wind.speed - low;
  const a = polarProjections(low),
    b = polarProjections(low + 1);
  for (const [i, n] of normals.entries()) {
    const angle = Math.abs(signed(n.angle - wind.dir)) / 2;
    const j = Math.floor(angle),
      k = Math.min(90, j + 1),
      f = angle - j;
    reach[i] += (a[j] + (a[k] - a[j]) * f) * (1 - mix) + (b[j] + (b[k] - b[j]) * f) * mix;
  }
}
function startSet(west, east, z) {
  return normals.map((n) => Math.max(west * n.east, east * n.east) + z * n.north);
}
function reachableGate(reach, z, west, east) {
  for (const [i, n] of normals.entries()) {
    const limit = reach[i] - z * n.north;
    if (Math.abs(n.east) < 1e-9) {
      if (limit < -1e-7) return null;
    } else if (n.east > 0) east = Math.min(east, limit / n.east);
    else west = Math.max(west, limit / n.east);
    if (west > east + 1e-7) return null;
  }
  return [west, east];
}
export function idealRace(seed) {
  const weather = raceWeather(seed);
  let time = 0,
    reach = startSet(ORIGIN.x, ORIGIN.x, ORIGIN.z);
  const step = () => {
    expand(reach, weather(time + 0.5));
    time++;
  };
  while (time < GUN) step();
  let line = reachableGate(reach, 0, -HALF_LINE, HALF_LINE);
  while (!line) {
    step();
    line = reachableGate(reach, 0, -HALF_LINE, HALF_LINE);
  }
  const splits = [time - GUN];
  reach = startSet(line[0], line[1], 0);
  for (const [i, z] of [MILE, 0, MILE, 0].entries()) {
    const half = i === 3 ? HALF_LINE : 0;
    do {
      step();
    } while (!reachableGate(reach, z, -half, half));
    splits.push(time - GUN);
    reach = startSet(0, 0, z);
  }
  return splits;
}

// Sail a legal reference track with the player's integrator, finite sail and
// crew movement, heel, leeway, rudder and the same start-line enforcement.
function sailReference(seed, clearance) {
  const race = createRace(seed),
    weather = raceWeather(seed);
  const d = clearance;
  const up = [
    [d, MILE - 55],
    [d, MILE + d],
    [-d - 12, MILE + d],
  ];
  const down = [
    [-d, 55],
    [-d, -d],
    [d + 12, -d],
  ];
  const legs = [[[0, 40]], up, down, up, [[0, -35]]];
  let lastLeg = -1,
    point = 0,
    tack = -1,
    gybe = 1;
  let nextTrim = 0;
  let returningToStart = false;
  while (race.splits.length < 5 && race.boat.state.t < 7200) {
    const s = race.boat.state,
      settings = race.boat.applied,
      leg = race.splits.length;
    if (lastLeg !== leg) {
      lastLeg = leg;
      point = 0;
    }
    let [x, z] = legs[leg][point],
      dist = Math.hypot(x - s.x, z - s.z);
    if (leg === 0 && s.z >= 0) returningToStart = true;
    if (leg !== 0 || s.z <= -20) returningToStart = false;
    if (returningToStart) {
      x = bound(s.x, -HALF_LINE + 18, HALF_LINE - 18);
      z = -25;
      dist = Math.hypot(x - s.x, z - s.z);
    }
    if (dist < 10 && legs[leg].length > 1) {
      // If a side was missed, go back around; scoring never skips a mark.
      point = (point + 1) % legs[leg].length;
      [x, z] = legs[leg][point];
      dist = Math.hypot(x - s.x, z - s.z);
    }
    const rel = signed(Math.atan2(x - s.x, z - s.z) / RAD - s.windDir);
    if (Math.abs(rel) > 32) tack = Math.sign(rel);
    if (Math.abs(rel) < 156 && Math.abs(rel) > 90) gybe = Math.sign(rel);
    const leeway = Math.sign(s.twa) * bound(Math.abs(s.heel) * 0.19, 0, 6);
    let angle = rel + leeway;
    if (Math.abs(rel) < 44) angle = 44 * tack;
    else if (Math.abs(rel) > 151 && dist > 115) angle = 151 * gybe;
    settings.heading = compass(s.windDir + angle);
    if (s.t < GUN && s.z < 0 && !returningToStart) {
      const required = -s.z / Math.max(0.5, GUN - s.t);
      const course = Math.acos(bound(required / Math.max(1, (s.speed * 1852) / 3600), 0.05, 0.95)) / RAD;
      if (s.x < -HALF_LINE + 18) tack = 1;
      else if (s.x > HALF_LINE - 18) tack = -1;
      settings.heading = compass(tack * Math.max(course, 40) + leeway);
    }
    if (s.t >= nextTrim) {
      const set = canonicalCourse(s.windDir, signed(s.windDir - settings.heading));
      settings.trim = set.trim;
      settings.crew = set.crew;
      nextTrim = s.t + 2;
    }
    advanceRace(race, weather);
  }
  return race.splits.length === 5 ? { splits: race.splits, track: race.track } : null;
}

export function referenceBoat(seed) {
  const runs = [sailReference(seed, 27), sailReference(seed, 42)].filter(Boolean);
  return runs.sort((a, b) => a.splits[4] - b.splits[4])[0] ?? null;
}
