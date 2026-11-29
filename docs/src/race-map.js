import { RACE_MARKS, MILE, HALF_LINE, nextMark } from './race.js';
import { bound, RAD } from './simulation.js';

export function drawRaceMap(canvas, race, local) {
  const ctx = canvas.getContext('2d'),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = race.boat.state,
    mark = nextMark(race);
  let scale, cx, cz;
  if (local) {
    scale = Math.min((w - Math.min(48, w / 3)) / 340, (h - Math.min(48, h / 3)) / 320);
    cx = s.x + bound(mark.x - s.x, -50, 50);
    cz = s.z + bound(mark.z - s.z, -55, 55);
  } else {
    let left = -180,
      right = 180,
      bottom = -150,
      top = MILE + 100;
    for (const [x, z] of [...race.track, ...(race.reference?.track ?? []), [s.x, s.z]]) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, z);
      top = Math.max(top, z);
    }
    scale = Math.min((w - Math.min(68, w / 3)) / (right - left), (h - Math.min(55, h / 3)) / (top - bottom));
    cx = (left + right) / 2;
    cz = (bottom + top) / 2;
  }
  const X = (x) => w / 2 + (x - cx) * scale,
    Y = (z) => h / 2 - (z - cz) * scale;
  const line = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  ctx.fillStyle = '#e1eeeb';
  ctx.fillRect(0, 0, w, h);
  const grid = local ? 50 : 250;
  ctx.strokeStyle = '#cbded9';
  ctx.lineWidth = 1;
  for (let x = Math.ceil((cx - w / (2 * scale)) / grid) * grid; X(x) < w; x += grid) line(X(x), 0, X(x), h);
  for (let z = Math.ceil((cz - h / (2 * scale)) / grid) * grid; Y(z) > 0; z += grid) line(0, Y(z), w, Y(z));
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#80a39e';
  line(X(0), Y(0), X(0), Y(MILE));
  ctx.setLineDash([]);
  ctx.strokeStyle = '#22816d';
  ctx.lineWidth = 2.5;
  line(X(-HALF_LINE), Y(0), X(HALF_LINE), Y(0));
  if (race.reference) {
    ctx.strokeStyle = '#a5683e';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    race.reference.track.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z))));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#7292a3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  race.track.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z))));
  ctx.lineTo(X(s.x), Y(s.z));
  ctx.stroke();
  ctx.font = '600 12px system-ui';
  RACE_MARKS.forEach(({ x, z }, i) => {
    ctx.fillStyle = i < 2 ? '#247a69' : '#ce5d24';
    ctx.beginPath();
    ctx.arc(X(x), Y(z), i < 2 ? 3 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (i >= 2 && X(x) >= 0 && X(x) <= w && Y(z) >= 7 && Y(z) <= h - 5) {
      ctx.fillStyle = '#244840';
      ctx.textAlign = X(x) > w - 100 ? 'right' : 'left';
      ctx.fillText(
        i === 2 ? 'Barlovento' : 'Sotavento',
        X(x) + (ctx.textAlign === 'right' ? -8 : 8),
        Y(z) - 7,
      );
    }
  });
  ctx.textAlign = 'left';
  ctx.save();
  ctx.translate(X(s.x), Y(s.z));
  ctx.rotate(s.heading * RAD);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 4);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fillStyle = '#123742';
  ctx.fill();
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#234c49';
  ctx.fillText('N ↑', 10, 17);
  const length = local ? 50 : 250;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#456762';
  line(12, h - 12, 12 + length * scale, h - 12);
  ctx.fillText(length + ' m', 12, h - 18);
  ctx.save();
  ctx.translate(w - 23, 24);
  ctx.rotate(s.windDir * RAD);
  ctx.strokeStyle = '#317b85';
  ctx.lineWidth = 2.4;
  line(0, -10, 0, 10);
  line(-4, 5, 0, 10);
  line(4, 5, 0, 10);
  ctx.restore();
}
