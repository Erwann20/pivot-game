// Thumbnails of the catalogue: each model is rendered once into a picture (one hidden renderer for all of them, one at
// a time between frames), then kept for the session. Cards show the pictures; only the object in the centre turns
// in a live canvas.
import { useEffect, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { MATERIALS } from '../geo';
import { modelGeometry } from './models';
import { applyEnvironment, createStage, fitShadow, frameBox, studioEnvironment, type Stage } from './stage';

const SIZE = 360;

const pics = new Map<string, string>();
const queue: string[] = [];
const listeners = new Set<() => void>();
let version = 0;
let busy = false;

interface Studio { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; stage: Stage }
let studio: Studio | null = null;
let idleTimer = 0;

function open(): Studio | null {
  if (studio) return studio;
  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    applyEnvironment(scene, studioEnvironment(renderer));
    const stage = createStage(1024);
    scene.add(stage.group);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    studio = { renderer, scene, camera, stage };
  } catch {
    studio = null;
  }
  return studio;
}

/** frees the hidden renderer a while after the last picture (its pictures stay) */
function closeLater() {
  clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!studio || queue.length) return;
    studio.renderer.dispose();
    studio.renderer.forceContextLoss();
    studio = null;
  }, 8000);
}

/** draws the picture of a model now (data URL; empty without WebGL) */
export function renderOne(id: string): string {
  const s = open();
  if (!s) return '';
  const geo = modelGeometry(id);
  const mesh = new THREE.Mesh(geo, MATERIALS);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  s.scene.add(mesh);
  const box = geo.boundingBox!.clone();
  fitShadow(s.stage, box);
  frameBox(s.camera, box, undefined, 0.84);
  s.renderer.render(s.scene, s.camera);
  const url = s.renderer.domElement.toDataURL('image/png');
  s.scene.remove(mesh);
  return url;
}

function pump() {
  if (busy) return;
  busy = true;
  const next = () => {
    const id = queue.shift();
    if (!id) {
      busy = false;
      closeLater();
      return;
    }
    if (!pics.has(id)) {
      pics.set(id, renderOne(id));
      version++;
      listeners.forEach((l) => l());
    }
    // one picture per frame, so scrolling stays smooth
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

/** asks for the pictures of these ids (the first ones first) */
export function requestThumbs(ids: string[]) {
  let added = false;
  for (const id of ids) if (!pics.has(id) && !queue.includes(id)) { queue.push(id); added = true; }
  if (added) pump();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** the picture of a model (data URL), or null while it is being drawn; draws it if needed */
export function useThumb(id: string): string | null {
  useSyncExternalStore(subscribe, () => version, () => 0);
  const pic = pics.get(id);
  useEffect(() => {
    if (!pics.has(id)) requestThumbs([id]);
  }, [id]);
  return pic || null;
}
