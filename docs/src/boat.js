import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crewColors, crewRoles } from './scenarios.js';

// Hull, spars and sails in metres. Local bow is +Z, port is +X.
// Principal dimensions and sail plan: J/Boats J/80 Technical Specifications.
const rad = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const up = vector(0, 1, 0);
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const paint = (color, options = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.68,
    side: THREE.DoubleSide,
    ...options,
  });

function addMesh(parent, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

function rod(parent, from, to, radius, material, endRadius = radius, segments = 8) {
  const start = vector(...from);
  const end = vector(...to);
  const direction = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(endRadius, radius, direction.length(), segments);
  const object = addMesh(parent, geometry, material);
  object.position.copy(start).lerp(end, 0.5);
  object.quaternion.setFromUnitVectors(up, direction.normalize());
  return object;
}

function deckBox(parent, position, size, material, rotation = 0) {
  const object = addMesh(parent, new THREE.BoxGeometry(...size), material);
  object.position.set(...position);
  object.rotation.y = rotation;
  return object;
}

function ellipsoid(parent, position, size, material) {
  const object = addMesh(parent, new THREE.SphereGeometry(1, 12, 9), material);
  object.position.set(...position);
  object.scale.set(...size);
  return object;
}

// Bake all static pieces which share a material into one draw call.
function combine(group) {
  const batches = new Map();
  for (const part of [...group.children]) {
    if (!part.isMesh) continue;
    part.updateMatrix();
    const geo = part.geometry;
    geo.applyMatrix4(part.matrix);
    if (!geo.getAttribute('uv')) {
      geo.setAttribute(
        'uv',
        new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2),
      );
    }
    if (!batches.has(part.material)) batches.set(part.material, []);
    batches.get(part.material).push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
    group.remove(part);
  }
  for (const [material, geometries] of batches) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((part) => part.dispose());
    addMesh(group, geometry, material);
  }
}

