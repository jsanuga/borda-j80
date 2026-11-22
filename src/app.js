import { makeExercise, exercises, referenceRig } from './scenarios.js';
import { simulate, atTime, bound, STEP } from './simulation.js';
import { icon } from './icons.js';
import {
  $,
  esc,
  num,
  stamp,
  renderPanel,
  renderTimeline,
  modal,
  field,
  formModal,
  taskModal,
  taskValues,
  crewModal,
  weatherModal,
  rigModal,
  chooseModal,
} from './interface.js';
import { renderLibrary, references, renderReview, drawReview, showReference } from './review.js';
import { canonicalExercise } from './benchmark.js';
import { createViewer } from './scene.js';
import {
  createNavigation,
  canonicalNavigation,
  applyNavigation,
  advanceNavigation,
  compass,
} from './navigation.js';
import { navigationControls, navigationReadouts } from './navigation-view.js';

const STORAGE = 'borda-j80-v1';
const NAV_STORAGE = 'borda-navigation-v1';
const portable = document.documentElement.hasAttribute('data-portable');
let navigation = createNavigation();
try {
  const saved = JSON.parse(localStorage.getItem(NAV_STORAGE));
  if (
    saved?.state?.aero &&
    saved.draft?.crew?.length === 5 &&
    saved.applied?.wind &&
    saved.before &&
    Array.isArray(saved.history) &&
    Number.isFinite(saved.state.t)
  )
    navigation = saved;
} catch {}
let navigationRemainder = 0;
let db = { saved: [], attempts: [], draft: null, flow: true };
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE));
  if (stored && Array.isArray(stored.saved) && Array.isArray(stored.attempts)) db = { ...db, ...stored };
} catch {}
let config = db.draft?.config || makeExercise(),
  saveId = db.draft?.saveId || null;
let run;
try {
  run = simulate(config);
} catch {
  config = makeExercise();
  run = simulate(config);
  saveId = null;
}
let t = 0,
  playing = false,
  rate = 1,
  page = 'simulador',
  tab = 'wind',
  sail = 'Mayor',
  flow = db.flow !== false;
let viewer = null,
  refViewer = null,
  refRun = null,
  refId = 'base',
  split = false,
  dirty = true,
  hasEdits = Boolean(db.draft?.dirty),
  lastStamp = -1;
let activeSave = null,
  refs = [],
  installEvent = null,
  noticeTimer;
const dialog = $('dialog'),
  viewport = $('viewport');
document.querySelectorAll('[data-i]').forEach((el) => (el.innerHTML = icon(el.dataset.i)));

