// The Abhishekam sequence, drawn exactly on top of a God photo.
// Coordinates: the photo lies in the XY plane, centred at the origin, width 1, height = aspect;
// +Z points out of the photo towards the viewer (same as a MindAR anchor).
import * as THREE from 'three';
import { glowSprite, glowTexture, labelSprite } from './models.js';
import { bell, conch, omDrone, pourSound } from './audio.js';
import { clamp01, smooth, easeOutBack } from './ui.js';

export const STAGES = [
  { key: 'shankha', label: '🐚 Shankha Naad', dur: 2.6 },
  { key: 'jala', label: '💧 Jala Abhishekam · Holy water', color: '#bfe3ff', dens: 0.22, dur: 5 },
  { key: 'ksheera', label: '🥛 Ksheera Abhishekam · Milk', color: '#fbf9f2', dens: 0.74, dur: 5 },
  { key: 'dadhi', label: '🍶 Dadhi Abhishekam · Curd', color: '#f4eedb', dens: 0.76, dur: 4.5 },
  { key: 'madhu', label: '🍯 Madhu Abhishekam · Honey', color: '#d98b1c', dens: 0.68, dur: 4.5 },
  { key: 'haridra', label: '🌼 Haridra Abhishekam · Turmeric', color: '#ffc414', dens: 0.72, dur: 4.5 },
  { key: 'chandana', label: '🪵 Chandana Abhishekam · Sandalwood', color: '#eec48a', dens: 0.68, dur: 4.5 },
  { key: 'pushpa', label: '🌸 Pushpa Archana · Flowers', dur: 5.5 },
  { key: 'aarti', label: '🪔 Mangala Aarti', dur: 7 },
  { key: 'ashirvad', label: '🙏 Ashirvad · Blessings', dur: 9 },
];
const LIQUIDS = STAGES.filter((s) => s.color);
const TOTAL = STAGES.reduce((a, s) => a + s.dur, 0);
const linColor = (hex) => new THREE.Color().setStyle(hex);   // converts sRGB hex -> linear working space

// ---------------------------------------------------------------- liquid shader
const liquidVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const liquidFrag = /* glsl */`
  uniform sampler2D photo; uniform vec2 head; uniform float aspect, time, w0, spread, drain;
  uniform vec3 colA, colB; uniform float frontA, frontB, opA, opB, densA, densB;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }
  float wet(vec2 uv, float front){
    if (front <= 0.0) return 0.0;
    float d = (head.y - uv.y) * aspect;                     // distance below the head (in width units)
    float dx = uv.x - head.x;
    float n = fbm(vec2(uv.x * 9.0, uv.y * 2.5));
    float cap = smoothstep(w0 * 1.1, w0 * 0.7, length(vec2(dx, (uv.y - head.y) * aspect))) * smoothstep(0.0, 0.03, front);
    float w = w0 + max(d, 0.0) * spread * (0.6 + 0.8 * n);
    float side = smoothstep(w, w * 0.8, abs(dx + (n - 0.5) * 0.05));
    float drip = fbm(vec2(uv.x * 38.0, 3.7));
    float f = front * (0.7 + drip * 0.7);
    float down = smoothstep(f, f - 0.025, d) * step(0.0, d);
    return max(cap, side * down);
  }
  void main(){
    float mA = wet(vUv, frontA) * opA;
    float mB = wet(vUv, frontB) * opB;
    float m = max(mA, mB) * (1.0 - drain);
    if (m < 0.01) discard;
    float k = clamp(mB / max(max(mA, mB), 1e-3), 0.0, 1.0);
    vec3 col = mix(colA, colB, k);
    float dens = mix(densA, densB, k);
    float flow = fbm(vec2(vUv.x * 22.0, vUv.y * 5.0 + time * 1.6));
    vec2 refr = vec2((flow - 0.5) * 0.01, 0.0);
    vec3 base = texture2D(photo, vUv + refr).rgb;
    float spec = pow(smoothstep(0.5, 0.85, flow), 3.0) * 0.55;
    gl_FragColor = vec4(mix(base, col, dens) + spec, m);
    #include <colorspace_fragment>
  }`;

