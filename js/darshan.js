// Ghar Darshan (markerless): the God appears in your room without any card, photo or QR code,
// the Abhishekam happens there, then the blessing. This is "instant tracking", the markerless mode of
// commercial WebAR platforms (e.g. a leader giving a speech in your room).
//  - "Place in my room" (Android Chrome, WebXR): finds the floor or a table; tap to place; stays fixed in the room.
//  - "Start darshan" (iPhone and everything else): the shrine stands in front of you over the live camera;
//    the gyro keeps it in place while you turn the phone; drag to move it, −/＋ or pinch to resize.
import * as THREE from 'three';
import { GODS } from './content.js';
import { AbhishekamRig, STAGES } from './abhishekam-rig.js';
import { audioCtx } from './audio.js';
import { glowTexture } from './models.js';
import { $, toast, addLights } from './ui.js';

const PHOTO_W = 0.62;   // metres: a large framed picture standing on a small altar
const ALTAR_H = 0.42;
const BORDER = 0.035;
const EYE = 1.15;       // camera mode: eye height of a devotee sitting before the altar

let god = GODS.find((g) => g.id === new URLSearchParams(location.search).get('god')) || GODS[0];
const voice = new Audio();   // spoken blessing (unlocked by the Start tap, needed on iPhone)
voice.preload = 'auto';
let muted = false;

// ---------------------------------------------------------------- God picker + share
function pickGod(g) {
  god = g;
  document.querySelectorAll('#god-list button').forEach((b) => b.classList.toggle('on', b.dataset.id === g.id));
  history.replaceState(null, '', `?god=${g.id}`);
}
GODS.forEach((g) => {
  const b = document.createElement('button');
  b.className = 'btn small';
  b.dataset.id = g.id;
  b.innerHTML = `<img src="${g.image}" alt="" style="width:34px;height:46px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:6px">${g.name}`;
  b.onclick = () => pickGod(g);
  $('#god-list').appendChild(b);
});
pickGod(god);

// The link itself is the product here: send it on WhatsApp, no print needed.
$('#share').onclick = async () => {
  const url = `${location.origin}${location.pathname}?god=${god.id}`;
  const text = `🙏 ${god.name}: abhishekam darshan in your own home. Open the link, tap Start and look around your room:`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Ghar Darshan', text, url }); } catch { /* cancelled */ }
    return;
  }
  location.href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
};

// ---------------------------------------------------------------- stage UI
function showStage(st, i) {
  const el = $('#stage');
  el.textContent = st.label;
  el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  $('#progress').style.width = `${((i + 1) / STAGES.length) * 100}%`;
}
function showDone() {
  const card = $('#done-card');
  card.querySelector('.name').textContent = god.name;
  card.querySelector('.msg').textContent = god.blessing;
  card.hidden = false;
  navigator.vibrate?.([60, 60, 120]);
}
function hint(text) {
  const h = $('#xr-hint');
  h.textContent = text;
  h.hidden = !text;
}
function unlockAudio() {
  audioCtx();
  voice.src = god.audio;
  voice.play().then(() => voice.pause()).catch(() => {});
}