function notify(message) {
  const el = $('notice');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => el.classList.remove('show'), 3300);
}
function persist() {
  db.draft = { config, saveId, dirty: hasEdits };
  db.flow = flow;
  try {
    localStorage.setItem(STORAGE, JSON.stringify(db));
    return true;
  } catch {
    notify('El navegador no ha podido guardar en este dispositivo.');
    return false;
  }
}
function saveNavigation() {
  try {
    localStorage.setItem(NAV_STORAGE, JSON.stringify(navigation));
  } catch {
    notify('El navegador no ha podido guardar la sesión de navegación.');
  }
}
function panelConfig() {
  return page === 'navegacion' ? navigation.draft : config;
}
function stageNavigation() {
  navigation.pending = true;
  playing = false;
  playButtons();
  currentPanel();
  saveNavigation();
}
function currentPanel() {
  renderPanel(panelConfig(), tab, sail, flow, page === 'navegacion');
  if (page === 'navegacion') navigationControls(navigation, playing);
  lastStamp = -1;
  refreshReadouts();
}
function playButtons() {
  document.querySelector('.play').innerHTML =
    icon(playing ? 'pause' : 'play') + (playing ? 'Pausar' : 'Reproducir');
  for (const b of document.querySelectorAll('.trans-play')) {
    b.innerHTML = icon(playing ? 'pause' : 'play', 15);
    b.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
  }
  for (const b of document.querySelectorAll('[data-do="play"]'))
    b.disabled = page !== 'navegacion' && run.errors.length > 0;
}
function refreshHead() {
  $('exercise-title').textContent = config.name;
  $('category').textContent = exercises[config.kind].category;
  $('sails').textContent = exercises[config.kind].sails;
}
function rebuild(refit = false) {
  playing = false;
  t = 0;
  lastStamp = -1;
  run = simulate(config);
  refId = 'base';
  refRun = null;
  setSplit(false);
  refreshHead();
  renderTimeline(config, run);
  currentPanel();
  playButtons();
  dirty = true;
  refreshReadouts();
  persist();
  if (refit && viewer) {
    viewer.draw(run.frames[0], 0, flow, run.reference);
    camera('Órbita libre');
  }
}
function edit() {
  hasEdits = true;
  rebuild();
}
function clipDuration() {
  return page === 'analisis' || split ? Math.max(run.duration, refRun?.duration || 0) : run.duration;
}
function seek(value) {
  t = bound(Number(value), 0, clipDuration());
  dirty = true;
  lastStamp = -1;
  refreshReadouts();
}
function refreshReadouts() {
  const live = page === 'navegacion';
  const state = live ? navigation.state : atTime(run, t),
    tick = Math.round((live ? state.t : t) * 10);
  if (tick === lastStamp) return;
  lastStamp = tick;
  $('m-speed').textContent = num(state.speed);
  $('m-aws').textContent = num(state.aws);
  $('m-heel').textContent = num(Math.abs(state.heel)) + '°';
  $('m-side').textContent = Math.abs(state.heel) < 0.2 ? '' : state.heel > 0 ? 'Estr.' : 'Bab.';
  $('m-course').textContent = live
    ? num(state.heading)
    : String(Math.round(state.heading) % 360).padStart(3, '0');
  if ($('air-angle')) {
    $('air-angle').textContent = num(Math.abs(state.awa), 0) + '° ' + (state.awa < 0 ? 'Bab.' : 'Estr.');
    $('air-pressure').textContent = num(0.5 * 1.225 * (state.aws * 0.514444) ** 2, 0) + ' Pa';
  }
  if (live) {
    navigationReadouts(navigation);
    return;
  }
  $('time-read').textContent = stamp(t);
  $('scrub').max = clipDuration();
  $('scrub').value = t;
  $('total-read').textContent = '/ ' + stamp(clipDuration());
  $('tracks').style.setProperty('--playhead', Math.min(100, (t / run.duration) * 100) + '%');
  for (const b of document.querySelectorAll('.task-block')) {
    const a = run.spans[b.dataset.task];
    b.classList.toggle('active', Boolean(a && t >= a.start && t < a.end));
  }
  if (page === 'analisis' && $('chart-track')) drawReview(run, refRun, t);
}
function record(automatic = false) {
  if (run.errors.length) {
    notify('Resuelve los conflictos de la secuencia antes de guardar el intento.');
    return;
  }
  const fingerprint = JSON.stringify(config);
  if (db.attempts.some((a) => JSON.stringify(a.config) === fingerprint)) {
    if (!automatic) notify('Este intento ya está guardado.');
    return;
  }
  db.attempts.unshift({ id: crypto.randomUUID(), date: Date.now(), config: structuredClone(config) });
  if (persist() && !automatic) notify('Intento guardado para comparar.');
  if (page === 'analisis') review();
}
function togglePlay() {
  if (page === 'navegacion') {
    if (dialog.open) return;
    if (!playing) {
      if (!$('nav-heading').reportValidity()) return;
      applyNavigation(navigation);
    }
    playing = !playing;
    navigationControls(navigation, playing);
    playButtons();
    dirty = true;
    lastStamp = -1;
    refreshReadouts();
    saveNavigation();
    return;
  }
  if (dialog.open || run.errors.length) return;
  if (!playing && t >= clipDuration() - 0.03) seek(0);
  playing = !playing;
  playButtons();
  dirty = true;
}
function review() {
  refs = references(config, db.attempts);
  const selected = refs.find((r) => r.id === refId);
  refRun = selected ? simulate(selected.config) : null;
  renderReview(config, run, refs, refId, refRun);
  playButtons();
  lastStamp = -1;
  refreshReadouts();
}
function consultReference(kind) {
  playing = false;
  playButtons();
  const reference = canonicalExercise(kind, config);
  showReference(reference, simulate(reference), kind === config.kind);
}
function gotoPage(name) {
  if (!['maniobras', 'analisis', 'simulador', 'navegacion'].includes(name)) name = 'simulador';
  const wasLive = page === 'navegacion';
  const live = name === 'navegacion';
  if (wasLive) saveNavigation();
  page = name;
  playing = false;
  document.querySelectorAll('main>section').forEach((s) => (s.hidden = s.id !== (live ? 'simulador' : page)));
  for (const id of ['navigation-heading', 'navigation-course', 'navigation-response']) $(id).hidden = !live;
  $('maneuver-heading').hidden = live;
  $('maneuver-timeline').hidden = live;
  document.querySelector('[data-do="save"]').hidden = live;
  document.querySelector('[data-do="newNavigation"]').hidden = !live;
  if (wasLive !== live) {
    if (live) setSplit(false);
    currentPanel();
    if (viewer && (live || page === 'simulador')) {
      const state = live ? navigation.state : atTime(run, t);
      viewer.draw(state, state.t, flow, live ? null : run.reference);
      camera('Órbita libre');
    }
  }
  if (live) navigationControls(navigation, false);
  document.querySelectorAll('[data-page]').forEach((b) => {
    b.classList.toggle('active', b.dataset.page === page);
    b.toggleAttribute('aria-current', b.dataset.page === page);
  });
  if (page === 'maniobras') renderLibrary(db.saved);
  if (page === 'analisis') review();
  history.replaceState(null, '', '#vista/' + page);
  window.scrollTo(0, 0);
  lastStamp = -1;
  dirty = true;
  playButtons();
  refreshReadouts();
}
function saveAs(name) {
  const nextId = saveId || crypto.randomUUID();
  config.name = name.trim() || exercises[config.kind].name;
  const entry = { id: nextId, date: Date.now(), config: structuredClone(config) };
  db.saved = [entry, ...db.saved.filter((s) => s.id !== nextId)];
  saveId = nextId;
  hasEdits = false;
  refreshHead();
  return persist();
}
function loadConfig(next, id = null) {
  if (hasEdits) {
    const draftId = 'draft-' + (saveId || config.kind).replace(/^draft-/, '');
    const snapshot = { id: draftId, date: Date.now(), draft: true, config: structuredClone(config) };
    db.saved = [snapshot, ...db.saved.filter((s) => s.id !== draftId)];
  }
  saveId = id;
  config = structuredClone(next);
  hasEdits = false;
  tab = 'wind';
  rebuild(true);
  gotoPage('simulador');
}
function camera(name) {
  if (viewer) {
    viewer.setView(name);
    $('camera-name').textContent = name;
    dirty = true;
  }
}
function setSplit(on) {
  split = Boolean(on && refRun && viewer);
  viewport.classList.toggle('compare-on', split);
  if (split && !refViewer) {
    const c = document.createElement('canvas');
    c.id = 'ref-sea';
    c.setAttribute('aria-label', 'Referencia 3D sincronizada');
    viewport.append(c);
    try {
      refViewer = createViewer(c);
    } catch {
      c.remove();
      split = false;
      viewport.classList.remove('compare-on');
      notify('Este equipo no admite dos visores 3D simultáneos.');
    }
  }
  if ($('ref-sea')) $('ref-sea').hidden = !split;
  let tag = $('split-tag');
  if (!tag) {
    tag = document.createElement('div');
    tag.id = 'split-tag';
    tag.innerHTML = '<span>Actual</span><button data-do="endSplit">Referencia · Cerrar ×</button>';
    viewport.append(tag);
  }
  tag.hidden = !split;
  if (split)
    tag.querySelector('button').textContent =
      (refId === 'base' ? 'Solución canónica' : 'Referencia') + ' · Cerrar ×';
  dirty = true;
}
function initScene() {
  try {
    viewer = createViewer($('sea'), (angle) => {
      $('bearing').style.transform = 'rotate(' + (180 + (angle * 180) / Math.PI) + 'deg)';
      dirty = true;
    });
    viewer.draw(run.frames[0], 0, flow, run.reference);
    camera('Órbita libre');
  } catch (error) {
    const fallback = document.createElement('p');
    fallback.className = 'no-webgl';
    fallback.textContent =
      'El visor necesita WebGL 2. Activa la aceleración gráfica del navegador para ver el J/80. Puedes editar y analizar la maniobra aquí.';
    viewport.append(fallback);
    console.error(error);
  }
}
function openEditor(id) {
  const task = config.tasks.find((item) => item.id === id);
  const fresh = {
    id: crypto.randomUUID(),
    label: 'Nueva tarea',
    crew: 4,
    key: 'move',
    value: -75,
    duration: 2.4,
    mode: 'mark',
    after: config.tasks.at(-1)?.id || '',
    edge: 'end',
    offset: 0.5,
  };
  taskModal(config, task || fresh, !task);
}
function help() {
  if (page === 'navegacion') {
    modal(
      'Navegación continua',
      '<div class="dialog-body"><p>Elige un rumbo de compás o un rumbo de vela en la amura que quieras. Ajusta el viento, las velas y el reparto de pesos y pulsa <strong>Reproducir</strong>.</p><p>Al editar se pausa el barco. La siguiente reproducción aplica los cambios desde ese instante. El timón corrige hacia el rumbo elegido y las velas y los tripulantes tardan un tiempo en llegar a su objetivo.</p><p>La tabla compara el estado previo al último ajuste con las lecturas actuales. La gráfica conserva los últimos 60 segundos. Para probar otro punto de partida en equilibrio, elige <strong>Nueva navegación</strong>.</p></div>',
      '<button class="btn dark" data-do="close">Entendido</button>',
    );
    return;
  }
  modal(
    'Cómo entrenar',
    '<div class="dialog-body"><p><strong>1. Prepara el ejercicio.</strong> Ajusta el viento, el trimado inicial y el peso de cada puesto.</p><p><strong>2. Programa la tripulación.</strong> Pulsa una tarea para editarla. Arrástrala horizontalmente para cambiar su retraso. Las tareas enlazadas se desplazan con ella.</p><p><strong>3. Observa y compara.</strong> Usa Espacio para reproducir o pausar. Arrastra el barco para orbitar y usa la rueda para acercarte. En Análisis puedes superponer dos intentos con las mismas condiciones iniciales.</p><p><strong>Uso sin conexión.</strong> ' +
    (portable
      ? 'Guarda la copia portátil en tu equipo y ábrela con el mismo navegador para retomar tus ejercicios.'
      : 'Abre la aplicación una vez hasta que aparezca «Disponible sin conexión». Puedes instalar Borda desde el menú de Chrome o Edge.') +
    '</p><p>Velocidad de referencia según el certificado ORC One Design 2022. Forma de las velas, flujo y evolución de las maniobras son aproximaciones dinámicas.</p><p><a href="https://data.orc.org/public/od/2022/j80.od.html?nav=1" target="_blank" rel="noreferrer">Polar ORC del J/80</a> · <a href="https://www.northsails.com/en-es/blogs/north-sails-blog/j80-tuning-guide" target="_blank" rel="noreferrer">Guía de North Sails</a></p></div>',
    (installEvent ? '<button class="btn" data-do="install">Instalar Borda</button>' : '') +
      '<button class="btn dark" data-do="close">Entendido</button>',
  );
}

