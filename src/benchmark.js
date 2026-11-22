import { makeExercise, referenceRig } from './scenarios.js';
import { atTime, RAD } from './simulation.js';

// Each call starts from the published exercise. Only the initial physical
// conditions are shared with the attempt, never its orders or dependencies.
export function canonicalExercise(kind, attempt) {
  const reference = makeExercise(kind);
  if (!attempt || attempt.kind !== kind) return reference;
  reference.wind = { ...attempt.wind };
  reference.trim = { ...attempt.trim };
  reference.rig = { ...(attempt.rig ?? referenceRig(attempt.wind.speed)) };
  reference.crew.forEach((member, i) => {
    member.pos = attempt.crew[i].pos;
    member.mass = attempt.crew[i].mass;
  });
  return reference;
}

export function performanceMetrics(config, run, reference) {
  const towardsMark = config.kind === 'hoist' || config.kind === 'drop';
  const downwind = config.kind === 'gybe';
  const time = Math.min(run.duration, reference?.duration ?? run.duration);
  const axis = config.wind.dir * RAD;
  const progress = (r) => {
    if (towardsMark) return r.stats.closestMark;
    const f = atTime(r, time);
    return (f.x * Math.sin(axis) + f.z * Math.cos(axis)) * (downwind ? -1 : 1);
  };
  const metrics = [
    ['Velocidad mínima', 'kn', (r) => r.stats.min],
    ['Recuperación al 95 %', 's', (r) => r.stats.recovery],
    ['Escora máxima', '°', (r) => r.stats.peakHeel],
    [
      towardsMark ? 'Distancia mínima a boya' : downwind ? 'Avance a sotavento' : 'Avance a barlovento',
      'm',
      progress,
    ],
  ];
  return metrics.map(([label, unit, read]) => {
    const actual = read(run);
    const baseline = reference ? read(reference) : null;
    return {
      label,
      unit,
      actual,
      baseline,
      delta: actual == null || baseline == null ? null : actual - baseline,
    };
  });
}

export function orderedTasks(config, run) {
  return config.tasks.toSorted(
    (a, b) => (run.spans[a.id]?.start ?? Infinity) - (run.spans[b.id]?.start ?? Infinity),
  );
}
