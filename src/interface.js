import { icon } from './icons.js';
import { controls, sailGroups, crewColors, exercises, describeAction, referenceRig } from './scenarios.js';

export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const num = (v, d = 1) =>
  v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
export const stamp = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') +
  ':' +
  String(Math.floor(t % 60)).padStart(2, '0') +
  ',' +
  Math.floor((t * 10 + 0.001) % 10);
export const $ = (id) => document.getElementById(id);
export function range(label, scope, key, value, min, max, unit, ends) {
  const v = Number(value);
  return (
    '<div class="control"><label class="control-label" for="r-' +
    key +
    '">' +
    esc(label) +
    '<output class="value" data-val="' +
    key +
    '">' +
    num(v, 0) +
    ' ' +
    unit +
    '</output></label><input id="r-' +
    key +
    '" type="range" data-scope="' +
    scope +
    '" data-key="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    v +
    '" data-unit="' +
    unit +
    '" style="--fill:' +
    ((v - min) / (max - min)) * 100 +
    '%"><div class="limits"><span>' +
    ends[0] +
    '</span><span>' +
    ends[1] +
    '</span></div></div>'
  );
}
export function renderPanel(config, tab, sail, flow, continuous = false) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  let html = '';
  if (tab === 'wind') {
    html =
      range('Intensidad del viento', 'wind', 'speed', config.wind.speed, 0, 30, 'kn', ['0 kn', '30 kn']) +
      range('Dirección del viento', 'wind', 'dir', config.wind.dir, 0, 359, '°', ['N · 0°', '359°']) +
      '<div class="panel-line"></div><div class="toggle-line"><span>' +
      icon('wind', 16) +
      'Visualizar flujo</span><button class="switch" data-do="flow" role="switch" aria-label="Visualizar flujo" aria-checked="' +
      flow +
      '"></button></div>' +
      '<button class="detail-btn" data-do="weather"><span>' +
      icon('sliders', 15) +
      'Rachas y gradiente</span>' +
      icon('plus', 14) +
      '</button>' +
      '<div class="air-readout"><span>Ángulo aparente<strong id="air-angle">—</strong></span><span>Presión dinámica<strong id="air-pressure">—</strong></span></div>';
  } else if (tab === 'trim') {
    html =
      '<div class="row-between" style="margin-bottom:14px"><strong style="font-size:14px">' +
      (continuous ? 'Ajuste preparado' : 'Ajuste inicial') +
      '</strong><select id="sail-group" aria-label="Vela">' +
      Object.keys(sailGroups)
        .map((s) => '<option ' + (s === sail ? 'selected' : '') + '>' + s + '</option>')
        .join('') +
      '</select></div><div class="trim-scroll">' +
      sailGroups[sail]
        .map((k) =>
          range(
            controls[k][0],
            'trim',
            k,
            config.trim[k],
            0,
            100,
            '%',
            k === 'hoist' || k === 'jibHoist'
              ? ['Recogida', 'Desplegada']
              : k === 'sprit'
                ? ['Dentro', 'Fuera']
                : k === 'jibCar'
                  ? ['Popa', 'Proa']
                  : k === 'traveler'
                    ? ['Babor', 'Estribor']
                    : ['Mínimo', 'Máximo'],
          ),
        )
        .join('') +
      '</div><button class="detail-btn" data-do="rig"><span>' +
      icon('sliders', 15) +
      'Reglaje del aparejo</span>' +
      icon('plus', 14) +
      '</button>';
  } else {
    html = config.crew
      .map(
        (c, i) =>
          '<div class="crew-row"><b class="dot" style="--color:' +
          crewColors[i] +
          '"></b><div><strong>' +
          esc(c.role) +
          '</strong><small>' +
          c.mass +
          ' kg · ' +
          (c.pos < -5 ? 'Babor' : c.pos > 5 ? 'Estribor' : 'Crujía') +
          '</small></div><button class="btn compact" data-crew="' +
          i +
          '" aria-label="Editar ' +
          esc(c.role) +
          '">' +
          icon('sliders', 14) +
          '</button></div>' +
          (continuous
            ? range('Posición de ' + c.role, 'crewPos', i, c.pos, -100, 100, '%', ['Babor', 'Estribor'])
            : ''),
      )
      .join('');
  }
  html +=
    '<div class="reset-settings"><button class="btn compact" data-do="resetSettings" title="' +
    (continuous
      ? 'Preparar la navegación canónica para este ángulo de viento real y esta amura'
      : 'Recuperar el viento, las velas, el aparejo y los cinco puestos de la plantilla') +
    '">' +
    icon('hist', 15) +
    'Restablecer viento, velas y tripulación</button></div>';
  $('panel-body').innerHTML = html;
}
export function renderTimeline(config, run) {
  const tracks = $('tracks'),
    total = run.duration,
    step = total > 90 ? 10 : 5;
  tracks.style.minWidth = Math.max(1080, total * 42 + 135) + 'px';
  tracks.style.setProperty('--grid', (step / total) * 100 + '%');
  let ticks = '';
  for (let t = 0; t < total; t += step)
    ticks +=
      '<span class="tick" style="left:' +
      (t / total) * 100 +
      '%">' +
      String(t).padStart(2, '0') +
      ' s</span>';
  const row = (name, inner, cls = '') =>
    '<div class="track-row ' +
    cls +
    '"><div class="track-name">' +
    name +
    '</div><div class="track-lane">' +
    inner +
    '<span class="needle"></span></div></div>';
  tracks.innerHTML =
    row('<small>Tripulación</small>', ticks, 'ruler') +
    config.crew
      .map((crew, i) =>
        row(
          '<span class="dot" style="--color:' + crewColors[i] + '"></span>' + esc(crew.role),
          config.tasks
            .filter((t) => t.crew === i)
            .map((t) => {
              const span = run.spans[t.id],
                from = span?.start ?? 0,
                len = Math.max(0.7, (span?.end ?? from + t.duration) - from);
              return (
                '<button class="task-block" data-task="' +
                esc(t.id) +
                '" title="' +
                esc(t.label + ' · ' + describeAction(t) + ' · ' + stamp(from)) +
                '" style="--color:' +
                crewColors[i] +
                ';--left:' +
                (from / total) * 100 +
                '%;--width:' +
                (Math.min(len, total - from) / total) * 100 +
                '%">' +
                esc(t.label) +
                '</button>'
              );
            })
            .join(''),
        ),
      )
      .join('');
  $('scrub').max = total;
  $('total-read').textContent = '/ ' + stamp(total);
  $('issues').innerHTML = run.errors.length
    ? '<div role="alert" class="warning">' + run.errors.map(esc).join('<br>') + '</div>'
    : '';
}