// ---------------------------------------------------------------- props
function makeKalash() {
  const g = new THREE.Group();
  const copper = new THREE.MeshStandardMaterial({ color: 0xc8733a, metalness: 0.85, roughness: 0.28, emissive: 0x2a0d00 });
  const pts = [[0, 0], [0.05, 0.005], [0.085, 0.04], [0.095, 0.08], [0.085, 0.12], [0.05, 0.15], [0.038, 0.17], [0.045, 0.19], [0.058, 0.205], [0.052, 0.21]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), copper);
  body.material.side = THREE.DoubleSide;
  g.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.006, 8, 36), new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.9, roughness: 0.25 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.08;
  g.add(band);
  const tilak = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: 0xd00018 }));
  tilak.position.set(0, 0.085, 0.096);
  g.add(tilak);
  const mouth = new THREE.Object3D();          // where liquid leaves the vessel
  mouth.position.set(0.055, 0.205, 0);
  g.add(mouth);
  g.userData.mouth = mouth;
  return g;
}

function makeDiya() {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xe0a83a, metalness: 0.9, roughness: 0.3 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.008, 32), brass);
  g.add(plate);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), brass);
  bowl.material.side = THREE.DoubleSide;
  bowl.position.y = 0.04;
  bowl.scale.set(1, 0.7, 1);
  g.add(bowl);
  const flame = new THREE.Group();
  flame.position.set(0, 0.07, 0);
  const outer = glowSprite(0xff7a1a, 0.12);
  const inner = glowSprite(0xfff1a8, 0.055);
  inner.position.y = -0.005;
  flame.add(outer, inner);
  g.add(flame);
  const light = new THREE.PointLight(0xff9a3c, 1.2, 0, 0);
  light.position.y = 0.08;
  g.add(light);
  g.userData = { flame, outer, light };
  return g;
}

let raysTex;
function raysTexture() {
  if (raysTex) return raysTex;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.translate(256, 256);
  for (let i = 0; i < 24; i++) {
    g.rotate(Math.PI * 2 / 24);
    const grd = g.createLinearGradient(0, 0, 0, -256);
    grd.addColorStop(0, 'rgba(255,220,120,0.9)');
    grd.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(-6, 0); g.lineTo(-22, -256); g.lineTo(22, -256); g.lineTo(6, 0); g.fill();
  }
  raysTex = new THREE.CanvasTexture(c);
  return raysTex;
}

