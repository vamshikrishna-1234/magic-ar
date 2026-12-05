// Storybook: scan a story picture and the page comes alive as a narrated video, right on the page.
import * as THREE from 'three';
import { MindARThree } from 'mindar-image-three';
import { STORIES } from './content.js';
import { getTargetSrc } from './targets.js';
import { openedFromQR, soundOnFirstTap, startScanTips, $, setStatus, toast } from './ui.js';

const TARGET = { name: 'stories', version: '1', images: STORIES.map((s) => s.image) };
const videos = STORIES.map((s) => {
  const v = document.createElement('video');
  v.src = s.video;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'metadata';
  v.crossOrigin = 'anonymous';
  return v;
});
let current = -1;
let mindar;

function controlsFor(i) {
  current = i;
  const s = STORIES[i];
  $('#story-title').textContent = `${i + 1}. ${s.title}`;
  $('#story-bar').hidden = false;
}
function playPauseIcon() {
  const v = videos[current];
  $('#pp').textContent = v && !v.paused ? '⏸' : '▶';
}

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

  const slots = STORIES.map((s, i) => {
    const anchor = mindar.addAnchor(i);
    const tex = new THREE.VideoTexture(videos[i]);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0 });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, s.aspect), mat);
    plane.position.z = 0.002;
    anchor.group.add(plane);
    // thin golden border so it's clear the picture is "alive"
    const border = new THREE.Mesh(new THREE.PlaneGeometry(1.03, s.aspect + 0.03), new THREE.MeshBasicMaterial({ color: 0xffc94d }));
    border.position.z = 0.001;
    anchor.group.add(border);
    let lostTimer;
    const slot = { mat, visible: false };
    anchor.onTargetFound = () => {
      clearTimeout(lostTimer);
      slot.visible = true;
      $('#scan-hint').hidden = true;
      videos.forEach((v, j) => { if (j !== i) v.pause(); });
      controlsFor(i);
      if (videos[i].ended) videos[i].currentTime = 0;
      videos[i].play().catch(() => toast('Tap ▶ to play'));
      playPauseIcon();
    };
    anchor.onTargetLost = () => {
      slot.visible = false;
      lostTimer = setTimeout(() => { videos[i].pause(); playPauseIcon(); $('#scan-hint').hidden = false; }, 900);
    };
    videos[i].onended = () => { playPauseIcon(); toast(i < STORIES.length - 1 ? '📖 Turn the page for the next story!' : '🙏 The End. Thank you for reading!', 3500); };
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
    slots.forEach((s) => { s.mat.opacity += ((s.visible ? 1 : 0) - s.mat.opacity) * Math.min(1, dt * 5); });
    renderer.render(scene, camera);
  });
}

// iPhone only lets videos play with sound if they were started from a tap. Unlock them all on the first tap.
function unlockVideos() {
  videos.forEach((v) => { const p = v.play(); if (p) p.then(() => v.pause()).catch(() => {}); });
}

const launch = () => startAR().catch((e) => { console.error(e); setStatus(''); toast(String(e.message || e), 5000); $('#intro').hidden = false; });
$('#start').onclick = () => { unlockVideos(); launch(); };
// Printed QR → camera opens straight away. Videos play muted until the first tap (phones block sound before a tap).
if (openedFromQR) {
  videos.forEach((v) => { v.muted = true; });
  soundOnFirstTap(() => videos.forEach((v) => { v.muted = false; }));
  launch();
}
$('#pp').onclick = () => { const v = videos[current]; if (!v) return; if (v.paused) v.play(); else v.pause(); playPauseIcon(); };
$('#replay').onclick = () => { const v = videos[current]; if (!v) return; v.currentTime = 0; v.play(); playPauseIcon(); };
$('#full').onclick = () => openPlayer(current);

// ---------------------------------------------------------------- plain video player (no camera / full screen)
function openPlayer(i) {
  if (i < 0) return;
  videos.forEach((v) => v.pause());
  const s = STORIES[i];
  const wrap = document.createElement('div');
  wrap.className = 'viewer player';
  wrap.innerHTML = `
    <div class="viewer-bar"><strong>${i + 1}. ${s.title}</strong><span class="spacer"></span>
      <button class="btn small primary" data-act="close">✕ Close</button></div>
    <video src="${s.video}" controls playsinline autoplay></video>
    <p class="moral">✨ ${s.moral}</p>`;
  document.body.appendChild(wrap);
  wrap.querySelector('[data-act=close]').onclick = () => { wrap.querySelector('video').pause(); wrap.remove(); };
}

const list = $('#preview-list');
STORIES.forEach((s, i) => {
  const b = document.createElement('button');
  b.className = 'story-item';
  b.innerHTML = `<img src="${s.image}" alt=""><span><b>${i + 1}. ${s.title}</b><small>${s.summary}</small></span>`;
  b.onclick = () => openPlayer(i);
  list.appendChild(b);
});
