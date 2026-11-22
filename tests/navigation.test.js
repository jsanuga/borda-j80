import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNavigation,
  canonicalNavigation,
  applyNavigation,
  advanceNavigation,
  compass,
} from '../src/navigation.js';
import { defaultWind, makeExercise } from '../src/scenarios.js';
import { signed } from '../src/simulation.js';

function sail(session, seconds) {
  for (let tick = 0; tick < seconds * 10; tick++) advanceNavigation(session);
}

test('la referencia restablece el barco completo para el ángulo preparado en ambas amuras', () => {
  const n = createNavigation(),
    origin = structuredClone(n);
  assert.deepEqual(canonicalNavigation(n), n.draft);
  const expectedCrew = makeExercise().crew;
  Object.assign(n.draft.wind, { speed: 24, dir: 8, gust: 9, shift: -40, shear: 7 });
  for (const c of n.draft.crew) Object.assign(c, { role: 'Editado', mass: 99, pos: 0 });
  n.draft.trim.backstay = 99;
  n.draft.rig.upper = 36;
  let lastSheet;
  for (const angle of [0, 45, 65, 90, 97, 109, 110, 120, 150, 180]) {
    n.draft.heading = compass(8 - angle);
    const er = canonicalNavigation(n);
    n.draft.heading = compass(8 + angle);
    const bab = canonicalNavigation(n);
    assert.deepEqual(bab.wind, { ...defaultWind, dir: 8 });
    assert.deepEqual(bab.rig, origin.applied.rig);
    assert.equal(bab.heading, n.draft.heading);
    assert.equal(bab.trim.main, er.trim.main);
    assert.equal(bab.trim.traveler + er.trim.traveler, 100);
    assert.equal(er.trim.hoist, angle >= 110 ? 100 : 0);
    assert.equal(er.trim.sprit, er.trim.hoist);
    assert.equal(er.trim.jibHoist, 100 - er.trim.hoist);
    if (angle > 45) assert.ok(er.trim.main <= lastSheet);
    lastSheet = er.trim.main;
    for (const [i, c] of er.crew.entries()) {
      assert.equal(c.role, expectedCrew[i].role);
      assert.equal(c.mass, expectedCrew[i].mass);
      assert.equal(c.pos + bab.crew[i].pos, 0);
      if (angle === 0 || angle === 180) assert.equal(c.pos, 0);
      else assert.ok(c.pos > 0);
    }
  }
  assert.deepEqual(n.state, origin.state);
  assert.deepEqual(n.applied, origin.applied);
});

test('durante un role toma el viento real instantáneo y espera a Play sin reiniciar el reloj', () => {
  const n = createNavigation();
  Object.assign(n.draft.wind, { dir: 356, gust: 6, shift: 30, at: 0, length: 8 });
  n.draft.heading = 255;
  applyNavigation(n);
  sail(n, 4);
  const paused = structuredClone(n.state);
  const angle = signed(Math.round(paused.twa));
  assert.ok(angle > 110 && angle < 150);
  n.draft = canonicalNavigation(n);
  n.pending = n.schedulePulse = true;
  assert.deepEqual(n.state, paused);
  assert.equal(n.draft.wind.dir, compass(Math.round(paused.windDir)));
  assert.equal(signed(n.draft.wind.dir - n.draft.heading), angle);
  assert.deepEqual(canonicalNavigation(n), n.draft);
  assert.equal(n.draft.trim.hoist, 100);
  assert.equal(n.draft.wind.gust, 0);
  applyNavigation(n);
  assert.equal(n.before.t, 4);
  assert.deepEqual(n.state, paused);
  advanceNavigation(n);
  assert.ok(n.state.trim.hoist > 0 && n.state.trim.hoist < 100);
  assert.equal(n.state.tws, defaultWind.speed);
  n.draft.heading = compass(n.draft.wind.dir + 80);
  assert.equal(canonicalNavigation(n).heading, n.draft.heading);
  assert.equal(canonicalNavigation(n).trim.jibHoist, 100);
});

test('la salida admite cualquier rumbo y las dos amuras sin ejecutar una maniobra', () => {
  for (const twa of [-150, -120, -90, -45, 0, 45, 65, 90, 120, 150, 180]) {
    const n = createNavigation();
    n.draft.heading = compass(n.draft.wind.dir - twa);
    applyNavigation(n);
    assert.equal(n.state.heading, n.draft.heading);
    assert.equal(n.state.backed, false);
    sail(n, 4);
    for (const key of ['speed', 'aws', 'awa', 'heel', 'heading']) assert.ok(Number.isFinite(n.state[key]));
  }
});

test('los ajustes esperan a Play, conservan la inercia y producen una respuesta frente al control', () => {
  const n = createNavigation();
  applyNavigation(n);
  sail(n, 14);
  const control = structuredClone(n),
    paused = structuredClone(n.state);
  n.draft.wind.speed = 20;
  n.draft.trim.main = 45;
  n.draft.crew[0].pos = -95;
  n.draft.heading = compass(n.state.heading + 30);
  n.pending = true;
  assert.deepEqual(n.state, paused);
  assert.deepEqual(n.applied, control.applied);
  applyNavigation(n);
  assert.equal(n.before.t, 14);
  assert.equal(n.before.speed, paused.speed);
  assert.deepEqual(n.state, paused);
  advanceNavigation(n);
  assert.ok(n.state.trim.main < paused.trim.main && n.state.trim.main > 45);
  assert.ok(n.state.crew[0] < paused.crew[0] && n.state.crew[0] > -0.95);
  sail(n, 12);
  sail(control, 12.1);
  for (const key of ['speed', 'aws', 'heel', 'heading']) assert.notEqual(n.state[key], control.state[key]);
  assert.ok(Math.abs(signed(n.draft.heading - n.state.heading)) < 8);
  const before = n.before;
  applyNavigation(n);
  assert.deepEqual(n.before, before);
});

test('continúa más de cinco minutos, con historial acotado y rachas relativas al ajuste', () => {
  const n = createNavigation();
  applyNavigation(n);
  sail(n, 325);
  assert.equal(n.state.t, 325);
  assert.ok(n.history.length <= 121);
  Object.assign(n.draft.wind, { gust: 8, at: 1, length: 4 });
  n.schedulePulse = n.pending = true;
  applyNavigation(n);
  sail(n, 3);
  assert.equal(n.state.tws, 20);
  n.draft.trim.vang = 65;
  n.pending = true;
  applyNavigation(n);
  sail(n, 3);
  assert.equal(n.state.tws, 12);
});

test('la nueva salida se estabiliza solo al reproducir y cruza el norte por el camino corto', () => {
  const n = createNavigation();
  applyNavigation(n);
  sail(n, 10);
  n.draft.heading = 358;
  n.draft.wind.dir = 51;
  n.draft.crew[1].pos = -65;
  n.restartOnPlay = true;
  assert.equal(n.state.t, 10);
  applyNavigation(n);
  assert.equal(n.state.t, 0);
  assert.equal(n.state.heading, 358);
  assert.equal(n.state.crew[1], -0.65);
  n.draft.heading = 3;
  n.pending = true;
  applyNavigation(n);
  sail(n, 8);
  assert.ok(Math.abs(signed(n.state.heading - 3)) < 4);
});
