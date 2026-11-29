import { controls, exercises, referenceRig } from './scenarios.js';
import { polarSpeed } from './polar.js';

export const RAD = Math.PI / 180;
export const bound = (n, min, max) => Math.min(max, Math.max(min, n));
export const signed = (angle) => ((((angle + 180) % 360) + 360) % 360) - 180;
const norm = (angle) => ((angle % 360) + 360) % 360;
const knotsToMeters = 0.514444;
export const STEP = 0.1;
export const windHeightFactor = (height) => Math.log((height + 1) / 6) / Math.log(11);

function windAt(w, t, height) {
  const phase = bound((t - w.at) / Math.max(1, w.length), 0, 1);
  const envelope = Math.sin(phase * Math.PI) ** 2;
  const level = windHeightFactor(height);
  return {
    speed: Math.max(0, w.speed + w.gust * envelope + w.shear * level),
    dir: norm(w.dir + w.shift * envelope + w.veer * level),
  };
}
function apparent(wind, state) {
  const angle = signed(wind.dir - state.heading) * RAD;
  const forward = wind.speed * Math.cos(angle) + state.speed;
  const side = wind.speed * Math.sin(angle);
  return { angle: Math.atan2(side, forward) / RAD, speed: Math.hypot(forward, side) };
}
function aerodynamics(key, trim, air, upper, previousSide, rig) {
  const spin = key === 'spi',
    jib = key === 'jib';
  const abs = Math.abs(air.angle);
  const side = Math.abs(air.angle) < 2 ? previousSide : Math.sign(air.angle);
  const sheet = trim[key] / 100;
  const opening = spin
    ? 85 - 62 * sheet + (100 - trim.tack) * 0.07
    : jib
      ? 4 + (1 - sheet) * 63
      : 3.65 + (1 - sheet) * 77 + (50 - trim.traveler) * side * 0.13;
  const twist = spin
    ? 12 + (100 - trim.tack) * 0.1
    : jib
      ? 7 + (56 - trim.jibCar) * 0.22 + (1 - sheet) * 8
      : 6 + (100 - trim.vang) * 0.13 + (1 - sheet) * 14;
  const rigSag = (30 - rig.upper) * 0.0018 + (15 - rig.intermediate) * 0.00045;
  const mastBend = (rig.prebend - 92) * 0.00048 + (15 - rig.lower) * 0.0004;
  const draft = spin
    ? 0.22 + (100 - trim.tack) * 0.001
    : jib
      ? 0.15 - trim.jibHalyard * 0.00045 - trim.backstay * 0.00025 + rigSag
      : 0.181 -
        trim.outhaul * 0.00065 -
        trim.cunningham * 0.00024 -
        trim.mainHalyard * 0.00012 -
        trim.backstay * 0.00029 -
        mastBend;
  const ideal = spin ? bound(abs * 0.49 - 3, 22, 82) : bound(abs * (jib ? 0.5 : 0.54) - 4, 5, 84);
  const error = opening - ideal;
  const upperError = signed(Math.abs(upper.angle) - abs) - (twist - (spin ? 13 : jib ? 9 : 14));
  const luff = bound((error - (spin ? 1 : 6)) / (spin ? 17 : 20), 0, 1);
  const stall = bound((-error - 5) / 32, 0, 1);
  const shape = 1 - bound(Math.abs(draft - (spin ? 0.235 : 0.12 - (air.speed - 12) * 0.0014)) * 1.8, 0, 0.25);
  const eff = bound((1 - luff * 0.8 - stall * 0.57) * shape - Math.abs(upperError) * 0.002, 0.05, 1);
  return { angle: bound(opening, 1, 90), eff, twist, draft, curl: luff, stall, side: side || 1 };
}
function updateAir(s, config, windTime = s.t, transferJib = false) {
  const wind = windAt(config.wind, windTime, 5);
  const low = apparent(windAt(config.wind, windTime, 2.6), s);
  const up = apparent(windAt(config.wind, windTime, 9.5), s);
  const apparentMid = apparent(wind, s);
  s.tws = wind.speed;
  s.windDir = wind.dir;
  s.twa = signed(wind.dir - s.heading);
  s.awa = apparentMid.angle;
  s.aws = apparentMid.speed;
  const rig = config.rig || referenceRig(config.wind.speed);
  s.aero = {
    main: aerodynamics('main', s.trim, apparentMid, up, s.aero?.main.side || 1, rig),
    jib: aerodynamics('jib', s.trim, low, up, s.aero?.jib.side || 1, rig),
    spi: aerodynamics('spi', s.trim, apparentMid, up, s.aero?.spi.side || 1, rig),
  };
  // Local interaction is an empirical estimate of slot closure and blanketing.
  const slot =
    ((bound((s.aero.main.angle - s.aero.jib.angle - 5) / 25, 0, 1) * s.trim.jibHoist) / 100) *
    bound((85 - Math.abs(s.awa)) / 30, 0, 1);
  s.aero.main.eff *= 1 - slot * 0.26;
  s.aero.main.curl = Math.max(s.aero.main.curl, slot * 0.45);
  const shadow = bound((Math.abs(s.awa) - 145) / 33, 0, 1) * bound(s.aero.main.angle / 65, 0, 1);
  s.aero.spi.eff *= 1 - 0.38 * shadow;
  s.aero.spi.curl = Math.max(s.aero.spi.curl, shadow * 0.65);
  if (transferJib || s.trim.jib < 42 || s.trim.jibHoist < 8) s.sheetSide = s.aero.jib.side;
  s.backed =
    s.trim.jibHoist > 35 && s.trim.jib > 45 && s.aero.jib.side !== s.sheetSide && Math.abs(s.awa) > 3;
  if (s.backed) {
    s.aero.jib.side = s.sheetSide;
    s.aero.jib.eff *= 0.22;
    s.aero.jib.stall = 1;
  }
}
function equilibrium(s, conf) {
  const fraction = ((s.trim.hoist / 100) * s.trim.sprit) / 100;
  const jib = s.trim.jibHoist / 100;
  const broad = bound((Math.abs(s.twa) - 78) / 48, 0, 1);
  const sailPower =
    0.54 * s.aero.main.eff +
    0.46 * ((1 - broad) * s.aero.jib.eff * jib + broad * (0.24 + 0.76 * fraction * s.aero.spi.eff));
  const optimum = polarSpeed(s.tws, Math.abs(s.twa));
  const speed =
    optimum * bound(0.28 + sailPower * 0.75, 0, 1.03) * (1 - Math.max(0, Math.abs(s.heel) - 16) * 0.009);
  const pressure = 0.5 * 1.225 * (s.aws * knotsToMeters) ** 2;
  function heelingMoment(sail, area, lever, nominalDraft) {
    const incidence = bound(Math.abs(s.awa) - sail.angle, 0, 70) * RAD;
    const coefficient = bound(2.6 * Math.sin(incidence), 0, 1.25) * Math.cos(sail.angle * RAD);
    const shape = bound(sail.draft / nominalDraft, 0.55, 1.35) * bound(1.12 - sail.twist / 95, 0.68, 1.1);
    return pressure * area * lever * coefficient * shape * sail.eff;
  }
  const sails =
    heelingMoment(s.aero.main, 20.91, 4.8, 0.12) +
    heelingMoment(s.aero.jib, 13.98 * jib, 3.65, 0.115) +
    heelingMoment(s.aero.spi, 64.99 * fraction, 3.8, 0.235);
  const crewMoment = s.crew.reduce((sum, pos, i) => sum + pos * 0.99 * conf.crew[i].mass * 9.80665, 0);
  // ORC J/80 reference RM at one degree: 27.1 kg·m. The continuation
  // at larger angles and the sail coefficients are training approximations.
  const stiffness = (27.1 * 9.80665) / RAD;
  const heel = Math.atan((crewMoment - Math.sign(s.awa) * sails) / stiffness) / RAD;
  return { speed, heel: bound(heel, -45, 45) };
}
export function initialBoat(config, heading = config.wind.dir - exercises[config.kind].twa) {
  const twa = signed(config.wind.dir - heading);
  const s = {
    t: 0,
    x: 0,
    z: 0,
    heading: norm(heading),
    heel: 0,
    rollRate: 0,
    yawRate: 0,
    rudder: 0,
    speed: polarSpeed(config.wind.speed, Math.abs(twa)),
    crew: config.crew.map((c) => c.pos / 100),
    trim: { ...config.trim },
    sheetSide: Math.sign(twa) || 1,
    shear: config.wind.shear,
    veer: config.wind.veer,
  };
  for (let i = 0; i < 12; i++) {
    updateAir(s, config, 0, true);
    const eq = equilibrium(s, config);
    s.speed = eq.speed;
    s.heel = eq.heel;
  }
  updateAir(s, config, 0, true);
  return s;
}