const actions = {
  play: togglePlay,
  rewind: () => {
    playing = false;
    playButtons();
    seek(0);
  },
  help,
  newNavigation: () => {
    modal(
      'Nueva navegación',
      '<div class="dialog-body"><p>La próxima vez que pulses Reproducir, el barco partirá estabilizado en el rumbo y las condiciones que hayas preparado. El reloj y la gráfica volverán al inicio.</p></div>',
      '<button class="btn" data-do="close">Cancelar</button><button class="btn dark" data-do="startNavigation">Preparar salida</button>',
    );
  },
  startNavigation: () => {
    dialog.close();
    navigation.restartOnPlay = true;
    navigation.pending = true;
    navigationRemainder = 0;
    stageNavigation();
  },
  close: () => dialog.close(),
  choose: () => chooseModal(config.kind),
  newTask: () => openEditor(),
  flow: () => {
    flow = !flow;
    currentPanel();
    dirty = true;
    persist();
  },
  weather: () => weatherModal(panelConfig(), page === 'navegacion' ? null : run),
  rig: () => rigModal(panelConfig(), page === 'navegacion'),
  rigPreset: () => {
    const f = $('rig-form');
    for (const [k, v] of Object.entries(referenceRig(panelConfig().wind.speed))) f.elements[k].value = v;
  },
  save: () =>
    formModal(
      'Guardar maniobra',
      'save-form',
      field('Nombre', '<input name="name" required maxlength="64" value="' + esc(config.name) + '">', true),
      'Guardar',
    ),
  camera: () =>
    modal(
      'Vista de cámara',
      '<div class="dialog-body dialog-list">' +
        ['Órbita libre', 'Desde proa', 'Desde popa', 'Cubierta', 'Cenital']
          .map((v) => '<button class="dialog-choice" data-camera="' + v + '">' + v + '</button>')
          .join('') +
        '</div>',
    ),
  zoomIn: () => {
    viewer?.zoom(0.82);
    dirty = true;
  },
  zoomOut: () => {
    viewer?.zoom(1.22);
    dirty = true;
  },
  resetCamera: () => camera('Órbita libre'),
  resetSettings: () => {
    if (page === 'navegacion') {
      navigation.draft = canonicalNavigation(navigation);
      navigation.schedulePulse = true;
      stageNavigation();
      const { wind, trim } = navigation.draft;
      notify(
        'Referencia preparada · ' +
          wind.speed +
          ' kn · mayor y ' +
          (trim.hoist ? 'spi' : 'foque') +
          '. Pulsa Reproducir.',
      );
      return;
    }
    const { wind, trim, rig, crew } = canonicalExercise(config.kind);
    Object.assign(config, { wind, trim, rig, crew });
    edit();
    notify('Viento, velas y tripulación restablecidos.');
  },
  expand: async () => {
    const v = $('viewer');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (v.requestFullscreen) await v.requestFullscreen();
      else v.classList.toggle('expanded');
    } catch {
      v.classList.toggle('expanded');
    }
    dirty = true;
  },
  record: () => record(false),
  benchmark: () => consultReference(config.kind),
  resetExercise: () => {
    dialog.close();
    loadConfig(canonicalExercise(config.kind));
    notify('Maniobra canónica lista para reproducir.');
  },
  compareCanonical: () => {
    dialog.close();
    setSplit(false);
    refId = 'base';
    gotoPage('analisis');
  },
  compare3d: () => {
    gotoPage('simulador');
    setSplit(true);
    seek(0);
  },
  endSplit: () => {
    setSplit(false);
    seek(Math.min(t, run.duration));
  },
  install: async () => {
    if (installEvent) {
      await installEvent.prompt();
      installEvent = null;
      dialog.close();
    }
  },
};
let suppressClickUntil = 0;
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.do) {
    if (dialog.open && d.do === 'play') return;
    if (!['flow', 'play', 'zoomIn', 'zoomOut', 'expand', 'resetCamera', 'rewind'].includes(d.do)) {
      playing = false;
      playButtons();
      if (page === 'navegacion') navigationControls(navigation, false);
    }
    actions[d.do]?.();
    return;
  }
  if (d.page) {
    gotoPage(d.page);
    return;
  }
  if (d.tab) {
    tab = d.tab;
    currentPanel();
    return;
  }
  if (d.kind) {
    if (dialog.open) dialog.close();
    loadConfig(makeExercise(d.kind));
    return;
  }
  if (d.refKind) {
    consultReference(d.refKind);
    return;
  }
  if (d.camera) {
    camera(d.camera);
    dialog.close();
    return;
  }
  if (d.task) {
    if (performance.now() < suppressClickUntil) return;
    playing = false;
    playButtons();
    openEditor(d.task);
    return;
  }
  if (d.crew != null) {
    playing = false;
    playButtons();
    if (page === 'navegacion') navigationControls(navigation, false);
    crewModal(panelConfig().crew[Number(d.crew)], Number(d.crew), page === 'navegacion');
    return;
  }
  if (d.jump != null) {
    gotoPage('simulador');
    seek(d.jump);
    return;
  }
  if (d.open) {
    const s = db.saved.find((item) => item.id === d.open);
    if (s) loadConfig(s.config, s.id);
    return;
  }
  if (d.delete) {
    activeSave = d.delete;
    modal(
      'Eliminar maniobra',
      '<div class="dialog-body"><p>Se eliminará la copia guardada de «' +
        esc(db.saved.find((s) => s.id === d.delete)?.config.name) +
        '».</p></div>',
      '<button class="btn" data-do="close">Cancelar</button><button class="btn danger" data-confirm-delete="1">Eliminar</button>',
    );
    return;
  }
  if (d.confirmDelete) {
    db.saved = db.saved.filter((s) => s.id !== activeSave);
    if (saveId === activeSave) saveId = null;
    persist();
    dialog.close();
    renderLibrary(db.saved);
    return;
  }
  if (d.remove) {
    const task = config.tasks.find((a) => a.id === d.remove);
    if (!task) return;
    const children = config.tasks.filter((a) => a.after === task.id);
    modal(
      'Eliminar tarea',
      '<div class="dialog-body"><p>Se eliminará «' +
        esc(task.label) +
        '».' +
        (children.length ? ' Sus tareas dependientes se vincularán a la referencia anterior.' : '') +
        '</p></div>',
      '<button class="btn" data-do="close">Cancelar</button><button class="btn danger" data-confirm-task="' +
        esc(task.id) +
        '">Eliminar</button>',
    );
    return;
  }
  if (d.confirmTask) {
    const task = config.tasks.find((a) => a.id === d.confirmTask);
    if (!task) return;
    const anchor = task.after ? run.spans[task.after]?.[task.edge] || 0 : 0;
    for (const child of config.tasks.filter((a) => a.after === task.id)) {
      child.after = task.after;
      child.edge = task.edge;
      child.offset = Math.max(0, Math.round(((run.spans[child.id]?.start || 0) - anchor) * 10) / 10);
    }
    config.tasks = config.tasks.filter((a) => a.id !== task.id);
    dialog.close();
    edit();
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target,
    data = Object.fromEntries(new FormData(form));
  const formId = form.getAttribute('id');
  if (formId === 'save-form') {
    const ok = saveAs(data.name);
    dialog.close();
    if (ok) notify('Maniobra guardada en este equipo.');
    return;
  }
  if (formId === 'weather-form') {
    delete data.atTask;
    Object.assign(
      panelConfig().wind,
      Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Number(v)])),
    );
    if (page === 'navegacion') navigation.schedulePulse = true;
  } else if (formId === 'rig-form')
    panelConfig().rig = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Number(v)]));
  else if (formId === 'crew-form')
    panelConfig().crew[Number(data.index)] = {
      role: data.role.trim() || 'Tripulante',
      mass: Number(data.mass),
      pos: Number(data.pos),
    };
  else if (formId === 'task-form') {
    const task = taskValues(form);
    if (data.newTask === '1') config.tasks.push(task);
    else config.tasks = config.tasks.map((a) => (a.id === task.id ? task : a));
  } else return;
  dialog.close();
  if (page === 'navegacion') {
    stageNavigation();
    return;
  }
  edit();
  if (run.errors.length) notify('Revisa los conflictos indicados sobre la línea de tiempo.');
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (page === 'navegacion' && (el.dataset.scope || el.id === 'nav-heading')) {
    playing = false;
    playButtons();
    $('nav-status').textContent = 'Ajustes pendientes de reproducir';
  }
  if (el.id === 'scrub' || el.id === 'analysis-scrub') {
    playing = false;
    playButtons();
    seek(el.value);
    return;
  }
  if (el.dataset.scope) {
    el.style.setProperty('--fill', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
    document.querySelector('[data-val="' + el.dataset.key + '"]').textContent =
      num(Number(el.value), 0) + ' ' + el.dataset.unit;
  }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (page === 'navegacion' && el.id === 'nav-heading') {
    if (!el.checkValidity()) {
      el.reportValidity();
      return;
    }
    navigation.draft.heading = Number(el.value);
    stageNavigation();
  } else if (page === 'navegacion' && el.id === 'nav-point') {
    if (el.value === '') {
      $('nav-heading').focus();
      return;
    }
    navigation.draft.heading = compass(navigation.draft.wind.dir - Number(el.value));
    stageNavigation();
  } else if (el.id === 'nav-series') {
    navigationReadouts(navigation);
  } else if (page === 'navegacion' && el.dataset.scope) {
    if (el.dataset.scope === 'crewPos') navigation.draft.crew[Number(el.dataset.key)].pos = Number(el.value);
    else navigation.draft[el.dataset.scope][el.dataset.key] = Number(el.value);
    stageNavigation();
    $(el.id)?.focus({ preventScroll: true });
  } else if (el.dataset.scope) {
    config[el.dataset.scope][el.dataset.key] = Number(el.value);
    edit();
  } else if (el.id === 'sail-group') {
    sail = el.value;
    currentPanel();
  } else if (el.id === 'rate') rate = Number(el.value);
  else if (el.name === 'atTask' && el.value) {
    el.form.elements.at.value = run.spans[el.value].start;
  } else if (el.id === 'reference') {
    refId = el.value;
    setSplit(false);
    review();
  } else if (el.closest('#task-form') && ['key', 'mode'].includes(el.name)) {
    const f = el.form,
      v = taskValues(f),
      isNew = f.elements.newTask.value === '1';
    if (el.name === 'key') {
      v.mode = 'mark';
      v.value = v.key === 'helm' ? 45 : v.key === 'move' ? -80 : 60;
    } else v.value = v.mode === 'signal' ? -1 : v.mode === 'amount' ? 10 : 60;
    taskModal(config, v, isNew);
  }
});
let drag = null;
$('tracks').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.task-block'),
    lane = e.target.closest('.track-lane');
  if (!b) {
    if (e.target.closest('.ruler') && lane) {
      const rect = lane.getBoundingClientRect();
      playing = false;
      playButtons();
      seek(((e.clientX - rect.left) / rect.width) * run.duration);
    }
    return;
  }
  const task = config.tasks.find((a) => a.id === b.dataset.task);
  drag = { b, task, x: e.clientX, width: b.parentElement.getBoundingClientRect().width, dx: 0 };
  b.setPointerCapture(e.pointerId);
});
$('tracks').addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.dx = e.clientX - drag.x;
  if (Math.abs(drag.dx) > 4) {
    drag.b.style.transform = 'translateX(' + drag.dx + 'px)';
  }
});
$('tracks').addEventListener('pointerup', () => {
  if (!drag) return;
  if (Math.abs(drag.dx) > 4) {
    suppressClickUntil = performance.now() + 350;
    drag.task.offset = bound(
      Math.round((drag.task.offset + (drag.dx / drag.width) * run.duration) * 10) / 10,
      0,
      120,
    );
    edit();
  } else drag.b.style.transform = '';
  drag = null;
});
$('tracks').addEventListener('pointercancel', () => {
  if (drag) drag.b.style.transform = '';
  drag = null;
});
document.addEventListener('keydown', (e) => {
  if (dialog.open || /INPUT|SELECT|TEXTAREA|BUTTON|A/.test(e.target.tagName)) return;
  if (e.code === 'Space' && page !== 'maniobras') {
    e.preventDefault();
    togglePlay();
  }
  if (e.key === 'Escape') $('viewer').classList.remove('expanded');
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
const pageFromHash = () => location.hash.replace(/^#(?:vista\/)?/, '');
window.addEventListener('hashchange', () => gotoPage(pageFromHash()));
window.addEventListener('resize', () => {
  dirty = true;
  if (page === 'analisis') drawReview(run, refRun, t);
  if (page === 'navegacion') navigationReadouts(navigation);
});
window.addEventListener('pagehide', () => {
  if (page === 'navegacion') saveNavigation();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && page === 'navegacion') {
    playing = false;
    playButtons();
    navigationControls(navigation, false);
    saveNavigation();
  }
});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
});
if (portable) {
  $('local-status').textContent = 'Copia portátil';
} else if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      $('local-status').textContent = 'Disponible sin conexión';
    })
    .catch(() => {
      $('local-status').textContent = 'Sesión local';
    });
}
refreshHead();
currentPanel();
renderTimeline(config, run);
initScene();
gotoPage(pageFromHash());
let previous = performance.now(),
  lastDraw = 0;
function tick(now) {
  const delta = Math.min((now - previous) / 1000, 0.25);
  previous = now;
  const live = page === 'navegacion';
  if (playing && live) {
    navigationRemainder += delta;
    while (navigationRemainder >= STEP) {
      advanceNavigation(navigation);
      navigationRemainder -= STEP;
      dirty = true;
    }
    refreshReadouts();
  } else if (playing) {
    t = Math.min(clipDuration(), t + delta * rate);
    if (t >= clipDuration()) {
      playing = false;
      playButtons();
      record(true);
    }
    refreshReadouts();
    dirty = true;
  }
  if (dirty && !document.hidden && (page === 'simulador' || live) && viewer && now - lastDraw >= 28) {
    lastDraw = now;
    const state = live ? navigation.state : atTime(run, t);
    dirty = viewer.draw(state, live ? state.t : t, flow, live ? null : run.reference);
    if (!live && split && refViewer && refRun) {
      refViewer.matchCamera(viewer);
      refViewer.draw(atTime(refRun, t), t, flow, refRun.reference);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
