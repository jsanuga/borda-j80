import { $, esc, modal, num, stamp } from './interface.js';
import { createViewer } from './scene.js';
import { controls, exercises, sailGroups } from './scenarios.js';
import { overrideRaceControl, startRaceManeuver } from './race-maneuver.js';
import { compass } from './course.js';
import { bound, signed, STEP, RAD } from './simulation.js';
import { createRace, advanceRace, raceWeather, nextMark, splitNames, GUN, MILE, RACE_MARKS } from './race.js';
import { idealRace, referenceBoat } from './race-reference.js';
import { drawRaceMap } from './race-map.js';
import { trimKeys } from './shortcuts.js';

const storage = 'borda-race-v2';
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const clock = (seconds) => stamp(seconds).split(',')[0];
const distanceText = (metres) => (metres < 250 ? Math.round(metres) + ' m' : num(metres / MILE, 2) + ' M');
const directions = ['Órbita libre', 'Desde popa', 'Cenital', 'Desde proa'];
const reference = { kind: 'regata', marks: RACE_MARKS };
const stages = [
  'Línea de salida',
  'Vuelta 1 · Barlovento',
  'Vuelta 1 · Sotavento',
  'Vuelta 2 · Barlovento',
  'Vuelta 2 · Llegada',
  'Regata terminada',
];

