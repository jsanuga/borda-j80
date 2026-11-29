import { defaultWind, exercises, makeExercise } from './scenarios.js';

export function programmingCopy(config) {
  const copy = structuredClone(config);
  copy.wind = { ...defaultWind };
  return copy;
}

export function libraryCards(saved) {
  return [
    ...Object.keys(exercises).map((kind) => ({ key: 'base:' + kind, config: makeExercise(kind) })),
    ...saved.map((entry) => ({ key: 'mis:' + entry.id, id: entry.id, config: entry.config })),
  ];
}

export function newPersonalManeuver(config, saved) {
  const copy = programmingCopy(config);
  const base = 'Copia de ' + config.name;
  const names = new Set(saved.map((entry) => entry.config.name));
  copy.name = base;
  for (let n = 2; names.has(copy.name); n++) copy.name = base + ' (' + n + ')';
  return { id: crypto.randomUUID(), date: Date.now(), config: copy };
}
