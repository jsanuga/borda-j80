import { defaultWind, makeExercise } from './scenarios.js';
import { advanceBoat, bound, initialBoat, signed, STEP } from './simulation.js';

export const compass = (angle) => ((angle % 360) + 360) % 360;

// Training marks at the reference wind speed. Sheet values are on Borda's
// 0–100 controls. Rail is the fraction of each crew member's upwind position.
const courseMarks = [
  { angle: 0, main: 12, jib: 12, spi: 53, traveler: 50, rail: 0 },
  { angle: 25, main: 72, jib: 70, spi: 53, traveler: 52, rail: 0.25 },
  { angle: 45, main: 88, jib: 87, spi: 53, traveler: 55, rail: 1 },
  { angle: 65, main: 80, jib: 77, spi: 65, traveler: 51, rail: 1 },
  { angle: 90, main: 67, jib: 65, spi: 90, traveler: 43, rail: 0.95 },
  { angle: 120, main: 54, jib: 46, spi: 78, traveler: 36, rail: 0.75 },
  { angle: 150, main: 27, jib: 24, spi: 48, traveler: 32, rail: 0.42 },
  { angle: 180, main: 4, jib: 10, spi: 8, traveler: 50, rail: 0 },
];

function canonicalCourse(windDir, twa) {
  const { wind, rig, trim, crew } = makeExercise();
  wind.dir = windDir;
  const angle = Math.abs(twa);
  const i = courseMarks.findIndex((mark) => mark.angle >= angle);
  const low = courseMarks[Math.max(0, i - 1)],
    high = courseMarks[i];
  const fraction = high === low ? 0 : (angle - low.angle) / (high.angle - low.angle);
  const mark = (key) => low[key] + fraction * (high[key] - low[key]);
  const side = Math.sign(twa);
  for (const sheet of ['main', 'jib', 'spi']) trim[sheet] = Math.round(mark(sheet));
  trim.traveler = 50 + side * Math.round(mark('traveler') - 50);
  const reaching = bound((angle - 45) / 105, 0, 1);
  trim.backstay -= Math.round(35 * reaching);
  trim.cunningham -= Math.round(29 * reaching);
  trim.outhaul -= Math.round(25 * reaching);
  trim.jibCar += Math.round(16 * reaching);
  const flySpi = angle >= 110;
  trim.hoist = trim.sprit = flySpi ? 100 : 0;
  trim.jibHoist = flySpi ? 0 : 100;
  for (const sailor of crew) sailor.pos = Math.round(sailor.pos * mark('rail')) * side || 0;
  return { heading: compass(windDir - twa), wind, rig, trim, crew };
}

export function canonicalNavigation({ draft, applied, state, started, restartOnPlay }) {
  const coursePrepared =
    !started || restartOnPlay || draft.heading !== applied.heading || draft.wind.dir !== applied.wind.dir;
  // The course and wind controls have one-degree resolution. Capture the
  // instantaneous true wind, including an active shift, when already sailing.
  const dir = coursePrepared ? draft.wind.dir : compass(Math.round(state.windDir));
  const twa = coursePrepared ? signed(dir - draft.heading) : signed(Math.round(state.twa));
  return canonicalCourse(dir, twa);
}

export function telemetry({ t, speed, aws, awa, heel, heading }) {
  return { t, speed, aws, awa, heel, heading };
}

export function createNavigation(settings) {
  const applied = settings ? structuredClone(settings) : canonicalCourse(defaultWind.dir, 45);
  const state = initialBoat(applied, applied.heading);
  const before = telemetry(state);
  return {
    applied,
    draft: structuredClone(applied),
    state,
    before,
    history: [before],
    started: false,
    pending: false,
    schedulePulse: false,
    windEpoch: 0,
  };
}

// Editing only touches draft. The first Play may choose a starting heading.
// Every later Play keeps the position, velocities, heel and controls in flight.
export function applyNavigation(session) {
  if (session.restartOnPlay) {
    Object.assign(session, createNavigation(session.draft));
    session.restartOnPlay = false;
  }
  const { draft, applied } = session;
  if (!session.started && draft.heading !== applied.heading) {
    session.state = initialBoat(applied, draft.heading);
    session.history = [telemetry(session.state)];
  }
  if (!session.started || session.pending) session.before = telemetry(session.state);
  if (session.schedulePulse) session.windEpoch = session.state.t;
  session.applied = structuredClone(draft);
  session.started = true;
  session.pending = false;
  session.schedulePulse = false;
}

function approach(value, target, rate) {
  return value + bound(target - value, -rate * STEP, rate * STEP);
}

export function advanceNavigation(session) {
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
  s.rudder = approach(s.rudder, bound(1.15 * error - 0.65 * s.yawRate, -30, 30), 24);

  // Simplified weather helm. Sail balance and heel disturb the heading while
  // the helm corrects it. Near head-to-wind a stalled boat can fall off.
  const headsail = (s.aero.jib.eff * s.trim.jibHoist) / 100 + (s.aero.spi.eff * s.trim.hoist) / 100;
  const balance = 0.9 * s.aero.main.eff - 0.7 * headsail;
  const weatherHelm = -0.09 * s.heel + Math.sign(s.twa) * balance * 1.5;
  const fallOff = s.speed < 1 && Math.abs(s.twa) < 40 && Math.abs(error) > 3 ? Math.sign(error) * 1.8 : 0;
  advanceBoat(s, target, {
    windYaw: bound(s.tws / 12, 0, 2) * (weatherHelm + fallOff),
    windTime: s.t - session.windEpoch,
    transferJib: true,
  });
  // Keep one minute of telemetry independent of the duration of the session.
  if (Math.round(s.t * 10) % 5 === 0) {
    session.history.push(telemetry(s));
    if (session.history.length > 121) session.history.shift();
  }
}