function surface(columns, rows, sample) {
  const pos = new Float32Array((columns + 1) * (rows + 1) * 3);
  const uv = new Float32Array((columns + 1) * (rows + 1) * 2);
  const indices = [];
  const point = vector(0, 0, 0);
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const index = j * (columns + 1) + i;
      const u = i / columns;
      const v = j / rows;
      sample(u, v, point);
      point.toArray(pos, index * 3);
      uv[index * 2] = u;
      uv[index * 2 + 1] = v;
      if (i < columns && j < rows) {
        const b = index + columns + 1;
        indices.push(index, index + 1, b, index + 1, b + 1, b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Longitudinal stations: z, half-breadth, sheer height, centreline underside.
const stations = [
  [-4.0, 0.82, 0.55, 0.2],
  [-3.75, 0.93, 0.56, 0.06],
  [-3.25, 1.04, 0.565, -0.1],
  [-2.5, 1.15, 0.575, -0.25],
  [-1.65, 1.23, 0.58, -0.35],
  [-0.75, 1.255, 0.59, -0.4],
  [0.1, 1.23, 0.605, -0.42],
  [0.95, 1.13, 0.64, -0.39],
  [1.7, 0.965, 0.68, -0.32],
  [2.4, 0.745, 0.72, -0.22],
  [3.1, 0.455, 0.755, -0.09],
  [3.65, 0.19, 0.79, 0.07],
  [3.98, 0.023, 0.82, 0.28],
  [4.0, 0.012, 0.82, 0.7],
];

function station(z, column) {
  let i = 0;
  while (i < stations.length - 2 && stations[i + 1][0] < z) i++;
  const a = stations[i],
    b = stations[i + 1];
  return mix(a[column], b[column], clamp((z - a[0]) / (b[0] - a[0]), 0, 1));
}

function hullAndDeck(frame, mat) {
  const hull = surface(32, 66, (u, v, point) => {
    const z = mix(-4, 4, v);
    const theta = u * Math.PI;
    const low = station(z, 3);
    const sheer = station(z, 2);
    point.set(Math.cos(theta) * station(z, 1), sheer - (sheer - low) * Math.pow(Math.sin(theta), 1.32), z);
  });
  addMesh(frame, hull, mat.hull);

  for (const side of [-1, 1]) {
    // Twin boot stripes follow each topside all the way to the stem.
    for (const [down, depth, material] of [
      [0.105, 0.066, mat.navy],
      [0.197, 0.013, mat.trim],
    ]) {
      addMesh(
        frame,
        surface(52, 1, (u, v, p) => {
          const z = mix(-3.995, 3.977, u);
          const height = station(z, 2);
          const drop = Math.min(down + v * depth, (height - station(z, 3)) * 0.85);
          const theta = Math.asin(Math.pow(drop / (height - station(z, 3)), 1 / 1.32));
          p.set(side * (Math.cos(theta) * station(z, 1) + 0.003), height - drop, z);
        }),
        material,
      );
    }
    for (let i = 0; i < stations.length - 1; i++) {
      const [z, width, y] = stations[i];
      const [z2, width2, y2] = stations[i + 1];
      rod(frame, [side * width, y, z], [side * width2, y2, z2], 0.017, mat.aluminum, 0.014);
      if (z > 0.0 && z2 < 3.99) {
        rod(
          frame,
          [side * (width - 0.05), y + 0.035, z],
          [side * (width2 - 0.05), y2 + 0.035, z2],
          0.027,
          mat.hull,
        );
      }
    }
  }
  addMesh(
    frame,
    surface(28, 64, (u, v, p) => {
      const z = mix(-4, 4, v);
      const x = (2 * u - 1) * station(z, 1);
      const cockpit =
        (1 - smooth(0.44, 0.59, Math.abs(x))) * smooth(-4, -3.8, z) * (1 - smooth(-0.9, -0.63, z));
      const crown = 0.045 * (1 - (2 * u - 1) ** 2);
      p.set(x, station(z, 2) + crown - cockpit * 0.3, z);
    }),
    mat.deck,
  );
  addMesh(
    frame,
    surface(20, 1, (u, v, p) => {
      const theta = u * Math.PI;
      p.set(0.82 * Math.cos(theta), 0.55 - 0.35 * (1 - v) * Math.pow(Math.sin(theta), 1.32), -4.002);
    }),
    mat.hull,
  );

  // Low coachroof, recessed companionway and dark side portlights.
  const cabinFront = 1.8,
    cabinBack = -0.81;
  function cabin(z) {
    const t = (z - cabinBack) / (cabinFront - cabinBack);
    return { width: 0.77 - 0.27 * t, height: (0.35 - 0.11 * t) * (1 - smooth(0.7, 1, t)) };
  }
  addMesh(
    frame,
    surface(20, 36, (u, v, p) => {
      const z = mix(cabinBack, cabinFront, v);
      const { width, height } = cabin(z);
      const a = 2 * u - 1;
      p.set(a * width, station(z, 2) + 0.035 + height * (1 - 0.95 * Math.abs(a) ** 5), z);
    }),
    mat.hull,
  );
  for (const side of [-1, 1]) {
    addMesh(
      frame,
      surface(16, 2, (u, v, p) => {
        const z = mix(-0.1, 0.84, u);
        const { width, height } = cabin(z);
        const a = 0.89 + v * 0.06;
        p.set(side * (a * width + 0.008), station(z, 2) + 0.042 + height * (1 - 0.95 * a ** 5), z);
      }),
      mat.window,
    );
  }
  deckBox(frame, [0, 0.777, -0.817], [1.32, 0.314, 0.028], mat.hull);
  deckBox(frame, [0, 0.8, -0.837], [0.65, 0.282, 0.018], mat.window);
  deckBox(frame, [0, 0.987, -0.43], [0.73, 0.048, 0.68], mat.aluminum);
  deckBox(frame, [0, 1.013, -0.43], [0.65, 0.013, 0.6], mat.deck);
  deckBox(frame, [0, 0.93, 1.24], [0.46, 0.045, 0.46], mat.aluminum);
  deckBox(frame, [0, 0.952, 1.24], [0.38, 0.019, 0.38], mat.window);
  for (const side of [-1, 1]) {
    rod(frame, [side * 0.51, 0.39, -3.67], [side * 0.52, 0.4, -1.24], 0.035, mat.aluminum);
    rod(frame, [side * 0.12, 0.358, -3.62], [side * 0.12, 0.36, -1.05], 0.032, mat.hull);
    rod(frame, [side * 0.95, 0.626, -0.63], [side * 0.84, 0.711, 0.66], 0.031, mat.mechanical);
    rod(frame, [side * 0.72, 0.714, -1.02], [side * 0.72, 0.795, -1.02], 0.095, mat.mechanical, 0.06);
    rod(frame, [side * 0.72, 0.795, -1.02], [side * 0.72, 0.833, -1.02], 0.079, mat.aluminum);
  }
  rod(frame, [-0.88, 0.628, -2.25], [0.88, 0.628, -2.25], 0.031, mat.mechanical);

  // Vertical keel foil, distinct cast-lead lower section and transom-hung rudder.
  addMesh(
    frame,
    surface(24, 14, (u, v, p) => {
      const a = 2 * Math.PI * u;
      const chord = mix(0.41, 0.76, v);
      p.set(
        Math.sin(a) * mix(0.085, 0.12, v),
        mix(-1.49, -0.3, v),
        mix(-0.36, 0.04, v) + chord * Math.cos(a),
      );
    }),
    mat.keel,
  );
  ellipsoid(frame, [0, -1.435, -0.35], [0.09, 0.055, 0.42], mat.keel);
}

function standingRig(frame, mat) {
  const mastZ = (y) => 1.01 - 0.018 * (y - 0.7);
  rod(frame, [0, 0.7, mastZ(0.7)], [0, 10.94, mastZ(10.94)], 0.081, mat.aluminum, 0.046, 12);
  rod(frame, [0, 10.89, mastZ(10.89)], [0, 11.11, mastZ(10.89)], 0.011, mat.mechanical);
  rod(frame, [-0.115, 11.09, mastZ(10.89)], [0.115, 11.09, mastZ(10.89)], 0.012, mat.orange);
  rod(frame, [0, 10.24, mastZ(10.24)], [0, 0.85, 3.9], 0.009, mat.stay);
  rod(frame, [0, 10.93, mastZ(10.93)], [0, 2.22, -3.87], 0.008, mat.stay);
  for (const side of [-1, 1]) {
    const chain = [side * 1.02, 0.69, 0.45];
    const lower = [side * 0.85, 4.54, 0.55];
    const upper = [side * 0.57, 7.45, 0.6];
    rod(frame, chain, [0, 4.54, mastZ(4.54)], 0.008, mat.stay);
    rod(frame, chain, lower, 0.009, mat.stay);
    rod(frame, lower, [0, 7.45, mastZ(7.45)], 0.008, mat.stay);
    rod(frame, lower, upper, 0.008, mat.stay);
    rod(frame, upper, [0, 10.22, mastZ(10.22)], 0.008, mat.stay);
    rod(frame, [0, 4.54, mastZ(4.54)], lower, 0.029, mat.aluminum, 0.014);
    rod(frame, [0, 7.45, mastZ(7.45)], upper, 0.026, mat.aluminum, 0.013);
    rod(frame, [0, 2.22, -3.87], [side * 0.69, 0.6, -3.92], 0.009, mat.stay);
    let previous;
    for (const z of [-3.83, -3.39, -1.37, 0.65, 2.52, 3.51]) {
      const width = station(z, 1);
      const bottom = [side * (width - 0.063), station(z, 2), z];
      const top = [bottom[0] + side * 0.025, bottom[1] + 0.48, z];
      rod(frame, bottom, top, 0.014, mat.aluminum);
      if (previous) rod(frame, previous, top, z < -3.3 || z > 3.3 ? 0.014 : 0.0065, mat.stay);
      previous = top;
    }
    rod(frame, previous, [0, 1.23, 3.99], 0.015, mat.aluminum);
    rod(frame, [0, 1.23, 3.99], [side * 0.07, 0.823, 3.86], 0.014, mat.aluminum);
    for (let i = 0; i < 3; i++) {
      const z = 0.13 - i * 0.175;
      rod(
        frame,
        [side * 0.33, 1.01, z],
        [side * 0.36, 0.99, z - 0.65],
        0.013,
        [mat.orange, mat.stay, mat.rope][i],
      );
    }
  }
}

function clothTexture(type) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const w = (canvas.width = type === 'spi' ? 768 : 512);
  const h = (canvas.height = 1024);
  const c = canvas.getContext('2d');
  if (!c) return null;
  const spi = type === 'spi';
  const base = type === 'main' ? '#f8f5e9' : '#f3f0e2';
  c.fillStyle = spi ? '#f26643' : base;
  c.fillRect(0, 0, w, h);
  // UV space retains real sail proportions, including the tapered head.
  function stroke(points, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  for (let i = -4; i < 20; i++) {
    const y = 85 * i;
    stroke(
      [
        [0, y],
        [w, y - (spi ? 124 : 68)],
      ],
      spi ? '#cb5035' : '#b7b7a9',
      1.45,
    );
    stroke(
      [
        [0, y + 3],
        [w, y - (spi ? 121 : 65)],
      ],
      spi ? '#fc9568' : '#e0dfd0',
      1,
    );
  }
  for (let i = 0; i < 12; i++) {
    stroke(
      [
        [0, h],
        [w * (i / 9), h * 0.67],
      ],
      spi ? '#cb5739' : '#cbcbbd',
      1.6,
    );
    stroke(
      [
        [w, h],
        [w - w * (i / 10), h * 0.56],
      ],
      spi ? '#c65e40' : '#d2d1c5',
      1.2,
    );
    if (spi)
      stroke(
        [
          [0, 0],
          [w * (i / 10), h * 0.7],
        ],
        '#d55839',
        1.35,
      );
  }
  if (spi) {
    c.fillStyle = '#f9ad6d';
    c.beginPath();
    c.moveTo(0, h * 0.68);
    c.lineTo(w, h * 0.26);
    c.lineTo(w, h * 0.34);
    c.lineTo(0, h * 0.76);
    c.fill();
  } else {
    // Draft stripes taper on the luff. The horizontal coordinate is a fraction
    // of full foot length, so markings shrink naturally toward the masthead.
    for (const v of [0.33, 0.62]) {
      const y = (1 - v) * h;
      const length = w * sailWidth(type, v);
      stroke(
        [
          [length * 0.065, y],
          [length * 0.94, y - 2],
        ],
        '#657780',
        4.2,
      );
    }
    if (type === 'main') {
      for (const v of [0.25, 0.49, 0.69, 0.86]) {
        const y = (1 - v) * h;
        const end = w * sailWidth(type, v);
        stroke(
          [
            [end * (v > 0.8 ? 0.07 : 0.52), y + 8],
            [end, y - 4],
          ],
          '#c1c2b6',
          6,
        );
        stroke(
          [
            [end * (v > 0.8 ? 0.07 : 0.52), y + 8],
            [end, y - 4],
          ],
          '#e8e7d8',
          3,
        );
      }
      c.fillStyle = '#263e50';
      c.textAlign = 'center';
      c.font = 'italic 700 42px Arial, sans-serif';
      c.fillText('J/80', 65, 247, 106);
      c.font = '600 44px Arial, sans-serif';
      c.fillText('ESP', 91, 391);
      c.fillText('080', 98, 444);
    }
    stroke(
      [
        [4, 0],
        [4, h],
      ],
      '#a7b1ac',
      4,
    );
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function sailWidth(type, height) {
  const roach = type === 'main' ? 0.108 : type === 'spi' ? 0.36 : 0.025;
  return 1 - height + roach * Math.sin(Math.PI * height) + 0.011 * height;
}

function sail(type, palette) {
  const group = new THREE.Group();
  const cols = type === 'spi' ? 20 : 14;
  const rows = 26;
  const geometry = surface(cols, rows, (u, v, p) => p.set(u, v, 0));
  const positions = geometry.attributes.position;
  positions.setUsage(THREE.DynamicDrawUsage);
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const width = sailWidth(type, v);
    for (let i = 0; i <= cols; i++) geometry.attributes.uv.setXY(j * (cols + 1) + i, (i / cols) * width, v);
  }
  const map = clothTexture(type);
  const color = map ? 0xffffff : type === 'spi' ? 0xf26b48 : 0xf3f0e3;
  const material = paint(color, {
    map,
    roughness: 0.92,
    emissive: type === 'spi' ? 0x451306 : 0x282820,
    emissiveIntensity: 0.23,
  });
  const mesh = addMesh(group, geometry, material);
  mesh.frustumCulled = false;
  const edgePositions = new Float32Array((2 * rows + cols) * 6);
  const edges = new THREE.BufferGeometry();
  edges.setAttribute(
    'position',
    new THREE.BufferAttribute(edgePositions, 3).setUsage(THREE.DynamicDrawUsage),
  );
  const edgeMesh = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: type === 'spi' ? 0xa74b36 : 0xb4b5a6 }),
  );
  edgeMesh.frustumCulled = false;
  group.add(edgeMesh);
  const flags =
    type === 'spi'
      ? []
      : [0.23, 0.45, 0.68].flatMap((height) =>
          [-1, 1].map((side) => {
            const flagGeo = new THREE.BufferGeometry();
            flagGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
            flagGeo.setIndex([0, 1, 2, 1, 3, 2]);
            const flag = addMesh(group, flagGeo, side > 0 ? palette.flagRed : palette.flagGreen);
            flag.frustumCulled = false;
            return { height, side, geo: flagGeo };
          }),
        );

  function reshape(pointAt, data, t) {
    const p = vector(0, 0, 0);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        pointAt(i / cols, j / rows, p);
        positions.setXYZ(j * (cols + 1) + i, p.x, p.y, p.z);
      }
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    let edgeCursor = 0;
    function segment(a, b) {
      for (const id of [a, b]) {
        const offset = id * 3;
        edgePositions[edgeCursor++] = positions.array[offset];
        edgePositions[edgeCursor++] = positions.array[offset + 1];
        edgePositions[edgeCursor++] = positions.array[offset + 2];
      }
    }
    for (let j = 0; j < rows; j++) {
      const a = j * (cols + 1);
      segment(a, a + cols + 1);
      segment(a + cols, a + 2 * cols + 1);
    }
    for (let i = 0; i < cols; i++) segment(i, i + 1);
    edges.attributes.position.needsUpdate = true;
    for (const flag of flags) {
      const u = type === 'main' ? 0.99 : 0.16;
      const sign = flag.side;
      const flutter = Math.sin(t * 11 + flag.height * 15 + sign);
      const stalled = clamp(
        Math.max(data.stall * (sign === data.side ? 1 : 0.6), data.curl * (sign === data.side ? 0.35 : 1)),
        0,
        1,
      );
      const anchor = pointAt(u, flag.height, p);
      const angle = (data.angle + data.twist * flag.height) * rad;
      const sideways = data.side * Math.sin(angle);
      const backwards = -Math.cos(angle);
      const pos = flag.geo.attributes.position;
      const x = anchor.x + sign * 0.021;
      const y = anchor.y;
      const z = anchor.z;
      const length = type === 'main' ? 0.22 : 0.18;
      const endX = x + sideways * length + sign * (0.026 + 0.042 * flutter * stalled);
      const endY = y + 0.016 * flutter + stalled * (0.13 + 0.044 * flutter);
      const endZ = z + backwards * length * (1 - 0.64 * stalled);
      pos.setXYZ(0, x, y + 0.012, z);
      pos.setXYZ(1, x, y - 0.012, z);
      pos.setXYZ(2, endX, endY + 0.008, endZ);
      pos.setXYZ(3, endX, endY - 0.008, endZ);
      pos.needsUpdate = true;
    }
  }
  return { group, reshape };
}

