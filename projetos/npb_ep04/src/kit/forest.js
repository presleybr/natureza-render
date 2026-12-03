// Cenário de sub-bosque úmido. Escala: 1 unidade = 1 cm (a operária tem ~1,1 cm).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soilMaterial, pebbles, displacedPlane, grass, fbm, vnoise, rng } from './soil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };

export const forestSky = { top: 0x4e6a4a, mid: 0x6f8a62, horizon: 0x93a87a, floor: 0x2a2014 };
export const forestStage = { sky: forestSky, hemi: [0xf4ecc8, 0x2c3018, 0.75], sun: 2.2, rim: [0xffd9a0, 1.2, [4, 3, -5]] };

// ---------- texturas de folha ----------
const _leafTex = {};
export function leafCanvas(kind) {
  if (_leafTex[kind]) return _leafTex[kind];
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), r = rng(kind.length * 97 + 3);
  const pal = {
    top: ['#2f5a1e', '#3f7426', '#5f8f3a', 'rgba(170,210,120,0.55)'],
    under: ['#5f8a48', '#77a05a', '#8fb46c', 'rgba(220,235,180,0.75)'],
    dead: ['#9c7a4c', '#b08a56', '#c9a26a', 'rgba(90,60,30,0.6)'],
  }[kind];
  const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, pal[1]); g.addColorStop(0.5, pal[2]); g.addColorStop(1, pal[0]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 1800; i++) { // manchas
    const x = r() * W, y = r() * H, rad = 2 + r() ** 3 * 40;
    c.fillStyle = kind === 'dead' ? `rgba(${60 + r() * 60},${40 + r() * 30},${20},${0.05 + r() * 0.15})` : `rgba(${r() < 0.5 ? '20,40,10' : '150,190,90'},${0.03 + r() * 0.06})`;
    c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
  }
  c.strokeStyle = pal[3]; c.lineCap = 'round';
  // nervura central (y = metade) e secundárias
  c.lineWidth = kind === 'under' ? 14 : 9; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
  for (let i = 1; i < 14; i++) {
    const x0 = i / 14 * W * 0.95;
    for (const s of [1, -1]) {
      c.lineWidth = kind === 'under' ? 5 : 3.5;
      c.beginPath(); c.moveTo(x0, H / 2);
      c.bezierCurveTo(x0 + 50, H / 2 + s * 90, x0 + 110, H / 2 + s * 170, x0 + 150, H / 2 + s * 250); c.stroke();
      c.lineWidth = 1.2; c.globalAlpha = 0.5;
      for (let k = 0; k < 6; k++) { const yy = H / 2 + s * (40 + k * 35); c.beginPath(); c.moveTo(x0 + 30 + k * 18, yy); c.lineTo(x0 + 70 + k * 18 + r() * 20, yy + s * (r() * 30)); c.stroke(); }
      c.globalAlpha = 1;
    }
  }
  if (kind === 'dead') for (let i = 0; i < 25; i++) { c.fillStyle = `rgba(40,25,12,${0.2 + r() * 0.3})`; c.beginPath(); c.ellipse(r() * W, r() * H, 5 + r() * 30, 4 + r() * 18, r() * 3, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  _leafTex[kind] = t; return t;
}

// geometria de folha: nervura em +X (0..len), largura em Z, face de cima = +Y
export function leafShape(len, wid, { droop = 0.15, cup = 0.12, twist = 0, sx = 48, sy = 18, tipCurl = 0, roll = 0, ridge = 0 } = {}) {
  const half = u => 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.035)), 0.75) * (1 - 0.25 * u);
  const Y = (u, v) => -droop * len * u * u - cup * wid * v * v * (0.3 + u) + Math.sin(u * 9 + v * 4) * 0.008 * len + tipCurl * len * Math.max(0, u - 0.8) ** 2 * 5
    + roll * wid * Math.max(0, Math.abs(v) - 0.55) ** 2 * 6 * (0.6 + 0.4 * Math.sin(u * 7 + v)) + ridge * len * Math.exp(-((v / 0.07) ** 2)) * (1 - 0.7 * u);
  const g = new THREE.PlaneGeometry(1, 1, sx, sy);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i) * 2 - 1;
    const z = v * half(u);
    p.setXYZ(i, u * len, Y(u, v) + twist * z * u, z);
  }
  g.computeVertexNormals();
  // a PlaneGeometry original aponta normal +Z; depois de remapear, garantir face de cima = +Y
  const n = g.attributes.normal; let sy0 = 0; for (let i = 0; i < n.count; i++) sy0 += n.getY(i);
  if (sy0 < 0) { const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const a = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = a; } g.computeVertexNormals(); }
  const mid = u => V(u * len, Y(u, 0), 0);
  return { geo: g, mid, half, Y, len, wid };
}

