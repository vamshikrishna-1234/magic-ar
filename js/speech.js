// Mode 1: a person giving a speech, standing life-size in your room.
//  - "AR mode" (Android Chrome, WebXR): detects the floor, tap to place, stays fixed in the room.
//  - "Camera mode" (iPhone + everything else): video over the live camera; drag/pinch to position,
//    optional gyro lock so the speaker stays put while you turn the phone.
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { glowTexture } from './models.js';
import { $, toast, exists, speak } from './ui.js';

const cfg = CONFIG.speech;
const chroma = { ...cfg.chroma };
let source = 'demo';          // 'demo' | 'saved' | 'file'
let fileURL = null;

// ---------------------------------------------------------------- chroma-key material
function chromaMaterial(map, keyOn) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      keyColor: { value: new THREE.Color().setStyle(chroma.color, THREE.LinearSRGBColorSpace) },
      similarity: { value: chroma.similarity },
      smoothness: { value: chroma.smoothness },
      spill: { value: chroma.spill },
      keyOn: { value: keyOn ? 1 : 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 keyColor;
      uniform float similarity, smoothness, spill, keyOn;
      varying vec2 vUv;
      vec2 toUV(vec3 c) {
        return vec2(c.r * -0.169 + c.g * -0.331 + c.b * 0.5 + 0.5,
                    c.r * 0.5 + c.g * -0.419 + c.b * -0.081 + 0.5);
      }
      void main() {
        vec4 c = texture2D(map, vUv);
        if (keyOn > 0.5) {
          float d = distance(toUV(c.rgb), toUV(keyColor)) - similarity;
          c.a = pow(clamp(d / smoothness, 0.0, 1.0), 1.5);
          float s = pow(clamp(d / spill, 0.0, 1.0), 1.5);
          float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
          c.rgb = mix(vec3(lum), c.rgb, s);
        }
        if (c.a < 0.03) discard;
        gl_FragColor = c;
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- demo speaker (no video needed)
function createPlaceholder() {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 1000;
  const g = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  const draw = (t) => {
    g.clearRect(0, 0, 600, 1000);
    // body
    g.fillStyle = '#f5f5f0';                                    // white kurta
    g.beginPath(); g.moveTo(190, 330); g.lineTo(410, 330); g.lineTo(440, 760); g.lineTo(160, 760); g.closePath(); g.fill();
    g.fillStyle = '#ff9933';                                    // saffron shawl
    g.beginPath(); g.moveTo(200, 330); g.lineTo(260, 330); g.lineTo(230, 640); g.lineTo(190, 640); g.closePath(); g.fill();
    g.fillStyle = '#138808';
    g.beginPath(); g.moveTo(340, 330); g.lineTo(400, 330); g.lineTo(410, 640); g.lineTo(370, 640); g.closePath(); g.fill();
    // gesturing arm
    const a = -0.9 + Math.sin(t * 2.1) * 0.45 + Math.sin(t * 5.3) * 0.1;
    g.save(); g.translate(400, 360); g.rotate(a);
    g.fillStyle = '#f5f5f0'; g.fillRect(0, -26, 170, 52);
    g.fillStyle = '#c98b5e'; g.beginPath(); g.arc(185, 0, 30, 0, Math.PI * 2); g.fill();
    g.restore();
    // head
    g.fillStyle = '#c98b5e'; g.beginPath(); g.ellipse(300, 250, 78, 92, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8e8e8'; g.beginPath(); g.ellipse(300, 185, 80, 42, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#222'; [270, 330].forEach((x) => { g.beginPath(); g.arc(x, 240, 7, 0, Math.PI * 2); g.fill(); });
    const mouth = 4 + Math.abs(Math.sin(t * 11)) * 14 * (Math.sin(t * 1.3) > -0.6 ? 1 : 0.1);
    g.fillStyle = '#5a1d1d'; g.beginPath(); g.ellipse(300, 290, 22, mouth, 0, 0, Math.PI * 2); g.fill();
    // podium
    g.fillStyle = '#6b3f22'; g.beginPath(); g.moveTo(120, 600); g.lineTo(480, 600); g.lineTo(450, 1000); g.lineTo(150, 1000); g.closePath(); g.fill();
    g.fillStyle = '#8a5530'; g.fillRect(100, 580, 400, 40);
    g.fillStyle = '#ffd166'; g.font = 'bold 44px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('DEMO SPEECH', 300, 720);
    g.font = '28px system-ui, sans-serif'; g.fillStyle = '#ffe8b0';
    g.fillText('Add your own video', 300, 790);
    g.fillText('in the app', 300, 830);
    g.fillStyle = '#333'; g.fillRect(292, 520, 16, 70); g.beginPath(); g.arc(300, 515, 16, 0, Math.PI * 2); g.fill();   // mic
    texture.needsUpdate = true;
  };
  draw(0);
  return { texture, aspect: 0.6, update: draw };
}

// ---------------------------------------------------------------- media + speaker object
let video = null, placeholder = null, speaker = null, material = null;

/** Must be called directly from a click handler (autoplay with sound needs a user gesture). */
function startMedia() {
  if (source === 'demo') {
    placeholder = createPlaceholder();
    return Promise.resolve();
  }
  video = document.createElement('video');
  video.src = source === 'file' ? fileURL : cfg.videoUrl;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.crossOrigin = 'anonymous';
  const p = video.play().catch((e) => { console.warn(e); toast('Tap ▶ to start the video'); });
  return Promise.all([p, video.readyState >= 1 ? null : new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }))]);
}