function normalizedAero(source, fallbackAngle, defaultSide) {
  return {
    angle: clamp(source?.angle ?? fallbackAngle, 0, 145),
    twist: clamp(source?.twist ?? 10, -12, 48),
    draft: clamp(source?.draft ?? 0.1, 0.015, 0.42),
    curl: clamp(source?.curl ?? 0, 0, 1),
    stall: clamp(source?.stall ?? 0, 0, 1),
    side: Math.sign(source?.side || defaultSide || 1),
  };
}

function whiteSailPoint(type, data, trim, time) {
  const main = type === 'main';
  const height = main ? 9.14 : 9.32;
  const foot = main ? 3.81 : 2.91;
  const jibWidth = clamp((trim.jibHoist ?? 100) / 100, 0, 1);
  const looseHalyard = 1 - clamp((main ? (trim.mainHalyard ?? 70) : (trim.jibHalyard ?? 70)) / 100, 0, 1);
  return (u, v, out) => {
    const y = main ? 1.65 + height * v : 0.92 + height * v;
    const z = main ? 0.93 - 0.168 * v : mix(3.83, 0.86, v);
    const chord = foot * sailWidth(type, v) * (main ? 1 : 0.014 + 0.986 * jibWidth);
    const angle = (data.angle + data.twist * v ** 1.22) * rad;
    const camber =
      chord *
      data.draft *
      Math.sin(Math.PI * u) *
      (1.2 - 0.4 * u) *
      (1 - 0.75 * data.curl * Math.exp(-3 * u));
    const flutter =
      (data.curl * 0.14 + data.stall * 0.028 + looseHalyard * 0.009) *
      Math.sin(9 * time + 38 * v) *
      Math.sin(Math.PI * v) *
      Math.sin(Math.PI * u) *
      Math.exp(-4 * u);
    out.set(
      data.side * (u * chord * Math.sin(angle) + (camber + flutter) * Math.cos(angle)),
      y + u * (main ? 0.15 : 0.46) * (1 - v) - 0.045 * Math.sin(Math.PI * u) * (1 - v),
      z - u * chord * Math.cos(angle) + (camber + flutter) * Math.sin(angle),
    );
    return out;
  };
}