export function modal(title, body, footer = '') {
  const dialog = $('dialog');
  $('dialog-content').innerHTML =
    '<div class="dialog-head"><h2>' +
    esc(title) +
    '</h2><button class="bare" data-do="close" aria-label="Cerrar">' +
    icon('close') +
    '</button></div>' +
    body +
    (footer ? '<div class="dialog-foot">' + footer + '</div>' : '');
  if (!dialog.open) dialog.showModal();
}
export const field = (label, html, wide = false) =>
  '<label class="' + (wide ? 'full' : '') + '">' + label + html + '</label>';
export function input(name, value, min, max, step = 1) {
  return (
    '<input type="number" required name="' +
    name +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '">'
  );
}
export function select(name, entries, value) {
  return (
    '<select name="' +
    name +
    '">' +
    entries
      .map(
        ([v, title]) =>
          '<option value="' +
          esc(v) +
          '" ' +
          (String(v) === String(value) ? 'selected' : '') +
          '>' +
          esc(title) +
          '</option>',
      )
      .join('') +
    '</select>'
  );
}
export function formModal(title, id, fields, submit = 'Aplicar', extra = '', hint = '') {
  modal(
    title,
    '<form id="' +
      id +
      '" class="dialog-body"><div class="fields">' +
      fields +
      '</div>' +
      (hint ? '<p class="field-hint" style="margin-top:14px">' + hint + '</p>' : '') +
      '</form>',
    extra +
      '<button class="btn" data-do="close">Cancelar</button><button type="submit" form="' +
      id +
      '" class="btn dark">' +
      submit +
      '</button>',
  );
}
export function rigModal(config, continuous = false) {
  const r = config.rig || referenceRig(config.wind.speed);
  formModal(
    continuous ? 'Reglaje del aparejo' : 'Reglaje inicial del aparejo',
    'rig-form',
    field('Obenques altos', input('upper', r.upper, 20, 38)) +
      field('Intermedios', input('intermediate', r.intermediate, 0, 34)) +
      field('Bajos', input('lower', r.lower, 0, 34)) +
      field('Precurvatura (mm)', input('prebend', r.prebend, 65, 120)) +
      '<button type="button" class="btn full" data-do="rigPreset">Cargar referencia para ' +
      config.wind.speed +
      ' kn</button>',
    continuous ? 'Preparar' : 'Aplicar',
    '',
    'Las tres tensiones usan la escala Loos B. La matriz de North Sails orienta los valores de partida. El efecto sobre la profundidad de las velas es aproximado.',
  );
}
export function weatherModal(config, run) {
  const w = config.wind;
  formModal(
    'Rachas y gradiente',
    'weather-form',
    field('Incremento de racha (kn)', input('gust', w.gust, -15, 25)) +
      field('Role (°)', input('shift', w.shift, -90, 90)) +
      field(run ? 'Inicio del pulso (s)' : 'Segundos después de reproducir', input('at', w.at, 0, 180, 0.1)) +
      field('Duración del pulso (s)', input('length', w.length, 1, 120, 0.1)) +
      (run
        ? field(
            'Situar el inicio en una orden',
            select(
              'atTask',
              [
                ['', 'Instante indicado'],
                ...config.tasks
                  .filter((t) => run.spans[t.id])
                  .map((t) => [t.id, t.label + ' · ' + stamp(run.spans[t.id].start)]),
              ],
              '',
            ),
            true,
          )
        : '') +
      field('Gradiente de velocidad (kn)', input('shear', w.shear, -10, 16, 0.5)) +
      field('Giro vertical (°)', input('veer', w.veer, -35, 35)),
    run ? 'Aplicar' : 'Preparar',
    '',
    (run ? 'El inicio elegido queda fijado al mismo segundo para comparar intentos. ' : '') +
      'El pulso alcanza su máximo a mitad de su duración. El gradiente indica la diferencia entre la superficie y los 10 m.',
  );
}
export function crewModal(crew, i, continuous = false) {
  formModal(
    'Ajustar tripulante',
    'crew-form',
    '<input type="hidden" name="index" value="' +
      i +
      '">' +
      field('Puesto', '<input required maxlength="30" name="role" value="' + esc(crew.role) + '">', true) +
      field('Peso (kg)', input('mass', crew.mass, 35, 130)) +
      field(
        continuous ? 'Posición objetivo (%)' : 'Posición inicial (%)',
        input('pos', crew.pos, -100, 100, 'any'),
      ),
    continuous ? 'Preparar' : 'Aplicar',
    '',
    '−100 % corresponde a la banda de babor, 0 % a crujía y +100 % a estribor.',
  );
}
export function taskModal(config, t, isNew) {
  const key = t.key,
    special = key === 'helm' || key === 'move',
    signal = ['main', 'jib', 'spi'].includes(key);
  let modes = [
    ['mark', 'Marca del control'],
    ['amount', 'Cantidad de cabo'],
  ];
  if (signal) modes.push(['signal', 'Señal en la vela']);
  const mode = special ? 'mark' : modes.some((x) => x[0] === t.mode) ? t.mode : 'mark';
  let value;
  if (key === 'helm') value = field('Cambio de rumbo (°)', input('value', t.value, -180, 180, 0.1));
  else if (key === 'move') value = field('Destino (% de banda)', input('value', t.value, -100, 100, 0.1));
  else if (mode === 'mark') value = field('Marca objetivo (%)', input('value', t.value, 0, 100, 0.1));
  else if (mode === 'amount') value = field('Recorrido (cm)', input('value', t.value, -1000, 1000, 0.1));
  else
    value = field(
      'Sentido de ajuste',
      select(
        'value',
        [
          [1, 'Cazar'],
          [-1, 'Largar'],
        ],
        t.value < 0 ? -1 : 1,
      ),
    );
  const choices = [
    ['helm', 'Timón'],
    ['move', 'Moverse de banda'],
    ...Object.entries(controls).map(([k, c]) => [k, c[0]]),
  ];
  const hint =
    key === 'move'
      ? 'Babor −100 %, crujía 0 %, estribor +100 %.'
      : key === 'helm'
        ? 'Los grados positivos giran hacia estribor.'
        : mode === 'amount'
          ? 'Un valor positivo caza cabo. Un valor negativo lo larga.'
          : mode === 'signal'
            ? (key === 'spi'
                ? 'La tarea termina al aparecer el pliegue en el grátil.'
                : 'La tarea termina cuando los catavientos quedan alineados.') +
              ' La duración define el tiempo de recorrido completo del control.'
            : 'La marca es el porcentaje del recorrido disponible.';
  formModal(
    isNew ? 'Añadir tarea' : 'Editar tarea',
    'task-form',
    '<input type="hidden" name="id" value="' +
      esc(t.id) +
      '"><input type="hidden" name="newTask" value="' +
      (isNew ? '1' : '0') +
      '">' +
      field(
        'Nombre de la orden',
        '<input name="label" required maxlength="60" value="' + esc(t.label) + '">',
        true,
      ) +
      field(
        'Responsable',
        select(
          'crew',
          config.crew.map((c, i) => [i, c.role]),
          t.crew,
        ),
      ) +
      field('Acción', select('key', choices, key)) +
      (special ? '' : field('Tipo de ajuste', select('mode', modes, mode), true)) +
      value +
      field('Duración (s)', input('duration', t.duration, 0.2, 90, 0.1)) +
      field(
        'Tarea de referencia',
        select(
          'after',
          [
            ['', 'Inicio del ejercicio'],
            ...config.tasks
              .filter((a) => a.id !== t.id)
              .map((a) => [a.id, a.label + ' · ' + config.crew[a.crew].role]),
          ],
          t.after,
        ),
        true,
      ) +
      field(
        'Vincular al',
        select(
          'edge',
          [
            ['start', 'Comienzo'],
            ['end', 'Final'],
          ],
          t.edge,
        ),
      ) +
      field('Retraso (s)', input('offset', t.offset, 0, 120, 0.1)),
    isNew ? 'Añadir' : 'Guardar tarea',
    isNew
      ? ''
      : '<button type="button" class="bare" data-remove="' +
          esc(t.id) +
          '" aria-label="Eliminar tarea" style="margin-right:auto;color:#a0453b">' +
          icon('trash') +
          '</button>',
    hint,
  );
}
export function taskValues(form) {
  const data = Object.fromEntries(new FormData(form));
  return {
    id: data.id,
    label: data.label.trim() || 'Tarea',
    crew: Number(data.crew),
    key: data.key,
    mode: data.mode || 'mark',
    value: Number(data.value),
    duration: Number(data.duration),
    after: data.after,
    edge: data.edge,
    offset: Number(data.offset),
  };
}
export function chooseModal(current) {
  modal(
    'Elegir maniobra',
    '<div class="dialog-body dialog-list">' +
      Object.entries(exercises)
        .map(
          ([k, e]) =>
            '<button class="dialog-choice" data-kind="' +
            k +
            '"><span>' +
            esc(e.name) +
            '</span>' +
            (k === current ? icon('check', 16) : '<small>' + esc(e.category) + '</small>') +
            '</button>',
        )
        .join('') +
      '</div>',
  );
}
