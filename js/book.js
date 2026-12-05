// Mode 3: scan a picture in a textbook and see it as a 3D model.
import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { CONFIG } from './config.js';
import { getTargetSrc } from './targets.js';
import { FACTORIES } from './models.js';
import { $, setStatus, toast, exists, addLights, loadGLB, orientOnAnchor, easeOutBack, clamp01, openViewer, speak } from './ui.js';

const cfg = CONFIG.book;
const glbAvailable = {};

async function buildModel(page) {
  if (glbAvailable[page.modelUrl]) {
    try { return await loadGLB(page.modelUrl, 0.8); } catch (e) { console.warn('GLB failed, using demo model', e); }
  }
  return FACTORIES[page.model]();
}

let current = -1;
function showCard(i) {
  current = i;
  const page = cfg.pages[i];
  const card = $('#info-card');
  card.querySelector('h2').textContent = page.title;
  card.querySelector('p').textContent = page.text;
  card.hidden = false;
}

let mindar;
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

  const slots = cfg.pages.map((page, i) => {
    const anchor = mindar.addAnchor(i);
    const holder = new THREE.Group();
    orientOnAnchor(holder, cfg.orientation);
    anchor.group.add(holder);
    const slot = { page, holder, item: null, t: 0, loading: false };
    anchor.onTargetFound = async () => {
      $('#scan-hint').hidden = true;
      showCard(i);
      slot.t = 0;
      if (!slot.item && !slot.loading) {
        slot.loading = true;
        slot.item = await buildModel(page);
        slot.item.group.scale.setScalar(page.scale || 1);
        slot.wrap = new THREE.Group();
        slot.wrap.add(slot.item.group);
        holder.add(slot.wrap);
      }
    };
    anchor.onTargetLost = () => {
      if (current === i) { $('#info-card').hidden = true; $('#scan-hint').hidden = false; }
    };
    return slot;
  });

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
  let time = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    slots.forEach((s) => {
      if (!s.item) return;
      s.t += dt;
      s.wrap.scale.setScalar(Math.max(0.001, easeOutBack(clamp01(s.t / 0.8))));  // pop-up animation
      s.item.update?.(dt, time);
    });
    renderer.render(scene, camera);
  });

  $('#flip').onclick = () => {
    cfg.orientation = cfg.orientation === 'popup' ? 'upright' : 'popup';
    slots.forEach((s) => orientOnAnchor(s.holder, cfg.orientation));
    toast(cfg.orientation === 'popup' ? 'Models pop up out of the page' : 'Models stand in front of the page');
  };
}

function openPageViewer(i) {
  const page = cfg.pages[i];
  // pause tracking while the full-screen viewer is open
  if (mindar?.controller) mindar.controller.stopProcessVideo();
  openViewer({
    title: page.title, text: page.text,
    build: () => buildModel(page),
    onClose: () => { if (mindar?.controller) mindar.controller.processVideo(mindar.video); },
  });
}

// ---------------------------------------------------------------- boot
(async () => {
  await Promise.all(cfg.pages.map(async (p) => { glbAvailable[p.modelUrl] = await exists(p.modelUrl); }));
})();

$('#start').onclick = () => startAR().catch((e) => { console.error(e); setStatus(''); toast(String(e.message || e), 5000); $('#intro').hidden = false; });
$('#read').onclick = () => current >= 0 && speak(cfg.pages[current].text);
$('#view3d').onclick = () => current >= 0 && openPageViewer(current);

const list = $('#preview-list');
cfg.pages.forEach((p, i) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = `🔍 ${p.title}`;
  b.onclick = () => openPageViewer(i);
  list.appendChild(b);
});
