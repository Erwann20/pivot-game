// The showroom's little studio: warm « Figurine douce » light (sky, fill and a soft sun that casts shadows), studio
// reflections, an invisible floor that only catches the shadows (objects float in the void, on the card's colour), and
// a camera that frames a bounding box. Shared by the thumbnails, the spotlight and the diorama.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STYLE } from '../style';

/** direction the showroom looks from: three-quarter front, a little above */
export const VIEW_DIR = new THREE.Vector3(0.95, 0.62, 1.35).normalize();

export interface Stage {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  ground: THREE.Mesh;
}

/** lights and shadow catcher, to add to a scene */
export function createStage(shadowSize = 1024): Stage {
  const group = new THREE.Group();
  group.add(new THREE.HemisphereLight('#fff3ea', '#c9b2ea', 0.62));
  const fill = new THREE.DirectionalLight('#fff3ea', 0.95);
  fill.position.set(8, 4, 3);
  group.add(fill);
  const sun = new THREE.DirectionalLight('#ffeedc', 2.5);
  sun.position.set(-3, 12, 8).normalize().multiplyScalar(20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  group.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#4b2f7a', opacity: 0.17, depthWrite: false }));
  ground.receiveShadow = true;
  ground.raycast = () => {};
  group.add(ground);
  return { group, sun, ground };
}

/** soft studio reflections, generated locally (no file to download) */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return env;
}

export function applyEnvironment(scene: THREE.Scene, env: THREE.Texture) {
  scene.environment = env;
  scene.environmentIntensity = STYLE.env;
}

/** puts the shadow catcher under a box (or at `floor`) and fits the sun's shadow camera around it */
export function fitShadow(stage: Stage, box: THREE.Box3, floor = box.min.y) {
  stage.ground.position.y = floor + 0.001;
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getBoundingSphere(new THREE.Sphere()).radius * 1.15;
  const dir = new THREE.Vector3(-3, 12, 8).normalize();
  stage.sun.position.copy(c).addScaledVector(dir, r * 3);
  stage.sun.target.position.copy(c);
  stage.sun.target.updateMatrixWorld();
  const cam = stage.sun.shadow.camera;
  cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
  cam.near = 0.1; cam.far = r * 6;
  cam.updateProjectionMatrix();
  stage.sun.shadow.needsUpdate = true;
}

const corners = Array.from({ length: 8 }, () => new THREE.Vector3());

/** places a perspective camera along `dir` so that the box fills `fill` of the frame (both ways), centred */
export function frameBox(camera: THREE.PerspectiveCamera, box: THREE.Box3, dir: THREE.Vector3 = VIEW_DIR, fill = 0.86) {
  const target = box.getCenter(new THREE.Vector3());
  const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
  let dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2);
  for (let pass = 0; pass < 4; pass++) {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const { min, max } = box;
    let i = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      const v = corners[i++].set(x, y, z).project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    // recentre: move the target by the offset of the projected box, at the target's depth
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
    const halfW = halfH * camera.aspect;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    target.addScaledVector(right, ((x0 + x1) / 2) * halfW).addScaledVector(up, ((y0 + y1) / 2) * halfH);
    const extent = Math.max((x1 - x0) / 2, (y1 - y0) / 2);
    dist *= extent / fill;
  }
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.near = Math.max(0.05, dist * 0.1);
  camera.far = dist * 4 + radius * 4;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** the box a model sweeps while it turns around y (so a turning model never leaves the frame) */
export function turningBox(box: THREE.Box3): THREE.Box3 {
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(Math.hypot(box.max.x - c.x, box.max.z - c.z), Math.hypot(box.min.x - c.x, box.min.z - c.z)) * 0.88;
  return new THREE.Box3(new THREE.Vector3(c.x - r, box.min.y, c.z - r), new THREE.Vector3(c.x + r, box.max.y, c.z + r));
}
