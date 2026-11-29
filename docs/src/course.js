export const compass = (angle) => ((angle % 360) + 360) % 360;

// Training marks at the reference wind speed. Sheet values are on Borda's
// 0–100 controls. Rail is the fraction of each crew member's upwind position.
const courseMarks = [
  { angle: 0, main: 12, jib: 12, spi: 53, traveler: 50, rail: 0 },
  { angle: 25, main: 72, jib: 70, spi: 53, traveler: 52, rail: 0.25 },
  { angle: 45, main: 88, jib: 87, spi: 53, traveler: 55, rail: 1 },
  { angle: 65, main: 80, jib: 77, spi: 65, traveler: 51, rail: 1 },
  { angle: 90, main: 67, jib: 65, spi: 90, traveler: 43, rail: 0.95 },
  { angle: 120, main: 54, jib: 46, spi: 78, traveler: 36, rail: 0.75 },
  { angle: 150, main: 27, jib: 24, spi: 48, traveler: 32, rail: 0.42 },
  { angle: 180, main: 4, jib: 10, spi: 8, traveler: 50, rail: 0 },
];

export function trimForCourse(trim, crew, twa) {
  const angle = Math.abs(twa);
  const i = courseMarks.findIndex((mark) => mark.angle >= angle);
  const low = courseMarks[Math.max(0, i - 1)],
    high = courseMarks[i];
  const fraction = high === low ? 0 : (angle - low.angle) / (high.angle - low.angle);
  const mark = (key) => low[key] + fraction * (high[key] - low[key]);
  const side = Math.sign(twa);
  for (const sheet of ['main', 'jib', 'spi']) trim[sheet] = Math.round(mark(sheet));
  trim.traveler = 50 + side * Math.round(mark('traveler') - 50);
  const reaching = Math.min(1, Math.max(0, (angle - 45) / 105));
  trim.backstay -= Math.round(35 * reaching);
  trim.cunningham -= Math.round(29 * reaching);
  trim.outhaul -= Math.round(25 * reaching);
  trim.jibCar += Math.round(16 * reaching);
  const flySpi = angle >= 110;
  trim.hoist = trim.sprit = flySpi ? 100 : 0;
  trim.jibHoist = flySpi ? 0 : 100;
  for (const sailor of crew) sailor.pos = Math.round(sailor.pos * mark('rail')) * side || 0;
}