function buildSpeaker() {
  let tex, aspect, keyOn;
  if (placeholder) {
    tex = placeholder.texture; aspect = placeholder.aspect; keyOn = false;
  } else {
    tex = new THREE.VideoTexture(video);
    aspect = (video.videoWidth || 9) / (video.videoHeight || 16);
    keyOn = chroma.enabled;
  }
  const H = cfg.heightMeters;
  const geo = new THREE.PlaneGeometry(H * aspect, H);
  geo.translate(0, H / 2, 0);                      // bottom edge on the floor
  material = chromaMaterial(tex, keyOn);
  const plane = new THREE.Mesh(geo, material);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 32),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  shadow.scale.set(Math.max(1, aspect * 1.6), 0.6, 1);
  speaker = new THREE.Group();
  speaker.add(shadow, plane);
  return speaker;
}

function onPlaced() {
  if (video) { video.currentTime = 0; video.play().catch(() => {}); }
  if (placeholder) speak('Namaste! This is a demo of a leader giving a speech, right here in your home, using augmented reality.');
}

// ---------------------------------------------------------------- shared HUD
let scale = 1, extraYaw = 0, baseYaw = 0;
function applyTransform() {
  if (!speaker) return;
  speaker.scale.setScalar(scale);
  speaker.rotation.y = baseYaw + extraYaw;
}
function wireHud(exitFn, moveFn) {
  $('#play').onclick = () => {
    if (!video) { speak('This is the demo speaker. Choose your own video on the start screen.'); return; }
    if (video.paused) video.play(); else video.pause();
  };
  $('#restart').onclick = () => { if (video) { video.currentTime = 0; video.play(); } else onPlaced(); };
  $('#bigger').onclick = () => { scale = Math.min(3, scale * 1.12); applyTransform(); };
  $('#smaller').onclick = () => { scale = Math.max(0.2, scale / 1.12); applyTransform(); };
  $('#rotate').onclick = () => { extraYaw += Math.PI / 8; applyTransform(); };
  $('#move').hidden = !moveFn;
  if (moveFn) $('#move').onclick = moveFn;
  $('#exit').onclick = exitFn;
  $('#key-sim').value = chroma.similarity;
  $('#key-sim').oninput = (e) => { chroma.similarity = +e.target.value; if (material) material.uniforms.similarity.value = chroma.similarity; };
  $('#key-row').hidden = !video || !chroma.enabled;
  $('#hud').hidden = false;
}