// ---------------------------------------------------------------- the shrine: altar + framed picture + abhishekam
let shrine, altar, pic, rig;
function buildShrine() {
  const tex = new THREE.TextureLoader().load(god.image);
  tex.colorSpace = THREE.SRGBColorSpace;
  rig = new AbhishekamRig(god, tex, { withPhoto: true, voice, onStage: showStage, onDone: showDone });
  const H = PHOTO_W * god.aspect;
  shrine = new THREE.Group();

  // low wooden altar with a red cloth
  altar = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3218, roughness: 0.8 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x9b1020, roughness: 0.9, side: THREE.DoubleSide });
  const top = new THREE.Mesh(new THREE.BoxGeometry(PHOTO_W + 0.3, 0.05, 0.45), wood);
  top.position.y = ALTAR_H - 0.025;
  altar.add(top);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, ALTAR_H - 0.05, 0.05), wood);
    leg.position.set(x * (PHOTO_W / 2 + 0.1), (ALTAR_H - 0.05) / 2, z * 0.17);
    altar.add(leg);
  }
  const clothTop = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO_W + 0.34, 0.47), cloth);
  clothTop.rotation.x = -Math.PI / 2;
  clothTop.position.y = ALTAR_H + 0.001;
  const drape = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO_W + 0.34, 0.2), cloth);
  drape.position.set(0, ALTAR_H - 0.1, 0.236);
  altar.add(clothTop, drape);
  shrine.add(altar);

  // framed picture standing on the altar, leaning back a little; the abhishekam rig is the picture
  pic = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xb8862b, metalness: 0.6, roughness: 0.35 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(PHOTO_W + 2 * BORDER, H + 2 * BORDER, 0.02), wood);
  back.position.z = -0.012;
  pic.add(back);
  [[PHOTO_W + 2 * BORDER, BORDER, 0, H / 2 + BORDER / 2], [PHOTO_W + 2 * BORDER, BORDER, 0, -H / 2 - BORDER / 2],
    [BORDER, H, -PHOTO_W / 2 - BORDER / 2, 0], [BORDER, H, PHOTO_W / 2 + BORDER / 2, 0]].forEach(([w, h, x, y]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), gold);
    m.position.set(x, y, -0.014);           // front face flush with the photo
    pic.add(m);
  });
  rig.group.scale.setScalar(PHOTO_W);
  pic.add(rig.group);
  pic.rotation.x = -0.05;
  shrine.add(pic);
  setOnTable(false);

  // soft contact shadow
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 32),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  shadow.scale.set(1.1, 0.6, 1);
  shrine.add(shadow);
  return shrine;
}
/** On the floor the picture stands on the altar; on a table it stands directly on the table, smaller. */
function setOnTable(onTable) {
  const H = PHOTO_W * god.aspect;
  altar.visible = !onTable;
  pic.position.set(0, (onTable ? 0 : ALTAR_H) + BORDER + H / 2 + 0.005, onTable ? 0 : -0.08);
  scale = onTable ? 0.55 : 1;
  applyTransform();
}

// ---------------------------------------------------------------- shared HUD
let scale = 1, baseYaw = 0;
function applyTransform() {
  if (!shrine) return;
  shrine.scale.setScalar(scale);
  shrine.rotation.y = baseYaw;
}
function wireHud(exitFn, moveFn) {
  $('#title').textContent = god.name;
  $('#again').onclick = () => { $('#done-card').hidden = true; rig.restart(); };
  $('#skip').onclick = () => rig.skipToBlessing();
  $('#bigger').onclick = () => { scale = Math.min(3, scale * 1.12); applyTransform(); };
  $('#smaller').onclick = () => { scale = Math.max(0.2, scale / 1.12); applyTransform(); };
  $('#mute').onclick = () => {
    muted = !muted;
    const c = audioCtx();
    if (muted) c.suspend(); else c.resume();
    voice.muted = muted;
    $('#mute').textContent = muted ? '🔇' : '🔊';
  };
  $('#move').hidden = !moveFn;
  if (moveFn) $('#move').onclick = moveFn;
  $('#exit').onclick = exitFn;
  $('#close-done').onclick = () => { $('#done-card').hidden = true; };
  $('#hud').hidden = false;
}

