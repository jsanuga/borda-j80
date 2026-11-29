import { exercises } from './scenarios.js';
import { compass } from './course.js';
import { programmingCopy } from './library.js';
import {
  advanceAction,
  bound,
  makeAction,
  orderedSequence,
  signed,
  simulate,
  STEP,
  stepSequence,
} from './simulation.js';

const courses = Object.entries(exercises).filter(([, exercise]) => exercise.course);

export function closestRaceCourse(twa) {
  let nearest,
    minDistance = Infinity;
  for (const [kind, course] of courses) {
    const distance = Math.abs(signed(twa - course.twa));
    if (distance < minDistance) {
      nearest = kind;
      minDistance = distance;
    }
  }
  return nearest;
}

// Measure the crew's work on the live timeline. Parallel orders, delayed
// starts and sail signals can change how long a maneuver actually takes.
export function maneuverProgress(program) {
  if (program.phase === 'hold') return 100;
  if (program.phase === 'approach') return 0;
  let work = 0,
    total = 0;
  for (const task of program.tasks) {
    const duration = Math.max(STEP, task.duration);
    total += duration;
    const span = program.spans[task.id];
    if (span) work += span.end != null ? duration : bound(program.elapsed - span.start, 0, duration);
  }
  return total ? Math.min(99, Math.floor((100 * work) / total)) : 0;
}

export function startRaceManeuver(race, card) {
  if (race.splits.length === 5) return 'La regata ha terminado.';
  const config = programmingCopy(card.config);
  const errors = simulate(config).errors;
  if (errors.length) return 'Revisa la secuencia en el simulador. ' + errors.join(' ');
  const { applied, state } = race.boat;
  const angle = -exercises[config.kind].twa;
  Object.assign(applied, {
    heading: compass(state.windDir + angle),
    trim: config.trim,
    crew: config.crew,
    rig: config.rig,
  });
  race.program = {
    kind: config.kind,
    name: config.name,
    angle,
    phase: config.tasks.length ? 'approach' : 'hold',
    tasks: orderedSequence(config.tasks),
    spans: {},
    elapsed: 0,
    overrides: [],
  };
  return '';
}

export function overrideRaceControl(race, key) {
  const keys = race.program?.overrides;
  if (keys && !keys.includes(key)) keys.push(key);
}

// Orders use a wind-relative heading. Position, inertia and sail signals belong
// to the live boat, including while it acquires the programmed entry course.
export function advanceRaceManeuver(race) {
  const p = race.program;
  if (!p) return;
  const { applied, state } = race.boat,
    dir = applied.wind.dir;
  applied.heading = compass(dir + p.angle);
  if (p.phase === 'hold') return;
  if (p.phase === 'approach') {
    if (Math.abs(signed(applied.heading - state.heading)) > 4) return;
    p.phase = 'sequence';
  }
  p.elapsed = Math.round((p.elapsed + STEP) * 10) / 10;
  const orders = {
    t: p.elapsed,
    heading: p.angle,
    aero: state.aero,
    trim: applied.trim,
    crew: applied.crew.map((person) => person.pos / 100),
  };
  let rudder;
  function apply(task, action, elapsed) {
    if (task.key === 'helm') {
      const progress = bound(elapsed / Math.max(STEP, task.duration), 0, 1);
      p.angle = action.from + (action.to - action.from) * progress;
      applied.heading = compass(dir + p.angle);
      orders.heading = signed(state.heading - dir);
      const done = advanceAction(task, action, orders, elapsed);
      rudder = orders.rudder;
      orders.heading = p.angle;
      return done;
    }
    const key = task.key === 'move' ? 'crew:' + task.crew : task.key;
    // A manual adjustment owns this control for the rest of this selection.
    if (p.overrides.includes(key)) return elapsed + 1e-9 >= task.duration;
    const done = advanceAction(task, action, orders, elapsed);
    if (task.key === 'move') applied.crew[task.crew].pos = orders.crew[task.crew] * 100;
    return done;
  }
  stepSequence(p.tasks, p.spans, p.elapsed, (task) => makeAction(task, orders), apply);
  if (p.tasks.every((task) => p.spans[task.id]?.end != null)) p.phase = 'hold';
  return rudder;
}
