// Fungo Ophiocordyceps: talo (estroma) que nasce da nuca, cápsula fértil (ascoma) e chuva de esporos.
import * as THREE from 'three';
import { rng } from './soil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// textura de "verrugas" (peritécios) para a cápsula
let _peri = null;
function periTex() {
  if (_peri) return _peri;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, N, N);
  const r = rng(515);
  for (let i = 0; i < 420; i++) {
    const x = r() * N, y = r() * N, rad = 4 + r() * 6;
    const g = c.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
    g.addColorStop(0, '#fff'); g.addColorStop(0.7, '#aaa'); g.addColorStop(1, 'rgba(60,60,60,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
    c.fillStyle = '#222'; c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fill(); // ostíolo
  }
  _peri = new THREE.CanvasTexture(cv); _peri.wrapS = _peri.wrapT = THREE.RepeatWrapping;
  return _peri;
}

// makeStalk({len}) -> { group, update(g), capsuleWorld(target) }
// g 0..1: comprimento do talo; a cápsula lateral incha entre g=0.55 e 0.9.
// Coordenadas locais: nasce na origem e cresce em +Y (anexar na nuca da cabeça da operária).
export function makeStalk({ len = 1.35, r0 = 0.026, r1 = 0.012, seed = 3, capAt = 0.58 } = {}) {
  const group = new THREE.Group();
  const rr = rng(seed);
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    pts.push(V(-0.18 * u * u + Math.sin(u * 5 + rr()) * 0.025 * u, u * len, Math.sin(u * 3.3 + 1) * 0.06 * u + (rr() - 0.5) * 0.02 * u));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const SEGS = 90, RAD = 10;
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color(0xffe2b0) });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.castShadow = true; group.add(mesh);
  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshPhysicalMaterial({ color: 0xf0dcb8, roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(0xffffff) }));
  tipCap.castShadow = true; group.add(tipCap);
  // cápsula fértil: almofada lateral
  const capG = new THREE.Group(); group.add(capG);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0x9a5c2a, roughness: 0.6, bumpMap: periTex(), bumpScale: 2.5, sheen: 0.6, sheenColor: new THREE.Color(0xffc080), clearcoat: 0.2 }));
  cap.material.bumpMap.repeat.set(2, 2); cap.castShadow = true; capG.add(cap);
  const capT = curve.getTangentAt(capAt), capP = curve.getPointAt(capAt);
  const side = new THREE.Vector3().crossVectors(capT, V(0, 0, 1)).normalize();
  capG.position.copy(capP);
  capG.quaternion.setFromUnitVectors(V(0, 1, 0), capT);
  const pos = new THREE.Vector3(), tan = new THREE.Vector3(), nrm = new THREE.Vector3(), bin = new THREE.Vector3();
  const frames = curve.computeFrenetFrames(SEGS, false);
  let last = -1;
  const colA = new THREE.Color(0x3a2414), colB = new THREE.Color(0x8a6a44), colC = new THREE.Color(0xeedcbc);
  function build(g) {
    const L = Math.max(0.002, g);
    const n = Math.max(2, Math.ceil(SEGS * L));
    const P = [], N = [], C = [], I = [];
    const cc = new THREE.Color();
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * L;
      curve.getPointAt(u, pos);
      const fi = Math.min(SEGS, Math.round(u * SEGS));
      nrm.copy(frames.normals[fi]); bin.copy(frames.binormals[fi]);
      const v = u / L; // 0..1 ao longo do que já cresceu
      const rad = (r0 + (r1 - r0) * u) * (1 + 0.6 * Math.exp(-u * 40)) * (v > 0.94 ? Math.sqrt(Math.max(0, (1 - v) / 0.06)) * 0.4 + 0.6 : 1);
      if (v < 0.85) cc.copy(colA).lerp(colB, clamp(u * 1.4)); else cc.copy(colB).lerp(colC, (v - 0.85) / 0.15);
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const wob = 1 + Math.sin(u * 60 + a * 2) * 0.05;
        const nx = nrm.x * ca + bin.x * sa, ny = nrm.y * ca + bin.y * sa, nz = nrm.z * ca + bin.z * sa;
        P.push(pos.x + nx * rad * wob, pos.y + ny * rad * wob, pos.z + nz * rad * wob); N.push(nx, ny, nz); C.push(cc.r, cc.g, cc.b);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + RAD + 1;
      I.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.setIndex(I);
    mesh.geometry.dispose(); mesh.geometry = geo;
    curve.getPointAt(L, pos); tipCap.position.copy(pos);
    const tr = (r0 + (r1 - r0) * L) * 0.75; tipCap.scale.setScalar(tr);
  }
  function update(g) {
    g = clamp(g);
    const key = Math.round(g * 2000);
    if (key !== last) { last = key; build(g); }
    group.visible = g > 0.003;
    const cg = sm((g - capAt) / 0.32) * (g > capAt ? 1 : 0);
    capG.visible = cg > 0.01;
    // almofada achatada e deslocada para um lado do talo
    cap.scale.set(0.075 * cg, 0.11 * cg, 0.05 * cg);
    cap.position.set(0.035 * cg, 0, 0.0);
  }
  update(1);
  const capsuleWorld = (target = new THREE.Vector3()) => cap.getWorldPosition(target);
  return { group, update, capsuleWorld, curve, cap };
}

