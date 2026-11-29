import { compass, trimForCourse } from './course.js';

export const crewRoles = ['Patrón', 'Mayor', 'Trimmer', 'Piano', 'Proa'];
export const crewColors = ['#3674a7', '#a6712f', '#388379', '#8766a4', '#a45a56'];
export const controls = {
  main: ['Escota de mayor', 280],
  traveler: ['Carro de mayor', 110],
  vang: ['Contra', 80],
  outhaul: ['Pajarín', 32],
  cunningham: ['Cunningham', 22],
  mainHalyard: ['Driza de mayor', 40],
  backstay: ['Backstay', 70],
  jib: ['Escota de foque', 270],
  jibCar: ['Carro del foque', 72],
  jibHalyard: ['Tensión de driza de foque', 32],
  jibHoist: ['Despliegue del foque', 100],
  spi: ['Escota de spi', 450],
  tack: ['Cabo de amura', 170],
  hoist: ['Driza de spi', 950],
  sprit: ['Botalón', 185],
};
export const sailGroups = {
  Mayor: ['main', 'traveler', 'vang', 'outhaul', 'cunningham', 'mainHalyard', 'backstay'],
  Foque: ['jib', 'jibCar', 'jibHalyard', 'jibHoist'],
  Spi: ['spi', 'tack', 'hoist', 'sprit'],
};
export const exercises = {
  tack: {
    name: 'Virada por avante',
    category: 'Ceñida',
    sails: 'Mayor y foque',
    twa: 46,
    duration: 40,
    goal: 'Recuperar el 95 % de la velocidad de entrada tras cambiar de amura.',
    briefing:
      'El patrón inicia el giro. Mayor abre la escota y trimmer libera el foque. Piano caza en la nueva banda después de la suelta. Los cambios de peso se escalonan para que cada tripulante termine su trabajo antes de cruzar.',
  },
  gybe: {
    name: 'Trasluchada con spi',
    category: 'Portantes',
    sails: 'Mayor y spi',
    twa: 143,
    duration: 42,
    goal: 'Cambiar de amura y volver a llenar el spi al salir de la trasluchada.',
    briefing:
      'Al arribar, mayor centra la vela y trimmer larga la escota del spi. Piano recoge la nueva escota. Una vez cargada, trimmer vuelve a largar hasta ver el primer pliegue del grátil.',
  },
  hoist: {
    name: 'Izada en barlovento',
    category: 'Paso de boya',
    sails: 'Mayor, foque y spi',
    twa: 47,
    duration: 46,
    goal: 'Rodear la boya, completar la izada y mantener el spi portando.',
    briefing:
      'La arribada da la señal para sacar el botalón y abrir la mayor. Piano espera a que el botalón esté fuera para izar. Al terminar la izada, trimmer carga la escota y proa enrolla el foque.',
  },
  drop: {
    name: 'Arriada en sotavento',
    category: 'Paso de boya',
    sails: 'Mayor, foque y spi',
    twa: 139,
    duration: 48,
    goal: 'Recoger el spi y salir de la boya con el foque portando en ceñida.',
    briefing:
      'Trimmer despliega el foque antes del giro. Piano descarga el spi y proa lo arría. Con la vela abajo, piano recoge el botalón mientras mayor y trimmer preparan la salida en ceñida.',
  },
};
export const defaultWind = { speed: 12, dir: 325, gust: 0, shift: 0, at: 12, length: 8, shear: 2, veer: 4 };
const pointsOfSail = [
  [45, 'Ceñida'],
  [65, 'Descuartelar'],
  [90, 'Través'],
  [120, 'Largo'],
  [150, 'Aleta'],
];
const courses = [
  ...['estribor', 'babor'].flatMap((side, i) =>
    pointsOfSail.map(([angle, name]) => [i ? -angle : angle, name + ' · ' + side]),
  ),
  [180, 'Popa'],
  [0, 'Proa al viento'],
];
for (const [twa, name] of courses) {
  exercises['rumbo-' + twa] = {
    name,
    twa,
    course: true,
    category: 'Rumbo de partida',
    duration: 30,
    sails: Math.abs(twa) >= 110 ? 'Mayor y spi' : 'Mayor y foque',
    goal: 'Partir a ' + Math.abs(twa) + '° del viento real.',
    briefing:
      'Rumbo de partida con el trimado y la distribución de pesos de referencia. Puedes añadir una secuencia de órdenes en una copia.',
  };
}
export function canonicalCourse(windDir, twa) {
  const { wind, rig, trim, crew } = makeExercise('tack');
  wind.dir = windDir;
  trimForCourse(trim, crew, twa);
  return { heading: compass(windDir - twa), wind, rig, trim, crew };
}
// North Sails J/80 tuning matrix. Readings are on the Loos Model B scale.
export function referenceRig(wind) {
  const band = wind <= 5 ? 0 : wind <= 10 ? 1 : wind <= 15 ? 2 : wind <= 20 ? 3 : 4;
  return {
    upper: [27, 28, 30, 32, 34][band],
    lower: [0, 5, 15, 22, 26][band],
    intermediate: [5, 12, 15, 22, 24][band],
    prebend: 92,
  };
}
export const sideNames = ['Babor', 'Crujía', 'Estribor'];

