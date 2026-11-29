import { exercises, makeExercise } from './scenarios.js';
import { atTime, RAD } from './simulation.js';

export function canonicalExercise(kind) {
  return makeExercise(kind);
}

export function performanceMetrics(config, run, reference) {
  const towardsMark = config.kind === 'hoist' || config.kind === 'drop';
  const downwind = config.kind === 'gybe';
  const time = Math.min(run.duration, reference?.duration ?? run.duration);
  const stableCourse = exercises[config.kind].course;
  const axis = (stableCourse ? run.frames[0].heading : config.wind.dir) * RAD;
  const progress = (r) => {
    if (towardsMark) return r.stats.closestMark;
    const f = atTime(r, time);
    return (f.x * Math.sin(axis) + f.z * Math.cos(axis)) * (downwind ? -1 : 1);
  };
  const metrics = [
    ['Velocidad mínima', 'kn', (r) => r.stats.min],
    stableCourse
      ? ['Velocidad final', 'kn', (r) => r.stats.end]
      : ['Recuperación al 95 %', 's', (r) => r.stats.recovery],
    ['Escora máxima', '°', (r) => r.stats.peakHeel],
    [
      towardsMark
        ? 'Distancia mínima a boya'
        : stableCourse
          ? 'Avance en el rumbo inicial'
          : downwind
            ? 'Avance a sotavento'
            : 'Avance a barlovento',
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
