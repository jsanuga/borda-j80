import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultWind, exercises, makeExercise } from '../src/scenarios.js';
import { advanceRace, createRace, raceWeather } from '../src/race.js';
import { libraryCards, newPersonalManeuver, programmingCopy } from '../src/library.js';
import {
  closestRaceCourse,
  maneuverProgress,
  startRaceManeuver,
  overrideRaceControl,
} from '../src/race-maneuver.js';
import { signed, simulate } from '../src/simulation.js';

const card = (kind) => ({ config: makeExercise(kind) });

test('las 16 plantillas y sus copias comparten el viento y mantienen independientes sus órdenes y pesos', () => {
  const cards = libraryCards([]);
  assert.equal(cards.length, 16);
  const courses = cards.filter((c) => exercises[c.config.kind].course);
  assert.deepEqual(
    courses.map((c) => exercises[c.config.kind].twa).sort((a, b) => a - b),
    [-150, -120, -90, -65, -45, 0, 45, 65, 90, 120, 150, 180],
  );
  for (const { config } of cards) {
    assert.deepEqual(config.wind, defaultWind);
    const run = simulate(config);
    assert.deepEqual(run.errors, []);
    assert.equal(signed(run.frames[0].twa - exercises[config.kind].twa), 0);
  }
  const copy = newPersonalManeuver(cards[0].config, []);
  copy.config.trim.main = 41;
  const second = newPersonalManeuver(copy.config, [copy]);
  second.config.tasks[0].offset = 10;
  second.config.crew[0].pos = 0;
  assert.equal(second.config.trim.main, 41);
  assert.notEqual(copy.id, second.id);
  assert.notEqual(cards[0].config.trim.main, 41);
  assert.notEqual(copy.config.tasks[0].offset, 10);
  assert.notEqual(copy.config.crew[0].pos, 0);
  assert.equal(libraryCards([copy, second]).length, 18);
  copy.config.wind.dir = 105;
  assert.deepEqual(programmingCopy(copy.config).wind, defaultWind);
  assert.equal(copy.config.wind.dir, 105);
});

test('los doce rumbos conservan ángulo y amura cuando el viento de regata pasa por el norte', () => {
  const race = createRace(8);
  for (const c of libraryCards([]).filter((c) => exercises[c.config.kind].course)) {
    const before = structuredClone(race.boat.state);
    assert.equal(startRaceManeuver(race, c), '');
    assert.deepEqual(race.boat.state, before);
    for (const dir of [359, 0, 12]) {
      advanceRace(race, () => ({ dir, speed: 14 }));
      assert.equal(signed(dir - race.boat.applied.heading - exercises[c.config.kind].twa), 0);
      assert.equal(race.boat.state.tws, 14);
      assert.deepEqual(race.boat.applied.trim, c.config.trim);
    }
  }
});

test('las cuatro secuencias se completan en viento variable y se reanudan a mitad de ejecución', () => {
  for (const [kind, exitAngle, exitCourse] of [
    ['tack', 46, 'rumbo--45'],
    ['gybe', -217, 'rumbo--150'],
    ['hoist', -139, 'rumbo-150'],
    ['drop', -47, 'rumbo-45'],
  ]) {
    const race = createRace(42),
      weather = raceWeather(42),
      c = card(kind);
    race.boat.state.z = -1800;
    assert.equal(startRaceManeuver(race, c), '');
    assert.equal(maneuverProgress(race.program), 0);
    for (let i = 0; i < 1600 && race.program.elapsed < 8; i++) advanceRace(race, weather);
    assert.equal(race.program.phase, 'sequence', kind);
    let progress = maneuverProgress(race.program);
    assert.ok(progress > 0 && progress < 100, kind);
    const restored = JSON.parse(JSON.stringify(race));
    for (let i = 0; i < 600; i++) {
      advanceRace(race, weather);
      advanceRace(restored, weather);
      const next = maneuverProgress(race.program);
      assert.ok(next >= progress);
      assert.equal(next === 100, race.program.phase === 'hold');
      progress = next;
    }
    assert.deepEqual(race, restored);
    assert.equal(race.program.phase, 'hold', kind);
    assert.equal(closestRaceCourse(-race.program.angle), exitCourse);
    assert.ok(Math.abs(signed(race.boat.applied.heading - race.boat.state.windDir - exitAngle)) < 1e-6);
    assert.ok(Math.abs(signed(race.boat.state.heading - race.boat.applied.heading)) < 6);
    for (const task of c.config.tasks) {
      const span = race.program.spans[task.id];
      assert.ok(span.end > span.start, task.label);
      if (task.after) assert.ok(span.start + 1e-6 >= race.program.spans[task.after][task.edge] + task.offset);
    }
    if (kind === 'gybe') assert.ok(['signal', 'limit'].includes(race.program.spans.read.outcome));
  }
});

test('una maniobra personal usa sus órdenes y respeta el trimado fino y el reparto manual', () => {
  const race = createRace(77),
    weather = raceWeather(77);
  const c = card('tack');
  c.config.tasks.find((t) => t.id === 'turn').value = 115;
  c.config.crew[0].role = 'Jon';
  assert.equal(startRaceManeuver(race, c), '');
  overrideRaceControl(race, 'main');
  overrideRaceControl(race, 'crew:0');
  race.boat.applied.trim.main = 71;
  race.boat.applied.crew[0].pos = 22;
  for (let i = 0; i < 650; i++) advanceRace(race, weather);
  assert.equal(race.boat.applied.trim.main, 71);
  assert.deepEqual([race.boat.applied.crew[0].role, race.boat.applied.crew[0].pos], ['Jon', 22]);
  assert.equal(race.program.angle, -46 + 115);
  assert.equal(race.program.phase, 'hold');
  const before = structuredClone(race);
  c.config.tasks[0].after = c.config.tasks[0].id;
  assert.match(startRaceManeuver(race, c), /circular/);
  assert.deepEqual(race, before);
});