// Integrate one fixed step after the caller sets the clock, rudder and sail controls.
export function advanceBoat(s, config, { windYaw = 0, windTime = s.t, transferJib = false } = {}) {
  s.yawRate += (s.rudder * bound(s.speed / 6, 0, 1.4) * 0.92 + windYaw - s.yawRate) * STEP * 2.6;
  s.heading = norm(s.heading + s.yawRate * STEP);
  updateAir(s, config, windTime, transferJib);
  const eq = equilibrium(s, config);
  const acceleration =
    (eq.speed - s.speed) / (eq.speed > s.speed ? 5.4 : 8.5) - (Math.abs(s.yawRate) * 0.009 * s.speed) / 5;
  s.speed = Math.max(0, s.speed + acceleration * STEP);
  s.rollRate += ((eq.heel - s.heel) * 2.1 - s.rollRate * 1.7) * STEP;
  s.heel += s.rollRate * STEP;
  const course = (s.heading - Math.sign(s.twa) * bound(Math.abs(s.heel) * 0.19, 0, 6)) * RAD;
  s.x += s.speed * knotsToMeters * Math.sin(course) * STEP;
  s.z += s.speed * knotsToMeters * Math.cos(course) * STEP;
}
function snapshot(s) {
  return { ...s, crew: [...s.crew], trim: { ...s.trim }, aero: s.aero };
}
function taskErrors(tasks) {
  const errors = [],
    ids = new Map(tasks.map((t) => [t.id, t]));
  if (ids.size !== tasks.length) errors.push('Hay órdenes con el mismo identificador.');
  for (const task of tasks) {
    const seen = new Set([task.id]);
    let next = task.after;
    while (next) {
      if (seen.has(next)) {
        errors.push('Dependencia circular en «' + task.label + '».');
        break;
      }
      seen.add(next);
      if (!ids.has(next)) {
        errors.push('Falta la referencia de «' + task.label + '».');
        break;
      }
      next = ids.get(next).after;
    }
  }
  return errors;
}
function currentValue(key, s, crew) {
  if (key === 'helm') return s.heading;
  if (key === 'move') return s.crew[crew] * 100;
  return s.trim[key];
}
export function makeAction(t, s) {
  const from = currentValue(t.key, s, t.crew);
  let to = t.value;
  if (t.key === 'helm') to = from + t.value;
  else if (t.mode === 'amount' && controls[t.key])
    to = bound(from + (t.value / controls[t.key][1]) * 100, 0, 100);
  else if (t.mode === 'signal') to = t.value < 0 ? 0 : 100;
  return { from, to, start: s.t, end: null };
}
export function advanceAction(t, action, s, elapsed) {
  const span = Math.max(STEP, t.duration);
  const progress = bound(elapsed / span, 0, 1);
  let v = action.from + (action.to - action.from) * progress;
  if (t.key === 'helm') {
    const desired = action.from + (action.to - action.from) * progress;
    s.rudder = bound(
      signed(desired - s.heading) * 5.4 + (progress < 1 ? ((action.to - action.from) / span) * 1.45 : 0),
      -36,
      36,
    );
    return progress >= 1 && (Math.abs(signed(action.to - s.heading)) < 1.4 || elapsed >= span + 12);
  }
  if (t.key === 'move') s.crew[t.crew] = v / 100;
  else {
    if (t.mode === 'signal') {
      // The specified duration is the time for a full sweep of the control.
      v = bound(action.from + (Math.sign(action.to - action.from) * elapsed * 100) / span, 0, 100);
      const sail = s.aero[t.key];
      const signal = t.key === 'spi' ? sail.curl >= 0.16 : sail.curl < 0.08 && sail.stall < 0.08;
      if (elapsed > 0 && signal) {
        action.outcome = 'signal';
        return true;
      }
      if (v === action.to) action.outcome = 'limit';
    }
    s.trim[t.key] = v;
  }
  return progress >= 1 || (t.mode === 'signal' && v === action.to);
}
export function orderedSequence(tasks) {
  const ordered = [],
    visited = new Set();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  function visit(task) {
    if (!task || visited.has(task.id)) return;
    visited.add(task.id);
    visit(byId.get(task.after));
    ordered.push(task);
  }
  tasks.forEach(visit);
  return ordered;
}

