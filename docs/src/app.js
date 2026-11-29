import { makeExercise, exercises, referenceRig, controls } from './scenarios.js';
import { simulate, atTime, bound } from './simulation.js';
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
  rigModal,
} from './interface.js';
import { renderLibrary, references, renderReview, drawReview, showReference } from './review.js';
import { canonicalExercise } from './benchmark.js';
import { createViewer } from './scene.js';
import { libraryCards, newPersonalManeuver, programmingCopy } from './library.js';
import { createRaceView } from './race-view.js';
import { trimShortcut, shortcutTable } from './shortcuts.js';

const STORAGE = 'borda-j80-v1';
const portable = document.documentElement.hasAttribute('data-portable');
let db = { saved: [], attempts: [], draft: null, flow: true };
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE));
  if (stored && Array.isArray(stored.saved) && Array.isArray(stored.attempts)) db = { ...db, ...stored };
} catch {}
db.saved = db.saved
  .filter((entry) => exercises[entry.config?.kind])
  .map((entry) => ({ ...entry, config: programmingCopy(entry.config) }));
let config =
    db.draft?.config && exercises[db.draft.config.kind] ? programmingCopy(db.draft.config) : makeExercise(),
  saveId = db.draft?.saveId || null;
let run;
try {
  run = simulate(config);
} catch {
  config = makeExercise();
  run = simulate(config);
  saveId = null;
}
if (!db.saved.some((entry) => entry.id === saveId)) saveId = null;
let t = 0,
  playing = false,
  rate = 1,
  page = 'maniobras',
  tab = 'wind',
  sail = 'Mayor',
  flow = db.flow !== false;
let viewer = null,
  refViewer = null,
  refRun = null,
  refId = 'base',
  split = false,
  dirty = true,
  lastStamp = -1;
let activeSave = null,
  refs = [],
  installEvent = null,
  noticeTimer;
const dialog = $('dialog'),
  viewport = $('viewport');
let raceView;
document.querySelectorAll('[data-i]').forEach((el) => (el.innerHTML = icon(el.dataset.i)));

