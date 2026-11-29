// EP01 — BIBLIOTECA (cópia, helpers exportados para o ep01_final). Cada peça é um "plano" de 1 s (ou 2 s) só para conferir em stills.
// Escala: 1 unidade = 1 cm. A operária tem ~1,1 cm.
import * as THREE from 'three';
import { makeWorker } from './worker.js';
import { makeStalk, makeSporeRain, makeSpore, softTex } from './fungus.js';
import { forestFloor, makePlant, makeLeaf, forestSky, bakeObject, leafShape, leafCanvas } from './forest.js';
import { makeXray } from './xray.js';
import { rng, fbm, vnoise } from './soil.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';

const sm = smooth;

// ---------- helpers ----------
export function forestStage(makeStage, o = {}) {
  const scene = makeStage({
    shadowSize: o.shadow ?? 20, sunDir: [-3, 6, 4], sun: o.sun ?? 2.3, sky: forestSky,
    hemi: o.hemi ?? [0xf2ecc8, 0x2e3218, 0.85], envI: o.envI ?? 0.9, rim: o.rim ?? [0xffd8a0, 1.3, [4, 3, -5]],
  });
  if (o.fog) scene.fog = new THREE.Fog(o.fogC ?? 0x7d9670, o.fog[0], o.fog[1]);
  return scene;
}
// sol: direção, alvo e tamanho da sombra em unidades da cena
export function setSun(scene, dir, target, size, dist = 300) {
  const key = scene.userData.key, d = V(...dir).normalize();
  key.target.position.copy(target);
  key.position.copy(target).addScaledVector(d, dist);
  const c = key.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = 1; c.far = dist * 2; c.updateProjectionMatrix();
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02 * size / 3;
  const rim = scene.userData.rim; rim.position.copy(target).add(V(dist * 0.5, dist * 0.35, -dist * 0.6)); rim.target = key.target;
}
// fundo de sub-bosque em camadas: troncos com casca, arbustos feitos de folhas de verdade, palmeirinhas.
// Névoa + DOF fazem as camadas sumirem aos poucos (sem manchas recortadas).
let _barkTex = null;
export function barkTex() {
  if (_barkTex) return _barkTex;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const c = cv.getContext('2d'), r = rng(404);
  c.fillStyle = '#6a5a48'; c.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,24,18' : '150,140,110'},${0.1 + r() * 0.2})`; c.fillRect(r() * 256, r() * 512, 1 + r() * 3, 10 + r() * 50); }
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(90,120,60,${0.15 + r() * 0.25})`; c.beginPath(); c.ellipse(r() * 256, r() * 512, 10 + r() * 30, 15 + r() * 50, 0, 0, 7); c.fill(); } // musgo
  _barkTex = new THREE.CanvasTexture(cv); _barkTex.colorSpace = THREE.SRGBColorSpace; _barkTex.wrapS = _barkTex.wrapT = THREE.RepeatWrapping; _barkTex.repeat.set(2, 6);
  return _barkTex;
}
export function backdrop(scene, { cx = 0, cz = 0, r0 = 420, r1 = 1100, n = 34, shrubs = 46, seed = 3 } = {}) {
  const r = rng(seed);
  const bark = new THREE.MeshStandardMaterial({ map: barkTex(), roughness: 0.95 });
  const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.3, 1, 16), bark, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r0 + r() ** 0.7 * (r1 - r0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, rad = 6 + r() * 26, h = 1400;
    e.set((r() - 0.5) * 0.06, r() * 6, (r() - 0.5) * 0.06); q.setFromEuler(e);
    m4.compose(V(x, h / 2 - 5, z), q, V(rad, h, rad)); tr.setMatrixAt(i, m4);
  }
  tr.castShadow = false; scene.add(tr);
  // arbustos/mudas: tufos de folhas verdes em várias distâncias
  const LPS = 26;
  const lgeo = leafShape(1, 0.4, { droop: 0.18, cup: 0.12, sx: 12, sy: 6 }).geo.clone(); lgeo.translate(0, 0, 0);
  const lm = new THREE.MeshStandardMaterial({ map: leafCanvas('top'), roughness: 0.6, side: THREE.DoubleSide });
  const sh = new THREE.InstancedMesh(lgeo, lm, shrubs * LPS);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 1, 6), new THREE.MeshStandardMaterial({ color: 0x4a5a2a, roughness: 0.8 }), shrubs);
  for (let i = 0; i < shrubs; i++) {
    const a = r() * 6.28, d = 90 + r() ** 0.8 * (r1 * 0.7 - 90), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const H = 40 + r() * 160, ls = 14 + r() * 22;
    m4.compose(V(x, H / 2, z), q.identity(), V(1, H, 1)); stems.setMatrixAt(i, m4);
    for (let k = 0; k < LPS; k++) {
      const hh = H * (0.25 + 0.75 * (k / LPS)), az = k * 2.4 + r();
      e.set(0, az, -0.15 - r() * 0.5, 'YXZ'); q.setFromEuler(e);
      const s = ls * (0.7 + r() * 0.5);
      m4.compose(V(x, hh, z), q, V(s, s, s)); sh.setMatrixAt(i * LPS + k, m4);
      c.setHSL(0.24 + r() * 0.06, 0.4 + r() * 0.2, 0.42 + r() * 0.25); sh.setColorAt(i * LPS + k, c);
    }
  }
  scene.add(sh, stems);
}
// coloca a operária pendurada embaixo da folha, com a mandíbula na nervura (filha do grupo da folha)
export function hangUnderLeaf(w, leaf, u, { yaw = 0, bob = -0.04 } = {}) {
  const fr = leaf.under(u);
  const n = fr.n, t = fr.t;
  const fwd0 = new THREE.Vector3().crossVectors(t, n).normalize(); // perpendicular à nervura, no plano da folha
  const fwd = fwd0.clone().applyAxisAngle(n, yaw);
  const up = n.clone().negate();
  const z = new THREE.Vector3().crossVectors(fwd, up).normalize();
  const m = new THREE.Matrix4().makeBasis(fwd, up, z);
  w.root.quaternion.setFromRotationMatrix(m);
  // superfície da folha fica acima do ponto da nervura; mandíbula (local ~0.6 à frente) cai sobre a nervura
  const surf = fr.p.clone().addScaledVector(n, fr.r * 0.95);
  w.root.position.copy(surf).addScaledVector(fwd, -0.6);
  leaf.group.add(w.root);
  return fr;
}
export const mandTipLocal = V(0.62, 0.16, 0);

// ============ PEÇA 1: operária saudável (herói) ============
export function pHero({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [40, 260] });
  const hAt = forestFloor(scene, { size: 220, area: 60, leaves: 900, seed: 2, clear: [[0, 0, 3.5], [1.5, 2.5, 3.5], [0.5, 4, 3.5]], clearRemove: true });
  backdrop(scene);
  const w = makeWorker(); scene.add(w.root);
  const c = cam(30);
  setSun(scene, [-2, 6, 3], V(0, 0, 0), 6);
  return {
    scene, camera: c,
    update(t) {
      const x = -0.4 + t * 0.5;
      w.root.position.set(x, hAt(x, 0) + 0.05, 0); w.root.rotation.y = 0.15;
      w.update({ t, dist: t * 0.5, walk: 1, mand: 0.25 + 0.15 * Math.sin(t * 4) });
      const tg = V(x - 0.02, hAt(x, 0) + 0.24, 0);
      const sh = shake(t, 2, 1);
      place(c, [tg.x + 0.6 + sh[0], tg.y + 0.75 + sh[1], tg.z + 4.4], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.06, maxblur: 0.016 }, bloom: 0.25, vig: 0.5, label: { text: 'OPERÁRIA · CAMPONOTUS', p: w.root.localToWorld(V(0.05, 0.33, 0)), at: [360, 300], o: 1 } };
    },
  };
}

// ============ PEÇA 1b: cabeça e mandíbulas (close frontal) ============
export function pHead({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [30, 200] });
  const hAt = forestFloor(scene, { size: 160, area: 40, leaves: 600, seed: 5, clear: [[0, 0, 2.5], [1, 0.6, 2]] });
  backdrop(scene);
  const w = makeWorker(); scene.add(w.root);
  w.root.position.set(0, hAt(0, 0) + 0.05, 0); w.root.rotation.y = -0.5;
  const c = cam(28);
  setSun(scene, [-1, 5, 4], V(0, 0, 0), 3);
  return {
    scene, camera: c,
    update(t) {
      w.update({ t: t + 2, walk: 0, mand: 0.55 + 0.35 * Math.sin(t * 5), nod: -0.12, sway: 0.6 });
      const head = w.head.localToWorld(V(0.1, 0.0, 0));
      const sh = shake(t, 1.5, 4);
      place(c, [head.x + 0.8 + sh[0], head.y + 0.62 + sh[1], head.z + 0.8], [head.x - 0.08, head.y - 0.02, head.z]);
      return { dof: { focus: c.position.distanceTo(head), aperture: 0.09, maxblur: 0.014 }, bloom: 0.25, vig: 0.55 };
    },
  };
}

// ============ PEÇA 2: avanço da infecção (3 estágios lado a lado) ============
export function pInfect({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [30, 200] });
  const hAt = forestFloor(scene, { size: 160, area: 40, leaves: 700, seed: 8, clear: [[0, 0, 3.2], [0.5, 5, 4]] });
  backdrop(scene);
  const ws = [0.18, 0.55, 1.0].map((k, i) => { const w = makeWorker({ seed: 3 + i }); scene.add(w.root); return { w, k, x: (i - 1) * 0.15, z: (1 - i) * 1.5 }; });
  const c = cam(30);
  setSun(scene, [-2, 6, 3], V(0, 0, 0), 4);
  return {
    scene, camera: c,
    update(t) {
      for (const { w, k, x, z } of ws) {
        w.root.position.set(x, hAt(x, z) + 0.05, z); w.root.rotation.y = 0.2;
        // a infecção anima com t (aqui: k + pequena variação). inf é o parâmetro 0..1
        w.update({ t: t + x, walk: 0, inf: clamp(k + (t - 0.5) * 0.05), sway: 0.15, mand: 0.3, grip: k > 0.9 ? 0.4 : 0, droop: k > 0.9 ? 1 : 0 });
      }
      const tg = V(0, hAt(0, 0) + 0.25, 0);
      place(c, [tg.x + 0.9, tg.y + 3.6, tg.z + 6.2], [tg.x + 0.05, tg.y - 0.1, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.012, maxblur: 0.012 }, bloom: 0.3, vig: 0.5 };
    },
  };
}

// ---------- cenário compartilhado: planta de sub-bosque com a folha da mordida a ~1 m ----------
// plantScene(scene, {floorDetail}) -> { plant, hAt, leaf, dead, stalk, trail }
export const TRAIL = x => Math.sin(x * 0.012) * 18 + 25;
export function plantScene(scene, { infected = 0.9, withStalk = true, deadOpts = {}, leaves = 1600, extraPlants = true } = {}) {
  const hAt = forestFloor(scene, { size: 900, area: 170, leaves, seed: 11, trail: TRAIL, trailW: 4, twigs: 90, seg: 200 });
  backdrop(scene, { r0: 450, r1: 1200, n: 40, shrubs: 60 });
  const plant = makePlant({ height: 125, biteH: 100, seed: 4 }); scene.add(plant.group);
  plant.group.position.y = hAt(0, 0) - 1;
  if (extraPlants) for (const [x, z, h, sd] of [[-70, -60, 150, 7], [90, -90, 110, 9], [-120, 40, 90, 12], [60, 120, 70, 5], [160, -10, 160, 13]]) {
    const p = makePlant({ height: h, biteH: 999, seed: sd, nLeaves: 8 }); p.group.position.set(x, hAt(x, z) - 1, z); p.group.rotation.y = sd; scene.add(p.group);
  }
  const leaf = plant.bite.leaf;
  const dead = makeWorker({ seed: 2 });
  dead.update({ inf: infected, grip: 1, droop: 1, mand: 0.05, sway: 0, nod: -0.3, bob: -0.05, ...deadOpts });
  hangUnderLeaf(dead, leaf, 0.42, { yaw: Math.PI / 2 }); // corpo ao longo da nervura, mandíbulas dos dois lados dela
  let stalk = null;
  if (withStalk) { stalk = makeStalk({ len: 1.5 }); stalk.group.position.set(0.2, 0.31, 0); stalk.group.rotation.z = 0.3; dead.body.add(stalk.group); } // nuca: dorso logo atrás da cabeça
  return { plant, hAt, leaf, dead, stalk };
}

// ============ PEÇA 3: talo nascendo da nuca + chuva de esporos (embaixo da folha) ============
export function pStalk({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [150, 800], shadow: 12 });
  const S = plantScene(scene, { infected: 0.85 });
  const spores = makeSporeRain({ n: 700, rate: 140, life: 4.5, size: 0.06, fall: 0.5, spread: 0.3 });
  scene.add(spores.obj);
  const c = cam(30); c.far = 1500; c.near = 0.05;
  const o = new THREE.Vector3();
  S.stalk.update(0); scene.updateMatrixWorld(true);
  setSun(scene, [-1, 6, 2], S.dead.root.localToWorld(V(0.1, 0.7, 0)), 6, 200);
  return {
    scene, camera: c,
    update(t) {
      const g = range(t, 0, 1.0);
      S.stalk.update(easeOut(g));
      S.dead.update({ t: 0, inf: 0.85 + 0.1 * g, grip: 1, droop: 1, mand: 0.05, sway: 0, nod: -0.3, bob: -0.05 });
      scene.updateMatrixWorld(true);
      const tg = S.dead.root.localToWorld(V(0.1, 0.7, 0));
      S.stalk.capsuleWorld(o);
      spores.update(t, o, { start: 1.05, wind: [0.02, 0, 0.01] });
      const sh = shake(t, 1.5, 2);
      const cp = S.dead.root.localToWorld(V(-0.35 + sh[0] * 10, 1.75 + sh[1] * 10, 3.5)), ct = S.dead.root.localToWorld(V(-0.05, 0.85, 0));
      place(c, [cp.x, cp.y, cp.z], [ct.x, ct.y, ct.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.014 }, bloom: 0.6, vig: 0.55, label: t > 1.2 ? { text: 'CÁPSULA', p: o.clone(), at: [530, 800], o: range(t, 1.2, 1.5) } : null };
    },
  };
}

// ============ PEÇA 4: um esporo pousa e gruda na casca ============
let _cutTex = null;
export function cuticleTex() { // microescultura reticulada da casca (para cor e relevo)
  if (_cutTex) return _cutTex;
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), r = rng(77);
  c.fillStyle = '#7a7a7a'; c.fillRect(0, 0, N, N);
  for (let gy = 0; gy < N; gy += 22) for (let gx = 0; gx < N; gx += 22) { // células
    const x = gx + (r() - 0.5) * 10 + ((gy / 22) % 2) * 11, y = gy + (r() - 0.5) * 10, rr = 9 + r() * 4;
    const g = c.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(200,200,200,0.9)'); g.addColorStop(0.8, 'rgba(140,140,140,0.6)'); g.addColorStop(1, 'rgba(40,40,40,0.9)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
  }
  for (let i = 0; i < 160; i++) { const x = r() * N, y = r() * N; c.fillStyle = 'rgba(10,10,10,0.8)'; c.beginPath(); c.arc(x, y, 3 + r() * 2, 0, 7); c.fill(); } // poros das cerdas
  _cutTex = new THREE.CanvasTexture(cv); _cutTex.wrapS = _cutTex.wrapT = THREE.RepeatWrapping; _cutTex.repeat.set(4, 4); _cutTex.anisotropy = 8;
  return _cutTex;
}
export function haloTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,240,200,0.0)'); g.addColorStop(0.55, 'rgba(255,236,190,0.55)'); g.addColorStop(0.75, 'rgba(255,230,180,0.25)'); g.addColorStop(1, 'rgba(255,220,170,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv);
}
export function pSporeLand({ makeStage }) {
  const scene = makeStage({ shadowSize: 3, sunDir: [-2, 6, 3], sun: 2.4, sky: { top: 0x2a3a22, mid: 0x3c5030, horizon: 0x6a7a4a, floor: 0x1a140c }, hemi: [0xf4e8c8, 0x2a2010, 0.55], envI: 0.8, rim: [0xffd0a0, 2.0, [3, 2, -4]] });
  const r = rng(78);
  const ct = cuticleTex();
  const cut = new THREE.Mesh(new THREE.SphereGeometry(30, 200, 120), new THREE.MeshPhysicalMaterial({ color: 0x3a1a0c, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, bumpMap: ct, bumpScale: 1.2, sheen: 0.5, sheenColor: new THREE.Color(0xb06030), iridescence: 0.15 }));
  cut.position.set(0, -30, 0); cut.receiveShadow = true; scene.add(cut);
  // cerdas finas e curtas, levemente curvas
  const setaG = new THREE.ConeGeometry(0.007, 1, 5, 4).translate(0, 0.5, 0);
  { const p = setaG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + y * y * 0.18); } setaG.computeVertexNormals(); }
  const se = new THREE.InstancedMesh(setaG, new THREE.MeshPhysicalMaterial({ color: 0xc8a070, roughness: 0.35, clearcoat: 0.6 }), 70);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28, d = 0.9 + r() * 9, p = V(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = Math.sqrt(900 - p.x * p.x - p.z * p.z) - 30;
    const n = p.clone().add(V(0, 30, 0)).normalize().add(V(r() - 0.5, 0.15, r() - 0.5).multiplyScalar(0.9)).normalize();
    q.setFromUnitVectors(V(0, 1, 0), n); q2.setFromAxisAngle(V(0, 1, 0), r() * 6.28); q.multiply(q2);
    m4.compose(p, q, V(1, 0.25 + r() * 0.35, 1)); se.setMatrixAt(i, m4);
  }
  se.castShadow = true; scene.add(se);
  const sp = makeSpore({ len: 2.4, r: 0.085 }); scene.add(sp.group);
  // "cola": gota brilhante e translúcida na ponta que toca a casca + halo suave no chão (redondo, não alongado)
  const TIP = V(0.98, 0.05, 0);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, 6.29, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xfff6e2, roughness: 0.02, transmission: 1, thickness: 0.08, ior: 1.42, clearcoat: 1, transparent: true, emissive: 0x2a2416, iridescence: 0.4 }));
  scene.add(drop);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  halo.rotation.x = -Math.PI / 2; scene.add(halo);
  // tubo de germinação que perfura a casca
  const germPts = [V(1.1, 0.08, 0), V(1.3, 0.05, 0.05), V(1.45, -0.02, 0.05), V(1.55, -0.25, 0.02)];
  const germ = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(germPts), 40, 0.035, 8), new THREE.MeshPhysicalMaterial({ color: 0xfff3dc, roughness: 0.3, emissive: 0x3a3020 }));
  scene.add(germ);
  // outros esporos caindo ao fundo
  const rain = makeSporeRain({ n: 220, rate: 60, life: 4, size: 0.12, fall: 1.2, spread: 3.5, seed: 4 });
  scene.add(rain.obj);
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      const land = 0.45;
      const k = range(t, 0, land);
      const y = lerp(3.2, 0.09, easeIn(k)), x = lerp(-1.6, 0, k);
      sp.group.position.set(x, y + (t > land ? -0.03 * sm(range(t, land, land + 0.15)) : 0), 0);
      sp.group.rotation.set(lerp(0.9, 0, easeOut(k)), 0.3, lerp(-0.7, 0, easeOut(k)));
      const mk = easeOut(range(t, land, land + 0.35));
      const tipW = TIP.clone().applyEuler(sp.group.rotation).add(sp.group.position);
      drop.visible = halo.visible = mk > 0.01;
      drop.position.set(tipW.x, 0.0, tipW.z); drop.scale.set(0.2 * mk + 0.001, 0.11 * mk + 0.001, 0.2 * mk + 0.001);
      halo.position.set(tipW.x, 0.012, tipW.z); const hs = (0.2 + 0.45 * mk); halo.scale.set(hs, hs, hs); halo.material.opacity = 0.45 * mk;
      const gk = range(t, 0.62, 1.0);
      germ.visible = gk > 0.01; germ.geometry.setDrawRange(0, Math.floor(germ.geometry.index.count * gk / 3) * 3);
      rain.update(t + 2, V(0, 9, -6), {});
      const sh = shake(t, 1, 9);
      const tg = V(0.15, 0.05, 0);
      place(c, [tg.x + 1.4 + sh[0], tg.y + 5.0 + sh[1], tg.z + 8.2 - t * 0.3], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.06, maxblur: 0.016 }, bloom: 0.55, vig: 0.6, label: t > land + 0.1 ? { text: 'ESPORO', p: V(-0.5, 0.15, 0), at: [220, 440], o: range(t, land + 0.1, land + 0.35) } : null };
    },
  };
}

// ============ PEÇA 5: cenário — planta de sub-bosque (~1 m) e chão úmido ============
export function pPlant({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [180, 900], shadow: 80 });
  const S = plantScene(scene);
  const hAt = S.hAt;
  const ants = [];
  for (let i = 0; i < 6; i++) { const w = makeWorker({ seed: 20 + i }); scene.add(w.root); ants.push(w); }
  const c = cam(32); c.far = 2000; c.near = 0.3;
  setSun(scene, [-1.5, 6, 2.5], V(0, 50, 10), 110, 500);
  const sp = makeSporeRain({ n: 500, rate: 90, life: 6, size: 0.3, fall: 18, spread: 2 }); scene.add(sp.obj);
  const o = new THREE.Vector3();
  return {
    scene, camera: c,
    update(t) {
      S.stalk.update(1);
      for (let i = 0; i < ants.length; i++) {
        const x = -40 + i * 6 + t * 3, z = TRAIL(x), x2 = x + 0.5;
        ants[i].root.position.set(x, hAt(x, z) + 0.1, z);
        ants[i].root.rotation.y = -Math.atan2(TRAIL(x2) - z, 0.5);
        ants[i].update({ t: t + i, dist: t * 3 + i * 0.37, walk: 1 });
      }
      scene.updateMatrixWorld(true);
      S.stalk.capsuleWorld(o);
      sp.update(t + 6, o, { floorY: hAt(o.x, o.z) });
      const tg = V(4, 62, 8);
      place(c, [tg.x + 60, tg.y + 2, tg.z + 230], [tg.x, tg.y, tg.z]);
      const deadW = S.dead.root.getWorldPosition(new THREE.Vector3());
      return { dof: { focus: c.position.distanceTo(V(0, 60, 0)), aperture: 0.0008, maxblur: 0.012 }, bloom: 0.35, vig: 0.5, label: { text: 'MORDIDA ~1 M DO CHÃO', p: deadW, at: [360, 170], o: 1 } };
    },
  };
}

export const BITE_CAM = [1.15, 1.0, 1.8, 0.4, 0.1, 0];
export const BITE_POSE = [-0.42, -0.04, 0.85]; // nod, bob, mand: cabeça levantada até a nervura, mandíbulas dos dois lados
// ============ PEÇA 6: mordida na nervura, embaixo da folha (close) ============
export function pBite({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [150, 800], shadow: 8 });
  const S = plantScene(scene, { infected: 0.0, withStalk: false });
  const c = cam(26); c.far = 1500; c.near = 0.01;
  scene.updateMatrixWorld(true);
  setSun(scene, [-1, 6, 2], S.dead.head.localToWorld(V(0.12, -0.02, 0)), 6, 200);
  return {
    scene, camera: c,
    update(t) {
      // tremor sutil (nada de convulsão)
      const DBG = (typeof location !== 'undefined' && location.search.includes('dbg'));
      const qb = typeof location !== 'undefined' && new URLSearchParams(location.search).get('bc');
      const BC = qb ? qb.split(',').map(Number) : BITE_CAM;
      const qp = typeof location !== 'undefined' && new URLSearchParams(location.search).get('bp');
      const BP = qp ? qp.split(',').map(Number) : BITE_POSE;
      const trem = Math.sin(t * 23) * 0.006 * (1 - range(t, 0, 1));
      S.dead.update({ t, inf: 0.0, grip: 1, mand: BP[2], sway: 0.2, nod: BP[0], bob: BP[1], droop: 0.4, roll: trem });
      scene.updateMatrixWorld(true);
      const head = S.dead.head.localToWorld(V(0.12, -0.02, 0));
      const sh = shake(t, 1.2, 6);
      // câmera no referencial da formiga: olhando ao longo da nervura, um pouco abaixo da folha
      const cp = S.dead.root.localToWorld(DBG ? V(0.2, 0.3, 4.5) : V(...BC.slice(0, 3)).add(V(sh[0] * 4, sh[1] * 4, 0))), ct = S.dead.root.localToWorld(DBG ? V(0.2, 0.15, 0) : V(...BC.slice(3)));
      place(c, [cp.x, cp.y, cp.z], [ct.x, ct.y, ct.z]);
      const mt = S.dead.root.localToWorld(V(0.58, 0.08, 0));
      return { dof: { focus: c.position.distanceTo(mt), aperture: 0.09, maxblur: 0.014 }, bloom: 0.3, vig: 0.55, label: { text: 'NERVURA', p: S.leaf.group.localToWorld(S.leaf.under(0.47).p.clone()), at: [520, 250], o: 1 } };
    },
  };
}

// ============ PEÇA 7: trilha de operárias (andar em tripé) ============
export function pTrail({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [25, 220] });
  const trail = x => Math.sin(x * 0.08) * 1.2;
  const hAt = forestFloor(scene, { size: 200, area: 45, leaves: 900, seed: 13, trail, trailW: 1.0, twigs: 30, seg: 220, clear: [[-1, 0, 4], [2, 3.5, 4], [-5, 0, 3], [4, 1, 3]] });
  backdrop(scene);
  const N = 9, ants = [];
  for (let i = 0; i < N; i++) { const w = makeWorker({ seed: 40 + i, tint: 0.9 + (i % 3) * 0.08 }); scene.add(w.root); ants.push(w); }
  const c = cam(30);
  setSun(scene, [-2, 6, 3], V(0, 0, 0), 8);
  return {
    scene, camera: c,
    update(t) {
      for (let i = 0; i < N; i++) {
        const sp = 1.6 + (i % 3) * 0.12;
        const s = -9 + i * 2.1 + t * sp + Math.sin(i * 7.1) * 0.3;
        const x = s, z = trail(x) + Math.sin(i * 3.7) * 0.18;
        const a = Math.atan2(trail(x + 0.2) - trail(x), 0.2);
        ants[i].root.position.set(x, hAt(x, z) + 0.06, z);
        ants[i].root.rotation.y = -a;
        ants[i].update({ t: t + i, dist: t * sp + i * 0.13, walk: 1, sway: 0.8, mand: 0.2 });
      }
      const tg = V(-0.5 + t * 1.6, hAt(0, 0) + 0.25, trail(0));
      const sh = shake(t, 2, 3);
      place(c, [tg.x + 2.6 + sh[0], tg.y + 0.75 + sh[1], tg.z + 3.6], [tg.x - 0.6, tg.y - 0.05, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.04, maxblur: 0.016 }, bloom: 0.25, vig: 0.5 };
    },
  };
}

// ============ PEÇA 8: corte raio-x (cabeça + tórax) ============
export function pXray({ makeStage }) {
  const scene = makeStage({ shadowSize: 2, sunDir: [-2, 5, 4], sun: 1.6, sky: { top: 0x16202a, mid: 0x1c2a30, horizon: 0x2a3a34, floor: 0x10161a }, hemi: [0xf0f0ff, 0x203040, 0.9], envI: 1.2, rim: [0xa8c8ff, 1.6, [3, 2, -4]] });
  const x = makeXray(); scene.add(x.root);
  const fill = new THREE.PointLight(0xffe8d0, 1.2, 3, 1.5); fill.position.set(0.3, 0.4, 0.6); scene.add(fill);
  const c = cam(28);
  return {
    scene, camera: c,
    update(t) {
      const k = range(t, 0.0, 0.8);
      x.root.rotation.y = 0;
      x.update({ k: easeInOut(k), t });
      const tg = V(0.28, 0.25, -0.02);
      const sh = shake(t, 1, 8);
      place(c, [tg.x + 0.15 + sh[0], tg.y + 0.35 + sh[1], tg.z + 2.1], [tg.x, tg.y - 0.02, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.01 }, bloom: 0.6, vig: 0.65, label: { text: 'CÉREBRO INTACTO', p: x.brainWorld(), at: [470, 290], o: 1 } };
    },
  };
}

// ============ PEÇA 9: cemitério (campo de cadáveres perto do ninho) ============
export function pGraveyard({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [60, 500], shadow: 60 });
  const r = rng(91), N = 16; // ~4 por m² numa área de ~2 x 2 m (Pontoppidan et al. 2009: média 4,4/m²)
  // mancha de cemitério perto do ninho (Pontoppidan 2009: média ~4/m², até 26/m² nas manchas densas).
  // 5 corpos enfileirados em profundidade na frente da câmera + o resto espalhado.
  const D = V(-0.316, 0, -0.949), Pp = V(0.949, 0, -0.316);
  const spots = [[2, 0, 0.7]];
  for (const [dd, lat, a] of [[6.5, -1.6, 2.2], [13, 1.8, 4.1], [21, -2.4, 1.0], [31, 2.6, 5.3]]) spots.push([2 + D.x * dd + Pp.x * lat, 0 + D.z * dd + Pp.z * lat, a]);
  while (spots.length < N) { const a = r() * 6.28, d = 20 + Math.sqrt(r()) * 70, x = -10 + Math.cos(a) * d, z = -35 + Math.sin(a) * d; if (spots.every(([p, q]) => (p - x) ** 2 + (q - z) ** 2 > 144)) spots.push([x, z, r() * 6.28]); }
  const corridor = []; for (let k = -1; k < 12; k++) corridor.push([2 + D.x * k * 3, D.z * k * 3, 2.2]);
  const hAt = forestFloor(scene, { size: 600, area: 140, leaves: 2200, seed: 17, twigs: 70, seg: 220, clear: [...spots.map(([x, z]) => [x, z, 1.4]), ...corridor] });
  backdrop(scene);
  // ninho: tronco caído apodrecido
  const log = new THREE.Mesh(new THREE.CylinderGeometry(12, 14, 160, 24, 1), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.95 }));
  log.rotation.z = Math.PI / 2; log.rotation.y = 0.25; log.position.set(-20, hAt(-20, -190) + 8, -190); log.castShadow = log.receiveShadow = true; scene.add(log);
  // um cadáver modelo (infectado, com talo), depois instanciado
  const proto = makeWorker({ seed: 61 });
  proto.update({ inf: 0.97, grip: 0.7, droop: 1, mand: 0, sway: 0, nod: -0.1 });
  const st = makeStalk({ len: 1.6 }); st.update(1); st.group.position.set(0.2, 0.31, 0); st.group.rotation.z = 0.3; proto.body.add(st.group);
  const parts = bakeObject(proto.root, { instanced: false });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const mats = spots.map(([x, z, a]) => { e.set((r() - 0.5) * 0.3, a, (r() - 0.5) * 0.3); q.setFromEuler(e); return m4.compose(V(x, hAt(x, z) + 0.06, z), q, V(1, 1, 1)).clone(); });
  for (const { geo, mat } of parts) { const im = new THREE.InstancedMesh(geo, mat, N); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; scene.add(im); }
  const c = cam(34); c.far = 1500; c.near = 0.05;
  setSun(scene, [-1.5, 6, 2.5], V(0, 0, -40), 110, 400);
  return {
    scene, camera: c,
    update(t) {
            const sh = shake(t, 2, 4);
      const f0 = V(spots[0][0], hAt(spots[0][0], spots[0][1]) + 0.3, spots[0][1]);
      const cp = f0.clone().addScaledVector(D, -4.4).addScaledVector(Pp, 0.9); cp.y = f0.y + 1.25;
      const lk = f0.clone().addScaledVector(D, 4); lk.y = f0.y - 0.15;
      place(c, [cp.x + sh[0], cp.y + sh[1], cp.z + t * 0.15], [lk.x, lk.y, lk.z]);
      return { dof: { focus: c.position.distanceTo(f0), aperture: 0.03, maxblur: 0.012 }, bloom: 0.3, vig: 0.55, label: { text: 'CEMITÉRIO', p: f0.clone().add(V(0, 0.15, 0)), at: [470, 300], o: 1 } };
    },
  };
}