function spinnakerPoint(data, trim, time, spritTip) {
  const hoist = clamp((trim.hoist ?? 0) / 100, 0, 1);
  const fullness = (1 - 0.8 * data.curl) * (1 - 0.19 * data.stall);
  const tackHeight = 0.89 + 0.55 * (1 - (trim.tack ?? 80) / 100);
  const angle = (15 + 0.55 * data.angle) * rad;
  return (u, v, p) => {
    const arch = Math.sin(Math.PI * v);
    const radial = sailWidth('spi', v);
    const length = 5.12 * radial;
    const bow =
      fullness * Math.sin(Math.PI * u) * (2.3 * radial) * (0.36 + 0.64 * Math.sin(Math.PI * (v + 0.07)));
    const luffBow = arch * (1.54 - 1.03 * data.curl);
    const collapse = Math.sin(v * 24 + time * 7) * Math.exp(-u * 5) * arch * data.curl * 0.43;
    const x =
      data.side *
      (arch * (0.95 + luffBow * 0.8) + length * u * Math.sin(angle) + bow * Math.cos(angle) + collapse);
    const y = mix(tackHeight, 10.63, v) + u * (1 - v) * 1.56 + 0.24 * arch * Math.sin(Math.PI * u);
    const z = mix(spritTip, 0.86, v) + luffBow - length * u * Math.cos(angle) + bow * Math.sin(angle);
    p.set(x * (0.12 + 0.88 * hoist), mix(0.79, y, hoist), mix(spritTip - 0.31, z, 0.1 + 0.9 * hoist));
    return p;
  };
}