// ---------------------------------------------------------------- Place in my room (WebXR, Android Chrome)
async function startXR() {
  unlockAudio();
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'light-estimation'],
      domOverlay: { root: $('#overlay') },
    });
  } catch (e) {
    console.error(e);
    toast('AR could not start here. Use "Start darshan" instead.', 4000);
    return;
  }
  $('#intro').hidden = true;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  document.body.appendChild(renderer.domElement);
  await renderer.xr.setSession(session);

  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera();
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);
  buildShrine();
  shrine.visible = false;
  scene.add(shrine);

  const viewerSpace = await session.requestReferenceSpace('viewer');
  const hitSource = await session.requestHitTestSource({ space: viewerSpace });
  let placing = true;
  hint('Move your phone slowly to find the floor or a table, then tap to place the God');

  // taps on our buttons must not also place the shrine
  $('#overlay').querySelectorAll('button, a').forEach((el) => el.addEventListener('beforexrselect', (e) => e.preventDefault()));

  const controller = renderer.xr.getController(0);
  scene.add(controller);
  controller.addEventListener('select', () => {
    if (!placing || !reticle.visible) return;
    const p = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
    const cam = new THREE.Vector3().setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
    shrine.position.copy(p);
    setOnTable(cam.y - p.y < 1.0);          // surface well above the floor: it's a table
    baseYaw = Math.atan2(cam.x - p.x, cam.z - p.z);   // face the viewer
    applyTransform();
    const first = !shrine.visible;
    shrine.visible = true;
    placing = false;
    reticle.visible = false;
    hint('');
    if (first) rig.play();
  });

  session.addEventListener('end', () => {
    renderer.setAnimationLoop(null);
    location.reload();
  });
  wireHud(() => session.end(), () => { placing = true; hint('Tap the floor or a table to move the God'); });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop((time, frame) => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (frame && placing) {
      const hits = frame.getHitTestResults(hitSource);
      if (hits.length) {
        reticle.visible = true;
        reticle.matrix.fromArray(hits[0].getPose(renderer.xr.getReferenceSpace()).transform.matrix);
      } else reticle.visible = false;
    }
    rig.update(dt);
    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------- Start darshan (camera + gyro, works everywhere)
async function startCameraMode() {
  unlockAudio();
  // iPhone asks for gyro permission; it must be requested from the tap
  let gyroAllowed = false;
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { gyroAllowed = (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch { /* denied */ }
  } else gyroAllowed = 'DeviceOrientationEvent' in window;
  $('#intro').hidden = true;

  const camVideo = $('#camera');
  try {
    camVideo.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    await camVideo.play();
  } catch (e) {
    console.warn(e);
    toast('No camera available. Showing the darshan on a plain background.', 4000);
    document.body.classList.add('no-camera');
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.className = 'overlay-canvas';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 50);
  camera.rotation.order = 'YXZ';
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  buildShrine();
  shrine.position.set(0, -EYE, -2.0);
  scene.add(shrine);
  applyTransform();
  rig.play();

  // gyro: rotate the virtual camera with the phone so the shrine stays put in the room
  let gyroOn = gyroAllowed, alpha0 = null, orient = null;
  const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const euler = new THREE.Euler(), q0 = new THREE.Quaternion();
  addEventListener('deviceorientation', (e) => { orient = e; });
  const gyroBtn = $('#gyro');
  gyroBtn.hidden = !gyroAllowed;
  gyroBtn.classList.toggle('on', gyroOn);
  gyroBtn.onclick = () => {
    gyroOn = !gyroOn;
    alpha0 = null;
    gyroBtn.classList.toggle('on', gyroOn);
    if (!gyroOn) camera.quaternion.identity();
    toast(gyroOn ? 'Locked in your room: turn your phone to look around' : 'Lock off: drag to move the God');
  };

  // touch: drag to move (left/right, nearer/farther), pinch to resize
  const pts = new Map();
  let pinch0 = 0, scale0 = 1;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); scale0 = scale; }
  });
  el.addEventListener('pointermove', (e) => {
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pts.set(e.pointerId, cur);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      scale = Math.min(3, Math.max(0.2, scale0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch0));
      applyTransform();
    } else if (pts.size === 1) {
      const k = Math.hypot(shrine.position.x, shrine.position.z) / innerHeight * 1.2;
      const yaw = camera.rotation.y;
      const dx = (cur.x - prev.x) * k, dz = (cur.y - prev.y) * k * 2.2;
      shrine.position.x += dx * Math.cos(yaw) + dz * Math.sin(yaw);
      shrine.position.z += -dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const d = Math.hypot(shrine.position.x, shrine.position.z);
      if (d < 1) shrine.position.multiplyScalar(1 / d);
    }
  });
  const up = (e) => pts.delete(e.pointerId);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  wireHud(() => location.reload(), null);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (gyroOn && orient && orient.alpha !== null) {
      if (alpha0 === null) alpha0 = orient.alpha;
      const d2r = THREE.MathUtils.DEG2RAD;
      const screenAngle = (screen.orientation?.angle ?? window.orientation ?? 0) * d2r;
      euler.set(orient.beta * d2r, (orient.alpha - alpha0) * d2r, -orient.gamma * d2r, 'YXZ');
      camera.quaternion.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screenAngle));
    }
    baseYaw = Math.atan2(-shrine.position.x, -shrine.position.z);   // keep facing the viewer
    applyTransform();
    rig.update(dt);
    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------- intro
(async () => {
  let xrOK = false;
  try { xrOK = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-ar'); } catch { /* no WebXR */ }
  $('#start-xr').hidden = !xrOK;
  $('#start-cam').classList.toggle('primary', !xrOK);
  $('#xr-note').textContent = xrOK
    ? '"Place in my room" finds your floor or a table and keeps the God fixed there.'
    : 'The God appears in front of you in the camera view. Turn your phone: the God stays in place in your room.';
})();
$('#start-xr').onclick = () => startXR();
$('#start-cam').onclick = () => startCameraMode();
