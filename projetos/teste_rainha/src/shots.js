import * as THREE from 'three';
import { makeAnt } from './ant.js';
import { soilMaterial, pebbles, displacedPlane, grass, fbm, vnoise, rng } from './soil.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';

export const DURATION = 15.0;

// [início, texto, fim?]  *palavra* = amarelo
export const CAPTIONS = [
  [0.25, 'Ela *pousa*'], [1.5, 'na *terra*'], [3.8, 'arranca'], [4.7, 'as *asas*'],
  [7.0, 'e *cava*'], [8.3, 'um *túnel*'], [9.4, '*pra baixo*'],
  [11.0, 'até uma *salinha*'], [12.5, '*sozinha*'], [13.5, 'no escuro.', 14.75],
];
export const TITLES = [[11.25, 14.75, '*SOZINHA* NO ESCURO']];
// [inícioFade, cheio, fimCheio, fimFade] para preto
export const FADES = [[-1, -1, 0, 0.25], [14.55, 15.0, 15.1, 15.2]];

const sm = smooth;

// poeira: sprites macios
let _dustTex = null;
function dustTex() {
  if (_dustTex) return _dustTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'); const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  _dustTex = new THREE.CanvasTexture(cv); return _dustTex;
}
function dustPuff(n, seed, color = 0xc79a6c) {
  const r = rng(seed), grp = new THREE.Group(), items = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex(), color, transparent: true, depthWrite: false, opacity: 0 }));
    const a = r() * Math.PI * 2;
    items.push({ s, dir: V(Math.cos(a), 0.15 + r() * 0.35, Math.sin(a)), sp: 0.4 + r() * 0.7, sz: 0.12 + r() * 0.2 });
    grp.add(s);
  }
  grp.userData.set = (age) => {
    for (const it of items) {
      const k = clamp(age / 1.4);
      it.s.position.copy(it.dir).multiplyScalar(it.sp * easeOut(k));
      const sc = it.sz * (0.5 + 1.6 * easeOut(k)); it.s.scale.set(sc, sc, sc);
      it.s.material.opacity = age < 0 ? 0 : 0.45 * (1 - k) * clamp(age / 0.08);
    }
  };
  grp.userData.set(-1);
  return grp;
}

// transições: [tempo do corte, tipo, direção]
export const TRANS = [[3.8, 'whip', 1], [7.0, 'zoom', 0], [11.0, 'whipv', 1]];

// chão de superfície com terra, pedrinhas e grama ao fundo
function surface(scene, { grassBack = true, seed = 1, tint = 0xffffff } = {}) {
  const g = displacedPlane(26, 26, 220, 220, soilMaterial(9, { bumpScale: 2.5, tint }));
  g.rotation.x = -Math.PI / 2;
  g.userData.apply((x, y) => (fbm(x * 0.35 + 50, y * 0.35 + 50, 4) - 0.5) * 0.35 + (vnoise(x * 3, y * 3) - 0.5) * 0.03);
  scene.add(g);
  const hAt = (x, z) => (fbm(x * 0.35 + 50, -z * 0.35 + 50, 4) - 0.5) * 0.35;
  scene.add(pebbles(200, (i, r) => {
    const a = r() * 6.28, d = 0.6 + r() ** 0.8 * 8, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.02 + r() ** 2.6 * 0.12;
    return { x, y: hAt(x, z) + s * 0.2, z, s, flat: 0.55 };
  }, { seed }));
  scene.add(pebbles(700, (i, r) => {
    const x = (r() - 0.5) * 9, z = (r() - 0.5) * 9, s = 0.006 + r() * 0.014;
    return { x, y: hAt(x, z) + s * 0.3, z, s, flat: 0.7 };
  }, { seed: seed + 9, color: [1.05, 0.88, 0.7] }));
  if (grassBack) {
    scene.add(grass(1600, (i, r) => {
      const x = (r() - 0.5) * 26, z = -3.0 - r() ** 0.8 * 9; return { x, y: hAt(x, z) - 0.05, z };
    }, { h: 1.3 }));
    scene.add(grass(200, (i, r) => {
      const side = r() < 0.5 ? -1 : 1; const x = side * (2.0 + r() * 4), z = -1.5 + r() * 2.5; return { x, y: hAt(x, z) - 0.03, z };
    }, { h: 0.7, seed: 8 }));
  }
  return hAt;
}
const warmSky = { top: 0x86aed4, mid: 0xb9d0e2, horizon: 0xf4dfbd };