function crewFigure(index, mat) {
  const figure = new THREE.Group();
  figure.name = crewRoles[index];
  figure.userData.crewIndex = index;
  const skin = paint([0xbc835f, 0xd8a67f, 0xb87954, 0xe0b290, 0xc59370][index]);
  const jacket = paint(crewColors[index]);
  const cap = [mat.orange, mat.deck, mat.teamNavy, mat.deck, mat.teamNavy][index];
  // Seated sailors face outboard, with bent knees and hands reaching inboard.
  for (const dir of [-1, 1]) {
    const x = dir * 0.112;
    rod(figure, [x, 0.16, -0.026], [x * 1.17, 0.16, 0.335], 0.095, mat.trousers, 0.073);
    ellipsoid(figure, [x * 1.17, 0.15, 0.335], [0.077, 0.077, 0.1], mat.trousers);
    rod(figure, [x * 1.17, 0.14, 0.34], [x * 1.18, -0.2, 0.38], 0.073, mat.trousers, 0.044);
    ellipsoid(figure, [x * 1.18, -0.225, 0.439], [0.063, 0.052, 0.124], mat.boots);
  }
  ellipsoid(figure, [0, 0.17, -0.025], [0.198, 0.133, 0.164], mat.trousers);
  const torso = addMesh(
    figure,
    surface(16, 12, (u, v, p) => {
      const a = u * 2 * Math.PI;
      const width = 0.145 + 0.064 * Math.sin(Math.PI * v * 0.79);
      const neckTaper = 1 - 0.47 * smooth(0.82, 1, v);
      p.set(
        width * neckTaper * Math.cos(a),
        0.22 + 0.44 * v,
        -0.014 - 0.084 * v + 0.126 * neckTaper * Math.sin(a),
      );
    }),
    jacket,
  );
  torso.rotation.z = (index - 2) * 0.012;
  ellipsoid(figure, [0, 0.49, -0.021], [0.172, 0.176, 0.092], mat.teamNavy);
  deckBox(figure, [0, 0.49, 0.069], [0.017, 0.242, 0.015], mat.trim);
  for (const side of [-1, 1]) {
    const elbow = [side * 0.236, 0.337, 0.055];
    rod(figure, [side * 0.165, 0.565, -0.065], elbow, 0.068, jacket, 0.052);
    rod(figure, elbow, [side * 0.121, 0.347, 0.223], 0.053, jacket, 0.039);
    ellipsoid(figure, [side * 0.11, 0.348, 0.234], [0.042, 0.043, 0.06], mat.boots);
  }
  rod(figure, [0, 0.602, -0.097], [0, 0.724, -0.095], 0.05, skin);
  ellipsoid(figure, [0, 0.762, -0.085], [0.095, 0.126, 0.096], skin);
  ellipsoid(figure, [0, 0.759, 0.002], [0.032, 0.03, 0.033], skin);
  ellipsoid(figure, [0, 0.834, -0.093], [0.099, 0.067, 0.1], cap);
  ellipsoid(figure, [0, 0.812, -0.01], [0.103, 0.016, 0.112], cap);
  combine(figure);
  return figure;
}

