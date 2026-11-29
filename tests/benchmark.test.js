import test from 'node:test';
import assert from 'node:assert/strict';
import { makeExercise, exercises } from '../src/scenarios.js';
import { simulate, comparisonKey } from '../src/simulation.js';
import { canonicalExercise, performanceMetrics } from '../src/benchmark.js';

test('cada maniobra dispone de una solución reproducible y equivalente al intento inicial', () => {
  for (const kind of Object.keys(exercises)) {
    const attempt = makeExercise(kind);
    const canonical = canonicalExercise(kind);
    const a = simulate(attempt),
      b = simulate(canonical);
    assert.deepEqual(b.errors, []);
    assert.deepEqual(a.spans, b.spans);
    assert.ok(
      performanceMetrics(attempt, a, b).every(
        (m) => m.delta === 0 || (m.actual === null && m.delta === null),
      ),
    );
  }
});

test('editar tareas y consultar otra maniobra conserva el viento y el trimado canónicos', () => {
  const attempt = makeExercise('tack');
  const original = structuredClone(attempt.tasks);
  attempt.tasks[3].offset += 2;
  attempt.crew[0].mass += 4;
  attempt.wind.gust = 6;
  attempt.trim.main = 83;
  const reference = canonicalExercise('tack');
  assert.deepEqual(reference.tasks, original);
  assert.notEqual(comparisonKey(reference), comparisonKey(attempt));
  assert.notEqual(reference.trim.main, attempt.trim.main);
  assert.notEqual(reference.crew[0].mass, attempt.crew[0].mass);
  assert.equal(simulate(attempt).spans.cross.start - simulate(reference).spans.cross.start, 2);
  reference.rig.lower += 3;
  assert.notEqual(reference.rig.lower, attempt.rig.lower);
  assert.deepEqual(canonicalExercise('gybe'), makeExercise('gybe'));
});

test('una espera añadida al final no aumenta el avance frente al benchmark', () => {
  const attempt = makeExercise('tack');
  const reference = simulate(canonicalExercise('tack'));
  attempt.tasks.push({ ...attempt.tasks.at(-1), id: 'extra', after: '', offset: 60 });
  const actual = simulate(attempt);
  assert.ok(actual.duration > reference.duration);
  assert.ok(actual.stats.gain > reference.stats.gain);
  assert.equal(performanceMetrics(attempt, actual, reference).at(-1).delta, 0);
});
