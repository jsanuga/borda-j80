import { exercises, controls, describeAction } from './scenarios.js';
import { atTime, comparisonKey } from './simulation.js';
import { canonicalExercise, orderedTasks, performanceMetrics } from './benchmark.js';
import { libraryCards } from './library.js';
import { icon } from './icons.js';
import { $, esc, modal, num, stamp } from './interface.js';

function courseMap(kind) {
  const lines = {
    tack: 'M12 80 78 31Q88 23 98 32L160 79',
    gybe: 'M18 20 74 71Q85 79 96 70L155 19',
    hoist: 'M16 79 80 30Q99 12 111 30L148 78',
    drop: 'M15 18 77 72Q89 83 100 66L146 15',
  };
  return (
    '<svg role="img" aria-label="Trayectoria de ' +
    exercises[kind].name +
    '" class="mini-map" viewBox="0 0 180 95"><path d="M0 25h180M0 50h180M0 75h180M35 0v95M70 0v95M105 0v95M140 0v95" stroke="#c9dcd4" stroke-dasharray="2 4"/><path d="' +
    (lines[kind] ||
      'M90 48l' +
        -39 * Math.sin((exercises[kind].twa * Math.PI) / 180) +
        ' ' +
        -39 * Math.cos((exercises[kind].twa * Math.PI) / 180)) +
    '" fill="none" stroke="#317e70" stroke-width="3" stroke-linecap="round"/>' +
    (kind === 'hoist' || kind === 'drop'
      ? '<circle cx="92" cy="' + (kind === 'hoist' ? 34 : 64) + '" r="4.5" fill="#dc7849"/>'
      : '') +
    '</svg>'
  );
}
function maneuverCard(card) {
  const { config, key, id } = card,
    exercise = exercises[config.kind];
  const summary = id
    ? exercise.name + ' · ' + config.tasks.length + ' órdenes'
    : exercise.course
      ? Math.abs(exercise.twa) + '° de viento real · ' + exercise.sails
      : exercise.goal;
  return `<article class="exercise-card" data-library-key="${esc(key)}">${courseMap(config.kind)}
    <h3>${esc(config.name)}</h3><p>${esc(summary)}</p><div class="card-actions">
    <button class="btn compact" data-card="solution">Consultar solución</button>
    <button class="btn compact" data-card="simulador">Simulador</button>
    <button class="btn compact" data-card="analisis">Análisis</button>
    <button class="btn compact card-copy" data-card="copy">Nueva maniobra basada en esta</button></div></article>`;
}
export function renderLibrary(saved) {
  const cards = libraryCards(saved);
  const section = (title, items, empty = '') =>
    '<h2 class="section-title">' +
    title +
    '</h2>' +
    (items.length
      ? '<div class="library-grid">' + items.map(maneuverCard).join('') + '</div>'
      : '<p class="empty">' + empty + '</p>');
  $('maniobras').innerHTML =
    '<div class="page-head"><div><h1>Maniobras</h1><p>Programa y compara con un viento común de 12 kn del 325°.</p></div></div>' +
    section(
      'Mis maniobras',
      cards.filter((c) => c.id),
      'Elige «Nueva maniobra basada en esta» en cualquier tarjeta para crear tu primera copia.',
    ) +
    section(
      'Maniobras de partida',
      cards.filter((c) => !c.id && !exercises[c.config.kind].course),
    ) +
    section(
      'Rumbos de partida',
      cards.filter((c) => !c.id && exercises[c.config.kind].course),
    );
}
export function references(config, attempts) {
  const choices = attempts.filter((a) => comparisonKey(a.config) === comparisonKey(config));
  return [
    { id: 'base', label: 'Solución canónica', config: canonicalExercise(config.kind) },
    ...choices.map((a, i) => ({
      id: a.id,
      label:
        a.config.name +
        ' · ' +
        new Date(a.date).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) +
        ' · ' +
        (choices.length - i),
      config: a.config,
    })),
  ];
}

function valueWithUnit(value, unit) {
  if (value == null) return 'Sin recuperar';
  return num(value) + (unit === '°' ? '' : ' ') + unit;
}

function signedDifference(value, unit) {
  if (value == null) return 'Sin diferencia calculable';
  const rounded = Math.round(Math.abs(value) * 10) / 10;
  return (rounded === 0 ? '' : value > 0 ? '+' : '−') + valueWithUnit(rounded, unit);
}

function taskDetail(task) {
  if (task.key === 'move') return describeAction(task) + ' · ' + num(Math.abs(task.value), 0) + ' %';
  return (controls[task.key] ? controls[task.key][0] + ' · ' : '') + describeAction(task);
}