export function makeExercise(kind = 'tack') {
  const down = kind === 'gybe' || kind === 'drop';
  const trim = {
    main: down ? 38 : 88,
    traveler: 55,
    vang: 44,
    outhaul: 60,
    cunningham: 33,
    mainHalyard: 58,
    backstay: 43,
    jib: down ? 28 : 87,
    jibCar: 49,
    jibHalyard: 63,
    jibHoist: down ? 0 : 100,
    spi: 53,
    tack: 78,
    hoist: down ? 100 : 0,
    sprit: down ? 100 : 0,
  };
  const tasks = [];
  function add(id, crew, key, label, value, duration, after = '', edge = 'start', offset = 0, mode = 'mark') {
    tasks.push({ id, crew, key, label, value, duration, after, edge, offset, mode });
  }
  if (kind === 'tack') {
    add('turn', 0, 'helm', 'Orzar y virar', 92, 7, '', 'start', 4);
    add('ease', 1, 'main', 'Abrir mayor', -18, 2, 'turn', 'start', 0, 'amount');
    add('release', 2, 'jib', 'Largar foque', 22, 2, 'turn', 'start', 1.5);
    add('cross', 4, 'move', 'Cambiar de banda', -90, 3, 'turn', 'start', 2.4);
    add('trim', 3, 'jib', 'Cazar foque', 87, 3, 'release', 'end', 1.1);
    add('main', 1, 'main', 'Ajustar mayor', 88, 2, 'turn', 'end', 0.4);
    add('cross2', 2, 'move', 'Pasar a babor', -85, 2.8, 'release', 'end', 0);
    add('cross3', 3, 'move', 'Pasar a babor', -72, 2.5, 'trim', 'end', 0.2);
    add('cross1', 1, 'move', 'Pasar a babor', -84, 2.7, 'main', 'end', 0);
    add('cross0', 0, 'move', 'Equilibrar peso', -52, 2.4, 'turn', 'end', 0);
  } else if (kind === 'gybe') {
    add('turn', 0, 'helm', 'Arribar y trasluchar', -74, 8, '', 'start', 4);
    add('center', 1, 'main', 'Centrar mayor', 88, 3, 'turn');
    add('ease', 2, 'spi', 'Largar escota', 12, 3, 'turn', 'start', 1);
    add('cross', 4, 'move', 'Cambiar de banda', -88, 3, 'turn', 'start', 3);
    add('trim', 3, 'spi', 'Recoger nueva escota', 68, 3.5, 'ease', 'end', 1);
    add('set', 1, 'main', 'Abrir mayor', 38, 3, 'center', 'end', 1.8);
    add('read', 2, 'spi', 'Leer el grátil', -1, 5, 'trim', 'end', 0.3, 'signal');
    add('cross0', 0, 'move', 'Equilibrar peso', -65, 2, 'turn', 'end', 0);
  } else if (kind === 'hoist') {
    add('turn', 0, 'helm', 'Arribar en la boya', -92, 7, '', 'start', 6);
    add('pole', 4, 'sprit', 'Sacar botalón', 100, 2, 'turn', 'start', 0);
    add('fly', 3, 'hoist', 'Izar spi', 100, 4, 'pole', 'end', 0.1);
    add('ease', 1, 'main', 'Abrir mayor', 38, 4, 'turn', 'start', 0.6);
    add('catch', 2, 'spi', 'Cargar escota', 57, 3, 'fly', 'end', 0.1);
    add('roll', 4, 'jibHoist', 'Enrollar foque', 0, 3, 'fly', 'end', 0);
    add('weight', 0, 'move', 'Centrar peso', 20, 2, 'turn', 'end', 0);
  } else if (kind === 'drop') {
    add('jib', 2, 'jibHoist', 'Desplegar foque', 100, 3, '', 'start', 1);
    add('turn', 0, 'helm', 'Orzar en la boya', 92, 8, 'jib', 'end', 2);
    add('ease', 3, 'spi', 'Descargar spi', 10, 2, 'jib', 'end', 0);
    add('lower', 4, 'hoist', 'Arriar spi', 0, 4, 'ease', 'end', 0);
    add('pole', 3, 'sprit', 'Recoger botalón', 0, 2, 'lower', 'end', 0.1);
    add('trim', 2, 'jib', 'Ajustar foque', 87, 3, 'turn', 'start', 4);
    add('main', 1, 'main', 'Cazar mayor', 88, 4, 'turn', 'start', 2);
    add('weight', 4, 'move', 'Subir a la banda', 90, 2.4, 'lower', 'end', 0.3);
  }
  const config = {
    version: 1,
    kind,
    name: exercises[kind].name,
    wind: { ...defaultWind },
    rig: referenceRig(defaultWind.speed),
    trim,
    crew: [48, 85, 78, 70, 88].map((pos, i) => ({
      role: crewRoles[i],
      pos: down ? pos * 0.42 : pos,
      mass: [76, 72, 68, 65, 66][i],
    })),
    tasks,
  };
  if (exercises[kind].course) trimForCourse(trim, config.crew, exercises[kind].twa);
  return config;
}

export function describeAction(task) {
  if (task.key === 'helm') return (task.value >= 0 ? 'Estribor ' : 'Babor ') + Math.abs(task.value) + '°';
  if (task.key === 'move') return task.value < -5 ? 'Babor' : task.value > 5 ? 'Estribor' : 'Crujía';
  if (task.mode === 'amount') return (task.value >= 0 ? 'Cazar ' : 'Largar ') + Math.abs(task.value) + ' cm';
  if (task.mode === 'signal')
    return task.key === 'spi' ? 'Inicio de pliegue del grátil' : 'Catavientos alineados';
  return 'Marca ' + task.value + ' %';
}
