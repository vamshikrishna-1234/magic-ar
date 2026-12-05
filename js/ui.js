import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const $ = (sel, root = document) => root.querySelector(sel);

export function setStatus(text) {
  const el = $('#status');
  if (!el) return;
  el.textContent = text || '';
  el.hidden = !text;
}

let toastTimer;
export function toast(text, ms = 2600) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/** True if a real (non-HTML-fallback) file exists at url. */
export async function exists(url) {
  if (!url) return false;
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
    return r.ok && !(r.headers.get('content-type') || '').includes('text/html');
  } catch { return false; }
}

export function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x554433, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(0.5, 1, 1.2);
  scene.add(sun);
}

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };

/** Load a .glb, scale it to `height`, stand it on y=0, and play its animations. */
export async function loadGLB(url, height = 1) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const s = height / (Math.max(size.y, size.x, size.z) || 1);
  model.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(model);
  const c = box2.getCenter(new THREE.Vector3());
  model.position.set(-c.x, -box2.min.y, -c.z);
  const group = new THREE.Group();
  group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
  return { group, update: (dt) => mixer.update(dt) };
}

/** Put a y-up model onto a MindAR anchor (image in the XY plane, +Z towards the viewer). */
export function orientOnAnchor(group, orientation) {
  if (orientation === 'popup') {
    group.rotation.set(Math.PI / 2, 0, 0);   // model's up = out of the page
    group.position.set(0, 0, 0);
  } else {
    group.rotation.set(0, 0, 0);             // model's up = up the image, floating just in front
    group.position.set(0, -0.45, 0.12);
  }
}

export function speak(text, lang = 'en-IN') {
  if (!('speechSynthesis' in window)) { toast('Read-aloud is not supported on this browser'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.92;
  speechSynthesis.speak(u);
}

/**
 * Full-screen 3D viewer (no camera needed). Drag to rotate, pinch/scroll to zoom.
 * `build` returns {group, update(dt,t)} with a y-up model.
 */
export async function openViewer({ build, title = '', text = '', onClose, autoRotate = true, front = false }) {
  const wrap = document.createElement('div');
  wrap.className = 'viewer';
  wrap.innerHTML = `
    <canvas></canvas>
    <div class="viewer-bar">
      <strong>${title}</strong>
      <span class="spacer"></span>
      ${text ? '<button class="btn small" data-act="read">🔊 Read</button>' : ''}
      <button class="btn small" data-act="spin">⟳ Spin</button>
      <button class="btn small primary" data-act="close">✕ Close</button>
    </div>
    <div class="viewer-hint">Drag to rotate · pinch to zoom</div>`;
  document.body.appendChild(wrap);
  const canvas = wrap.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10131f);
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 1.2;

  const item = await build();
  scene.add(item.group);
  item.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(item.group);
  const center = box.isEmpty() ? new THREE.Vector3(0, 0.4, 0) : box.getCenter(new THREE.Vector3());
  const radius = box.isEmpty() ? 0.6 : box.getSize(new THREE.Vector3()).length() / 2;
  controls.target.copy(center);
  camera.position.copy(center).add(front ? new THREE.Vector3(0, 0, radius * 2.1) : new THREE.Vector3(0, radius * 0.6, radius * 2.4));
  controls.update();

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  const clock = new THREE.Clock();
  let t = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    item.update?.(dt, t);
    controls.update();
    renderer.render(scene, camera);
  });

  const close = () => {
    renderer.setAnimationLoop(null);
    removeEventListener('resize', resize);
    item.dispose?.();
    renderer.dispose();
    wrap.remove();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    onClose?.();
  };
  wrap.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'close') close();
    if (act === 'read') speak(text);
    if (act === 'spin') controls.autoRotate = !controls.autoRotate;
  });
  return { close, item };
}

/** Shows framing tips under the scan hint if nothing has been detected for a few seconds. */
export function startScanTips() {
  const el = $('#scan-hint');
  if (!el || el.dataset.tips) return;
  el.dataset.tips = '1';
  const tip = document.createElement('div');
  tip.className = 'scan-tip';
  tip.hidden = true;
  tip.innerHTML = 'Not detecting? Fit the <b>whole picture</b> on your screen (20–40 cm away), hold steady, avoid glare and reflections.';
  el.appendChild(tip);
  let since = null;
  setInterval(() => {
    if (el.hidden) { since = null; tip.hidden = true; return; }
    since ??= Date.now();
    tip.hidden = Date.now() - since < 6000;
  }, 1000);
}

/** True when the page was opened from a printed QR code (link ends in ?scan): start the camera without a tap. */
export const openedFromQR = new URLSearchParams(location.search).has('scan');

/**
 * Phones only allow sound after the user taps. Shows a "Tap for sound" button and calls onTap on the first tap anywhere.
 * (touchend/click are the events iPhone accepts for unlocking audio.)
 */
export function soundOnFirstTap(onTap) {
  const chip = document.createElement('button');
  chip.className = 'btn small primary sound-chip';
  chip.textContent = '🔊 Tap for sound';
  document.body.appendChild(chip);
  const go = () => {
    document.removeEventListener('touchend', go, true);
    document.removeEventListener('click', go, true);
    chip.remove();
    onTap();
  };
  document.addEventListener('touchend', go, true);
  document.addEventListener('click', go, true);
}
