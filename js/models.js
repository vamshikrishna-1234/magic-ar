// Procedural demo models (no asset files needed). Every factory returns
// { group, update(dt, t) } with a y-up model whose base sits on y = 0.
// Swap any of them for a real .glb via config.js.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

// ------------------------------------------------------------------ helpers
let _glowTex;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

export function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.set(size, size, 1);
  return s;
}

export function labelSprite(text, height = 0.05, color = '#ffffff') {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const fs = 56;
  g.font = `bold ${fs}px system-ui, sans-serif`;
  c.width = Math.ceil(g.measureText(text).width) + 36;
  c.height = fs + 26;
  g.font = `bold ${fs}px system-ui, sans-serif`;
  g.fillStyle = 'rgba(10,14,30,0.7)';
  if (g.roundRect) { g.beginPath(); g.roundRect(0, 0, c.width, c.height, 18); g.fill(); } else g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, 18, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  s.scale.set(height * c.width / c.height, height, 1);
  s.renderOrder = 10;
  return s;
}

/** Cylinder between two points (for limbs and chemical bonds). */
function limb(a, b, r, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// ------------------------------------------------------------------ deity (placeholder)
// A respectful, generic golden divine figure standing on a lotus, right hand in
// a blessing (abhaya) pose with a spinning halo. Replace with a properly
// licensed/commissioned model of the specific deity via config.blessing.modelUrl.
export function createDeity() {
  const group = new THREE.Group();
  const gold = std(0xffc24d, { metalness: 0.85, roughness: 0.28, emissive: 0x3a2000 });
  const robe = std(0xff6a13, { roughness: 0.5, emissive: 0x2a0c00 });
  const skin = std(0xf1b07c, { roughness: 0.55 });
  const pinkA = std(0xff86ad, { emissive: 0x2a0812 });
  const pinkB = std(0xffc2d4, { emissive: 0x2a0812 });

  // lotus pedestal
  const lotus = new THREE.Group();
  const petalGeo = new THREE.SphereGeometry(0.1, 16, 10);
  petalGeo.scale(0.5, 0.22, 1);
  petalGeo.translate(0, 0, 0.1);
  [[12, 0, -0.35, pinkB, 0.13], [10, 0.3, -0.75, pinkA, 0.09]].forEach(([n, off, tilt, mat, r0]) => {
    for (let i = 0; i < n; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / n) * TAU + off;
      const p = new THREE.Mesh(petalGeo, mat);
      p.position.z = r0;
      p.rotation.x = tilt;
      pivot.add(p);
      pivot.position.y = 0.05;
      lotus.add(pivot);
    }
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.05, 40), gold);
  base.position.y = 0.025;
  lotus.add(base);
  group.add(lotus);

  // robe (lower body) as a lathe
  const pts = [[0.2, 0.07], [0.19, 0.12], [0.15, 0.3], [0.11, 0.5], [0.1, 0.56]].map(([r, y]) => new THREE.Vector2(r, y));
  const robeMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), robe);
  group.add(robeMesh);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.014, 10, 40), gold);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.55;
  group.add(belt);

  // torso, neck, head, crown
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.27, 28), skin);
  torso.position.y = 0.69;
  group.add(torso);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 8, 40, Math.PI * 1.1), robe);
  sash.position.set(0, 0.7, 0);
  sash.rotation.set(0.2, 0, 0.9);
  group.add(sash);
  const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 8, 40), gold);
  necklace.rotation.x = Math.PI / 2 - 0.35;
  necklace.position.set(0, 0.8, 0.02);
  group.add(necklace);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 16), skin);
  neck.position.y = 0.855;
  group.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 32, 24), skin);
  head.scale.set(1, 1.12, 1);
  head.position.y = 0.95;
  group.add(head);
  const tilak = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), std(0xd6001c, { emissive: 0x550000 }));
  tilak.position.set(0, 0.975, 0.078);
  group.add(tilak);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.072, 0.11, 8), gold);
  crown.position.y = 1.07;
  group.add(crown);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 8), gold);
  tip.position.y = 1.16;
  group.add(tip);
  for (let i = 0; i < 8; i++) {
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), std(i % 2 ? 0x1a8cff : 0xff2050, { emissive: 0x220000 }));
    const a = (i / 8) * TAU;
    gem.position.set(Math.sin(a) * 0.063, 1.055, Math.cos(a) * 0.063);
    group.add(gem);
  }

  // arms. Right arm is on a pivot at the shoulder so it can rise into the blessing pose.
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.12, 0.79, 0);
  const rElbow = V(0.09, -0.15, 0.06), rHand = V(0.11, 0.05, 0.12);
  rightArm.add(limb(V(0, 0, 0), rElbow, 0.03, skin), limb(rElbow, rHand, 0.026, skin));
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.018), skin);
  palm.position.copy(rHand).add(V(0, 0.04, 0.01));
  rightArm.add(palm);
  const bangleR = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 20), gold);
  bangleR.position.copy(rElbow).lerp(rHand, 0.8);
  bangleR.rotation.x = Math.PI / 2;
  rightArm.add(bangleR);
  group.add(rightArm);

  const lShoulder = V(-0.12, 0.79, 0), lElbow = V(-0.2, 0.64, 0.05), lHand = V(-0.19, 0.53, 0.14);
  group.add(limb(lShoulder, lElbow, 0.03, skin), limb(lElbow, lHand, 0.026, skin));
  const palmL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.075), skin);
  palmL.position.copy(lHand).add(V(0, -0.01, 0.03));
  group.add(palmL);

  // halo
  const halo = new THREE.Group();
  halo.position.set(0, 0.97, -0.09);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 10, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  halo.add(ring);
  const beads = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xfff1b8 : 0xff9f1c }));
    const a = (i / 16) * TAU;
    b.position.set(Math.cos(a) * 0.245, Math.sin(a) * 0.245, 0);
    beads.add(b);
  }
  halo.add(beads);
  const glow = glowSprite(0xffb84d, 0.95);
  glow.position.z = -0.02;
  halo.add(glow);
  group.add(halo);
  const bodyGlow = glowSprite(0xff9a3c, 1.6);
  bodyGlow.position.set(0, 0.6, -0.15);
  bodyGlow.material.opacity = 0.55;
  group.add(bodyGlow);

  return {
    group,
    rightArm,
    update(dt, t) {
      beads.rotation.z += dt * 0.8;
      ring.scale.setScalar(1 + Math.sin(t * 3) * 0.03);
      glow.material.opacity = 0.75 + Math.sin(t * 2.2) * 0.25;
    },
  };
}

