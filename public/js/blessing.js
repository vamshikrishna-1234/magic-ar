// Mode 2: scan the keychain, a 3D deity rises up and blesses you.
import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { CONFIG } from './config.js';
import { getTargetSrc } from './targets.js';
import { createDeity, createPetalRain, glowSprite } from './models.js';
import { audioCtx, bell, omDrone } from './audio.js';
import { $, setStatus, toast, exists, addLights, loadGLB, orientOnAnchor, smooth, easeOutBack, clamp01, openViewer } from './ui.js';

const cfg = CONFIG.blessing;
const STORE_KEY = 'ar-blessings';

// ---------------------------------------------------------------- blessing animation rig
class BlessingRig {
  constructor(deity) {
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.group.add(this.inner);
    this.deity = deity;
    this.inner.add(deity.group);
    this.burst = glowSprite(0xffd27a, 2.2);
    this.burst.position.y = 0.6;
    this.inner.add(this.burst);
    this.petals = createPetalRain();
    this.group.add(this.petals.group);
    this.t = -1;
    this.inner.visible = false;
  }
  play() {
    this.t = 0;
    this.blessed = false;
    this.inner.visible = true;
    this.petals.stop();
  }
  stop() {
    this.t = -1;
    this.inner.visible = false;
    this.petals.stop();
  }
  update(dt) {
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    const k = clamp01(t / 1.3);
    this.inner.scale.setScalar(Math.max(0.001, easeOutBack(k)));
    this.inner.position.y = (1 - smooth(k)) * -0.35;
    this.inner.rotation.y = (1 - smooth(k)) * Math.PI * 2;      // spin while rising
    this.burst.material.opacity = Math.max(0, 1 - t / 1.6);
    if (this.deity.rightArm) this.deity.rightArm.rotation.z = THREE.MathUtils.lerp(-1.25, 0, smooth((t - 1.1) / 0.8));
    if (t > 1.5 && !this.petals.active) this.petals.start();
    if (!this.blessed && t > 1.9) { this.blessed = true; this.onBlessed?.(); }
    this.deity.update(dt, t);
    this.petals.update(dt);
  }
}

let customModelUrl = null;
async function makeDeity() {
  if (customModelUrl) {
    try { return await loadGLB(customModelUrl, 1.15); } catch (e) { console.warn('god.glb failed, using demo deity', e); }
  }
  return createDeity();
}

// ---------------------------------------------------------------- sound
let fileAudio = null, drone = null;
function playBlessingSound() {
  stopSound();
  if (fileAudio) {
    fileAudio.currentTime = 0;
    fileAudio.play().catch(() => {});
  } else {
    bell(0, 620); bell(1.6, 520, 0.35); bell(3.2, 620, 0.3);
    drone = omDrone(7);
  }
}
function stopSound() {
  fileAudio?.pause();
  drone?.stop();
  drone = null;
}

// ---------------------------------------------------------------- blessing message + history
function recordBlessing() {
  const intent = $('#intent').value.trim();
  let list = [];
  try { list = JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { /* ignore */ }
  list.push({ at: new Date().toISOString(), intent });
  try { localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(-200))); } catch { /* ignore */ }
  const card = $('#blessing-card');
  card.querySelector('.msg').textContent = cfg.message;
  card.querySelector('.intent').textContent = intent ? `For: ${intent}` : '';
  card.querySelector('.count').textContent = `Blessing #${list.length}`;
  card.hidden = false;
  navigator.vibrate?.([60, 60, 120]);
}

// ---------------------------------------------------------------- AR
let mindar, rig, lostTimer;
async function startAR() {
  $('#intro').hidden = true;
  setStatus('Preparing scanner…');
  const src = await getTargetSrc(cfg.target, (p) => setStatus(`Preparing scanner… ${Math.round(p)}%`));
  setStatus('Starting camera…');
  mindar = new MindARThree({
    container: $('#ar'), imageTargetSrc: src, maxTrack: 1,
    uiLoading: 'no', uiScanning: 'no', filterMinCF: 0.0001, filterBeta: 0.001,
  });
  const { renderer, scene, camera } = mindar;
  addLights(scene);
  rig = new BlessingRig(await makeDeity());
  rig.group.scale.setScalar(cfg.scale);
  const holder = new THREE.Group();
  holder.add(rig.group);
  orientOnAnchor(holder, cfg.orientation);
  const anchor = mindar.addAnchor(0);
  anchor.group.add(holder);
  rig.onBlessed = () => { playBlessingSound(); recordBlessing(); };

  anchor.onTargetFound = () => {
    $('#scan-hint').hidden = true;
    clearTimeout(lostTimer);
    if (rig.t < 0) rig.play();
  };
  anchor.onTargetLost = () => {
    // short grace period so a flicker doesn't restart the blessing
    lostTimer = setTimeout(() => {
      rig.stop(); stopSound();
      $('#scan-hint').hidden = false;
      $('#blessing-card').hidden = true;
    }, 1500);
  };

  try {
    await mindar.start();
  } catch (e) {
    setStatus('');
    toast('Camera could not start. Allow camera access and use HTTPS.', 5000);
    $('#intro').hidden = false;
    return;
  }
  setStatus('');
  $('#scan-hint').hidden = false;
  $('#hud').hidden = false;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    rig.update(Math.min(clock.getDelta(), 0.05));
    renderer.render(scene, camera);
  });

  $('#flip').onclick = () => {
    cfg.orientation = cfg.orientation === 'upright' ? 'popup' : 'upright';
    orientOnAnchor(holder, cfg.orientation);
    toast(cfg.orientation === 'upright' ? 'Deity stands in front of keychain' : 'Deity rises from a flat keychain');
  };
  $('#again').onclick = () => { if (rig.t >= 0) { rig.play(); $('#blessing-card').hidden = true; } };
}

// ---------------------------------------------------------------- boot
(async () => {
  if (await exists(cfg.modelUrl)) customModelUrl = cfg.modelUrl;
  if (await exists(cfg.audioUrl)) { fileAudio = new Audio(cfg.audioUrl); fileAudio.preload = 'auto'; }
  $('#model-note').textContent = customModelUrl ? 'Using your 3D deity model.' : 'Using the demo deity (add assets/models/god.glb for your own).';
})();

$('#start').onclick = () => { audioCtx(); startAR().catch((e) => { console.error(e); setStatus(''); toast(String(e.message || e), 5000); $('#intro').hidden = false; }); };
$('#preview').onclick = async () => {
  audioCtx();
  await openViewer({
    title: 'Blessing preview',
    build: async () => {
      const r = new BlessingRig(await makeDeity());
      r.onBlessed = () => { playBlessingSound(); recordBlessing(); };
      r.play();
      return { group: r.group, update: (dt) => r.update(dt), dispose: stopSound };
    },
    onClose: () => { $('#blessing-card').hidden = true; },
  });
};
$('#close-card').onclick = () => { $('#blessing-card').hidden = true; };