// ---------------------------------------------------------------- the rig
export class AbhishekamRig {
  /**
   * @param god {id, name, head:[u,v from top-left], width, aspect, blessing}
   * @param photoTex THREE.Texture of the same photo (sRGB)
   * @param opts {withPhoto: draw the photo itself (preview without camera), onStage(stage), onDone(), voice: HTMLAudioElement}
   */
  constructor(god, photoTex, opts = {}) {
    this.god = god;
    this.opts = opts;
    this.aspect = god.aspect;
    const A = this.aspect;
    this.group = new THREE.Group();
    this.t = 0;
    this.playing = false;
    this.stageIndex = -1;
    const headLocal = new THREE.Vector3(god.head[0] - 0.5, (0.5 - god.head[1]) * A, 0);
    this.head = headLocal;

    if (opts.withPhoto) {
      const base = new THREE.Mesh(new THREE.PlaneGeometry(1, A), new THREE.MeshBasicMaterial({ map: photoTex }));
      this.group.add(base);
    }

    // golden frame around the photo
    const frameMat = new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.frameMat = frameMat;
    const t = 0.012;
    [[1 + 2 * t, t, 0, A / 2 + t / 2], [1 + 2 * t, t, 0, -A / 2 - t / 2], [t, A, -0.5 - t / 2, 0], [t, A, 0.5 + t / 2, 0]].forEach(([w, h, x, y]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), frameMat);
      m.position.set(x, y, 0.002);
      this.group.add(m);
    });

    // liquid layer
    this.uniforms = {
      photo: { value: photoTex }, head: { value: new THREE.Vector2(god.head[0], 1 - god.head[1]) },
      aspect: { value: A }, time: { value: 0 }, w0: { value: god.width || 0.06 }, spread: { value: 0.22 }, drain: { value: 0 },
      colA: { value: new THREE.Color() }, colB: { value: new THREE.Color() },
      frontA: { value: 0 }, frontB: { value: 0 }, opA: { value: 0 }, opB: { value: 0 }, densA: { value: 0.5 }, densB: { value: 0.5 },
    };
    const liquid = new THREE.Mesh(new THREE.PlaneGeometry(1, A),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: liquidVert, fragmentShader: liquidFrag, transparent: true, depthWrite: false }));
    liquid.position.z = 0.004;
    this.group.add(liquid);

    // kalash + stream + splash
    this.kalash = makeKalash();
    this.kalashHome = headLocal.clone().add(new THREE.Vector3(0.2, 0.34, 0.18));
    this.kalash.position.copy(this.kalashHome);
    this.kalash.scale.setScalar(0.001);
    this.kalash.rotation.z = 1.15;            // tilted to pour towards the head
    this.group.add(this.kalash);
    this.group.updateMatrixWorld(true);
    const mouth = this.kalash.userData.mouth.getWorldPosition(new THREE.Vector3());
    this.group.worldToLocal(mouth);
    const target = headLocal.clone().add(new THREE.Vector3(0, 0.01, 0.01));
    const mid = mouth.clone().lerp(target, 0.5).add(new THREE.Vector3(0.03, 0.03, 0));
    this.streamUniforms = { color: { value: new THREE.Color() }, time: { value: 0 }, amount: { value: 0 } };
    this.stream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(mouth, mid, target), 24, 0.011, 8),
      new THREE.ShaderMaterial({
        uniforms: this.streamUniforms, transparent: true, depthWrite: false,
        vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */`uniform vec3 color; uniform float time, amount; varying vec2 vUv;
          void main(){ if (vUv.x > amount) discard;
            float s = 0.75 + 0.25 * sin(vUv.x * 60.0 - time * 25.0) * sin(vUv.y * 6.283);
            gl_FragColor = vec4(color * s + 0.15, 0.85);
            #include <colorspace_fragment>
          }`,
      }));
    this.group.add(this.stream);

    const N = 70;
    this.splashGeo = new THREE.BufferGeometry();
    this.splashPos = new Float32Array(N * 3);
    this.splashVel = Array.from({ length: N }, () => new THREE.Vector3());
    this.splashLife = new Float32Array(N);
    this.splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    this.splashMat = new THREE.PointsMaterial({ size: 0.012, map: glowTexture(), transparent: true, depthWrite: false, color: 0xffffff });
    this.splash = new THREE.Points(this.splashGeo, this.splashMat);
    this.group.add(this.splash);

    // flower petals
    this.petals = this.makePetals(80);
    this.group.add(this.petals.mesh);

    // aarti diya
    this.diya = makeDiya();
    this.diya.rotation.x = 0.45;     // plate held upright, tilted a little towards the viewer
    this.diya.visible = false;
    this.group.add(this.diya);

    // blessing: the photo lifts out of the card
    this.lift = new THREE.Group();
    this.lift.visible = false;
    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({
      map: raysTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
    }));
    this.rays.position.set(headLocal.x, headLocal.y - 0.12, -0.02);
    this.lift.add(this.rays);
    this.liftGlow = glowSprite(0xffc04d, 2.2);
    this.liftGlow.material.opacity = 0;
    this.lift.add(this.liftGlow);
    this.liftPhoto = new THREE.Mesh(new THREE.PlaneGeometry(1, A), new THREE.MeshBasicMaterial({ map: photoTex, transparent: true }));
    this.lift.add(this.liftPhoto);
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(1.06, A + 0.06), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    rim.position.z = -0.003;
    this.lift.add(rim);
    this.tathastu = labelSprite('🙏 Tathastu', 0.14, '#ffd166');
    this.tathastu.position.set(0, A / 2 + 0.16, 0.05);
    this.lift.add(this.tathastu);
    this.group.add(this.lift);

    this.sparkles = this.makeSparkles(60);
    this.group.add(this.sparkles.points);
  }

  makePetals(count) {
    const geo = new THREE.SphereGeometry(0.018, 8, 6);
    geo.scale(1, 0.3, 0.65);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), count);
    const cols = ['#ff7a1a', '#ffb000', '#ff3d6e', '#fff0a8', '#d81b60', '#e53935'].map((c) => new THREE.Color(c));
    const p = [];
    for (let i = 0; i < count; i++) { mesh.setColorAt(i, cols[i % cols.length]); p.push({ alive: false }); }
    const A = this.aspect, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    const spawn = (pt, initial) => {
      pt.alive = true;
      pt.x = (Math.random() - 0.5) * 0.9;
      pt.y = A / 2 + 0.05 + Math.random() * (initial ? 0.6 : 0.15);
      pt.z = 0.02 + Math.random() * 0.25;
      pt.vy = 0.16 + Math.random() * 0.12;
      pt.rot = Math.random() * 6; pt.spin = (Math.random() - 0.5) * 5; pt.sway = Math.random() * 6;
    };
    const write = (on) => {
      p.forEach((pt, i) => {
        s.setScalar(on && pt.alive ? 1 : 0);
        e.set(pt.rot || 0, (pt.rot || 0) * 0.6, 0);
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(pt.x || 0, pt.y || 0, pt.z || 0), q.setFromEuler(e), s));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    write(false);
    let active = false;
    return {
      mesh,
      start() { active = true; p.forEach((pt) => spawn(pt, true)); },
      stop() { active = false; p.forEach((pt) => { pt.alive = false; }); write(false); },
      update(dt) {
        if (!active) return;
        p.forEach((pt) => {
          pt.y -= pt.vy * dt; pt.rot += pt.spin * dt; pt.sway += dt * 2;
          pt.x += Math.sin(pt.sway) * 0.03 * dt;
          pt.z = Math.max(0.006, pt.z - 0.04 * dt);
          if (pt.y < -A / 2) spawn(pt, false);
        });
        write(true);
      },
    };
  }

  makeSparkles(n) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), vel = [];
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.03, map: glowTexture(), color: 0xffe08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const points = new THREE.Points(geo, mat);
    const A = this.aspect;
    const reset = (i) => {
      const a = Math.random() * Math.PI * 2, r = 0.55 + Math.random() * 0.3;
      pos.set([Math.cos(a) * r * 0.8, Math.sin(a) * r * A * 0.6, 0.15 + Math.random() * 0.3], i * 3);
      vel[i] = [-Math.cos(a) * 0.05, 0.08 + Math.random() * 0.1, 0];
    };
    for (let i = 0; i < n; i++) reset(i);
    return {
      points,
      update(dt, on) {
        mat.opacity += ((on ? 1 : 0) - mat.opacity) * Math.min(1, dt * 3);
        if (mat.opacity < 0.01) return;
        for (let i = 0; i < n; i++) {
          pos[i * 3] += vel[i][0] * dt; pos[i * 3 + 1] += vel[i][1] * dt;
          if (pos[i * 3 + 1] > A * 0.75) reset(i);
        }
        geo.attributes.position.needsUpdate = true;
      },
    };
  }

  // ---------------------------------------------------------------- control
  play() {
    if (!this.started) {
      this.started = true;
      this.t = 0;
      this.stageIndex = -1;
      this.drone = omDrone(TOTAL + 2, 0.12);
      this.pour = pourSound();
    }
    this.playing = true;
  }
  pause() {
    this.playing = false;
    this.pour?.level(0);
    this.opts.voice?.pause();
  }
  restart() {
    this.stopSounds();
    this.reset();
    this.started = false;
    this.play();
  }
  skipToBlessing() {
    const idx = STAGES.findIndex((s) => s.key === 'ashirvad');
    this.t = STAGES.slice(0, idx).reduce((a, s) => a + s.dur, 0);
  }
  stopSounds() {
    this.drone?.stop(); this.drone = null;
    this.pour?.stop(); this.pour = null;
    this.opts.voice?.pause();
  }
  reset() {
    this.t = 0; this.stageIndex = -1;
    const u = this.uniforms;
    u.frontA.value = u.frontB.value = u.opA.value = u.opB.value = u.drain.value = 0;
    this.kalash.scale.setScalar(0.001);
    this.streamUniforms.amount.value = 0;
    this.petals.stop();
    this.diya.visible = false;
    this.lift.visible = false;
    this.frameMat.opacity = 0;
  }
  dispose() { this.stopSounds(); }

  enterStage(i) {
    const st = STAGES[i];
    this.stageIndex = i;
    this.opts.onStage?.(st, i);
    const u = this.uniforms;
    if (st.color) {
      const li = LIQUIDS.indexOf(st);
      if (li === 0) { u.opA.value = 0; } else {
        u.colA.value.copy(u.colB.value); u.densA.value = u.densB.value; u.frontA.value = 2; u.opA.value = 1;
      }
      u.colB.value.copy(linColor(st.color)); u.densB.value = st.dens; u.frontB.value = 0; u.opB.value = 1;
      this.streamUniforms.color.value.copy(linColor(st.color));
      this.splashMat.color.set(st.color);
      bell(0, 880, 0.18);
    }
    if (st.key === 'shankha') conch(0, 2.5);
    if (st.key === 'pushpa') { this.petals.start(); bell(0, 700, 0.25); }
    if (st.key === 'aarti') { this.diya.visible = true; this.petals.stop(); }
    if (st.key === 'ashirvad') {
      this.lift.visible = true;
      bell(0, 520, 0.45); bell(0.9, 620, 0.3);
      const v = this.opts.voice;
      if (v) { v.src = this.god.audio; v.currentTime = 0; v.play().catch(() => {}); }
    }
  }

  update(dt) {
    if (!this.playing) return;
    this.t += dt;
    const t = this.t;
    let acc = 0, idx = STAGES.length - 1;
    for (let i = 0; i < STAGES.length; i++) { if (t < acc + STAGES[i].dur) { idx = i; break; } acc += STAGES[i].dur; }
    if (t >= TOTAL) {               // finished
      if (!this.done) { this.done = true; this.pour?.level(0); this.opts.onDone?.(); }
      idx = STAGES.length - 1; acc = TOTAL - STAGES[idx].dur;
    }
    while (this.stageIndex < idx) this.enterStage(this.stageIndex + 1);
    const st = STAGES[idx];
    const local = t - acc;
    const k = local / st.dur;
    const u = this.uniforms;
    u.time.value += dt;
    this.streamUniforms.time.value += dt;

    // frame glow
    this.frameMat.opacity += ((idx >= 1 && st.key !== 'ashirvad' ? 0.9 : 0.3) - this.frameMat.opacity) * Math.min(1, dt * 2);

    // kalash in/out
    const firstLiquid = STAGES.indexOf(LIQUIDS[0]), lastLiquid = STAGES.indexOf(LIQUIDS[LIQUIDS.length - 1]);
    const tIn = STAGES.slice(0, firstLiquid).reduce((a, s) => a + s.dur, 0);
    const tOut = STAGES.slice(0, lastLiquid + 1).reduce((a, s) => a + s.dur, 0);
    let ks = 0;
    if (t > tIn - 1 && t < tOut + 0.8) ks = Math.min(easeOutBack(clamp01((t - tIn + 1) / 0.9)), 1 - smooth((t - tOut) / 0.8));
    this.kalash.scale.setScalar(Math.max(0.001, ks * 0.8));
    this.kalash.position.copy(this.kalashHome).add(new THREE.Vector3(0, Math.sin(t * 2) * 0.004, 0));

    if (st.color) {
      const pourK = smooth(local / 0.5) * (1 - smooth((local - st.dur + 0.4) / 0.4));
      this.streamUniforms.amount.value = smooth(local / 0.45) * (local > st.dur - 0.35 ? 1 - smooth((local - st.dur + 0.35) / 0.3) : 1);
      u.frontB.value = Math.min(1.6, local * 0.42);
      this.pour?.level(pourK);
      this.emitSplash(dt, pourK);
    } else {
      this.streamUniforms.amount.value = 0;
      this.emitSplash(dt, 0);
      if (idx > lastLiquid) this.pour?.level(0);
    }
    if (st.key === 'pushpa') u.drain.value = smooth(k * 1.4) * 0.55;
    if (st.key === 'aarti') u.drain.value = 0.55 + smooth(k * 2) * 0.45;

    this.petals.update(dt);

    // aarti: diya circles clockwise around the deity
    if (st.key === 'aarti') {
      const cx = this.head.x, cy = this.head.y - 0.32 * this.aspect;
      const a = Math.PI / 2 - k * Math.PI * 2 * 3;
      const r = 0.3;
      this.diya.position.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.2, 0.2);
      const f = this.diya.userData;
      f.outer.scale.setScalar(0.12 * (1 + Math.sin(t * 23) * 0.08 + Math.sin(t * 13) * 0.06));
      f.light.intensity = 1 + Math.sin(t * 17) * 0.2;
      if (Math.floor(local / 0.55) !== this._lastBell) { this._lastBell = Math.floor(local / 0.55); bell(0, 1180, 0.12); }
      this.diya.scale.setScalar(Math.min(1, local * 2, (st.dur - local) * 2));
    } else this.diya.visible = false;

    // blessing: lift the photo out towards the viewer
    if (st.key === 'ashirvad') {
      const up = easeOutBack(clamp01(local / 1.4));
      const down = smooth((local - st.dur + 1.2) / 1.2);
      const z = 0.32 * up * (1 - down);
      this.lift.position.z = z;
      this.lift.scale.setScalar(1 + 0.08 * up * (1 - down));
      this.lift.rotation.y = Math.sin(t * 0.9) * 0.08 * (1 - down);
      this.rays.rotation.z += dt * 0.3;
      this.rays.material.opacity = 0.8 * up * (1 - down);
      this.liftGlow.material.opacity = 0.7 * up * (1 - down);
      this.tathastu.material.opacity = smooth((local - 1) / 0.6) * (1 - down);
      this.liftPhoto.material.opacity = 1;
      if (local > st.dur - 0.05) this.lift.visible = false;
    }
    this.sparkles.update(dt, st.key === 'ashirvad' && local < st.dur - 1);
  }

  emitSplash(dt, rate) {
    const pos = this.splashPos;
    for (let i = 0; i < this.splashLife.length; i++) {
      this.splashLife[i] -= dt;
      if (this.splashLife[i] <= 0) {
        if (rate > 0.05 && Math.random() < rate * 0.5) {
          this.splashLife[i] = 0.35 + Math.random() * 0.3;
          pos.set([this.head.x + (Math.random() - 0.5) * 0.04, this.head.y + 0.01, 0.01], i * 3);
          this.splashVel[i].set((Math.random() - 0.5) * 0.5, 0.15 + Math.random() * 0.35, 0.05 + Math.random() * 0.25);
        } else { pos[i * 3 + 2] = 1e4; continue; }   // park behind the camera
      }
      const v = this.splashVel[i];
      v.y -= 2.2 * dt;
      pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt;
    }
    this.splashGeo.attributes.position.needsUpdate = true;
  }
}

export const ABHISHEKAM_TOTAL = TOTAL;