// ------------------------------------------------------------------ flower petal shower
export function createPetalRain(count = 90, radius = 0.6, height = 1.7) {
  const geo = new THREE.SphereGeometry(0.03, 8, 6);
  geo.scale(1, 0.25, 0.65);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const colors = [0xff7a1a, 0xffb000, 0xff3d6e, 0xfff0a8, 0xd81b60].map((c) => new THREE.Color(c));
  const parts = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    mesh.setColorAt(i, colors[i % colors.length]);
    parts.push({ x: 0, y: 0, z: 0, vy: 0, sway: 0, rot: 0, spin: 0, delay: 0 });
  }
  mesh.instanceColor.needsUpdate = true;
  let active = false;
  const reset = (pt, initial) => {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * radius;
    pt.x = Math.cos(a) * r; pt.z = Math.sin(a) * r;
    pt.y = height + Math.random() * (initial ? 0.8 : 0.2);
    pt.vy = 0.18 + Math.random() * 0.18;
    pt.sway = Math.random() * TAU;
    pt.rot = Math.random() * TAU;
    pt.spin = (Math.random() - 0.5) * 4;
  };
  const write = () => {
    parts.forEach((pt, i) => {
      e.set(pt.rot, pt.rot * 0.7, pt.rot * 0.3);
      q.setFromEuler(e);
      p.set(pt.x + Math.sin(pt.sway) * 0.05, pt.y, pt.z);
      s.setScalar(active ? 1 : 0);
      mesh.setMatrixAt(i, m.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  write();
  return {
    group: mesh,
    get active() { return active; },
    start() { active = true; parts.forEach((pt) => reset(pt, true)); },
    stop() { active = false; write(); },
    update(dt) {
      if (!active) return;
      parts.forEach((pt) => {
        pt.y -= pt.vy * dt;
        pt.sway += dt * 2.2;
        pt.rot += pt.spin * dt;
        if (pt.y < 0) reset(pt, false);
      });
      write();
    },
  };
}

// ------------------------------------------------------------------ solar system
function earthTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2a6fd6';
  g.fillRect(0, 0, 256, 128);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#3f9b4a';
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    g.ellipse(rnd() * 256, 20 + rnd() * 88, 8 + rnd() * 26, 5 + rnd() * 16, rnd() * 3, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 8);
  g.fillRect(0, 120, 256, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSolarSystem() {
  const group = new THREE.Group();
  const sys = new THREE.Group();
  sys.position.y = 0.22;
  group.add(sys);

  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 24), new THREE.MeshBasicMaterial({ color: 0xffb21f }));
  sys.add(sun, glowSprite(0xffa000, 0.5));
  sys.add(new THREE.PointLight(0xfff2d0, 3, 0, 0));
  const sunLabel = labelSprite('Sun', 0.045, '#ffd166');
  sunLabel.position.y = 0.16;
  sys.add(sunLabel);

  const data = [
    ['Mercury', 0.018, 0.17, 1.6, 0xb5a89a],
    ['Venus', 0.027, 0.23, 1.2, 0xe8c27a],
    ['Earth', 0.03, 0.3, 1.0, null],
    ['Mars', 0.022, 0.37, 0.8, 0xd2553a],
    ['Jupiter', 0.06, 0.48, 0.45, 0xd8b38a],
    ['Saturn', 0.05, 0.6, 0.35, 0xe6d09a],
    ['Uranus', 0.034, 0.7, 0.26, 0x8fdde6],
    ['Neptune', 0.033, 0.79, 0.2, 0x4466dd],
  ];
  const planets = [];
  data.forEach(([name, r, orbit, speed, color], i) => {
    const pivot = new THREE.Group();
    pivot.rotation.y = i * 1.7;
    const mat = color === null ? std(0xffffff, { map: earthTexture(), roughness: 0.8 }) : std(color, { roughness: 0.8 });
    const planet = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat);
    planet.position.x = orbit;
    pivot.add(planet);
    if (name === 'Saturn') {
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.2, 48),
        new THREE.MeshBasicMaterial({ color: 0xcdb37a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
      ringMesh.rotation.x = -Math.PI / 2 + 0.45;
      planet.add(ringMesh);
    }
    if (name === 'Earth') {
      const moonPivot = new THREE.Group();
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), std(0xcccccc));
      moon.position.x = 0.055;
      moonPivot.add(moon);
      planet.add(moonPivot);
      planet.userData.moonPivot = moonPivot;
    }
    const label = labelSprite(name, 0.032);
    label.position.set(orbit, r + 0.035, 0);
    pivot.add(label);
    sys.add(pivot);

    const pts = [];
    for (let k = 0; k <= 128; k++) { const a = (k / 128) * TAU; pts.push(new THREE.Vector3(Math.cos(a) * orbit, 0, Math.sin(a) * orbit)); }
    sys.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x8fa3ff, transparent: true, opacity: 0.45 })));
    planets.push({ pivot, planet, speed });
  });

  return {
    group,
    update(dt) {
      sun.rotation.y += dt * 0.2;
      planets.forEach(({ pivot, planet, speed }) => {
        pivot.rotation.y += speed * dt * 0.6;
        planet.rotation.y += dt * 1.5;
        if (planet.userData.moonPivot) planet.userData.moonPivot.rotation.y += dt * 3;
      });
    },
  };
}