function movingRod(parent, radius, material) {
  const object = addMesh(parent, new THREE.CylinderGeometry(radius, radius, 1, 8), material);
  const direction = new THREE.Vector3();
  return (a, b) => {
    direction.subVectors(b, a);
    object.scale.y = direction.length();
    object.position.copy(a).lerp(b, 0.5);
    if (object.scale.y > 0.001) object.quaternion.setFromUnitVectors(up, direction.normalize());
  };
}

function runningLines(group, mat) {
  const count = 7;
  const coords = new Float32Array(count * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(coords, 3).setUsage(THREE.DynamicDrawUsage));
  const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: mat.rope.color }));
  line.frustumCulled = false;
  group.add(line);
  return (lines) => {
    lines.forEach(([a, b], i) => {
      a.toArray(coords, i * 6);
      b.toArray(coords, i * 6 + 3);
    });
    geometry.attributes.position.needsUpdate = true;
  };
}

export function createBoat() {
  const group = new THREE.Group();
  group.name = 'J/80';
  const mat = {
    deck: paint(0xf1eee3),
    hull: paint(0xf8f9f0, { roughness: 0.32 }),
    navy: paint(0x17384c),
    trim: paint(0x577d81),
    keel: paint(0x879b9b),
    aluminum: paint(0xbdc8c6, { metalness: 0.38, roughness: 0.35 }),
    mechanical: paint(0x2d383c),
    window: paint(0x1d4149, { roughness: 0.24 }),
    stay: paint(0x87949a, { metalness: 0.28 }),
    rope: paint(0x536b73),
    orange: paint(0xe59148),
    teamNavy: paint(0x243e51),
    trousers: paint(0x374751),
    boots: paint(0x212d33),
    flagRed: new THREE.MeshBasicMaterial({ color: 0xdd493d, side: THREE.DoubleSide }),
    flagGreen: new THREE.MeshBasicMaterial({ color: 0x328875, side: THREE.DoubleSide }),
  };
  const frame = new THREE.Group();
  hullAndDeck(frame, mat);
  standingRig(frame, mat);
  combine(frame);
  group.add(frame);

  const rudder = new THREE.Group();
  rudder.position.set(0, 0.48, -4.03);
  addMesh(
    rudder,
    surface(22, 13, (u, v, p) => {
      const a = u * Math.PI * 2;
      p.set(
        Math.sin(a) * mix(0.026, 0.052, v),
        mix(-1.52, 0.24, v),
        -0.1 + Math.cos(a) * mix(0.112, 0.201, v) - 0.08 * (1 - v),
      );
    }),
    mat.hull,
  );
  rod(rudder, [0, 0.22, -0.07], [0, 0.355, 1.12], 0.039, paint(0x986c44), 0.025);
  rod(rudder, [0, 0.35, 0.95], [0.43, 0.42, 1.34], 0.014, mat.mechanical);
  combine(rudder);
  group.add(rudder);

  const main = sail('main', mat),
    jib = sail('jib', mat),
    spi = sail('spi', mat);
  group.add(main.group, jib.group, spi.group);
  const sailors = Array.from({ length: 5 }, (_, index) => crewFigure(index, mat));
  group.add(...sailors);
  const moveBoom = movingRod(group, 0.064, mat.aluminum);
  const moveSprit = movingRod(group, 0.057, mat.mechanical);
  const setLines = runningLines(group, mat);
  const travellerCar = deckBox(group, [0, 0.67, -2.25], [0.15, 0.067, 0.094], mat.mechanical);
  const jibCars = [-1, 1].map((side) =>
    deckBox(group, [side * 0.9, 0.72, 0], [0.069, 0.078, 0.118], mat.aluminum),
  );
  const longitudinal = [-3.04, -2.27, -1.47, -0.7, 0.24];

  function update(state = {}, time = 0) {
    const trim = state.trim ?? {};
    const side = Math.sign(state.awa || 1);
    const mainData = normalizedAero(state.aero?.main, 14, side);
    const jibData = normalizedAero(state.aero?.jib, 12, side);
    const spiData = normalizedAero(state.aero?.spi, 49, side);
    const mainPoint = whiteSailPoint('main', mainData, trim, time);
    const jibPoint = whiteSailPoint('jib', jibData, trim, time);
    group.rotation.z = (state.heel ?? 0) * rad;
    rudder.rotation.y = (state.rudder ?? 0) * rad;
    main.reshape(mainPoint, mainData, time);
    jib.group.visible = (trim.jibHoist ?? 100) > 1;
    if (jib.group.visible) jib.reshape(jibPoint, jibData, time);
    const spritTip = 3.9 + (1.58 * (trim.sprit ?? 0)) / 100;
    const spiPoint = spinnakerPoint(spiData, trim, time, spritTip);
    spi.group.visible = (trim.hoist ?? 0) > 0.6;
    if (spi.group.visible) spi.reshape(spiPoint, spiData, time);
    const goose = mainPoint(0, 0, new THREE.Vector3());
    const mainClew = mainPoint(1, 0, new THREE.Vector3());
    goose.y -= 0.049;
    mainClew.y -= 0.049;
    moveBoom(goose, mainClew);
    moveSprit(vector(0, 0.754, 3.28), vector(0, 0.794, spritTip));
    travellerCar.position.x = ((50 - (trim.traveler ?? 50)) / 50) * 0.8;
    const jibCarZ = mix(-0.6, 0.62, (trim.jibCar ?? 50) / 100);
    jibCars.forEach((car, i) =>
      car.position.set(
        (2 * i - 1) * mix(0.95, 0.84, (jibCarZ + 0.6) / 1.22),
        mix(0.654, 0.742, (jibCarZ + 0.6) / 1.22),
        jibCarZ,
      ),
    );
    const car = travellerCar.position;
    const jibLead = jibCars[jibData.side > 0 ? 1 : 0].position;
    const jibClew = jibPoint(1, 0, new THREE.Vector3());
    const boomBlock = goose.clone().lerp(mainClew, 0.82);
    const spiClew = spiPoint(1, 0, new THREE.Vector3());
    const spiBlock = vector(spiData.side * 0.82, 0.61, -3.48);
    const spiTack = spiPoint(0, 0, new THREE.Vector3());
    setLines([
      [car, boomBlock],
      [car.clone().add(vector(0.035, 0, 0)), boomBlock.clone().add(vector(0.028, 0, 0.014))],
      [vector(0, 0.87, 0.98), goose.clone().lerp(mainClew, 0.34)],
      [jib.group.visible ? jibClew : jibLead, jibLead],
      [jibLead, vector(jibData.side * 0.72, 0.82, -1.02)],
      [spi.group.visible ? spiClew : spiBlock, spiBlock],
      [spi.group.visible ? spiTack : vector(0, 0.8, spritTip), vector(0, 0.8, spritTip)],
    ]);
    sailors.forEach((sailor, i) => {
      const across = clamp(state.crew?.[i] ?? 0.85, -1, 1);
      const z = longitudinal[i];
      const rail = station(z, 1) - 0.16;
      sailor.position.set(
        -across * rail,
        station(z, 2) + 0.025 - (1 - smooth(0.3, 0.6, Math.abs(across))) * 0.12,
        z,
      );
      sailor.rotation.y = -across * Math.PI * 0.5 + (i === 0 ? 0.23 : -0.06);
      sailor.rotation.x = -0.055 * Math.abs(across);
    });
  }
  update();
  return { group, update };
}
