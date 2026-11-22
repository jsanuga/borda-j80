import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBoat } from './boat.js';
import { createEnvironment } from './water.js';

export function createViewer(canvas, onRotate) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(35, 1, 0.15, 760);
  scene.background = new THREE.Color(0xabc9d1);
  scene.add(new THREE.HemisphereLight(0xfffff3, 0x92b6c1, 2.05));
  const sun = new THREE.DirectionalLight(0xfff3d9, 2.0);
  sun.position.set(-10, 18, 12);
  scene.add(sun);
  const bounce = new THREE.DirectionalLight(0xc3e6ff, 0.72);
  bounce.position.set(7, 4, -12);
  scene.add(bounce);
  const boat = createBoat(),
    pivot = new THREE.Group();
  pivot.add(boat.group);
  scene.add(pivot);
  const env = createEnvironment(scene);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.enablePan = false;
  orbit.minDistance = 3;
  orbit.maxDistance = 48;
  orbit.maxPolarAngle = Math.PI * 0.487;
  orbit.minPolarAngle = 0.09;
  let heading = 0,
    preset = 'Órbita libre';
  orbit.addEventListener('change', () => onRotate?.(orbit.getAzimuthalAngle()));
  function setView(name = 'Órbita libre') {
    preset = name;
    const views = {
      'Órbita libre': [-18.8, 9.4, 8.6, 4.7],
      'Desde proa': [1.2, 5.1, 20, 4.1],
      'Desde popa': [1, 5.6, -20, 4],
      Cubierta: [6, 3.9, -4.6, 1.2],
      Cenital: [0.1, 23, 1, 0],
    };
    const [x, y, z, look] = views[name] || views['Órbita libre'];
    const vector = new THREE.Vector3(x, y, z).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      (-heading * Math.PI) / 180,
    );
    orbit.target.set(0, look, 0);
    camera.position.copy(vector);
    orbit.update();
    return preset;
  }
  const size = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    onRotate?.(orbit.getAzimuthalAngle());
  };
  new ResizeObserver(size).observe(canvas);
  size();
  return {
    setView,
    camera,
    target: orbit.target,
    matchCamera(other) {
      camera.position.copy(other.camera.position);
      orbit.target.copy(other.target);
      orbit.update();
    },
    zoom(factor) {
      const offset = camera.position.clone().sub(orbit.target);
      offset.setLength(Math.max(orbit.minDistance, Math.min(orbit.maxDistance, offset.length() * factor)));
      camera.position.copy(orbit.target).add(offset);
      orbit.update();
    },
    draw(state, time, flow, ref) {
      heading = state.heading;
      pivot.rotation.y = (-heading * Math.PI) / 180;
      boat.update(state, time);
      env.update(state, time, flow, ref);
      const changed = orbit.update();
      renderer.render(scene, camera);
      return changed;
    },
  };
}
