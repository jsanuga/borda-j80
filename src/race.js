import { advanceBoat, bound, initialBoat, signed, STEP } from './simulation.js';
import { canonicalCourse, referenceRig } from './scenarios.js';
import { compass } from './course.js';
import { advanceRaceManeuver } from './race-maneuver.js';

export const MILE = 1852;
export const GUN = 60;
export const HALF_LINE = 70;
export const ORIGIN = { x: 35, z: -100 };
export const RACE_MARKS = [
  { x: -HALF_LINE, z: 0 },
  { x: HALF_LINE, z: 0 },
  { x: 0, z: MILE },
  { x: 0, z: 0 },
];
export const splitNames = ['Salida', 'Barlovento 1', 'Sotavento 1', 'Barlovento 2', 'Llegada'];

export function raceWeather(seed) {
  let bits = seed >>> 0;
  function phase() {
    bits = (Math.imul(1664525, bits) + 1013904223) >>> 0;
    return (bits / 4294967296) * 2 * Math.PI;
  }
  const phases = Array.from({ length: 6 }, phase);
  return (time) => ({
    speed:
      12 +
      2.6 * Math.sin(time / 90 + phases[0]) +
      1.3 * Math.sin(time / 28 + phases[1]) +
      0.6 * Math.sin(time / 13 + phases[2]),
    dir: compass(
      9 * Math.sin(time / 104 + phases[3]) +
        5 * Math.sin(time / 39 + phases[4]) +
        2 * Math.sin(time / 16 + phases[5]),
    ),
  });
}

export function createRace(seed) {
  const weather = raceWeather(seed);
  const wind = weather(0);
  const settings = canonicalCourse(wind.dir, 45);
  Object.assign(settings.wind, wind);
  settings.heading = compass(Math.round(settings.wind.dir - 45));
  settings.rig = referenceRig(settings.wind.speed);
  const boat = { applied: settings, state: initialBoat(settings, settings.heading) };
  Object.assign(boat.state, ORIGIN);
  return { seed, boat, splits: [], entered: false, early: false, track: [[ORIGIN.x, ORIGIN.z]], ideal: null };
}

export function nextMark(race) {
  return RACE_MARKS[race.splits.length === 1 || race.splits.length === 3 ? 2 : 3];
}

// Segment intersections preserve crossing order and time at all replay rates.
function crossing(a, b, level, direction) {
  return (a - level) * direction < 0 && (b - level) * direction >= 0 ? (level - a) / (b - a) : null;
}
export function scoreSegment(race, from, to) {
  const leg = race.splits.length;
  if (leg >= splitNames.length) return;
  const timeAt = (fraction) => from.t + fraction * (to.t - from.t);
  if (leg === 0 || leg === 4) {
    const fraction = crossing(from.z, to.z, 0, leg === 0 ? 1 : -1);
    if (fraction === null) return;
    const time = timeAt(fraction);
    if (leg === 0 && time < GUN) {
      // Hold the boat on the pre-start side; an early approach loses its way.
      to.z = -0.02;
      to.speed = 0;
      race.early = true;
      return;
    }
    const x = from.x + (to.x - from.x) * fraction;
    if (Math.abs(x) <= HALF_LINE) {
      race.splits.push(time - GUN);
      race.early = false;
    }
    return;
  }
  // Leave the mark to port: cross its latitude on the entry side, then
  // cross its outer meridian in the correct direction.
  const sign = leg === 2 ? -1 : 1,
    z = leg === 2 ? 0 : MILE;
  const entry = crossing(from.z, to.z, z, sign);
  if (entry !== null) race.entered = sign * (from.x + entry * (to.x - from.x)) > 0;
  const round = crossing(from.x, to.x, 0, -sign);
  if (
    round !== null &&
    race.entered &&
    (entry === null || round >= entry) &&
    sign * (from.z + round * (to.z - from.z) - z) > 0
  ) {
    race.splits.push(timeAt(round) - GUN);
    race.entered = false;
  }
  if (crossing(from.z, to.z, z, -sign) !== null) race.entered = false;
}

function approach(value, target, rate) {
  return value + bound(target - value, -rate * STEP, rate * STEP);
}

function advanceRaceBoat(session, programmedRudder, transferJib) {
  const s = session.state,
    target = session.applied;
  s.t = Math.round((s.t + STEP) * 10) / 10;
  for (const key of Object.keys(s.trim)) {
    const rate = key === 'hoist' || key === 'jibHoist' ? 20 : 36;
    s.trim[key] = approach(s.trim[key], target.trim[key], rate);
  }
  s.crew = s.crew.map((pos, i) => approach(pos, target.crew[i].pos / 100, 0.62));
  s.shear = target.wind.shear;
  s.veer = target.wind.veer;
  const error = signed(target.heading - s.heading);
  s.rudder = approach(s.rudder, programmedRudder ?? bound(1.15 * error - 0.65 * s.yawRate, -30, 30), 24);

  // Simplified weather helm. Sail balance and heel disturb the heading while
  // the helm corrects it. Near head-to-wind a stalled boat can fall off.
  const headsail = (s.aero.jib.eff * s.trim.jibHoist) / 100 + (s.aero.spi.eff * s.trim.hoist) / 100;
  const balance = 0.9 * s.aero.main.eff - 0.7 * headsail;
  const weatherHelm = -0.09 * s.heel + Math.sign(s.twa) * balance * 1.5;
  const fallOff = s.speed < 1 && Math.abs(s.twa) < 40 && Math.abs(error) > 3 ? Math.sign(error) * 1.8 : 0;
  advanceBoat(s, target, {
    windYaw: bound(s.tws / 12, 0, 2) * (weatherHelm + fallOff),
    windTime: s.t,
    transferJib,
  });
}

export function advanceRace(race, weather) {
  if (race.splits.length === splitNames.length) return;
  const { state, applied } = race.boat;
  const from = { t: state.t, x: state.x, z: state.z };
  Object.assign(applied.wind, weather(state.t + STEP));
  const rudder = advanceRaceManeuver(race);
  advanceRaceBoat(race.boat, rudder, race.program?.phase !== 'sequence');
  if (state.z < -4 || state.t >= GUN) race.early = false;
  scoreSegment(race, from, state);
  if (Math.round(state.t * 10) % 50 === 0 || race.splits.length === 5) {
    race.track.push([state.x, state.z]);
    if (race.track.length > 2400) race.track = race.track.filter((_, index) => index % 2 === 0);
  }
}