// ------------------------------------------------------------------ water molecule
export function createMolecule() {
  const group = new THREE.Group();
  const mol = new THREE.Group();
  mol.position.y = 0.38;
  group.add(mol);
  const half = THREE.MathUtils.degToRad(104.5 / 2);
  const L = 0.3;
  const O = new THREE.Vector3(0, 0.06, 0);
  const H = [-1, 1].map((sx) => new THREE.Vector3(sx * Math.sin(half) * L, 0.06 - Math.cos(half) * L, 0));

  const oxygen = new THREE.Mesh(new THREE.SphereGeometry(0.14, 40, 30), std(0xe3262f, { roughness: 0.3, metalness: 0.1 }));
  oxygen.position.copy(O);
  mol.add(oxygen);
  const hyd = H.map((p) => {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.09, 32, 24), std(0xf4f6ff, { roughness: 0.3 }));
    h.position.copy(p);
    mol.add(h);
    return h;
  });
  const bondMat = std(0x9aa0ad, { roughness: 0.4, metalness: 0.3 });
  const bonds = H.map((p) => { const b = limb(O, p, 0.028, bondMat); mol.add(b); return b; });

  // bond-angle arc + labels
  const arcPts = [];
  for (let k = 0; k <= 32; k++) {
    const a = -half + (k / 32) * 2 * half;
    arcPts.push(new THREE.Vector3(Math.sin(a) * 0.2, 0.06 - Math.cos(a) * 0.2, 0.0));
  }
  mol.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPts), new THREE.LineBasicMaterial({ color: 0x3ddc84 })));
  const angle = labelSprite('104.5°', 0.045, '#3ddc84');
  angle.position.set(0, -0.2, 0.05);
  mol.add(angle);
  const oL = labelSprite('Oxygen (O)', 0.045, '#ff8a8a');
  oL.position.set(0, 0.28, 0);
  mol.add(oL);
  H.forEach((p) => {
    const l = labelSprite('Hydrogen (H)', 0.04);
    l.position.copy(p).add(new THREE.Vector3(0, -0.14, 0));
    mol.add(l);
  });
  const cloud = new THREE.Mesh(new THREE.SphereGeometry(0.33, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x5aa9ff, transparent: true, opacity: 0.1, depthWrite: false }));
  cloud.scale.set(1.25, 0.95, 0.8);
  cloud.position.y = -0.04;
  mol.add(cloud);

  return {
    group,
    update(dt, t) {
      mol.rotation.y += dt * 0.5;
      // gentle bond vibration
      const k = 1 + Math.sin(t * 7) * 0.04;
      hyd.forEach((h, i) => h.position.copy(O).lerp(H[i], k));
      bonds.forEach((b, i) => {
        const a = O, bb = hyd[i].position;
        b.position.copy(a).lerp(bb, 0.5);
        b.scale.y = k;
      });
      cloud.material.opacity = 0.08 + Math.sin(t * 2) * 0.03;
    },
  };
}

