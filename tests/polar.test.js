import assert from 'node:assert/strict';
import test from 'node:test';
import { polarSpeed } from '../src/polar.js';

test('reproduces ORC targets in knots, including beat and run VMG', () => {
  assert.equal(polarSpeed(12, 52), 6.4);
  assert.equal(polarSpeed(20, 135), 11.13);
  const cos = (degrees) => Math.abs(Math.cos((degrees * Math.PI) / 180));
  assert.ok(Math.abs(polarSpeed(12, 38.4) * cos(38.4) - 4.56) < 1e-8);
  assert.ok(Math.abs(polarSpeed(14, 146.6) * cos(146.6) - 6.24) < 1e-8);
});

test('interpolates in both dimensions and mirrors the polar across tacks', () => {
  const mean = (6.59 + 6.96 + 7.04 + 7.41) / 4;
  for (const angle of [100, -100, 260, 460]) {
    assert.ok(Math.abs(polarSpeed(11, angle) - mean) < 1e-10);
  }
});

test('remains continuous in light air and through the no-go boundary', () => {
  assert.equal(polarSpeed(0, 135), 0);
  assert.equal(polarSpeed(3, 135), polarSpeed(6, 135) / 2);
  assert.equal(polarSpeed(12, 24.99), 0);
  assert.ok(polarSpeed(12, 25.01) > 0 && polarSpeed(12, 25.01) < 0.001);
  assert.ok(polarSpeed(12, 35) < polarSpeed(12, 38));
  assert.equal(polarSpeed(30, 120), polarSpeed(20, 120));
});
