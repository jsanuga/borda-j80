import * as THREE from 'three';
import { windHeightFactor } from './simulation.js';

const radians = Math.PI / 180;

// A periodic slope map at several wavelengths. The same map can be filtered by
// the GPU from deck level to the horizon without shimmering or external assets.
function seaTexture() {
  const size = 192;
  const data = new Uint8Array(size * size * 4);
  const waves = [
    [2, 1, 0.26, 1.4],
    [1, -3, 0.21, 0.3],
    [5, 2, 0.19, 5.0],
    [3, 6, 0.14, 2.7],
    [9, 1, 0.13, 4.3],
    [5, -9, 0.11, 1.8],
    [13, 4, 0.1, 3.2],
    [17, -6, 0.075, 5.5],
    [26, 7, 0.052, 1.2],
    [19, 13, 0.05, 3.9],
    [32, -5, 0.042, 0.6],
    [41, 9, 0.032, 2.2],
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (2 * Math.PI * x) / size;
      const v = (2 * Math.PI * y) / size;
      let slopeX = 0;
      let slopeY = 0;
      let height = 0;
      for (const [a, b, amplitude, phase] of waves) {
        const angle = a * u + b * v + phase + 0.85 * Math.sin(u + v + phase);
        const slope = (Math.cos(angle) * amplitude) / Math.hypot(a, b);
        slopeX += slope * a;
        slopeY += slope * b;
        height += Math.sin(angle) * amplitude;
      }
      const i = (y * size + x) * 4;
      data[i] = THREE.MathUtils.clamp(128 + 114 * slopeX, 0, 255);
      data[i + 1] = THREE.MathUtils.clamp(128 + 114 * slopeY, 0, 255);
      data[i + 2] = THREE.MathUtils.clamp(128 + 109 * height, 0, 255);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createSea() {
  const uniforms = {
    clock: { value: 0 },
    drift: { value: new THREE.Vector2() },
    breeze: { value: new THREE.Vector2(0, 1) },
    strength: { value: 0.65 },
    axis: { value: new THREE.Vector2(0, 1) },
    knots: { value: 5 },
    ripples: { value: seaTexture() },
    deep: { value: new THREE.Color(0x236b77) },
    shoal: { value: new THREE.Color(0x428f96) },
    reflection: { value: new THREE.Color(0xa4c6c9) },
    haze: { value: new THREE.Color(0x94b4be) },
    foam: { value: new THREE.Color(0xd9eddf) },
  };
  const vertexShader = `
    uniform float clock;
    uniform vec2 drift, breeze;
    uniform float strength;
    varying vec3 surface;
    varying vec2 seaUv;
    void main() {
      vec2 grid = position.xz;
      // More triangles near the hull and progressively larger cells offshore.
      vec2 ground = grid * (15.0 + 490.0 * pow(max(abs(grid.x), abs(grid.y)), 2.1));
      seaUv = ground + drift;
      vec2 crosswind = vec2(-breeze.y, breeze.x);
      float along = dot(seaUv, breeze);
      float across = dot(seaUv, crosswind);
      float h = sin(along * 0.69 + across * 0.12 + clock * 1.2 + 0.6 * sin(across * 0.31)) * 0.045;
      h += sin(along * 1.11 - across * 0.52 + clock * 1.72) * 0.024;
      h += sin(along * 0.29 + across * 0.26 + clock * 0.7) * 0.064;
      surface = vec3(ground.x, -0.025 + h * strength, ground.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.0);
    }`;
  const fragmentShader = `
    uniform sampler2D ripples;
    uniform float clock, strength, knots;
    uniform vec2 breeze, axis;
    uniform vec3 deep, shoal, reflection, haze, foam;
    varying vec3 surface;
    varying vec2 seaUv;
    void main() {
      vec2 acrossWind = vec2(-breeze.y, breeze.x);
      vec2 uv = vec2(dot(seaUv, breeze), dot(seaUv, acrossWind));
      vec3 swell = texture2D(ripples, uv * vec2(0.027, 0.020) + vec2(clock * 0.013, clock * 0.002)).rgb;
      vec3 chop = texture2D(ripples, vec2(uv.x + uv.y * 0.29, uv.y - uv.x * 0.18)
                             * vec2(0.118, 0.079) + vec2(clock * 0.034, -clock * 0.008)).rgb;
      vec3 fine = texture2D(ripples, uv * vec2(0.39, 0.21) + vec2(clock * 0.046, clock * 0.006)).rgb;
      vec2 slopes = ((swell.rg - 0.5) * 0.39 + (chop.rg - 0.5) * 0.34
                   + (fine.rg - 0.5) * 0.14) * strength;
      vec2 grad = breeze * slopes.x + acrossWind * slopes.y;
      vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
      vec3 view = normalize(cameraPosition - surface);
      vec3 light = normalize(vec3(-0.43, 0.62, 0.66));
      float facing = clamp(dot(n, view), 0.0, 1.0);
      float fresnel = pow(1.0 - facing, 3.8);
      float shading = clamp(0.32 + (swell.b - 0.5) * 0.85 + dot(grad, vec2(0.7, 0.5)), 0.0, 1.0);
      vec3 color = mix(deep, shoal, shading);
      color = mix(color, reflection, 0.09 + fresnel * 0.75);
      vec3 halfVector = normalize(view + light);
      float sun = pow(max(dot(n, halfVector), 0.0), 115.0);
      float flecks = smoothstep(0.73, 0.93, chop.b * 0.58 + fine.b * 0.42);
      color += vec3(0.84, 0.84, 0.67) * sun * (0.27 + fine.b * 0.58);
      color = mix(color, foam, flecks * (0.12 + 0.14 * strength));

      // Surface coordinates along and across the boat, with the origin amidships.
      vec2 hull = vec2(dot(surface.xz, vec2(axis.y, -axis.x)), dot(surface.xz, axis));
      float astern = max(-hull.y - 1.1, 0.0);
      float speed = smoothstep(0.35, 6.0, knots);
      float life = smoothstep(-0.8, 1.5, -hull.y) * exp(-astern / (4.0 + 9.0 * speed));
      float wander = (chop.b - 0.5) * (0.16 + 0.029 * astern);
      float outer = abs(hull.x) - (0.92 + 0.21 * astern + wander);
      float wake = exp(-outer * outer / (0.055 + 0.025 * astern)) * life;
      float inner = exp(-abs(hull.x) / (0.26 + 0.075 * astern));
      inner *= smoothstep(2.8, 4.1, -hull.y) * exp(-astern / 6.0);
      float bowWidth = mix(0.08, 0.96, smoothstep(0.0, 2.9, 3.94 - hull.y));
      float bowEdge = abs(hull.x) - bowWidth - wander;
      float bow = exp(-30.0 * bowEdge * bowEdge);
      bow *= smoothstep(0.4, 2.5, hull.y) * (1.0 - smoothstep(3.8, 4.02, hull.y));
      float fleckedWake = smoothstep(0.29, 0.78, chop.b * 0.57 + fine.b * 0.43);
      vec2 footprint = hull / vec2(1.0, 3.5);
      float contact = exp(-dot(footprint, footprint));
      color *= 1.0 - 0.27 * contact;
      color = mix(color, foam, clamp((wake * 0.72 + inner * 0.41 + bow * 0.78) * speed * fleckedWake, 0.0, 0.88));
      float distanceFog = 1.0 - exp(-length(surface.xz - cameraPosition.xz) * 0.006);
      color = mix(color, haze, distanceFog * 0.91);
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const geometry = new THREE.PlaneGeometry(2, 2, 112, 112);
  geometry.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }));
  sea.name = 'Superficie del mar y estela';
  sea.frustumCulled = false;
  return sea;
}

function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color(0xc5d8d9) },
      zenith: { value: new THREE.Color(0x729caf) },
      clouds: { value: new THREE.Color(0xf4efdf) },
      coast: { value: new THREE.Color(0x9cb3b8) },
      distantSea: { value: new THREE.Color(0x94b4be) },
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }`,
    fragmentShader: `
      uniform vec3 horizon, zenith, clouds, coast, distantSea;
      varying vec3 ray;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), u = fract(p);
        u = u * u * (3.0 - 2.0 * u);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), u.x), u.y);
      }
      void main() {
        vec3 d = normalize(ray);
        float y = max(0.0, d.y);
        vec3 sky = mix(horizon, zenith, pow(y, 0.62));
        vec2 cloudUv = d.xz / (0.19 + y) * vec2(1.8, 4.0);
        float cloud = noise(cloudUv) * 0.62 + noise(cloudUv * 2.37 + 1.4) * 0.27
                    + noise(cloudUv * 6.12) * 0.11;
        sky = mix(sky, clouds, smoothstep(0.55, 0.83, cloud) * smoothstep(0.01, 0.17, y) * 0.29);
        float a = atan(d.z, d.x);
        float headlands = smoothstep(-0.61, 0.84, sin(a * 2.0 - 0.5) + 0.16 * cos(a * 5.0));
        float ridge = 0.002 + headlands * (0.017 + 0.008 * sin(a * 12.0) + 0.004 * sin(a * 25.0) + 0.002 * sin(a * 58.0));
        sky = mix(sky, coast, (1.0 - smoothstep(ridge - 0.0008, ridge + 0.0013, d.y)) * 0.78);
        sky = mix(distantSea, sky, smoothstep(-0.002, 0.001, d.y));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), material);
  sky.name = 'Horizonte';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  return sky;
}

function createMark() {
  const group = new THREE.Group();
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
  const profile = [
    [0.04, -0.25],
    [0.47, -0.11],
    [0.56, 0.09],
    [0.52, 0.17],
    [0.4, 0.49],
    [0.24, 0.86],
    [0.11, 1.01],
    [0.01, 1.04],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  group.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 28), material(0xff7939)));
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.539, 0.11, 28), material(0x273e44));
  collar.position.y = 0.17;
  group.add(collar);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.322, 0.075, 28), material(0xffdeac));
  band.position.y = 0.69;
  group.add(band);
  group.name = 'Boya de maniobra';
  return group;
}

// Coordinates are in the boat frame. Positive X is port, positive Z is forward.
const streamSeeds = [
  [-3.8, 1.45],
  [-1.8, 1.86],
  [0.65, 1.58],
  [2.95, 1.76],
  [-2.55, 3.21],
  [-0.67, 2.94],
  [1.37, 3.5],
  [3.91, 3.08],
  [-3.2, 5.03],
  [-0.93, 4.88],
  [0.88, 5.2],
  [2.74, 4.77],
  [-2.03, 6.82],
  [-0.2, 7.16],
  [1.86, 6.64],
  [0.67, 8.78],
];
const intervals = 36;

function createAir() {
  const count = streamSeeds.length * (intervals + 1);
  const geometry = new THREE.BufferGeometry();
  const xyz = new Float32Array(count * 3);
  const coord = new Float32Array(count);
  const layer = new Float32Array(count);
  const quality = new Float32Array(count);
  const current = new Float32Array(count);
  const indices = [];
  for (let lane = 0; lane < streamSeeds.length; lane++) {
    for (let step = 0; step <= intervals; step++) {
      const i = lane * (intervals + 1) + step;
      coord[i] = step / intervals;
      layer[i] = lane;
      if (step < intervals) indices.push(i, i + 1);
    }
  }
  function varyingAttribute(name, data, size) {
    geometry.setAttribute(name, new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
  }
  varyingAttribute('position', xyz, 3);
  varyingAttribute('disruption', quality, 1);
  varyingAttribute('current', current, 1);
  geometry.setAttribute('course', new THREE.BufferAttribute(coord, 1));
  geometry.setAttribute('layer', new THREE.BufferAttribute(layer, 1));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      clock: { value: 0 },
      clearAir: { value: new THREE.Color(0xc5fff5) },
      separated: { value: new THREE.Color(0xfac987) },
    },
    vertexShader: `
      attribute float course, layer, disruption, current;
      varying float progress, lane, detached, velocity;
      void main() {
        progress = course; lane = layer; detached = disruption; velocity = current;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float clock;
      uniform vec3 clearAir, separated;
      varying float progress, lane, detached, velocity;
      void main() {
        float travel = fract(progress * 3.46 - clock * velocity * 0.105 + lane * 0.379);
        float pulse = smoothstep(0.36, 0.80, travel) * (1.0 - smoothstep(0.86, 0.99, travel));
        float fade = smoothstep(0.0, 0.13, progress) * (1.0 - smoothstep(0.82, 1.0, progress));
        float alpha = (0.23 + 0.70 * pulse) * fade * smoothstep(0.0, 1.5, velocity);
        gl_FragColor = vec4(mix(clearAir, separated, clamp(detached, 0.0, 1.0)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const air = new THREE.LineSegments(geometry, material);
  air.frustumCulled = false;
  air.name = 'Flujo de viento aparente';
  return air;
}

// Model each section as a deflected stream tube plus a disturbed downstream
// region. These qualitative streamlines illustrate the simulation's sail state.
function sailSection(sail, z, height, top, heel, hoist = 1) {
  if (!sail || height >= top || hoist < 0.03) return null;
  const span = Math.sqrt(Math.max(0, 1 - Math.pow(height / top, 1.7)));
  const chord = span * (top > 9 ? 2.9 : 2.3) * hoist;
  const angle = ((sail.angle ?? 15) + (sail.twist ?? 0) * (height / top) ** 1.3) * radians;
  const side = sail.side || 1;
  return {
    x: side * chord * 0.48 * Math.sin(angle) - height * Math.sin(heel),
    z: z - chord * 0.48 * Math.cos(angle),
    chord,
    twist: side * (0.13 + 0.45 * (sail.draft ?? 0.12) + 0.31 * (sail.eff ?? 0.6)) * span,
    disturbed: Math.min(1, (sail.stall ?? 0) + 0.7 * (sail.curl ?? 0)) * span,
  };
}

function updateAir(air, state, time) {
  const { position, disruption, current } = air.geometry.attributes;
  const { aero = {}, trim = {} } = state;
  const awa = (state.awa ?? 35) * radians;
  const aws = state.aws ?? 11;
  const speed = state.speed ?? 5;
  const heel = (state.heel ?? 0) * radians;
  // Remove boat speed from the apparent "from" vector to recover true wind.
  const cross = Math.sin(awa) * aws;
  const ahead = Math.cos(awa) * aws - speed;
  const trueKnots = Math.hypot(cross, ahead);
  const trueAngle = Math.atan2(cross, ahead);
  for (let lane = 0; lane < streamSeeds.length; lane++) {
    const [offset, height] = streamSeeds[lane];
    const level = windHeightFactor(height);
    const localWind = Math.max(0, trueKnots + level * (state.shear ?? 0));
    const angle = trueAngle + level * (state.veer ?? 0) * radians;
    const wx = Math.sin(angle) * localWind;
    const wz = Math.cos(angle) * localWind + speed;
    const velocity = Math.hypot(wx, wz);
    const dx = wx / (velocity || 1);
    const dz = -wz / (velocity || 1);
    const nx = -dz;
    const nz = dx;
    const sections = [
      sailSection(aero.main, 0.55, height, 10.05, heel),
      sailSection(aero.jib, 3.45 - 0.26 * height, height, 8.7, heel, (trim.jibHoist ?? 100) / 100),
      sailSection(
        aero.spi,
        3.7 + (trim.sprit ?? 0) * 0.016 - 0.26 * height,
        height,
        1.15 + (8.45 * (trim.hoist ?? 0)) / 100,
        heel,
        (trim.hoist ?? 0) / 100,
      ),
    ];
    for (let step = 0; step <= intervals; step++) {
      const i = lane * (intervals + 1) + step;
      const travel = (step / intervals - 0.48) * 15 + 0.4 * Math.sin(lane);
      let bend = 0;
      let disturbed = 0;
      for (const section of sections) {
        if (!section) continue;
        const along = travel - section.x * dx - section.z * dz;
        const across = offset - section.x * nx - section.z * nz;
        const band = Math.exp((-across * across) / (0.9 + section.chord * 0.65));
        const core = Math.exp((-along * along) / (1.8 + section.chord));
        const lee = along > 0 ? (1 - Math.exp(-along * 1.5)) * Math.exp(-along * 0.41) : 0;
        bend += band * (core * across * 0.48 + section.twist * (core + 1.8 * lee));
        disturbed += band * lee * section.disturbed;
      }
      const eddy = Math.sin(2.6 * travel - time * 2.8 + lane) * disturbed;
      const sideways = offset + bend + 0.76 * eddy;
      position.setXYZ(
        i,
        dx * travel + nx * sideways,
        height + 0.11 * bend + 0.31 * eddy,
        dz * travel + nz * sideways,
      );
      disruption.setX(i, Math.min(1, 2.2 * disturbed));
      current.setX(i, velocity);
    }
  }
  position.needsUpdate = disruption.needsUpdate = current.needsUpdate = true;
  air.material.uniforms.clock.value = time;
}

export function createEnvironment(scene) {
  const sea = createSea();
  const sky = createSky();
  const mark = createMark();
  let raceCourse;
  const air = createAir();
  mark.visible = false;
  scene.add(sky, sea, mark, air);
  const uniforms = sea.material.uniforms;
  return {
    update(state, time, showFlow = true, reference) {
      const heading = (state.heading ?? 0) * radians;
      const wind = (state.windDir ?? 0) * radians;
      const x = state.x ?? 0;
      const z = state.z ?? 0;
      if (reference?.kind === 'regata' && !raceCourse) {
        raceCourse = new THREE.Group();
        reference.marks.forEach((point, index) => {
          const buoy = mark.clone();
          buoy.visible = true;
          buoy.position.set(-point.x, 0, point.z);
          if (index < 2) {
            buoy.children[0].material = buoy.children[0].material.clone();
            buoy.children[0].material.color.setHex(0x238568);
          }
          raceCourse.add(buoy);
        });
        const ends = reference.marks.slice(0, 2).map((p) => new THREE.Vector3(-p.x, 0.18, p.z));
        raceCourse.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(ends),
            new THREE.LineBasicMaterial({ color: 0xc4dfc4, transparent: true, opacity: 0.8 }),
          ),
        );
        scene.add(raceCourse);
      }
      if (raceCourse) {
        raceCourse.visible = reference?.kind === 'regata';
        raceCourse.position.set(x, 0, -z);
      }
      uniforms.clock.value = time;
      uniforms.drift.value.set(-x, z);
      uniforms.axis.value.set(-Math.sin(heading), Math.cos(heading));
      uniforms.breeze.value.set(-Math.sin(wind), Math.cos(wind));
      uniforms.strength.value = THREE.MathUtils.clamp(
        0.32 + (state.tws ?? state.aws ?? 11) * 0.038,
        0.32,
        1.6,
      );
      uniforms.knots.value = state.speed ?? 0;
      air.visible = showFlow;
      air.rotation.y = -heading;
      if (showFlow) updateAir(air, state, time);
      mark.visible = Boolean(reference?.mark) && (reference.kind === 'hoist' || reference.kind === 'drop');
      if (mark.visible) {
        mark.position.set(x - reference.mark.x, Math.sin(time * 1.12) * 0.04, reference.mark.z - z);
        mark.rotation.z = 0.035 * Math.sin(time * 1.4);
      }
    },
  };
}