// folha viva com nervura saliente embaixo. -> { group, info: leafShape, under(u) }
export function makeLeaf(len = 16, wid = 6.5, opt = {}) {
  const L = leafShape(len, wid, opt);
  const group = new THREE.Group();
  const top = new THREE.Mesh(L.geo, new THREE.MeshPhysicalMaterial({ map: leafCanvas('top'), roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, side: THREE.FrontSide, sheen: 0.3, sheenColor: new THREE.Color(0xd8f0a0) }));
  const bot = new THREE.Mesh(L.geo, new THREE.MeshStandardMaterial({ map: leafCanvas('under'), roughness: 0.75, side: THREE.BackSide, emissiveMap: leafCanvas('under'), emissive: 0x8aac58, emissiveIntensity: 0.6 })); // translucidez fake
  top.castShadow = bot.castShadow = true; top.receiveShadow = bot.receiveShadow = true;
  group.add(top, bot);
  // nervura central saliente na face de baixo
  const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30 * 0.97; pts.push(L.mid(u).add(V(0, -0.02, 0))); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tg = new THREE.TubeGeometry(curve, 120, 1, 10, false);
  { const pp = tg.attributes.position, uv = tg.attributes.uv, c = V(0, 0, 0), q = V(0, 0, 0);
    for (let i = 0; i < pp.count; i++) { const u = uv.getX(i); curve.getPointAt(u, c); q.fromBufferAttribute(pp, i).sub(c); const rr = 0.095 * (1 - u * 0.8); q.multiplyScalar(rr); q.y = Math.min(q.y, 0.02); pp.setXYZ(i, c.x + q.x, c.y + q.y, c.z + q.z); }
    tg.computeVertexNormals(); }
  const rib = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0xa8c882, roughness: 0.6 }));
  rib.castShadow = true; group.add(rib);
  const ribR = u => 0.095 * (1 - u * 0.8);
  // ponto embaixo da nervura: posição, tangente e normal da folha (para cima)
  const under = (u) => {
    const p = L.mid(u), p2 = L.mid(u + 0.01), t = p2.clone().sub(p).normalize();
    const n = V(-t.y, t.x, 0).normalize();
    return { p: p.clone().addScaledVector(n, -ribR(u) * 0.9), t, n, r: ribR(u) };
  };
  return { group, info: L, under, ribR };
}

// planta de sub-bosque: caule com folhas alternadas; uma folha "da mordida" em biteH (cm)
// -> { group, bite: {leaf, frameWorld(u)} }
export function makePlant({ height = 120, biteH = 100, seed = 4, nLeaves = 16 } = {}) {
  const group = new THREE.Group(), r = rng(seed);
  const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(V(Math.sin(u * 2.2 + seed) * 2.5 * u, u * height, Math.cos(u * 1.7 + seed) * 2 * u)); }
  const stemC = new THREE.CatmullRomCurve3(pts);
  const sg = new THREE.TubeGeometry(stemC, 160, 1, 12, false);
  { const pp = sg.attributes.position, uv = sg.attributes.uv, c = V(0, 0, 0), q = V(0, 0, 0);
    for (let i = 0; i < pp.count; i++) { const u = uv.getX(i); stemC.getPointAt(u, c); q.fromBufferAttribute(pp, i).sub(c).multiplyScalar(0.55 * (1 - u * 0.6) * (1 + 0.15 * Math.exp(-((u * 12) % 1.0) * 8))); pp.setXYZ(i, c.x + q.x, c.y + q.y, c.z + q.z); }
    sg.computeVertexNormals(); }
  const stemMat = new THREE.MeshPhysicalMaterial({ color: 0x5c7a34, roughness: 0.55, clearcoat: 0.3 });
  const nodeMat = new THREE.MeshPhysicalMaterial({ color: 0x4e6a2c, roughness: 0.6, clearcoat: 0.2 });
  const stem = new THREE.Mesh(sg, stemMat); stem.castShadow = stem.receiveShadow = true; group.add(stem);
  const leaves = [];
  let bite = null;
  for (let i = 0; i < nLeaves; i++) {
    const h = 0.16 + (i / (nLeaves - 1)) * 0.82;
    const isBite = !bite && h * height >= biteH - 6;
    const uh = isBite ? biteH / height : h;
    const p0 = stemC.getPointAt(uh);
    const az = i * 2.4 + (isBite ? 0 : r() * 0.4);
    const len = isBite ? 24 : 16 + r() * 14, wid = len * (0.4 + r() * 0.07);
    const lf = makeLeaf(len, wid, { droop: 0.12 + r() * 0.1, cup: 0.1, twist: (r() - 0.5) * 0.2 });
    const holder = new THREE.Group(); holder.position.copy(p0); holder.rotation.y = az; group.add(holder);
    // pecíolo
    const pl = 3 + r() * 1.5;
    const pc = new THREE.CatmullRomCurve3([V(0, 0, 0), V(pl * 0.5, pl * 0.35, 0), V(pl, pl * 0.4, 0)]);
    const pm = new THREE.Mesh(new THREE.TubeGeometry(pc, 16, 0.18, 8), stemMat); pm.castShadow = true; holder.add(pm);
    // nó do caule e pulvino na base do pecíolo
    const node = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), nodeMat); node.scale.set(0.75, 0.55, 0.75); node.position.copy(p0); group.add(node);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.12, 8, 20), nodeMat); ring.rotation.x = Math.PI / 2; ring.position.copy(p0).add(V(0, -0.35, 0)); group.add(ring);
    lf.group.position.set(pl, pl * 0.4, 0); lf.group.rotation.z = isBite ? 0.02 : 0.1 + r() * 0.25; lf.group.rotation.x = isBite ? 0 : (r() - 0.5) * 0.4;
    holder.add(lf.group);
    leaves.push(lf);
    if (isBite) bite = { leaf: lf, holder };
  }
  return { group, bite, leaves, stemC };
}

