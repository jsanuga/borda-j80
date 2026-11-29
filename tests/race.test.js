import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, advanceRace, raceWeather, scoreSegment, MILE, HALF_LINE, GUN } from '../src/race.js';
import { idealRace, referenceBoat } from '../src/race-reference.js';
import { signed } from '../src/simulation.js';
import { controls } from '../src/scenarios.js';
import { trimKeys, trimShortcut } from '../src/shortcuts.js';

test('los 15 controles tienen una tecla exclusiva con dos sentidos', () => {
  assert.deepEqual(trimKeys.map((row) => row[1]).sort(), Object.keys(controls).sort());
  assert.equal(new Set(trimKeys.map((row) => row[0])).size, trimKeys.length);
  for (const [letter, key] of trimKeys) {
    assert.deepEqual(trimShortcut({ key: letter.toLowerCase() }), { key, delta: 5 });
    assert.deepEqual(trimShortcut({ key: letter, shiftKey: true }), { key, delta: -5 });
    assert.equal(trimShortcut({ key: letter, ctrlKey: true }), undefined);
  }
});
test('viento reproducible, continuo y acotado desde la presalida', () => {
  const a = raceWeather(2988),
    b = raceWeather(2988),
    c = raceWeather(11);
  assert.notDeepEqual(a(20), c(20));
  assert.notDeepEqual(a(0), a(30));
  let previous = a(0);
  for (let t = 1; t < 4800; t++) {
    const w = a(t);
    assert.deepEqual(w, b(t));
    assert.ok(w.speed >= 7.5 && w.speed <= 16.5);
    assert.ok(Math.abs(signed(w.dir)) <= 16 && Math.abs(signed(w.dir - previous.dir)) < 0.4);
    assert.ok(Math.abs(w.speed - previous.speed) < 0.15);
    previous = w;
  }
});
test('salida legal, paso por el extremo incorrecto, rodeos por babor y llegada en la segunda popa', () => {
  const r = createRace(42);
  const cross = (x, z, X, Z, t) => {
    const end = { x: X, z: Z, t: t + 0.1, speed: 5 };
    scoreSegment(r, { x, z, t }, end);
    return end;
  };
  const early = cross(2, -1, 2, 1, 59.9);
  assert.equal(early.z, 1);
  assert.equal(early.speed, 5);
  assert.equal(r.early, true);
  assert.equal(r.splits.length, 0);
  cross(2, 1, 2, 5, 60);
  assert.equal(r.early, true);
  cross(2, 5, 2, -2, 61);
  assert.equal(r.splits.length, 0);
  cross(HALF_LINE + 1, -1, HALF_LINE + 1, 1, 60);
  assert.equal(r.splits.length, 0);
  cross(0, -1, 0, 1, 65);
  assert.equal(r.early, false);
  assert.ok(Math.abs(r.splits[0] - 5.05) < 1e-8);
  cross(1, -1, 1, 1, 66);
  assert.equal(r.splits.length, 1);
  cross(-2, MILE - 2, -2, MILE + 1, 500);
  cross(2, MILE + 1, -2, MILE + 1, 501);
  assert.equal(r.splits.length, 1);
  cross(4, MILE - 1, 4, MILE + 1, 800);
  cross(2, MILE + 2, -2, MILE + 2, 801);
  cross(-4, 2, -4, -2, 1450);
  cross(-2, -3, 2, -3, 1451);
  cross(4, MILE - 1, 4, MILE + 1, 2200);
  cross(3, MILE + 2, -3, MILE + 2, 2201);
  cross(80, 1, 80, -1, 2800);
  assert.equal(r.splits.length, 4);
  const finish = cross(-1, 1, 1, -1, 2810);
  assert.equal(r.splits.length, 5);
  assert.equal(finish.t, 2810.05);
  assert.equal(finish.x, 0);
  assert.equal(finish.z, 0);
  const finished = [...r.splits];
  advanceRace(r, raceWeather(r.seed));
  assert.deepEqual(r.splits, finished);
});
test('solo el cruce entre extremos antes de la señal obliga a salir de nuevo', () => {
  const r = createRace(12);
  const cross = (x, t) => scoreSegment(r, {x, z: -1, t}, {x, z: 1, t: t + 0.1});
  cross(HALF_LINE + 1, 50);
  assert.equal(r.early, false);
  cross(HALF_LINE, 55);
  assert.equal(r.early, true);
  Object.assign(r.boat.state, {t: GUN, z: 25});
  advanceRace(r, raceWeather(r.seed));
  assert.equal(r.early, true);
  assert.deepEqual(r.splits, []);
  cross(0, GUN - 0.05);
  assert.equal(r.early, false);
  assert.deepEqual(r.splits, [0]);
});
test('la polar da cuatro tramos con parciales reproducibles que dependen del viento', () => {
  const a = idealRace(100),
    b = idealRace(9999);
  assert.deepEqual(a, idealRace(100));
  assert.notDeepEqual(a, b);
  for (const result of [a, b]) {
    assert.equal(result.length, 5);
    assert.equal(result[0], 0);
    for (let i = 1; i < 5; i++)
      assert.ok(result[i] - result[i - 1] > 400 && result[i] - result[i - 1] < 1300);
  }
});
test('el simulador utiliza el reloj absoluto para el viento y conserva la regata al reanudar', () => {
  const r = createRace(77),
    weather = raceWeather(r.seed);
  for (let i = 0; i < GUN * 10 + 320; i++) advanceRace(r, weather);
  assert.equal(r.boat.state.tws, weather(r.boat.state.t).speed);
  const restored = JSON.parse(JSON.stringify(r));
  r.boat.applied.trim.main = restored.boat.applied.trim.main = 50;
  for (let i = 0; i < 10; i++) {
    advanceRace(r, weather);
    advanceRace(restored, raceWeather(restored.seed));
  }
  assert.deepEqual(r, restored);
});

test('el J/80 de referencia completa las dos vueltas con el motor de navegación y el viento del jugador', () => {
  for (const seed of [42, 77]) {
    const ref = referenceBoat(seed),
      ideal = idealRace(seed);
    assert.equal(ref.splits.length, 5);
    assert.ok(ref.splits[0] >= 0);
    assert.ok(ref.splits[4] > ideal[4]);
    assert.ok(ref.track.some(([x, z]) => z > MILE && x > 0));
    assert.ok(ref.track.at(-1)[1] <= 0 && Math.abs(ref.track.at(-1)[0]) <= HALF_LINE + 0.5);
  }
});