// ------------------------------------------------------------------ volcano
export function createVolcano() {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), std(0x4f8a3a, { roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.002;
  group.add(ground);

  const profile = [[0.46, 0], [0.42, 0.04], [0.3, 0.16], [0.18, 0.3], [0.1, 0.42], [0.085, 0.43], [0.06, 0.39], [0.001, 0.37]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const coneGeo = new THREE.LatheGeometry(profile, 48);
  const pos = coneGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { // rough up the slope a little
    const y = pos.getY(i);
    if (y > 0.02 && y < 0.41) {
      const f = 1 + (Math.sin(pos.getX(i) * 40) * Math.cos(pos.getZ(i) * 37)) * 0.04;
      pos.setX(i, pos.getX(i) * f);
      pos.setZ(i, pos.getZ(i) * f);
    }
  }
  coneGeo.computeVertexNormals();
  const cone = new THREE.Mesh(coneGeo, std(0x6b4a35, { roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
  group.add(cone);

  const lava = new THREE.MeshBasicMaterial({ color: 0xff5a1a });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.4;
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const s = k / 8;
      const r = 0.09 + s * 0.33;
      const y = 0.42 - s * 0.4;
      pts.push(new THREE.Vector3(Math.cos(a + Math.sin(s * 5) * 0.15) * r * 1.03, y + 0.008, Math.sin(a + Math.sin(s * 5) * 0.15) * r * 1.03));
    }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012 - i * 0.001, 6), lava));
  }
  const crater = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshBasicMaterial({ color: 0xffa21a }));
  crater.rotation.x = -Math.PI / 2;
  crater.position.y = 0.395;
  group.add(crater);
  const craterGlow = glowSprite(0xff6a00, 0.45);
  craterGlow.position.y = 0.45;
  group.add(craterGlow);
  const light = new THREE.PointLight(0xff6a1a, 2.5, 0, 0);
  light.position.y = 0.5;
  group.add(light);

  // eruption particles
  const N = 260;
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(N * 3), C = new Float32Array(N * 3);
  const vel = [];
  const spawn = (i, initial) => {
    P[i * 3] = (Math.random() - 0.5) * 0.06;
    P[i * 3 + 1] = 0.4 + (initial ? Math.random() * 0.4 : 0);
    P[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
    vel[i] = [(Math.random() - 0.5) * 0.35, 0.6 + Math.random() * 0.55, (Math.random() - 0.5) * 0.35];
    const c = new THREE.Color().setHSL(0.02 + Math.random() * 0.1, 1, 0.5 + Math.random() * 0.15);
    C.set([c.r, c.g, c.b], i * 3);
  };
  for (let i = 0; i < N; i++) spawn(i, true);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.035, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  group.add(sparks);

  // smoke puffs
  const smoke = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x777777, transparent: true, depthWrite: false }));
    s.userData.age = i / 10;
    group.add(s);
    smoke.push(s);
  }

  return {
    group,
    update(dt, t) {
      for (let i = 0; i < N; i++) {
        const v = vel[i];
        v[1] -= 1.3 * dt;
        P[i * 3] += v[0] * dt; P[i * 3 + 1] += v[1] * dt; P[i * 3 + 2] += v[2] * dt;
        const x = P[i * 3], z = P[i * 3 + 2], y = P[i * 3 + 1];
        const r = Math.hypot(x, z);
        const surface = r < 0.46 ? 0.43 * (1 - r / 0.46) : 0;
        if (v[1] < 0 && y < surface) spawn(i, false);
      }
      geo.attributes.position.needsUpdate = true;
      smoke.forEach((s) => {
        s.userData.age = (s.userData.age + dt * 0.18) % 1;
        const a = s.userData.age;
        s.position.set(Math.sin(a * 6 + t) * 0.04 + a * 0.12, 0.45 + a * 0.75, Math.cos(a * 5) * 0.03);
        s.scale.setScalar(0.12 + a * 0.45);
        s.material.opacity = 0.65 * Math.sin(a * Math.PI);
      });
      light.intensity = 2 + Math.sin(t * 13) * 0.4 + Math.sin(t * 7.3) * 0.4;
      craterGlow.material.opacity = 0.75 + Math.sin(t * 9) * 0.25;
    },
  };
}

export const FACTORIES = { solar: createSolarSystem, molecule: createMolecule, volcano: createVolcano };