// ---------- chão de floresta ----------
let _deadGeos = null;
function deadLeafGeos() {
  if (_deadGeos) return _deadGeos;
  // folhas secas com curvatura, borda enrolada e nervura saliente
  _deadGeos = [
    leafShape(1, 0.42, { droop: -0.03, cup: -0.06, roll: 0.22, ridge: 0.012, sx: 28, sy: 12 }).geo,
    leafShape(1, 0.6, { droop: 0.05, cup: 0.1, roll: 0.35, ridge: 0.01, sx: 28, sy: 12, tipCurl: 0.3 }).geo,
    leafShape(1, 0.32, { droop: 0.07, cup: -0.12, roll: 0.15, twist: 0.25, ridge: 0.014, sx: 28, sy: 12 }).geo,
    leafShape(1, 0.5, { droop: -0.02, cup: 0.05, roll: 0.5, ridge: 0.01, sx: 28, sy: 14 }).geo,
  ];
  for (const g of _deadGeos) g.translate(-0.5, 0, 0);
  return _deadGeos;
}

// forestFloor(scene, {size, seed, trail, leaves, center}) -> hAt(x,z)
// trail: função z(x) da trilha (faixa com menos folhas), ou null
export function forestFloor(scene, { size = 260, seed = 1, trail = null, trailW = 5, leaves = 1400, area = 120, cx = 0, cz = 0, moss = false, seg = 260, twigs = 60, clear = [], leafScale = 1, clearRemove = false } = {}) {
  const amp = 2.2;
  const hAt = (x, z) => (fbm(x * 0.012 + 50, -z * 0.012 + 50, 4) - 0.5) * amp * 2 + (vnoise(x * 0.15, z * 0.15, 0, 3) - 0.5) * 0.4 + (vnoise(x * 0.55, z * 0.55, 0, 8) - 0.5) * 0.28;
  const mat = soilMaterial(size / 5, { tint: 0x55432f, bumpScale: 4.5 });
  const g = displacedPlane(size, size, seg, seg, mat);
  g.rotation.x = -Math.PI / 2; g.position.set(cx, 0, cz);
  g.userData.apply((x, y) => hAt(x + cx, -y + cz));
  scene.add(g);
  const r = rng(seed * 7 + 1);
  const inClear = (x, z, pad = 0) => clear.some(([a, b, rr]) => (x - a) ** 2 + (z - b) ** 2 < (rr + pad) ** 2);
  const onTrail = (x, z) => trail ? Math.abs(z - trail(x)) < trailW : false;
  // folhas caídas
  const tex = leafCanvas('dead');
  const geos = deadLeafGeos();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  geos.forEach((geo, gi) => {
    const n = Math.floor(leaves / geos.length);
    const lm = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.5, roughness: 0.72, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(geo, lm, n);
    let k = 0;
    for (let i = 0; i < n; i++) {
      let x, z, tries = 0;
      const s = (5 + r() ** 1.5 * 9) * leafScale;
      do { x = cx + (r() - 0.5) * area * 2; z = cz + (r() - 0.5) * area * 2; tries++; } while (onTrail(x, z) && r() < 0.92 && tries < 40);
      const flat = inClear(x, z, s * 0.6) || onTrail(x, z);
      if (flat && (clearRemove || r() < 0.6)) { m4.makeScale(0, 0, 0); im.setMatrixAt(k, m4); im.setColorAt(k, col); k++; continue; } // deixa a terra aparecer
      e.set(flat ? 0 : (r() - 0.5) * 0.25, r() * 6.28, flat ? 0 : (r() - 0.5) * 0.25); q.setFromEuler(e);
      // nas áreas livres (perto da câmera/formiga) as folhas ficam achatadas no chão, sem bloquear
      if (flat) m4.compose(V(x, hAt(x, z) + 0.02 + (i % 11) * 0.004, z), q, V(s, s * 0.3, s));
      else m4.compose(V(x, hAt(x, z) + 0.05 + (i % 7) * 0.035, z), q, V(s, s * 0.6, s));
      im.setMatrixAt(k, m4);
      const kk = r();
      if (kk < 0.4) col.setRGB(0.48 + r() * 0.15, 0.36 + r() * 0.1, 0.25); else if (kk < 0.62) col.setRGB(0.78, 0.64 + r() * 0.08, 0.46); else if (kk < 0.82) col.setRGB(0.5, 0.56, 0.32); else col.setRGB(0.3, 0.22, 0.15);
      if (flat) col.multiplyScalar(0.62);
      im.setColorAt(k, col); k++;
    }
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
  });
  // gravetos
  const tw = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.25, 1, 7), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 }), twigs);
  for (let i = 0; i < twigs; i++) {
    let x = cx + (r() - 0.5) * area * 2, z = cz + (r() - 0.5) * area * 2; const L = 6 + r() * 20, s = 0.6 + r() * 1.2;
    if (inClear(x, z, L * 0.5)) { x += 1e4; }
    e.set(Math.PI / 2 + (r() - 0.5) * 0.1, 0, r() * 6.28, 'YXZ'); e.set(0, r() * 6.28, Math.PI / 2 + (r() - 0.5) * 0.1, 'YXZ'); q.setFromEuler(e);
    m4.compose(V(x, hAt(x, z) + 0.25 * s, z), q, V(s, L, s)); tw.setMatrixAt(i, m4);
  }
  tw.castShadow = tw.receiveShadow = true; scene.add(tw);
  // pedrinhas e grãos de terra
  scene.add(pebbles(140, (i, rr) => { const x = cx + (rr() - 0.5) * area * 1.6, z = cz + (rr() - 0.5) * area * 1.6, s = (0.2 + rr() ** 3 * 1.5) * (inClear(x, z) ? 0.15 : 1); return { x, y: hAt(x, z) + s * 0.2, z, s, flat: 0.55 }; }, { seed: seed + 3, color: [0.42, 0.38, 0.34] }));
  if (clear.length) {
    scene.add(pebbles(Math.min(1400, clear.length * 160), (i, rr) => {
      const [a, b, R] = clear[i % clear.length]; const ang = rr() * 6.28, d = Math.sqrt(rr()) * R * 1.3;
      const x = a + Math.cos(ang) * d, z = b + Math.sin(ang) * d, s = 0.015 + rr() ** 3 * 0.08;
      return { x, y: hAt(x, z) + s * 0.15, z, s, flat: 0.6 };
    }, { seed: seed + 21, color: [0.26, 0.21, 0.17] }));
  }
  if (moss) {
    // mudinhas e musgo verde (umidade)
    scene.add(grass(900, (i, rr) => { let x, z; do { x = cx + (rr() - 0.5) * area * 2; z = cz + (rr() - 0.5) * area * 2; } while (onTrail(x, z)); return { x, y: hAt(x, z) - 0.1, z }; }, { h: 7, seed: seed + 11 }));
  }
  return hAt;
}

// Bake: junta todas as malhas de um objeto (já posado) por material -> lista de {geo, mat}
export function bakeObject(obj, { instanced = true } = {}) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const byMat = new Map();
  obj.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
    let vis = true; o.traverseAncestors(a => { if (!a.visible) vis = false; }); if (!vis) return;
    const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const keep = ['position', 'normal', 'uv', 'color']; for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const gi = g.index ? g.toNonIndexed() : g;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(gi);
  });
  // malhas instanciadas (tufos de micélio): expandir cada instância
  obj.traverse(o => {
    if (!instanced || !o.isInstancedMesh || !o.visible) return;
    const base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(base.attributes)) if (!['position', 'normal', 'uv'].includes(k)) base.deleteAttribute(k);
    const mi = new THREE.Matrix4(), mw = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const list = [];
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mi); if (Math.abs(mi.determinant()) < 1e-12) continue; const g = base.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(mw, mi)); list.push(g); }
    if (!list.length) return;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(...list);
  });
  return [...byMat.entries()].map(([mat, gs]) => ({ mat, geo: mergeGeometries(gs, false) }));
}