// textura macia para as partículas
let _soft = null;
export function softTex() {
  if (_soft) return _soft;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  _soft = new THREE.CanvasTexture(cv); return _soft;
}

// Chuva de esporos determinística: tudo calculado a partir de t.
// makeSporeRain({n, rate, life, size}) -> { obj, update(t, origin, {floorY, on, wind}) }
export function makeSporeRain({ n = 900, rate = 160, life = 5.5, size = 0.035, seed = 9, color = 0xfff1cf, spread = 0.6, fall = 0.55 } = {}) {
  const r = rng(seed);
  const D = Array.from({ length: n }, (_, i) => {
    const a = r() * Math.PI * 2, e = r();
    return { b: (i + r() * 0.9) / rate, v: V(Math.cos(a) * (0.3 + e) * spread, 0.25 + r() * 0.5, Math.sin(a) * (0.3 + e) * spread), sw: r() * 6.28, sf: 0.6 + r() * 1.4, fs: fall * (0.6 + r() * 0.8), k: 0.6 + r() * 0.6 };
  });
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const mat = new THREE.PointsMaterial({ size, map: softTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; obj.renderOrder = 8;
  const base = new THREE.Color(color);
  const period = n / rate;
  function update(t, origin, { floorY = -1e9, on = 1, wind = [0.06, 0, 0.02], start = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const d = D[i];
      const tt = t - start;
      let age = tt - d.b;
      if (age < 0) { P[i * 3 + 1] = -1e5; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; continue; }
      age = age % period;
      const drag = 3.2, e = (1 - Math.exp(-age * drag)) / drag; // jato rápido que freia
      let x = origin.x + d.v.x * e + wind[0] * age + Math.sin(age * d.sf + d.sw) * 0.04 * age;
      let y = origin.y + d.v.y * e - d.fs * age;
      let z = origin.z + d.v.z * e + wind[2] * age + Math.cos(age * d.sf * 0.8 + d.sw) * 0.04 * age;
      let a = clamp(age / 0.15) * clamp((life - age) / 1.0) * on;
      if (age > life) a = 0;
      if (y < floorY) { y = floorY + 0.005; a *= clamp(1 - (floorY - (origin.y + d.v.y * e - d.fs * age)) / 0.6); }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      C[i * 3] = base.r * a * d.k; C[i * 3 + 1] = base.g * a * d.k; C[i * 3 + 2] = base.b * a * d.k;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }
  return { obj, update };
}

// Esporo grande para o close (ascósporo filiforme estilizado): bastão curvo, translúcido.
export function makeSpore({ len = 1.0, r = 0.06 } = {}) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(V((u - 0.5) * len, Math.sin(u * Math.PI) * 0.12 * len, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 80, r, 16, false);
  // afinar as pontas
  const p = g.attributes.position, uv = g.attributes.uv, c = V(0, 0, 0), q = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i); curve.getPointAt(u, c);
    q.fromBufferAttribute(p, i).sub(c);
    const k = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.35);
    q.multiplyScalar(Math.max(0.15, k)); p.setXYZ(i, c.x + q.x, c.y + q.y, c.z + q.z);
  }
  g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xfff3dc, roughness: 0.25, transmission: 0.35, thickness: 0.1, clearcoat: 1, emissive: 0x3a3020, sheen: 1, sheenColor: new THREE.Color(0xffffff) });
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true;
  const grp = new THREE.Group(); grp.add(mesh);
  // septos (divisões) do esporo
  for (let i = 1; i < 8; i++) {
    const u = i / 8, cp = curve.getPointAt(u), tg = curve.getTangentAt(u);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * Math.pow(Math.sin(Math.PI * u), 0.35) * 1.01, r * 0.08, 6, 20), new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.6 }));
    ring.position.copy(cp); ring.quaternion.setFromUnitVectors(V(0, 0, 1), tg); grp.add(ring);
  }
  return { group: grp, curve };
}