// Finish running orders before releasing their dependants at the same instant.
export function stepSequence(tasks, spans, time, start, apply, onStart, onEnd) {
  for (const task of tasks) {
    const action = spans[task.id];
    if (action && action.end == null && apply(task, action, time - action.start)) {
      action.end = time;
      onEnd?.(task, action);
    }
  }
  for (const task of tasks) {
    if (spans[task.id]) continue;
    const anchor = task.after ? spans[task.after]?.[task.edge] : 0;
    if (anchor == null || time + 0.00001 < anchor + task.offset) continue;
    const action = start(task);
    spans[task.id] = action;
    onStart?.(task);
    apply(task, action, 0);
  }
}

export function simulate(config) {
  const s = initialBoat(config),
    frames = [snapshot(s)],
    events = [],
    errors = taskErrors(config.tasks),
    spans = {};
  const conflictKeys = new Set();
  const base = exercises[config.kind];
  let horizon = base.duration;
  const last = () => Object.values(spans).reduce((a, b) => Math.max(a, b.end ?? b.start), 0);
  const tag = (title, detail, task = '') => events.push({ time: s.t, title, detail, task });
  let backed = false,
    collapsed = false;
  const maxTime = 300;
  const ordered = orderedSequence(config.tasks);
  for (let tick = 1; tick <= maxTime / STEP; tick++) {
    s.t = Number((tick * STEP).toFixed(1));
    s.rudder = 0;
    stepSequence(
      ordered,
      spans,
      s.t,
      (task) => makeAction(task, s),
      (task, action, elapsed) => advanceAction(task, action, s, elapsed),
      (t) => {
        for (const other of config.tasks) {
          const a = spans[other.id];
          if (
            other.id !== t.id &&
            a &&
            a.end == null &&
            (other.crew === t.crew || (other.key === t.key && t.key !== 'move'))
          ) {
            const conflict = [other.id, t.id].sort().join('.');
            if (!conflictKeys.has(conflict)) {
              errors.push(
                'Se solapan «' +
                  other.label +
                  '» y «' +
                  t.label +
                  '» (' +
                  (other.crew === t.crew ? config.crew[t.crew].role : 'mismo control') +
                  ').',
              );
              conflictKeys.add(conflict);
            }
          }
        }
        tag(t.label, config.crew[t.crew].role, t.id);
      },
      (task, action) => {
        if (action.outcome === 'limit')
          tag('Tope de recorrido', task.label + ' · La señal prevista no se alcanzó.', task.id);
        if (action.outcome === 'signal') tag('Señal alcanzada', task.label, task.id);
      },
    );
    advanceBoat(s, config);
    if (s.backed !== backed) {
      tag(
        s.backed ? 'Foque acuartelado' : 'Foque libre',
        'Observa el lado del foque y la tensión de escota.',
      );
      backed = s.backed;
    }
    const folding = s.trim.hoist > 55 && (s.aero.spi.curl > 0.48 || s.trim.sprit < 45);
    if (folding !== collapsed) {
      tag(folding ? 'El spi pierde presión' : 'El spi recupera presión', 'Revisa el grátil y la escota.');
      collapsed = folding;
    }
    frames.push(snapshot(s));
    if (s.t >= horizon) {
      const pending = config.tasks.some((t) => spans[t.id]?.end == null);
      if (!pending) {
        horizon = Math.max(horizon, Math.ceil(last() + 9));
        if (s.t >= horizon) break;
      }
      if (errors.length) break;
    }
  }
  for (const t of config.tasks)
    if (spans[t.id]?.end == null && !errors.length)
      errors.push('La secuencia supera los ' + maxTime + ' s o contiene una orden sin resolver.');
  const startTurn = config.tasks.find((t) => t.key === 'helm');
  const turnAt = spans[startTurn?.id]?.start || 0;
  const startIndex = Math.round(turnAt / STEP);
  const entry = frames[startIndex].speed;
  const minFrame = frames.slice(startIndex).reduce((a, b) => (a.speed <= b.speed ? a : b));
  const recovered = frames.find((f) => f.t > minFrame.t && f.speed >= entry * 0.95);
  const end = frames.at(-1);
  const projection = end.x * Math.sin(config.wind.dir * RAD) + end.z * Math.cos(config.wind.dir * RAD);
  const course = frames[0].heading * RAD;
  const offset = base === exercises.hoist ? -5 : 5;
  const mark = {
    x: Math.sin(course) * 23 + Math.cos(course) * offset,
    z: Math.cos(course) * 23 - Math.sin(course) * offset,
  };
  const distances = frames.map((f) => Math.hypot(f.x - mark.x, f.z - mark.z));
  const closestMark = Math.min(...distances);
  const bearing = (f) => Math.atan2(f.x - mark.x, f.z - mark.z) / RAD;
  const swept = frames.reduce(
    (angle, f, i) => (i ? angle + signed(bearing(f) - bearing(frames[i - 1])) : 0),
    0,
  );
  const rounded =
    closestMark > 1.2 &&
    closestMark < 15 &&
    distances.at(-1) > closestMark + 6 &&
    Math.abs(swept) > 60 &&
    Math.abs(signed(end.heading - frames[0].heading)) > 45;
  const stats = {
    entry,
    min: minFrame.speed,
    recovery: recovered ? recovered.t - turnAt : null,
    gain: projection,
    peakHeel: Math.max(...frames.map((f) => Math.abs(f.heel))),
    end: end.speed,
    target: polarSpeed(end.tws, Math.abs(end.twa)),
    markDistance: distances.at(-1),
    closestMark,
    rounded,
  };
  return {
    frames,
    events,
    errors: [...new Set(errors)],
    spans,
    stats,
    duration: end.t,
    reference: { kind: config.kind, mark },
  };
}
export function atTime(run, t) {
  return run.frames[bound(Math.round(t / STEP), 0, run.frames.length - 1)];
}
export function comparisonKey(config) {
  return JSON.stringify([config.kind, config.wind]);
}