function orderAnchor(task, config) {
  const parent = config.tasks.find((t) => t.id === task.after);
  const anchor = parent
    ? (task.edge === 'end' ? 'Fin' : 'Inicio') + ' de «' + parent.label + '»'
    : 'Inicio del ejercicio';
  return anchor + (task.offset ? ' + ' + num(task.offset) + ' s' : '');
}

export function showReference(config, run, current, card = null) {
  const exercise = exercises[config.kind];
  const rows = orderedTasks(config, run)
    .map((task) => {
      const span = run.spans[task.id];
      const start = span ? stamp(span.start) : 'Pendiente';
      const end = span?.end != null ? stamp(span.end) : 'Pendiente';
      return `<tr><td><time>${start}</time><small>Fin ${end}</small></td>
      <td>${esc(config.crew[task.crew].role)}</td><td><strong>${esc(task.label)}</strong><small>${esc(taskDetail(task))}</small></td>
      <td>${esc(orderAnchor(task, config))}</td></tr>`;
    })
    .join('');
  const conditions =
    'Rumbo inicial ' + num(run.frames[0].heading, 0) + '° · ' + Math.abs(exercise.twa) + '° de viento real';
  const trim = Object.entries(config.trim)
    .map(([key, v]) => esc(controls[key][0]) + ' ' + num(v, 0) + ' %')
    .join(' · ');
  const seats = config.crew
    .map((c) => esc(c.role) + ' ' + num(c.mass, 0) + ' kg · ' + num(c.pos, 0) + ' %')
    .join(' / ');
  modal(
    card?.id ? 'Solución de mi maniobra' : 'Solución canónica',
    `<div class="dialog-body benchmark-sheet">
    <h3>${esc(config.name)}</h3><p>${esc(card?.id ? 'Basada en «' + exercise.name + '».' : exercise.briefing)}</p>
    <div class="reference-conditions"><strong>${num(config.wind.speed, 0)} kn · ${num(config.wind.dir, 0)}°</strong>
    <span>${conditions}</span></div>
    <details ${config.tasks.length ? '' : 'open'}><summary>Trimado y tripulación iniciales</summary><p>${trim}</p><p>${seats}</p></details>
    <div class="table-scroll"><table><caption>Secuencia de los cinco puestos</caption><thead><tr>
    <th>Tiempo</th><th>Puesto</th><th>Orden y ajuste</th><th>Depende de</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Rumbo estable, sin órdenes programadas.</td></tr>'}</tbody></table></div>
    ${
      run.errors.length
        ? '<p class="warning">' + run.errors.map(esc).join('<br>') + '</p>'
        : '<p class="reference-outcome">En esta simulación la velocidad mínima es <strong>' +
          valueWithUnit(run.stats.min, 'kn') +
          '</strong> y la escora máxima es <strong>' +
          valueWithUnit(run.stats.peakHeel, '°') +
          '</strong>.</p>'
    }
    <p class="analysis-note">Secuencia de entrenamiento de Borda. Los tiempos proceden del simulador.</p></div>`,
    '<button class="btn" data-do="close">Cerrar</button>' +
      (current
        ? '<button class="btn" data-do="resetExercise" title="Volver a los ajustes, la tripulación y las tareas de la plantilla original">Restablecer maniobra completa</button>' +
          '<button class="btn dark" data-do="compareCanonical">Comparar con mi intento</button>'
        : '<button class="btn dark" data-card="simulador" data-key="' +
          esc(card.key) +
          '">Simulador</button>'),
  );
}