// ---------------------------------------------------------------- AR mode (WebXR)
async function startXR() {
  const overlay = $('#overlay');
  const mediaReady = startMedia();
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'light-estimation'],
      domOverlay: { root: overlay },
    });
  } catch (e) {
    toast('AR session could not start. Try Camera mode.', 4000);
    console.error(e);
    return;
  }
  await mediaReady;
  $('#intro').hidden = true;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  document.body.appendChild(renderer.domElement);
  await renderer.xr.setSession(session);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);
  buildSpeaker();
  speaker.visible = false;
  scene.add(speaker);

  const viewerSpace = await session.requestReferenceSpace('viewer');
  const hitSource = await session.requestHitTestSource({ space: viewerSpace });
  let placing = true;
  $('#xr-hint').hidden = false;
  $('#xr-hint').textContent = 'Move your phone slowly to find the floor, then tap to place';

  // taps on our buttons must not also place the speaker
  overlay.querySelectorAll('button, input').forEach((el) => el.addEventListener('beforexrselect', (e) => e.preventDefault()));

  const controller = renderer.xr.getController(0);
  scene.add(controller);
  controller.addEventListener('select', () => {
    if (!placing || !reticle.visible) return;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    reticle.matrix.decompose(p, q, s);
    speaker.position.copy(p);
    const cam = new THREE.Vector3().setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
    baseYaw = Math.atan2(cam.x - p.x, cam.z - p.z);   // face the viewer
    applyTransform();
    speaker.visible = true;
    placing = false;
    reticle.visible = false;
    $('#xr-hint').hidden = true;
    onPlaced();
  });

  const exit = () => session.end();
  session.addEventListener('end', () => {
    renderer.setAnimationLoop(null);
    video?.pause();
    renderer.domElement.remove();
    location.reload();
  });
  wireHud(exit, () => { placing = true; $('#xr-hint').hidden = false; $('#xr-hint').textContent = 'Tap the floor to move the speaker'; });

  let t = 0;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop((time, frame) => {
    t += clock.getDelta();
    placeholder?.update(t);
    if (frame && placing) {
      const hits = frame.getHitTestResults(hitSource);
      if (hits.length) {
        const pose = hits[0].getPose(renderer.xr.getReferenceSpace());
        reticle.visible = true;
        reticle.matrix.fromArray(pose.transform.matrix);
      } else reticle.visible = false;
    }
    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------- Camera mode (works everywhere)
async function startCameraMode() {
  const mediaReady = startMedia();
  // iOS needs explicit permission for the gyro, requested from the click
  let gyroAllowed = false;
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { gyroAllowed = (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch { /* denied */ }
  } else gyroAllowed = 'DeviceOrientationEvent' in window;
  await mediaReady;
  $('#intro').hidden = true;

  const camVideo = $('#camera');
  try {
    camVideo.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    await camVideo.play();
  } catch (e) {
    console.warn(e);
    toast('No camera available. Showing the speaker on a plain background.', 4000);
    document.body.classList.add('no-camera');
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.className = 'overlay-canvas';
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 50);
  camera.rotation.order = 'YXZ';
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  buildSpeaker();
  const EYE = 1.45;                               // phone held at roughly eye height
  speaker.position.set(0, -EYE, -3.2);
  scene.add(speaker);
  applyTransform();
  onPlaced();

  // --- gyro: rotate the virtual camera with the phone so the speaker stays put in the room
  let gyroOn = false, alpha0 = null, orient = null;
  const zee = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const euler = new THREE.Euler(), q0 = new THREE.Quaternion();
  addEventListener('deviceorientation', (e) => { orient = e; });
  const gyroBtn = $('#gyro');
  gyroBtn.hidden = !gyroAllowed;
  gyroBtn.onclick = () => {
    gyroOn = !gyroOn;
    alpha0 = null;
    gyroBtn.classList.toggle('on', gyroOn);
    if (!gyroOn) camera.quaternion.identity();
    toast(gyroOn ? 'Locked in place: turn your phone to look around' : 'Lock off: drag to move the speaker');
  };

  // --- touch: drag to move (left/right, nearer/farther), pinch to resize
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
      const k = Math.hypot(speaker.position.x, speaker.position.z) / innerHeight * 1.2;
      // move relative to where the virtual camera is looking
      const yaw = camera.rotation.y;
      const dx = (cur.x - prev.x) * k, dz = (cur.y - prev.y) * k * 2.2;
      speaker.position.x += dx * Math.cos(yaw) + dz * Math.sin(yaw);
      speaker.position.z += -dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const d = Math.hypot(speaker.position.x, speaker.position.z);
      if (d < 1) speaker.position.multiplyScalar(1 / d);
    }
  });
  const up = (e) => pts.delete(e.pointerId);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);

  wireHud(() => location.reload(), null);

  let t = 0;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    t += clock.getDelta();
    placeholder?.update(t);
    if (gyroOn && orient && orient.alpha !== null) {
      if (alpha0 === null) alpha0 = orient.alpha;
      const d2r = THREE.MathUtils.DEG2RAD;
      const screenAngle = (screen.orientation?.angle ?? window.orientation ?? 0) * d2r;
      euler.set(orient.beta * d2r, (orient.alpha - alpha0) * d2r, -orient.gamma * d2r, 'YXZ');
      camera.quaternion.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screenAngle));
    }
    // keep the speaker turned towards the viewer
    baseYaw = Math.atan2(-speaker.position.x, -speaker.position.z);
    applyTransform();
    renderer.render(scene, camera);
  });
}

// ---------------------------------------------------------------- intro screen
function setSource(s) {
  source = s;
  document.querySelectorAll('[data-src]').forEach((b) => b.classList.toggle('on', b.dataset.src === s));
  $('#key-options').hidden = s === 'demo';
}

(async () => {
  if (await exists(cfg.videoUrl)) {
    $('[data-src="saved"]').hidden = false;
    $('[data-src="saved"]').textContent = `🎬 ${cfg.title}`;
    setSource('saved');
  } else setSource('demo');

  let xrOK = false;
  try { xrOK = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-ar'); } catch { /* no xr */ }
  $('#start-xr').hidden = !xrOK;
  $('#xr-note').textContent = xrOK
    ? 'AR mode finds your floor and keeps the speaker fixed in the room.'
    : 'Full AR floor placement needs Android + Chrome. Camera mode works on this device.';
})();

document.querySelectorAll('[data-src]').forEach((b) => { b.onclick = () => setSource(b.dataset.src); });
$('#file').onchange = (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  if (fileURL) URL.revokeObjectURL(fileURL);
  fileURL = URL.createObjectURL(f);
  $('[data-src="file"]').hidden = false;
  $('[data-src="file"]').textContent = `📁 ${f.name.slice(0, 28)}`;
  setSource('file');
};
$('#key-on').checked = chroma.enabled;
$('#key-on').onchange = (e) => { chroma.enabled = e.target.checked; };
$('#key-color').value = chroma.color;
$('#key-color').oninput = (e) => { chroma.color = e.target.value; };
$('#start-xr').onclick = () => startXR();
$('#start-cam').onclick = () => startCameraMode();
