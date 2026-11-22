import { $, num, stamp } from './interface.js';
import { signed } from './simulation.js';
import { compass } from './navigation.js';
import { drawChart } from './review.js';

const measures = [
  ['speed', 'Velocidad', 'kn'],
  ['aws', 'Viento aparente', 'kn'],
  ['awa', 'Ángulo aparente', '°'],
  ['heel', 'Escora', '°'],
  ['heading', 'Rumbo', '°'],
];

function valueText(key, value, unit) {
  if (key === 'heel' || key === 'awa') {
    const side = Math.abs(value) < 0.05 ? '' : value < 0 ? ' Bab.' : ' Er.';
    return num(Math.abs(value)) + '°' + side;
  }
  return num(value) + (unit === '°' ? '' : ' ') + unit;
}

export function navigationControls(session, playing) {
  $('heading-label').textContent =
    session.started && !session.restartOnPlay ? 'Rumbo objetivo' : 'Rumbo de partida';
  $('nav-heading').value = session.draft.heading;
  const angle = signed(session.draft.wind.dir - session.draft.heading);
  $('nav-point').value = String(Math.abs(angle) === 180 ? 180 : angle);
  if ($('nav-point').selectedIndex < 0) $('nav-point').value = '';
  $('nav-status').textContent = session.restartOnPlay
    ? 'Nueva salida preparada'
    : session.pending
      ? 'Ajustes pendientes de reproducir'
      : playing
        ? 'Navegando'
        : 'En pausa';
}

export function navigationReadouts(session) {
  const { state, before, history } = session;
  $('nav-clock').textContent = stamp(state.t);
  $('nav-values').innerHTML = measures
    .map(([key, label, unit]) => {
      const delta =
        key === 'heading' || key === 'awa' ? signed(state[key] - before[key]) : state[key] - before[key];
      const sign = Math.abs(delta) < 0.05 ? '' : delta < 0 ? '−' : '+';
      return `<tr><th scope="row">${label}</th><td>${valueText(key, before[key], unit)}</td>
      <td>${valueText(key, state[key], unit)}</td><td>${sign}${num(Math.abs(delta))}${unit === '°' ? '' : ' '}${unit}</td></tr>`;
    })
    .join('');
  const key = $('nav-series').value;
  const samples = history.filter((f) => state.t - f.t <= 60 && f.t < state.t).concat(state);
  let angle = samples[0].heading;
  const points = samples.map((f) => {
    angle += signed(f.heading - compass(angle));
    return [f.t, key === 'heading' ? angle : f[key]];
  });
  drawChart($('nav-chart'), [{ color: '#167663', p: points, cursor: points.at(-1) }], false, state.t, {
    window: 60,
    compass: key === 'heading',
  });
}