function compareOrders(config, run, referenceConfig, referenceRun) {
  const actual = new Map(config.tasks.map((t) => [t.id, t]));
  const base = new Map(referenceConfig.tasks.map((t) => [t.id, t]));
  const orders = [
    ...orderedTasks(referenceConfig, referenceRun),
    ...orderedTasks(config, run).filter((t) => !base.has(t.id)),
  ];
  const cell = (task, cfg, result) => {
    if (!task) return '—';
    const span = result.spans[task.id];
    return `<strong>${span ? stamp(span.start) : 'Pendiente'} – ${span?.end != null ? stamp(span.end) : 'Pendiente'}</strong>
      <small>${esc(cfg.crew[task.crew].role)} · ${esc(taskDetail(task))}</small>`;
  };
  const rows = orders
    .map((order) => {
      const a = actual.get(order.id),
        b = base.get(order.id);
      const start = run.spans[order.id]?.start,
        expected = referenceRun.spans[order.id]?.start;
      let difference = 'Pendiente';
      if (!a) difference = 'Omitida';
      else if (!b) difference = 'Añadida';
      else if (start != null && expected != null) difference = signedDifference(start - expected, 's');
      return `<tr><th scope="row">${esc(order.label)}${a && a.label !== order.label ? '<small>Tu orden · ' + esc(a.label) + '</small>' : ''}</th>
      <td>${cell(a, config, run)}</td><td>${cell(b, referenceConfig, referenceRun)}</td><td>${difference}</td></tr>`;
    })
    .join('');
  return `<details class="card order-comparison"><summary>Comparar órdenes de la tripulación</summary>
    <div class="table-scroll"><table><thead><tr><th>Orden</th><th>Tu intento</th><th>Referencia</th><th>Diferencia de inicio</th>
    </tr></thead><tbody>${rows}</tbody></table></div></details>`;
}
export function renderReview(config, run, refs, refId, refRun) {
  const metrics = run.stats;
  const changedTack = Math.sign(run.frames[0].twa) !== Math.sign(run.frames.at(-1).twa);
  const goals = {
    tack: changedTack && Math.abs(run.frames.at(-1).twa) < 65 && metrics.recovery != null,
    gybe:
      changedTack &&
      Math.abs(run.frames.at(-1).twa) > 95 &&
      run.frames.at(-1).aero.spi.eff > 0.65 &&
      run.frames.at(-1).trim.hoist > 80,
    hoist: run.frames.at(-1).trim.hoist > 90 && run.frames.at(-1).aero.spi.eff > 0.65 && metrics.rounded,
    drop:
      run.frames.at(-1).trim.hoist < 10 &&
      run.frames.at(-1).trim.jibHoist > 90 &&
      Math.abs(run.frames.at(-1).twa) < 65 &&
      metrics.rounded,
  };
  const selected = refs.find((r) => r.id === refId);
  const comparable = refRun && !refRun.errors.length && !run.errors.length;
  const cards = performanceMetrics(config, run, comparable ? refRun : null)
    .map(
      (m) =>
        `<div class="card metric-card"><span>${m.label}</span><strong>${valueWithUnit(m.actual, m.unit)}</strong>
      ${comparable ? '<div class="metric-ref">Referencia ' + valueWithUnit(m.baseline, m.unit) + '<br>Diferencia ' + signedDifference(m.delta, m.unit) + '</div>' : ''}</div>`,
    )
    .join('');
  $('analisis').innerHTML =
    '<div class="page-head"><div><button class="bare library-back" data-page="maniobras">← Maniobras</button><div class="context"><span class="context-line"></span>' +
    esc(config.name) +
    '</div><h1>Análisis de la maniobra</h1><p>' +
    esc(exercises[config.kind].goal) +
    '</p></div><div class="actions"><button class="btn" data-page="simulador">Simulador</button><button class="btn" data-do="record">' +
    icon('save') +
    'Guardar intento</button></div></div>' +
    (run.errors.length ? '<div class="warning">' + run.errors.map(esc).join('<br>') + '</div>' : '') +
    '<div class="metrics-grid">' +
    cards +
    '</div>' +
    '<div class="analysis-tools"><label>Comparar con <select id="reference"><option value="">Sin referencia</option>' +
    refs
      .map(
        (r) =>
          '<option value="' +
          r.id +
          '" ' +
          (r.id === refId ? 'selected' : '') +
          '>' +
          esc(r.label) +
          '</option>',
      )
      .join('') +
    '</select></label>' +
    '<button class="btn compact" data-do="benchmark">Consultar solución</button>' +
    (comparable
      ? '<button class="btn compact" data-do="compare3d">' + icon('box', 15) + 'Comparar en 3D</button>'
      : '') +
    '<div class="legend"><b></b>Actual ' +
    (refRun ? '<b class="ref"></b>Referencia' : '') +
    '</div></div>' +
    (comparable
      ? '<p class="analysis-note">Diferencia = tu intento menos la referencia.' +
        (refRun.duration !== run.duration && ['gybe', 'tack'].includes(config.kind)
          ? ' El avance se compara a los ' +
            num(Math.min(refRun.duration, run.duration)) +
            ' s en ambos intentos.'
          : '') +
        '</p>'
      : '') +
    (refRun?.errors.length
      ? '<div class="warning">Referencia · ' + refRun.errors.map(esc).join('<br>') + '</div>'
      : '') +
    '<div class="chart-grid">' +
    [
      ['speed', 'Velocidad · kn'],
      ['heel', 'Escora · °'],
      ['track', 'Trayectoria · m'],
    ]
      .map(
        ([id, title]) =>
          '<div class="card chart-box"><h3>' +
          title +
          '</h3><canvas id="chart-' +
          id +
          '" aria-label="' +
          title +
          '"></canvas></div>',
      )
      .join('') +
    '</div>' +
    '<div class="transport"><button class="trans-play" data-do="play" aria-label="Reproducir">' +
    icon('play', 15) +
    '</button><output id="analysis-time"></output><input type="range" min="0" max="' +
    Math.max(run.duration, refRun?.duration || 0) +
    '" step="0.1" id="analysis-scrub" aria-label="Instante del análisis"></div>' +
    '<p class="analysis-note"><strong>' +
    (exercises[config.kind].course
      ? 'Rumbo de partida a ' + Math.abs(exercises[config.kind].twa) + '°.'
      : goals[config.kind] && !run.errors.length
        ? 'Objetivo alcanzado.'
        : 'Objetivo pendiente.') +
    '</strong> Velocidad final ' +
    num(metrics.end) +
    ' kn · Referencia polar en el rumbo de salida ' +
    num(metrics.target) +
    ' kn. La polar describe navegación estabilizada. El flujo y los tiempos de maniobra son estimaciones.</p>' +
    (refRun && selected && (config.tasks.length || selected.config.tasks.length)
      ? compareOrders(config, run, selected.config, refRun) : '') +
    (run.events.length ? '<h2 class="section-title">Órdenes y señales de las velas</h2><div class="card">' +
    run.events
      .map(
        (e) =>
          '<button class="event" data-jump="' +
          e.time +
          '"><time>' +
          stamp(e.time) +
          '</time><strong>' +
          esc(e.title) +
          '</strong><small>' +
          esc(e.detail) +
          '</small></button>',
      )
      .join('') +
    '</div>' : '');
}
function drawChart(canvas, series, track, time) {
  if (!canvas.clientWidth) return;
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const points = series.flatMap((s) => s.p);
  let minX = track ? Math.min(0, ...points.map((p) => p[0])) : 0,
    maxX = Math.max(1, ...points.map((p) => p[0]));
  let minY = Math.min(0, ...points.map((p) => p[1])),
    maxY = Math.max(1, ...points.map((p) => p[1]));
  const l = 36,
    r = 12,
    top = 18,
    b = 24,
    w = width - l - r,
    h = height - top - b;
  if (track) {
    const scale = Math.max((maxX - minX) / w, (maxY - minY) / h) * 1.1;
    const midX = (maxX + minX) / 2,
      midY = (maxY + minY) / 2;
    minX = midX - (w * scale) / 2;
    maxX = midX + (w * scale) / 2;
    minY = midY - (h * scale) / 2;
    maxY = midY + (h * scale) / 2;
  } else {
    maxY += Math.max(0.2, (maxY - minY) * 0.06);
  }
  const x = (v) => l + ((v - minX) / (maxX - minX)) * w,
    y = (v) => top + ((maxY - v) / (maxY - minY)) * h;
  ctx.lineWidth = 1;
  ctx.font = '11px Segoe UI';
  for (let i = 0; i <= 3; i++) {
    const n = minY + ((maxY - minY) * i) / 3;
    ctx.strokeStyle = '#dce6e2';
    ctx.beginPath();
    ctx.moveTo(l, y(n));
    ctx.lineTo(width - r, y(n));
    ctx.stroke();
    ctx.fillStyle = '#617775';
    ctx.fillText(num(n, maxY - minY < 10 ? 1 : 0), 2, y(n) + 3);
  }
  ctx.fillText(track ? 'Oeste / este (m)' : 'Tiempo (s)', l, height - 4);
  if (!track) ctx.fillText(num(maxX, 0), width - r - 12, height - 4);
  if (track) ctx.fillText('N ↑', width - r - 25, 14);
  for (const line of [...series].reverse()) {
    ctx.strokeStyle = line.color;
    ctx.setLineDash(line.dash ? [5, 3] : []);
    ctx.lineWidth = line.dash ? 2 : 2.4;
    ctx.beginPath();
    line.p.forEach(([a, b], i) => {
      if (i) ctx.lineTo(x(a), y(b));
      else ctx.moveTo(x(a), y(b));
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const p = line.cursor;
    ctx.fillStyle = line.color;
    ctx.beginPath();
    ctx.arc(x(p[0]), y(p[1]), 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!track) {
    ctx.strokeStyle = '#697f7b80';
    ctx.beginPath();
    ctx.moveTo(x(time), top);
    ctx.lineTo(x(time), height - b);
    ctx.stroke();
  }
}
export function drawReview(run, refRun, time) {
  $('analysis-time').textContent = stamp(time);
  $('analysis-scrub').value = time;
  for (const key of ['speed', 'heel', 'track']) {
    const track = key === 'track',
      point = (s) => (track ? [s.x, s.z] : [s.t, s[key]]);
    const series = [run, refRun].filter(Boolean).map((r, i) => ({
      color: i ? '#c47e45' : '#167663',
      dash: i > 0,
      p: r.frames.filter((_, j) => j % 3 === 0 || j === r.frames.length - 1).map(point),
      cursor: point(atTime(r, time)),
    }));
    drawChart($('chart-' + key), series, track, time);
  }
}
