// Objetivos de velocidad del J/80 en agua plana con el juego de velas apropiado.
// Datos numéricos del certificado de referencia J-80 One Design, ORC VPP 2022.
// https://data.orc.org/public/od/2022/j80.od.html?nav=1
// La tabla da ángulos de viento REAL y velocidades del barco en nudos.
// Los valores de VMG se convierten a velocidad dividiendo por |cos(TWA)|.
const trueWindSpeeds = [6, 8, 10, 12, 14, 16, 20];
const beatAngles = [43.0, 41.8, 39.4, 38.4, 38.2, 38.1, 38.5];
const beatVMG = [3.2, 3.9, 4.39, 4.56, 4.61, 4.65, 4.68];
const runAngles = [145.1, 147.8, 150.3, 149.6, 146.6, 144.4, 141.9];
const runVMG = [3.7, 4.65, 5.35, 5.8, 6.24, 6.81, 8.94];
const reachingSpeeds = [
  [52, [4.9, 5.83, 6.25, 6.4, 6.47, 6.49, 6.61]],
  [60, [5.2, 6.03, 6.4, 6.6, 6.71, 6.76, 6.93]],
  [75, [5.42, 6.18, 6.54, 6.88, 7.13, 7.27, 7.39]],
  [90, [5.57, 6.33, 6.59, 6.96, 7.38, 7.73, 8.13]],
  [110, [5.69, 6.5, 7.04, 7.41, 7.75, 8.07, 8.69]],
  [120, [5.56, 6.45, 7.06, 7.68, 8.16, 8.6, 9.49]],
  [135, [5.01, 6.12, 6.74, 7.4, 8.16, 9.1, 11.13]],
  [150, [4.27, 5.37, 6.18, 6.7, 7.2, 7.86, 10.33]],
];

const radians = Math.PI / 180;
const noGoAngle = 25;
const curves = trueWindSpeeds.map((_, index) => {
  const beat = beatAngles[index];
  const run = runAngles[index];
  const points = [
    [beat, beatVMG[index] / Math.cos(beat * radians)],
    ...reachingSpeeds.map(([angle, speeds]) => [angle, speeds[index]]),
    [run, runVMG[index] / Math.abs(Math.cos(run * radians))],
    // Hipótesis para la popa cerrada, fuera del último ángulo publicado.
    [180, 0.85 * runVMG[index]],
  ];
  return points.sort((a, b) => a[0] - b[0]);
});

function angularSpeed(points, angle) {
  const [beatAngle, beatSpeed] = points[0];
  if (angle <= noGoAngle) return 0;
  if (angle < beatAngle) {
    // Curva de Hermite estimada al pinchar: pendiente nula en la zona muerta
    // y pendiente correspondiente al máximo VMG en el punto de ceñida ORC.
    const span = beatAngle - noGoAngle;
    const t = (angle - noGoAngle) / span;
    const endSlope = beatSpeed * Math.tan(beatAngle * radians) * radians;
    return t * t * ((3 - 2 * t) * beatSpeed + (t - 1) * span * endSlope);
  }
  for (let i = 1; i < points.length; i++) {
    const [upperAngle, upperSpeed] = points[i];
    if (angle <= upperAngle) {
      const [lowerAngle, lowerSpeed] = points[i - 1];
      const fraction = (angle - lowerAngle) / (upperAngle - lowerAngle);
      return lowerSpeed + fraction * (upperSpeed - lowerSpeed);
    }
  }
  return points.at(-1)[1];
}

/**
 * Velocidad objetivo estabilizada con trimado de referencia, en nudos.
 * Interpola primero en ángulo y luego en intensidad. Por debajo de 6 kn
 * enlaza linealmente con la calma. Por encima de 20 kn conserva la última
 * polar disponible. Ambos extremos son aproximaciones para entrenamiento.
 */
export function polarSpeed(tws, absTwa) {
  if (!Number.isFinite(tws) || !Number.isFinite(absTwa) || tws <= 0) return 0;
  const wrappedAngle = Math.abs(absTwa % 360);
  const angle = wrappedAngle > 180 ? 360 - wrappedAngle : wrappedAngle;
  if (tws < trueWindSpeeds[0]) return (angularSpeed(curves[0], angle) * tws) / trueWindSpeeds[0];

  for (let i = 1; i < trueWindSpeeds.length; i++) {
    if (tws <= trueWindSpeeds[i]) {
      const fraction = (tws - trueWindSpeeds[i - 1]) / (trueWindSpeeds[i] - trueWindSpeeds[i - 1]);
      const lower = angularSpeed(curves[i - 1], angle);
      return lower + fraction * (angularSpeed(curves[i], angle) - lower);
    }
  }
  return angularSpeed(curves.at(-1), angle);
}