// ============ PLANO 1: a rainha desce voando e pousa ============
function shot1({ makeStage }) {
  const scene = makeStage({ shadowSize: 2.5, sunDir: [-2.5, 5, 3], sun: 2.6, sky: warmSky, rim: [0xffc890, 1.6, [3, 2.5, -4]] });
  const hAt = surface(scene);
  const ant = makeAnt(); scene.add(ant.root);
  const puff = dustPuff(26, 4, 0xd2a271); scene.add(puff);
  const c = cam(30);
  const land = 2.0, L0 = V(-1.7, 2.7, -0.7), L1 = V(-0.25, 0, 0);
  const antAt = (t) => {
    const k = clamp(t / land);
    const x = lerp(L0.x, L1.x, 1 - (1 - k) ** 1.6), z = lerp(L0.z, L1.z, 1 - (1 - k) ** 1.6);
    const y = t < land ? lerp(L0.y, 0, 1 - (1 - k) ** 2.2) + Math.sin(t * 6) * 0.04 * (1 - k) : 0;
    const walkD = t > 2.45 ? 0.5 * ((t - 2.45) / 1.35) : 0;
    return { x: x + walkD, y, z, walkD };
  };
  return {
    scene, camera: c,
    update(t) {
      const a = antAt(t);
      ant.root.position.set(a.x, hAt(a.x, a.z) + a.y, a.z);
      ant.root.rotation.y = lerp(0.15, -0.35, sm(t / 2.6));
      ant.update({
        t, dist: a.walkD, walk: range(t, 2.4, 2.6), hz: 3.4,
        dangle: 1 - range(t, land - 0.25, land + 0.05), spread: 1 - sm(range(t, land + 0.15, land + 0.6)), flap: 1 - range(t, land - 0.1, land + 0.25),
        pitch: kf(t, [[0, 0.4], [land - 0.15, 0.15], [land + 0.08, -0.06], [land + 0.4, 0]]),
        bob: t > land ? -Math.sin(range(t, land, land + 0.35) * Math.PI) * 0.035 : 0,
        mand: 0.3 + Math.sin(t * 3) * 0.2,
      });
      puff.position.set(L1.x, hAt(L1.x, 0) + 0.02, 0); puff.userData.set(t - land + 0.03);
      // câmera acompanha com atraso e órbita contínua
      const a2 = antAt(Math.max(0, t - 0.25));
      const look = V(lerp(a.x, a2.x, 0.5) - 0.05, lerp(a.y, a2.y, 0.5) + 0.25, a.z * 0.7);
      const orb = lerp(0.5, 0.15, t / 3.8), dist = lerp(6.2, 5.0, sm(t / 3.8)), hgt = lerp(0.3, 1.2, sm(t / 2.2));
      const sh = shake(t, 3, 1);
      place(c, [look.x + Math.sin(orb) * dist + sh[0], look.y + hgt + sh[1], look.z + Math.cos(orb) * dist], [look.x, look.y, look.z]);
      const antW = ant.root.localToWorld(V(0.08, 0.34, 0));
      return {
        dof: { focus: c.position.distanceTo(antW), aperture: 0.03, maxblur: 0.02 }, bloom: 0.25, vig: 0.45,
        label: { text: 'A RAINHA', p: antW, at: [480, 400], o: range(t, 2.45, 2.85) },
      };
    },
  };
}

