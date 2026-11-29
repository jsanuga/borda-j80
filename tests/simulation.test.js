import test from 'node:test';
import assert from 'node:assert/strict';
import { makeExercise } from '../src/scenarios.js';
import { simulate, atTime, comparisonKey } from '../src/simulation.js';

test('las cuatro plantillas completan todas las órdenes y responden al timón y a las velas', () => {
  for (const kind of ['tack', 'gybe', 'hoist', 'drop']) {
    const config = makeExercise(kind),
      r = simulate(config),
      end = r.frames.at(-1);
    assert.deepEqual(r.errors, [], kind);
    for (const task of config.tasks) assert.ok(r.spans[task.id].end > r.spans[task.id].start, task.label);
    for (const f of r.frames) assert.ok([f.x, f.z, f.speed, f.heel, f.awa].every(Number.isFinite));
    if (kind === 'tack' || kind === 'gybe') assert.ok(end.twa * r.frames[0].twa < 0);
    else {
      assert.equal(r.stats.rounded, true);
      assert.equal(end.trim.hoist, kind === 'hoist' ? 100 : 0);
    }
  }
});
test('el peso y el instante del cambio de banda modifican la escora con idéntico viento', () => {
  const config = makeExercise(),
    a = simulate(config);
  config.tasks.find((t) => t.id === 'cross').offset += 3;
  const b = simulate(config);
  assert.notEqual(atTime(a, 9).heel, atTime(b, 9).heel);
  assert.equal(atTime(a, 9).windDir, atTime(b, 9).windDir);
  assert.deepEqual(b.stats, simulate(config).stats);
});
test('las dependencias siguen el fin real del ajuste por señal aunque las filas estén reordenadas', () => {
  const c = makeExercise('gybe');
  const follow = {
    id: 'follow',
    label: 'Después del grátil',
    key: 'tack',
    mode: 'mark',
    value: 60,
    crew: 4,
    duration: 1,
    after: 'read',
    edge: 'end',
    offset: 0.6,
  };
  c.tasks.unshift(follow);
  const run = simulate(c);
  assert.deepEqual(run.errors, []);
  assert.ok(Math.abs(run.spans.follow.start - run.spans.read.end - 0.6) < 0.101);
  assert.ok(['signal', 'limit'].includes(run.spans.read.outcome));
});
test('detecta ciclos y conflictos de puesto o de control', () => {
  const c = makeExercise();
  c.tasks[0].after = 'ease';
  assert.ok(simulate(c).errors.some((e) => e.includes('circular')));
  const d = makeExercise();
  d.tasks.push({ ...d.tasks[0], id: 'conflict' });
  assert.ok(simulate(d).errors.some((e) => e.includes('solapan')));
});
test('el análisis compara ajustes de la misma maniobra bajo el mismo viento', () => {
  const c = makeExercise(),
    next = structuredClone(c);
  next.tasks[0].value += 5;
  assert.equal(comparisonKey(c), comparisonKey(next));
  next.rig.lower += 2;
  assert.equal(comparisonKey(c), comparisonKey(next));
  next.wind.speed += 1;
  assert.notEqual(comparisonKey(c), comparisonKey(next));
});
test('en calma sin gradiente el timón no genera velocidad ni giro', () => {
  const c = makeExercise();
  Object.assign(c.wind, { speed: 0, shear: 0, veer: 0 });
  const r = simulate(c);
  assert.equal(r.frames.at(-1).speed, 0);
  assert.equal(r.frames[0].heading, r.frames.at(-1).heading);
});