function notify(message) {
  const el = $('notice');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => el.classList.remove('show'), 3300);
}
function persist() {
  db.draft = { config, saveId };
  db.flow = flow;
  try {
    localStorage.setItem(STORAGE, JSON.stringify(db));
    return true;
  } catch {
    notify('El navegador no ha podido guardar en este dispositivo.');
    return false;
  }
}
function currentPanel() {
  renderPanel(config, tab, sail, flow);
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
  for (const b of document.querySelectorAll('[data-do="play"]')) b.disabled = run.errors.length > 0;
}
function refreshHead() {
  $('exercise-title').textContent = config.name;
  $('editor-origin').textContent = saveId
    ? 'Mis maniobras · cambios guardados en este equipo'
    : 'Plantilla canónica · al editar se crea una copia en Mis maniobras';
  $('delete-personal').hidden = !saveId;
  if (saveId) $('delete-personal').dataset.delete = saveId;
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
  if (!saveId) {
    const entry = newPersonalManeuver(config, db.saved);
    saveId = entry.id;
    config = entry.config;
    notify('Copia creada en Mis maniobras.');
  }
  db.saved = [
    { id: saveId, date: Date.now(), config: programmingCopy(config) },
    ...db.saved.filter((s) => s.id !== saveId),
  ];
  if (page === 'simulador' || page === 'analisis') writeRoute();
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
  const state = atTime(run, t),
    tick = Math.round(t * 10);
  if (tick === lastStamp) return;
  lastStamp = tick;
  $('m-speed').textContent = num(state.speed);
  $('m-aws').textContent = num(state.aws);
  $('m-heel').textContent = num(Math.abs(state.heel)) + '°';
  $('m-side').textContent = Math.abs(state.heel) < 0.2 ? '' : state.heel > 0 ? 'Estr.' : 'Bab.';
  $('m-course').textContent = String(Math.round(state.heading) % 360).padStart(3, '0');
  if ($('air-angle')) {
    $('air-angle').textContent = num(Math.abs(state.awa), 0) + '° ' + (state.awa < 0 ? 'Bab.' : 'Estr.');
    $('air-pressure').textContent = num(0.5 * 1.225 * (state.aws * 0.514444) ** 2, 0) + ' Pa';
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
  if (db.attempts.some((a) => a.cardKey === selectedKey() && JSON.stringify(a.config) === fingerprint)) {
    if (!automatic) notify('Este intento ya está guardado.');
    return;
  }
  db.attempts.unshift({
    cardKey: selectedKey(),
    id: crypto.randomUUID(),
    date: Date.now(),
    config: structuredClone(config),
  });
  if (persist() && !automatic) notify('Intento guardado para comparar.');
  if (page === 'analisis') review();
}
function togglePlay() {
  if (dialog.open || run.errors.length) return;
  if (!playing && t >= clipDuration() - 0.03) seek(0);
  playing = !playing;
  playButtons();
  dirty = true;
}
function review() {
  refs = references(
    config,
    db.attempts.filter((a) => (a.cardKey ? a.cardKey === selectedKey() : a.config?.name === config.name)),
  );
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
  const reference = canonicalExercise(kind);
  showReference(reference, simulate(reference), kind === config.kind);
}
function selectedKey() {
  return saveId ? 'mis:' + saveId : 'base:' + config.kind;
}
function writeRoute(push = false) {
  const route = ['simulador', 'analisis'].includes(page)
    ? 'maniobras/' + encodeURIComponent(selectedKey()) + '/' + page
    : page;
  const hash = '#vista/' + route;
  if (location.hash === hash) return;
  if (push) history.pushState(null, '', hash);
  else history.replaceState(null, '', hash);
}
function gotoPage(name, push = true) {
  if (!['maniobras', 'analisis', 'simulador', 'regata'].includes(name)) name = 'maniobras';
  if (page === 'regata') raceView?.leave();
  playing = false;
  page = name;
  document.body.classList.toggle('race-mode', page === 'regata');
  document.querySelectorAll('main>section').forEach((s) => (s.hidden = s.id !== page));
  document.querySelectorAll('.topbar [data-page]').forEach((b) => {
    const active = b.dataset.page === (page === 'regata' ? 'regata' : 'maniobras');
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (page === 'maniobras') renderLibrary(db.saved);
  if (page === 'simulador' && !viewer && !viewport.querySelector('.no-webgl')) initScene();
  if (page === 'analisis') review();
  if (page === 'regata') {
    raceView ??= createRaceView();
    raceView.open();
  }
  writeRoute(push);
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
  writeRoute();
  refreshHead();
  return persist();
}
function openCard(card, view, push = true) {
  saveId = card.id || null;
  config = programmingCopy(card.config);
  tab = 'wind';
  rebuild(true);
  gotoPage(view, push);
}
function followRoute() {
  const [section, key, view] = location.hash.replace(/^#(?:vista\/)?/, '').split('/');
  if (section === 'maniobras' && key && ['simulador', 'analisis'].includes(view)) {
    const card = libraryCards(db.saved).find((c) => encodeURIComponent(c.key) === key);
    if (card) {
      openCard(card, view, false);
      return;
    }
    gotoPage('maniobras', false);
    return;
  }
  gotoPage(section, false);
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
  if (page === 'regata') {
    raceView.pause();
    modal(
      'Cómo regatear',
      '<div class="dialog-body"><p>Busca posición durante el minuto de presalida. Cruza entre los extremos de la línea hacia el norte después de la señal. Si cruzas antes de la señal, vuelve al lado de presalida y cruza de nuevo entre los extremos después de la señal.</p><p>Deja las boyas por babor en este orden: barlovento, sotavento y barlovento. Acaba la segunda popa cruzando la línea hacia el sur. La carta indica la distancia y la demora al siguiente objetivo.</p><p>En Gobierno, pulsa un rumbo o una de las cuatro maniobras canónicas. El relleno de su botón indica el avance de las órdenes. Al completarlas queda marcado el rumbo de salida. También puedes gobernar con las flechas o introducir un rumbo. Ajusta las velas mientras navegas y usa el selector de ritmo para acelerar el reloj. Al llegar verás tus parciales y la referencia de polar bajo el mismo viento.</p></div>',
      '<button class="btn" data-do="shortcuts">Atajos de trimado</button><button class="btn dark" data-do="close">Entendido</button>',
    );
    return;
  }
  modal(
    'Cómo entrenar',
    '<div class="dialog-body"><p><strong>1. Prepara el ejercicio.</strong> Abre una tarjeta de Maniobras y ajusta las velas y la tripulación con el viento común de programación.</p><p><strong>2. Programa la tripulación.</strong> Pulsa una tarea para editarla. Arrástrala horizontalmente para cambiar su retraso. Las tareas enlazadas se desplazan con ella.</p><p><strong>3. Observa y compara.</strong> Usa Espacio para reproducir o pausar. Arrastra el barco para orbitar y usa la rueda para acercarte. En Análisis puedes superponer dos intentos de la misma tarjeta con el mismo viento.</p><p><strong>Uso sin conexión.</strong> ' +
      (portable
        ? 'Guarda la copia portátil en tu equipo y ábrela con el mismo navegador para retomar tus ejercicios.'
        : 'Abre la aplicación una vez hasta que aparezca «Disponible sin conexión». Puedes instalar Borda desde el menú de Chrome o Edge.') +
      '</p><p>Velocidad de referencia según el certificado ORC One Design 2022. Forma de las velas, flujo y evolución de las maniobras son aproximaciones dinámicas.</p><p><a href="https://data.orc.org/public/od/2022/j80.od.html?nav=1" target="_blank" rel="noreferrer">Polar ORC del J/80</a> · <a href="https://www.northsails.com/en-es/blogs/north-sails-blog/j80-tuning-guide" target="_blank" rel="noreferrer">Guía de North Sails</a></p></div>',
    (installEvent ? '<button class="btn" data-do="install">Instalar Borda</button>' : '') +
      '<button class="btn dark" data-do="close">Entendido</button>',
  );
}

const actions = {
  shortcuts: () => {
    if (page === 'regata') raceView.pause();
    modal(
      'Atajos de trimado',
      shortcutTable(),
      '<button class="btn dark" data-do="close">Entendido</button>',
    );
  },
  play: togglePlay,
  rewind: () => {
    playing = false;
    playButtons();
    seek(0);
  },
  help,
  close: () => dialog.close(),
  newTask: () => openEditor(),
  flow: () => {
    flow = !flow;
    currentPanel();
    dirty = true;
    persist();
  },
  rig: () => rigModal(config),
  rigPreset: () => {
    const f = $('rig-form');
    for (const [k, v] of Object.entries(referenceRig(config.wind.speed))) f.elements[k].value = v;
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
    const { wind, trim, rig, crew } = canonicalExercise(config.kind);
    Object.assign(config, { wind, trim, rig, crew });
    edit();
    notify('Velas, aparejo y tripulación restablecidos.');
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
    if (saveId) {
      const name = config.name;
      config = canonicalExercise(config.kind);
      config.name = name;
      edit();
    } else rebuild(true);
    gotoPage('simulador');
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
  if (d.card) {
    const key = d.key || b.closest('[data-library-key]')?.dataset.libraryKey;
    const card = libraryCards(db.saved).find((c) => c.key === key);
    if (!card) return;
    if (dialog.open) dialog.close();
    if (d.card === 'solution') showReference(card.config, simulate(card.config), false, card);
    else if (d.card === 'copy') {
      const entry = newPersonalManeuver(card.config, db.saved);
      db.saved.unshift(entry);
      persist();
      renderLibrary(db.saved);
      const copy = document.querySelector('[data-library-key="mis:' + entry.id + '"]');
      copy.querySelector('[data-card="simulador"]').focus({ preventScroll: true });
      copy.scrollIntoView({ block: 'nearest' });
      notify('Creada «' + entry.config.name + '».');
    } else openCard(card, d.card);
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
    crewModal(config.crew[Number(d.crew)], Number(d.crew));
    return;
  }
  if (d.jump != null) {
    gotoPage('simulador');
    seek(d.jump);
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
    if (saveId === activeSave) {
      saveId = null;
      config = makeExercise(config.kind);
      rebuild();
    }
    persist();
    dialog.close();
    gotoPage('maniobras');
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
  if (formId === 'rig-form')
    config.rig = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Number(v)]));
  else if (formId === 'crew-form')
    config.crew[Number(data.index)] = {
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
  edit();
  if (run.errors.length) notify('Revisa los conflictos indicados sobre la línea de tiempo.');
});
document.addEventListener('input', (e) => {
  const el = e.target;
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
  if (el.dataset.scope) {
    config[el.dataset.scope][el.dataset.key] = Number(el.value);
    edit();
  } else if (el.id === 'sail-group') {
    sail = el.value;
    currentPanel();
  } else if (el.id === 'rate') rate = Number(el.value);
  else if (el.id === 'reference') {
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
  if (
    dialog.open ||
    e.defaultPrevented ||
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    e.isComposing ||
    e.target.closest(
      'textarea,select,[contenteditable="true"],input:not([type="range"]):not([type="checkbox"])',
    )
  )
    return;
  if (['regata', 'simulador'].includes(page)) {
    const command = trimShortcut(e);
    if (command) {
      e.preventDefault();
      const { key, delta } = command;
      if (page === 'regata') raceView.trim(key, delta);
      else {
        const target = config.trim;
        target[key] = bound(target[key] + delta, 0, 100);
        edit();
        notify(controls[key][0] + ' · ' + target[key] + ' %');
      }
      return;
    }
  }
  if (page === 'regata') {
    if (e.key.startsWith('Arrow') && e.target.matches('input')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      raceView.steer(e.key === 'ArrowLeft' ? -5 : 5);
    } else if (e.code === 'Space' && !e.repeat && !e.target.closest('button,input,a')) {
      e.preventDefault();
      raceView.play();
    }
    return;
  }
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
window.addEventListener('hashchange', followRoute);
window.addEventListener('resize', () => {
  dirty = true;
  if (page === 'regata') raceView.resize();
  if (page === 'analisis') drawReview(run, refRun, t);
});
window.addEventListener('pagehide', () => {
  if (page === 'regata') raceView.pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && page === 'regata') raceView.pause();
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
if (db.draft?.dirty) {
  const legacy = newPersonalManeuver(config, db.saved);
  db.saved.unshift(legacy);
  saveId = legacy.id;
  config = legacy.config;
  persist();
  refreshHead();
}
followRoute();
let previous = performance.now(),
  lastDraw = 0;
function tick(now) {
  const delta = Math.min((now - previous) / 1000, 0.25);
  previous = now;
  if (page === 'regata' && !document.hidden) raceView.tick(delta, now);
  if (playing) {
    t = Math.min(clipDuration(), t + delta * rate);
    if (t >= clipDuration()) {
      playing = false;
      playButtons();
      record(true);
    }
    refreshReadouts();
    dirty = true;
  }
  if (dirty && !document.hidden && page === 'simulador' && viewer && now - lastDraw >= 28) {
    lastDraw = now;
    const state = atTime(run, t);
    dirty = viewer.draw(state, t, flow, run.reference);
    if (split && refViewer && refRun) {
      refViewer.matchCamera(viewer);
      refViewer.draw(atTime(refRun, t), t, flow, refRun.reference);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