export function createRaceView(getCards) {
  let race = createRace(newSeed());
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    if (
      saved?.boat?.state?.aero &&
      saved.boat.applied?.trim &&
      Array.isArray(saved.track) &&
      Array.isArray(saved.splits) &&
      saved.splits.length <= 5 &&
      Number.isInteger(saved.seed)
    )
      race = saved;
  } catch {}
  let weather = raceWeather(race.seed),
    running = false,
    active = false,
    remainder = 0;
  let viewer,
    cameraIndex = 0,
    dirty = true,
    lastDraw = 0,
    lastSave = 0;
  const state = () => race.boat.state;
  const settings = () => race.boat.applied;
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify(race));
    } catch {
      $('race-feedback').textContent = 'El navegador no ha podido guardar esta regata.';
    }
  }
  function pause() {
    running = false;
    updatePlay();
    if (active) save();
  }
  function updatePlay() {
    const finished = race.splits.length === 5;
    for (const control of $('regata').querySelectorAll(
      '#race-heading,#race-maneuver,[data-race="port"],[data-race="starboard"],[data-race="tack"],[data-race="endManeuver"],[data-rcontrol]',
    )) {
      control.disabled = finished;
    }
    $('race-play').disabled = finished;
    $('race-play').textContent = finished
      ? 'En meta'
      : running
        ? 'Pausar'
        : state().t
          ? 'Continuar'
          : 'Iniciar presalida';
  }
  function play() {
    if (race.splits.length === 5 || $('dialog').open) return;
    if (running) pause();
    else {
      running = true;
      updatePlay();
    }
  }
  function heading(value) {
    if (race.splits.length === 5) return;
    race.program = null;
    settings().heading = compass(Math.round(value));
    $('race-heading').value = settings().heading;
    programStatus();
    save();
  }
  function maneuverOptions() {
    const input = $('race-maneuver');
    input.replaceChildren(new Option('Seleccionar maniobra…', ''));
    const cards = getCards();
    const sections = [
      ['Mis maniobras', cards.filter((card) => card.id)],
      ['Maniobras de partida', cards.filter((card) => !card.id && !exercises[card.config.kind].course)],
      ['Rumbos de partida', cards.filter((card) => !card.id && exercises[card.config.kind].course)],
    ];
    for (const [title, entries] of sections) {
      if (!entries.length) continue;
      const group = document.createElement('optgroup');
      group.label = title;
      for (const card of entries) group.append(new Option(card.config.name, card.key));
      input.append(group);
    }
  }
  function programStatus() {
    const p = race.program;
    let label = 'Gobierno manual';
    if (p) {
      let phase = p.tasks.length ? 'Completada · manteniendo el rumbo de salida' : 'Manteniendo el rumbo';
      if (p.phase === 'approach') phase = 'Buscando el rumbo de entrada';
      if (p.phase === 'sequence') phase = 'Ejecutando la secuencia';
      label = p.name + ' · ' + phase;
    }
    if ($('race-program-state').textContent !== label) $('race-program-state').textContent = label;
    document.querySelector('[data-race="endManeuver"]').hidden = !p;
  }
  function adjustments() {
    const group = $('race-group').value,
      crew = group === 'Tripulación';
    const entries = crew
      ? settings().crew.map((c, i) => [i, c.role, c.pos])
      : sailGroups[group].map((key) => [key, controls[key][0], settings().trim[key]]);
    $('race-adjustments').innerHTML =
      entries
        .map(([key, label, value]) => {
          const letter = crew ? '' : trimKeys.find((t) => t[1] === key)[0];
          return (
            '<label><span>' +
            esc(label) +
            (letter ? ' <kbd>' + letter + '</kbd>' : '') +
            '</span><input type="range" data-rcontrol="' +
            key +
            '" min="' +
            (crew ? -100 : 0) +
            '" max="100" value="' +
            Math.round(value) +
            '"' +
            (race.splits.length === 5 ? ' disabled' : '') +
            '><output>' +
            Math.round(value) +
            ' %</output></label>'
          );
        })
        .join('') + (crew ? '<small>−100 % a babor · 0 % en crujía · +100 % a estribor</small>' : '');
  }
  function trim(key, delta) {
    if (race.splits.length === 5) return;
    overrideRaceControl(race, key);
    const target = settings().trim,
      value = bound(Math.round(target[key]) + delta, 0, 100);
    target[key] = value;
    const slider = $('race-adjustments').querySelector('[data-rcontrol="' + key + '"]');
    if (slider) {
      slider.value = value;
      slider.nextElementSibling.textContent = value + ' %';
    }
    $('race-feedback').textContent = controls[key][0] + ' · ' + value + ' %';
    if (!running) save();
  }
  function results() {
    const box = $('race-results');
    box.hidden = race.splits.length !== 5;
    if (box.hidden) return;
    race.ideal ??= idealRace(race.seed);
    if (race.reference === undefined) race.reference = referenceBoat(race.seed);
    const ref = race.reference?.splits;
    const diff = (v) => (v < 0 ? '−' : '+') + stamp(Math.abs(v));
    box.innerHTML =
      '<h2>Resultado de la regata</h2><p>Tu tiempo <strong>' +
      stamp(race.splits[4]) +
      '</strong>' +
      (ref
        ? ' · Diferencia con el J/80 de referencia <strong>' + diff(race.splits[4] - ref[4]) + '</strong>'
        : '') +
      '</p>' +
      '<div class="race-table-scroll"><table class="data-table"><thead><tr><th>Paso</th><th>Tu barco</th><th>J/80 de referencia</th><th>Diferencia</th><th>Ideal de polar</th></tr></thead><tbody>' +
      splitNames
        .map(
          (name, i) =>
            '<tr><th>' +
            name +
            '</th><td>' +
            stamp(race.splits[i]) +
            '</td><td>' +
            (ref ? stamp(ref[i]) : '—') +
            '</td><td>' +
            (ref ? diff(race.splits[i] - ref[i]) : '—') +
            '</td><td>' +
            clock(race.ideal[i]) +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table></div><p>Tiempos desde la señal. El J/80 de referencia parte de tu posición, gobierna y trima con tu misma física y el mismo viento. La carta muestra su recorrido en línea discontinua.</p><p>El ideal de polar estima el mejor tiempo con cambios de amura instantáneos y pasos de boya sin pérdida.</p>';
  }
  function instruments() {
    const s = state(),
      leg = race.splits.length,
      pre = s.t < GUN,
      mark = nextMark(race);
    programStatus();
    if (race.program) {
      if (document.activeElement !== $('race-heading'))
        $('race-heading').value = compass(Math.round(settings().heading));
      for (const slider of $('race-adjustments').querySelectorAll('input')) {
        const key = slider.dataset.rcontrol;
        const value = Math.round(
          $('race-group').value === 'Tripulación' ? settings().crew[+key].pos : settings().trim[key],
        );
        slider.value = value;
        slider.nextElementSibling.textContent = value + ' %';
      }
    }
    $('race-clock-label').textContent = pre ? 'Cuenta atrás' : 'Tiempo de regata';
    $('race-clock').textContent = clock(pre ? Math.ceil(GUN - s.t) : leg === 5 ? race.splits[4] : s.t - GUN);
    $('race-stage').textContent = stages[leg];
    $('race-wind').textContent = num(s.tws) + ' kn · ' + (Math.round(s.windDir) % 360) + '°';
    $('race-twa').textContent = Math.round(Math.abs(s.twa)) + '° ' + (s.twa < 0 ? 'Bab.' : 'Er.');
    $('race-speed').textContent = num(s.speed);
    $('race-aws').textContent = num(s.aws);
    $('race-heel').textContent = num(Math.abs(s.heel)) + '° ' + (s.heel >= 0 ? 'Er.' : 'Bab.');
    $('race-bearing').textContent = (Math.round(s.heading) % 360) + '°';
    const x = leg === 0 || leg === 4 ? bound(s.x, -RACE_MARKS[1].x, RACE_MARKS[1].x) : mark.x;
    const dx = x - s.x,
      dz = mark.z - s.z;
    $('race-distance').textContent =
      leg === 5
        ? 'Línea de llegada cruzada'
        : distanceText(Math.hypot(dx, dz)) +
          ' · Demora ' +
          (Math.round(compass(Math.atan2(dx, dz) / RAD)) % 360) +
          '°';
    const instructions = [
      pre
        ? race.early
          ? 'Demasiado pronto. Has perdido arrancada en la línea.'
          : 'Maniobra al sur de la línea hasta la señal.'
        : s.z >= 0
          ? 'Vuelve al sur y cruza entre los dos extremos.'
          : 'Cruza la línea hacia el norte entre los dos extremos.',
      race.entered
        ? 'Pasa al oeste por el norte de la boya.'
        : 'Pasa al este de barlovento y déjala por babor.',
      race.entered ? 'Pasa al este por el sur de la boya.' : 'Pasa al oeste de sotavento y déjala por babor.',
      race.entered
        ? 'Pasa al oeste por el norte de la boya.'
        : 'Pasa al este de barlovento y déjala por babor.',
      'Cruza la línea hacia el sur entre los dos extremos.',
      'Consulta tus parciales frente a la referencia ideal.',
    ];
    $('race-instruction').textContent = instructions[leg];
    drawRaceMap($('race-map'), race, $('race-scale').value === 'local');
  }
  function reset(same) {
    race = createRace(same ? race.seed : newSeed());
    weather = raceWeather(race.seed);
    remainder = 0;
    running = false;
    dirty = true;
    lastSave = 0;
    $('race-heading').value = settings().heading;
    $('race-feedback').textContent = '';
    adjustments();
    instruments();
    results();
    updatePlay();
    save();
  }
  function open() {
    active = true;
    dirty = true;
    maneuverOptions();
    if (viewer === undefined) {
      try {
        viewer = createViewer($('race-sea'), () => {
          dirty = true;
        });
        viewer.setView(directions[0]);
      } catch {
        viewer = null;
        $('race-sea').insertAdjacentHTML(
          'afterend',
          '<p class="no-webgl">Activa WebGL 2 para ver el J/80. La carta permite seguir navegando.</p>',
        );
      }
    }
    $('race-heading').value = settings().heading;
    adjustments();
    results();
    updatePlay();
    instruments();
  }
  function tick(delta, now) {
    if (running) {
      remainder += delta * Number($('race-rate').value);
      while (remainder + 1e-9 >= STEP) {
        remainder -= STEP;
        advanceRace(race, weather);
        dirty = true;
        if (race.splits.length === 5) {
          $('race-scale').value = 'course';
          results();
          pause();
          $('race-results').scrollIntoView({ block: 'center' });
          break;
        }
      }
      if (now - lastSave > 5000) {
        lastSave = now;
        save();
      }
    }
    if (dirty && now - lastDraw > 40) {
      lastDraw = now;
      instruments();
      dirty = viewer?.draw(state(), state().t, $('race-flow').checked, reference) || false;
    }
  }
  document.addEventListener('click', (e) => {
    const action = e.target.closest('[data-race]')?.dataset.race;
    if (!active || !action) return;
    if (action === 'play') play();
    else if (action === 'restart') {
      pause();
      modal(
        'Nueva regata',
        '<div class="dialog-body"><p>Vuelve a la presalida. Puedes repetir el mismo viento o sortear otras condiciones.</p></div>',
        '<button class="btn" data-do="close">Cancelar</button><button class="btn" data-race="repeat">Mismo viento</button><button class="btn dark" data-race="fresh">Otro viento</button>',
      );
    } else if (action === 'repeat' || action === 'fresh') {
      $('dialog').close();
      reset(action === 'repeat');
    } else if (action === 'endManeuver') heading(state().heading);
    else if (action === 'port' || action === 'starboard')
      heading(settings().heading + (action === 'port' ? -5 : 5));
    else if (action === 'tack') heading(state().windDir + signed(state().windDir - settings().heading));
    else if (action === 'camera') {
      cameraIndex = (cameraIndex + 1) % directions.length;
      viewer?.setView(directions[cameraIndex]);
      $('race-camera').textContent = directions[cameraIndex];
      dirty = true;
    } else if (action === 'zoomIn' || action === 'zoomOut') {
      viewer?.zoom(action === 'zoomIn' ? 0.82 : 1.22);
      dirty = true;
    }
  });
  $('race-heading').addEventListener('change', (e) => {
    if (e.target.reportValidity() && e.target.value !== '') heading(+e.target.value);
  });
  $('race-maneuver').addEventListener('change', (event) => {
    const card = getCards().find((entry) => entry.key === event.target.value);
    event.target.value = '';
    if (!card) return;
    const error = startRaceManeuver(race, card);
    $('race-feedback').textContent = error;
    if (error) {
      pause();
      modal(
        'Revisa la maniobra',
        '<div class="dialog-body"><p>' + esc(error) + '</p></div>',
        '<button class="btn dark" data-do="close">Cerrar</button>',
      );
      return;
    }
    adjustments();
    instruments();
    $('race-program-state').focus({ preventScroll: true });
    dirty = true;
    save();
  });
  $('race-group').addEventListener('change', adjustments);
  $('race-scale').addEventListener('change', instruments);
  $('race-flow').addEventListener('change', () => {
    dirty = true;
  });
  $('race-adjustments').addEventListener('input', (e) => {
    const key = e.target.dataset.rcontrol;
    if (key == null || race.splits.length === 5) return;
    const value = Number(e.target.value);
    const crew = $('race-group').value === 'Tripulación';
    overrideRaceControl(race, crew ? 'crew:' + key : key);
    if (crew) settings().crew[+key].pos = value;
    else settings().trim[key] = value;
    e.target.nextElementSibling.textContent = value + ' %';
  });
  $('race-adjustments').addEventListener('change', save);
  return {
    open,
    tick,
    trim,
    play,
    pause,
    steer: (delta) => heading(settings().heading + delta),
    leave() {
      pause();
      active = false;
    },
    resize() {
      dirty = true;
    },
  };
}