// ============ PLANO 2: de cima, as asas caem ============
function shot2({ makeStage }) {
  const scene = makeStage({ shadowSize: 1.6, sunDir: [-1.5, 6, 2], sun: 2.3, sky: warmSky, hemi: [0xffe0c0, 0x40220f, 0.45], rim: [0xffc890, 1.2, [3, 2.5, -4]] });
  const hAt = surface(scene, { seed: 5, grassBack: false, tint: 0x9a7058 });
  const ant = makeAnt(); scene.add(ant.root);
  ant.root.position.set(0, hAt(0, 0), 0); ant.root.rotation.y = -Math.PI / 2 + 0.12;
  ant.update({ t: 0, spread: 0, walk: 0 });
  ant.root.updateMatrixWorld(true);
  const order = [[0, 0.3], [2, 0.8], [1, 1.3], [3, 1.75]];
  const r = rng(77);
  const loose = order.map(([wi, td], k) => {
    const w = ant.wings[wi];
    const m = w.mesh.clone(); m.matrixAutoUpdate = true;
    const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3();
    w.mesh.matrixWorld.decompose(p0, q0, s0);
    m.visible = false; scene.add(m);
    const side = w.s;
    const lx = ant.root.localToWorld(V(-0.15 - r() * 0.35 - (w.fore ? 0.2 : 0), 0, side * (0.32 + r() * 0.12)));
    lx.y = hAt(lx.x, lx.z) + 0.025 + k * 0.004;
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ant.root.rotation.y + Math.PI + side * (0.5 + r() * 0.5), 0));
    return { w, m, td, p0, q0, s0, p1: lx, q1, spin: (r() - 0.5) * 2 };
  });
  const c = cam(30);
  const tq = new THREE.Quaternion();
  return {
    scene, camera: c,
    update(t) {
      let tw = 0; for (const L of loose) tw += Math.exp(-((t - L.td + 0.05) ** 2) / 0.01) * L.w.s;
      ant.update({ t: t + 4, spread: 0, walk: 0, dangle: 0, flap: 0, pitch: 0.03 * tw, bob: -0.01 * Math.abs(tw), mand: 0.2 + 0.4 * Math.abs(tw), nod: -0.1 * Math.abs(tw) });
      ant.body.rotation.x = 0.14 * tw;
      for (const L of loose) {
        const a = t - L.td;
        if (a < 0) {
          L.w.mesh.visible = true; L.m.visible = false;
          L.w.hinge.rotation.z += range(t, L.td - 0.3, L.td) * 0.3;
        } else {
          L.w.mesh.visible = false; L.m.visible = true;
          const k = clamp(a / 0.9), ke = easeInOut(k);
          L.m.position.lerpVectors(L.p0, L.p1, ke);
          L.m.position.y += Math.sin(k * Math.PI) * 0.25 * (1 - k * 0.3);
          tq.copy(L.q0).slerp(L.q1, easeOut(k));
          const wob = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(k * 9) * 0.45 * (1 - k), L.spin * k * (1 - k) * 2, Math.sin(k * 7 + 1) * 0.35 * (1 - k)));
          L.m.quaternion.copy(tq).multiply(wob);
          L.m.scale.copy(L.s0);
        }
      }
      const o = t / 3.2;
      const tg = V(0.02, 0.15, -0.12);
      const sh = shake(t, 3, 3);
      const ang = lerp(-0.35, 0.3, o), hgt = lerp(5.2, 4.4, easeInOut(o)), back = lerp(1.7, 1.35, o);
      place(c, [tg.x + Math.sin(ang) * back + sh[0], hgt + sh[1], tg.z + Math.cos(ang) * back], [tg.x, tg.y, tg.z], lerp(0.06, -0.06, o));
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.018 }, bloom: 0.3, vig: 0.6, exposure: 0.95 };
    },
  };
}

