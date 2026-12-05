// Scan a God photo (card / album / poster): Abhishekam happens on the photo, then the God blesses you.
import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { GODS } from './content.js';
import { AbhishekamRig, STAGES } from './abhishekam-rig.js';
import { getTargetSrc } from './targets.js';
import { audioCtx } from './audio.js';
import { openedFromQR, soundOnFirstTap, startScanTips, $, setStatus, toast, addLights, openViewer } from './ui.js';

const TARGET = { name: 'gods', version: '1', images: GODS.map((g) => g.image) };
const loader = new THREE.TextureLoader();
const textures = {};
function photoTexture(god) {
  if (!textures[god.id]) {
    textures[god.id] = loader.load(god.image);
    textures[god.id].colorSpace = THREE.SRGBColorSpace;
  }
  return textures[god.id];
}

const voice = new Audio();         // spoken blessing (unlocked on the first tap for iPhone)
voice.preload = 'auto';
let muted = false;

function showStage(st, i) {
  const el = $('#stage');
  el.textContent = st.label;
  el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  $('#progress').style.width = `${((i + 1) / STAGES.length) * 100}%`;
}
function showDone(god) {
  const card = $('#done-card');
  card.querySelector('.name').textContent = god.name;
  card.querySelector('.msg').textContent = god.blessing;
  card.hidden = false;
  navigator.vibrate?.([60, 60, 120]);
}

function makeRig(god, withPhoto = false) {
  return new AbhishekamRig(god, photoTexture(god), {
    withPhoto,
    voice,
    onStage: showStage,
    onDone: () => showDone(god),
  });
}

// ---------------------------------------------------------------- AR
let mindar, active = null;
async function startAR() {
  $('#intro').hidden = true;
  setStatus('Preparing…');
  const src = await getTargetSrc(TARGET, (p) => setStatus(`Preparing… ${Math.round(p)}%`));
  setStatus('Starting camera…');
  mindar = new MindARThree({
    container: $('#ar'), imageTargetSrc: src, maxTrack: 1,
    uiLoading: 'no', uiScanning: 'no', filterMinCF: 0.0001, filterBeta: 0.001,
  });
  const { renderer, scene, camera } = mindar;
  addLights(scene);
  const rigs = GODS.map((god, i) => {
    const anchor = mindar.addAnchor(i);
    let rig = null, lostTimer;
    anchor.onTargetFound = () => {
      clearTimeout(lostTimer);
      $('#scan-hint').hidden = true;
      if (!rig) { rig = makeRig(god); anchor.group.add(rig.group); slot.rig = rig; }
      if (active && active !== rig) active.pause();
      active = rig;
      $('#title').textContent = god.name;
      $('#hud').hidden = false;
      rig.play();
    };
    anchor.onTargetLost = () => {
      lostTimer = setTimeout(() => {
        rig?.pause();
        $('#scan-hint').hidden = false;
      }, 700);
    };
    const slot = { rig: null };
    return slot;
  });

  try {
    await mindar.start();
  } catch (e) {
    console.error(e);
    setStatus('');
    toast('Camera could not start. Please allow camera access.', 5000);
    $('#intro').hidden = false;
    return;
  }
  setStatus('');
  $('#scan-hint').hidden = false;
  startScanTips();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    rigs.forEach((s) => s.rig?.update(dt));
    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------- buttons
function unlockAudio() {
  audioCtx();
  if (!voice.src) voice.src = GODS[0].audio;
  voice.play().then(() => voice.pause()).catch(() => {});
}
const launch = () => startAR().catch((e) => { console.error(e); setStatus(''); toast(String(e.message || e), 5000); $('#intro').hidden = false; });
$('#start').onclick = () => { unlockAudio(); launch(); };
// Printed QR → camera opens straight away, so the same pointing lands on the photo (one scan, no Start button).
if (openedFromQR) { soundOnFirstTap(unlockAudio); launch(); }
$('#again').onclick = () => { $('#done-card').hidden = true; active?.restart(); };
$('#skip').onclick = () => active?.skipToBlessing();
$('#mute').onclick = () => {
  muted = !muted;
  const c = audioCtx();
  if (muted) c.suspend(); else c.resume();
  voice.muted = muted;
  $('#mute').textContent = muted ? '🔇' : '🔊';
};
$('#close-done').onclick = () => { $('#done-card').hidden = true; };

// preview without a camera: pick a God
const list = $('#preview-list');
GODS.forEach((god) => {
  const b = document.createElement('button');
  b.className = 'btn small';
  b.innerHTML = `<img src="${god.image}" alt="" style="width:34px;height:46px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:6px">${god.name}`;
  b.onclick = () => {
    unlockAudio();
    openViewer({
      title: god.name,
      autoRotate: false,
      front: true,
      build: () => {
        const rig = makeRig(god, true);
        active = rig;
        rig.play();
        return { group: rig.group, update: (dt) => rig.update(dt), dispose: () => rig.dispose() };
      },
      onClose: () => { $('#stage').hidden = true; $('#done-card').hidden = true; active = null; },
    });
  };
  list.appendChild(b);
});