// ============ PLANO 3: corte lateral (formigueiro de vidro) ============
const TOP = 0, DEPTH = 0.8, R = 0.44;
const pathX = y => 0.18 * Math.sin(y * 0.55 + 0.4) + 0.06 * Math.sin(y * 1.4);
const CH = { x: 0.25, y: -5.5, rx: 1.35, ry: 0.6, d: 0.85 };
function shot3({ makeStage }) {
  const scene = makeStage({ shadowSize: 3.2, sunDir: [-2, 5, 5], sun: 2.1, sky: { top: 0x9fb8cc, mid: 0xc6d3dc, horizon: 0xe8dcc8 }, hemi: [0xffe6c8, 0x6a4022, 0.85], rim: [0xffd0a0, 0.4, [3, 2, 3]] });
  const key = scene.userData.key;
  const FW = 9, FH = 8.5;
  const mat = soilMaterial(3, { bumpScale: 3.5 });
  mat.vertexColors = true;
  const face = displacedPlane(FW, FH, 300, 280, mat);
  face.position.set(0, TOP - FH / 2, 0);
  scene.add(face);
  const geo = face.geometry, np = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(np * 3).fill(1), 3));
  const base = geo.attributes.position.array.slice();
  const nz = new Float32Array(np), nr = new Float32Array(np);
  for (let i = 0; i < np; i++) {
    const x = base[i * 3], y = base[i * 3 + 1] + face.position.y;
    nz[i] = (fbm(x * 1.2 + 9, y * 1.2 + 9, 3) - 0.5) * 0.06;
    nr[i] = (vnoise(x * 6 + 3, y * 6) - 0.5) * 0.1 + (vnoise(x * 1.5, y * 1.5 + 7) - 0.5) * 0.12;
  }
  let last = '';
  function carve(front, chK) {
    const key = front.toFixed(4) + chK.toFixed(4); if (key === last) return; last = key;
    const p = geo.attributes.position, col = geo.attributes.color;
    for (let i = 0; i < np; i++) {
      const x = base[i * 3], y = base[i * 3 + 1] + face.position.y;
      let d = 0;
      const rr = R * (1 + nr[i]);
      let rad = rr;
      if (y < front) { const dy = front - y; rad = dy < rr ? Math.sqrt(rr * rr - dy * dy) : 0; }
      const u = Math.abs(x - pathX(Math.min(y, front))) / Math.max(rad, 1e-4);
      if (rad > 0 && u < 1) d = DEPTH * smooth((1 - u) / 0.32) * Math.min(1, (rad / rr) * 1.6);
      if (chK > 0) {
        const e = ((x - CH.x) / (CH.rx * chK)) ** 2 + ((y - CH.y) / (CH.ry * chK)) ** 2;
        if (e < 1) d = Math.max(d, CH.d * smooth((1 - e) / 0.35));
      }
      p.setZ(i, -d + nz[i]);
      const ao = 1 - 0.78 * clamp(d / DEPTH) ** 0.8;
      col.setXYZ(i, ao, ao * 0.95, ao * 0.9);
    }
    p.needsUpdate = true; col.needsUpdate = true; geo.computeVertexNormals();
  }
  // faixa da superfície com grama no topo
  const top = displacedPlane(16, 8, 120, 70, soilMaterial(5));
  top.rotation.x = -Math.PI / 2; top.position.set(0, TOP, -4);
  top.userData.apply((x, y) => (vnoise(x * 2, y * 2) - 0.5) * 0.06);
  scene.add(top);
  scene.add(grass(1500, (i, r) => ({ x: (r() - 0.5) * 16, y: TOP - 0.02, z: -0.15 - r() ** 0.7 * 7.5 }), { h: 0.9, seed: 12 }));
  // montinho na boca do túnel
  scene.add(pebbles(60, (i, r) => {
    const sd = r() < 0.5 ? -1 : 1, d = R + 0.05 + r() * 0.55;
    return { x: pathX(0) + sd * d, y: TOP + 0.02, z: -0.08 - r() * 0.5, s: 0.02 + r() * 0.05, flat: 0.6 };
  }, { seed: 31 }));
  scene.add(pebbles(260, (i, r) => {
    let x, y, s, ok = false, n = 0;
    while (!ok && n++ < 50) {
      x = (r() - 0.5) * FW; y = TOP - 0.2 - r() * (FH - 0.3); s = 0.025 + r() ** 2.6 * 0.16;
      const inT = Math.abs(x - pathX(y)) < R * 1.15 + s + 0.05 && y > CH.y - 0.3;
      const e = ((x - CH.x) / (CH.rx + s + 0.15)) ** 2 + ((y - CH.y) / (CH.ry + s + 0.15)) ** 2;
      ok = !inT && e > 1;
    }
    return { x, y, z: -s * 0.3, s, flat: 0.5 };
  }, { axis: 'z', seed: 21 }));
  // raizinhas claras
  for (const [x0, len, sd] of [[-2.2, 2.8, 1], [2.4, 2.0, 2], [-3.4, 1.4, 3]]) {
    const r = rng(sd * 13), pts = [];
    for (let k = 0; k <= 14; k++) pts.push(V(x0 + Math.sin(k * 1.7 + sd) * 0.1 + (r() - 0.5) * 0.08, TOP - k / 14 * len, -0.02));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.025, 8), new THREE.MeshStandardMaterial({ color: 0xd9c7a6, roughness: 0.8 }));
    tube.castShadow = true; scene.add(tube);
  }
  const ant = makeAnt(); scene.add(ant.root);
  for (const w of ant.wings) w.hinge.visible = false;
  // grãos: saem da frente da cabeça, pulam pra fora do corte e caem pela parede
  const NG = 80, grains = pebbles(NG, () => ({ x: 0, y: 0, z: 0, s: 0.03 }), { seed: 40, color: [0.85, 0.62, 0.42] });
  scene.add(grains);
  const gr = rng(41), gdat = Array.from({ length: NG }, (_, i) => ({ b: i / NG * 3.4, vx: 0.2 + gr() * 0.7, vy: 0.3 + gr() * 0.6, vz: 1.4 + gr() * 1.0, s: 0.018 + gr() * 0.025, rot: gr() * 6 }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const front = t => kf(t, [[0, -0.5], [3.3, CH.y + 0.35]], (x) => easeInOut(x) * 0.3 + x * 0.7);
  const c = cam(32);
  const qb = new THREE.Quaternion(), mb = new THREE.Matrix4();
  const AS = 0.85; ant.root.scale.setScalar(AS);
  return {
    scene, camera: c,
    update(t) {
      const fr = front(t);
      const chK = easeOut(range(t, 3.0, 3.7));
      carve(fr, chK);
      // de perfil: cabeça pra baixo, barriga na parede esquerda do túnel
      const ay = fr + 0.5 * AS;
      const slope = (pathX(ay - 0.05) - pathX(ay + 0.05)) / 0.1;
      const fwd = V(slope, -1, 0).normalize(), up = V(-fwd.y, fwd.x, 0), side = new THREE.Vector3().crossVectors(fwd, up);
      mb.makeBasis(fwd, up, side); qb.setFromRotationMatrix(mb);
      ant.root.quaternion.copy(qb);
      const ax = pathX(ay) - R * 0.62;
      ant.root.position.set(ax, ay, -DEPTH * 0.52);
      ant.update({ t: t + 8, dist: -fr / AS, walk: 1, scrape: 0.8 * (1 - chK), mand: 0.5 + 0.5 * Math.sin(t * 9), nod: Math.sin(t * 9) * 0.12 * (1 - chK) - 0.05, sway: 0.6 });
      for (let i = 0; i < NG; i++) {
        const g = gdat[i], a = t - g.b;
        if (a < 0 || a > 1.0 || g.b > 3.3) { m4.makeScale(0, 0, 0); grains.setMatrixAt(i, m4); continue; }
        const fy = front(g.b) + 0.02, hx = pathX(fy) + 0.05;
        e.set(g.rot + a * 6, a * 4, 0); q.setFromEuler(e);
        const zz = Math.min(-DEPTH * 0.5 + g.vz * a, 0.12);
        m4.compose(V(hx + g.vx * a, fy + g.vy * a - 5.5 * a * a, zz), q, V(g.s, g.s, g.s));
        grains.setMatrixAt(i, m4);
      }
      grains.instanceMatrix.needsUpdate = true;
      // câmera de frente, desce acompanhando, sempre se mexendo
      const cy = kf(t, [[0, -1.55], [0.6, -1.75], [3.3, -3.9], [4.0, -4.35]], (x) => x);
      const sh = shake(t, 3, 5);
      const dz = kf(t, [[0, 8.0], [1.2, 6.6], [4.0, 5.9]]);
      place(c, [0.6 + Math.sin(t * 0.7) * 0.45 + sh[0], cy + 0.3 + sh[1], dz], [pathX(ay) * 0.4 + 0.15, cy, -0.3]);
      key.target.position.set(ax, ay, 0); key.position.set(ax - 2, ay + 5, 5);
      return { dof: { focus: c.position.distanceTo(V(ax, ay, -DEPTH * 0.5)), aperture: 0.009, maxblur: 0.014 }, bloom: 0.2, vig: 0.5, exposure: lerp(1.0, 0.92, t / 4) };
    },
  };
}

// ============ PLANO 4: a salinha escura ============
function shot4({ makeStage }) {
  const scene = makeStage({ shadowSize: 2.6, sunDir: [-1.5, 6, 1.5], sun: 0.35, sky: { top: 0x1a0d06, mid: 0x1a0d06, horizon: 0x2a160a, floor: 0x1a0d06 }, hemi: [0xffb070, 0x2a1408, 0.22], envI: 0.55, rim: [0xff9a50, 0.25, [3, 2, -3]] });
  const BX = 1.35, BZ = 0.95, FL = -0.42;
  const chan = (x, z) => { // canal do túnel chegando pela esquerda/fundo
    const dx = -0.82, dz = -0.57; // direção normalizada para fora
    const s = (x * dx + z * dz), perp = Math.abs(-x * dz + z * dx);
    if (s < 1.3) return 0;
    const w = 0.42; if (perp > w) return 0;
    return Math.sqrt(1 - (perp / w) ** 2);
  };
  const hW = (x, z) => {
    const e = Math.sqrt((x / BX) ** 2 + (z / BZ) ** 2);
    let h = (fbm(x * 0.8 + 4, z * 0.8 + 4, 3) - 0.5) * 0.12;
    const bowl = 1 - smooth((e - 0.78) / 0.3);
    h = lerp(h, FL + (vnoise(x * 3, z * 3) - 0.5) * 0.03 + e * e * 0.08, bowl);
    const ch = chan(x, z);
    if (ch > 0) h = Math.min(h, lerp(h, -0.38, Math.sqrt(ch)));
    return h;
  };
  const g = displacedPlane(12, 12, 260, 260, soilMaterial(4.5, { bumpScale: 3 }));
  g.rotation.x = -Math.PI / 2;
  g.userData.apply((x, y) => hW(x, -y));
  scene.add(g);
  scene.add(pebbles(260, (i, r) => {
    let x, z, ok = false, n = 0, s;
    while (!ok && n++ < 40) { x = (r() - 0.5) * 10; z = (r() - 0.5) * 9; s = 0.03 + r() ** 2.6 * 0.14; ok = Math.sqrt((x / (BX + 0.2)) ** 2 + (z / (BZ + 0.2)) ** 2) > 1.05 && chan(x, z) === 0; }
    return { x, y: hW(x, z) + s * 0.2, z, s, flat: 0.6 };
  }, { seed: 51 }));
  scene.add(pebbles(60, (i, r) => {
    const a = r() * 6.28, d = 0.3 + r() * 0.65; const x = Math.cos(a) * d * BX, z = Math.sin(a) * d * BZ, s = 0.01 + r() * 0.03;
    return { x, y: hW(x, z) + s * 0.3, z, s, flat: 0.7 };
  }, { seed: 52, color: [0.75, 0.55, 0.38] }));
  // luz quente que vem do túnel / de cima
  const spot = new THREE.SpotLight(0xffb36b, 34, 14, 0.36, 0.7, 1.6);
  spot.position.set(-0.6, 5.5, 0.6); spot.target.position.set(0.1, FL, 0.1);
  spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.radius = 6;
  scene.add(spot, spot.target);
  const ant = makeAnt(); scene.add(ant.root);
  for (const w of ant.wings) w.hinge.visible = false;
  const P0 = V(-2.6, 0, -1.8), P1 = V(-0.1, 0, 0.08);
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      const k = range(t, 0, 1.9), ke = easeOut(k);
      const p = P0.clone().lerp(P1, ke);
      const ang = Math.atan2(-(P1.z - P0.z), P1.x - P0.x);
      const turn = kf(t, [[1.9, 0], [2.8, 0.55]]);
      ant.root.position.set(p.x, hW(p.x, p.z), p.z);
      ant.root.rotation.y = ang + turn;
      const dist = P0.distanceTo(P1) * ke;
      ant.update({ t: t + 12, dist, walk: 1 - range(t, 1.6, 2.0), sway: lerp(1, 0.35, range(t, 2.5, 3.8)), mand: 0.2, bob: -0.015 * range(t, 2.6, 3.4), nod: -0.12 * range(t, 2.6, 3.4) });
      // inclina o corpo na rampa do canal
      const hA = hW(p.x + 0.15 * Math.cos(ang), p.z - 0.15 * Math.sin(ang)), hB = hW(p.x - 0.15 * Math.cos(ang), p.z + 0.15 * Math.sin(ang));
      ant.body.rotation.z += Math.atan2(hA - hB, 0.3) * 0.8;
      spot.intensity = lerp(34, 18, sm(range(t, 1.5, 4)));
      const o = t / 4;
      const a = lerp(0.4, 0.1, sm(o)), r = lerp(4.6, 3.3, easeInOut(o)), hgt = lerp(6.2, 4.4, easeInOut(o));
      const tg = V(lerp(-0.8, -0.1, sm(range(t, 0, 2))), FL + 0.15, lerp(-0.5, 0.1, sm(range(t, 0, 2))));
      const sh = shake(t, 2, 7);
      place(c, [tg.x + Math.sin(a) * r + sh[0], hgt + sh[1], tg.z + Math.cos(a) * r], [tg.x, tg.y, tg.z]);
      const aw = ant.root.localToWorld(V(0, 0.25, 0));
      return { dof: { focus: c.position.distanceTo(aw), aperture: 0.012, maxblur: 0.014 }, bloom: 0.3, vig: lerp(0.62, 0.9, sm(o)), exposure: lerp(1.05, 0.85, sm(o)) };
    },
  };
}

export const SHOTS = [
  { start: 0.0, end: 3.8, build: shot1 },
  { start: 3.8, end: 7.0, build: shot2 },
  { start: 7.0, end: 11.0, build: shot3 },
  { start: 11.0, end: 15.0, build: shot4 },
];
