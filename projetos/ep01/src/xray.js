// Corte "raio-x" didático de cabeça + tórax: músculos estilizados, rede de fios do fungo e cérebro intacto.
// makeXray({seed}) -> { root, worker, update({k, t}), brainWorld() }
// k 0..1 = avanço da rede de fungo nos músculos (o cérebro nunca é invadido).
import * as THREE from 'three';
import { makeWorker, MYC_COLOR } from './worker.js';
import { rng } from './soil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };

let _strip = null;
function striation() {
  if (_strip) return _strip;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) { c.fillStyle = 'rgba(150,80,70,0.35)'; c.fillRect(0, y, 64, 3); }
  for (let x = 0; x < 64; x += 16) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x, 0, 2, 256); }
  _strip = new THREE.CanvasTexture(cv); _strip.wrapS = _strip.wrapT = THREE.RepeatWrapping; _strip.colorSpace = THREE.SRGBColorSpace;
  return _strip;
}

export function makeXray({ seed = 5 } = {}) {
  const w = makeWorker({ infectable: false });
  const root = w.root;
  // plano de corte: mantém z <= 0 (câmera fica em +z). Plano em coordenadas de mundo -> atualizado no update.
  const plane = new THREE.Plane(V(0, 0, -1), 0);
  const clipMats = [w.mats.mMeso, w.mats.mHead, w.mats.mLeg, w.mats.mDark, w.mats.mMand];
  for (const m of clipMats) { m.clippingPlanes = [plane]; m.clipShadows = true; }
  // interior da casca: faces de trás com cor de "corte"
  const inner = new THREE.MeshStandardMaterial({ color: 0x6a3a20, roughness: 0.8, side: THREE.BackSide, clippingPlanes: [plane], emissive: 0x2a1006 });
  const adds = [];
  root.traverse(o => { if (o.isMesh && clipMats.includes(o.material) && !o.isInstancedMesh) adds.push(o); });
  for (const o of adds) { const c = new THREE.Mesh(o.geometry, inner); o.add(c); }
  // no corte, só a casca principal de cabeça e tórax (as outras elipses criariam anéis internos)
  const hideSet = new Set([...w.parts.head.slice(1), w.parts.meso[1], w.parts.meso[2]]);
  w.root.traverse(o => { if (hideSet.has(o)) o.visible = false; });
  w.parts.meso[0].scale.set(0.2, 0.085, 0.08); w.parts.meso[0].position.x = 0.07;
  // a perna mais próxima some (cortada); a cabeça fica de perfil
  for (const L of w.legs) if (L.s > 0) for (const k of ['fem', 'tib', 'tar', 'tar2', 'knee', 'ankle', 'coxa']) L[k].visible = false;

  const r = rng(seed);
  const muscleMat = new THREE.MeshPhysicalMaterial({ color: 0xec9a7c, map: striation(), roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color(0xffd0c0), clearcoat: 0.4, clippingPlanes: [plane] });
  const fibers = []; // {a, b, rad, parent}
  const fiberMesh = (a, b, rad, parent) => {
    const g = new THREE.CylinderGeometry(rad, rad, 1, 14, 6); g.translate(0, 0.5, 0);
    // fusiforme: mais grosso no meio
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 0.55 + 0.45 * Math.sin(Math.PI * y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, muscleMat); const d = b.clone().sub(a); const L = d.length();
    m.position.copy(a); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.set(1, L, 1); parent.add(m);
    fibers.push({ a, b, rad, parent });
  };
  // músculo fechador da mandíbula: leque de fibras da parede posterior até o tendão (lado de trás, z<0)
  const tendon = V(0.15, -0.035, -0.045);
  const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 1, 8), new THREE.MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.4, clippingPlanes: [plane] }));
  for (let i = 0; i < 13; i++) {
    const a = V(-0.03 + r() * 0.08, -0.05 + (i / 12) * 0.13, -0.035 - r() * 0.045);
    fiberMesh(a, tendon.clone().add(V(-0.04, (r() - 0.5) * 0.02, 0)), 0.011 + r() * 0.005, w.head);
  }
  tm.position.copy(tendon).add(V(-0.04, 0, 0)); tm.rotation.z = Math.PI / 2; tm.scale.set(1, 0.05, 1); w.head.add(tm);
  // músculos do tórax (pernas e pescoço)
  for (let i = 0; i < 9; i++) {
    const x = -0.08 + i * 0.03;
    fiberMesh(V(x + (r() - 0.5) * 0.02, 0.29, -0.01 - r() * 0.03), V(x + 0.02 + (r() - 0.5) * 0.03, 0.19, -0.035 - r() * 0.015), 0.012 + r() * 0.004, w.body);
  }
  for (let i = 0; i < 4; i++) fiberMesh(V(0.06, 0.26 + i * 0.012, -0.02 - i * 0.006), V(0.25, 0.25 + i * 0.008, -0.015), 0.009, w.body);

  // cérebro: lobos estilizados, brilhantes, sem corte
  const brainMat = new THREE.MeshPhysicalMaterial({ color: 0x8fb0ff, emissive: 0x3a5cff, emissiveIntensity: 0.4, roughness: 0.3, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(0xffffff) });
  const brain = new THREE.Group(); brain.position.set(0.075, 0.035, 0); w.head.add(brain);
  for (const s of [1, -1]) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), brainMat); lobe.scale.set(0.033, 0.03, 0.026); lobe.position.set(0, 0.006, 0.022 * s); brain.add(lobe);
    const optic = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), brainMat); optic.scale.set(0.016, 0.02, 0.022); optic.position.set(-0.004, 0.0, 0.055 * s); brain.add(optic);
    const cal = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.005, 10, 20), brainMat); cal.position.set(-0.008, 0.028, 0.016 * s); cal.rotation.x = Math.PI / 2; brain.add(cal);
  }
  const sub = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), brainMat); sub.scale.set(0.02, 0.018, 0.02); sub.position.set(0.035, -0.035, 0); brain.add(sub);
  const nerve = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.1, 8), brainMat); nerve.rotation.z = Math.PI / 2 - 0.2; nerve.position.set(-0.06, -0.02, 0); // nervo removido (virava um traço branco)
  // halo suave em volta do cérebro (zona limpa)
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(0.06, 0.05, 0.085); brain.add(halo);

  // rede de fios do fungo: hélices em volta das fibras + pontes entre fibras + células
  const hyMat = new THREE.MeshPhysicalMaterial({ color: MYC_COLOR, roughness: 0.5, emissive: 0x4a4436, sheen: 1, sheenColor: new THREE.Color(0xffffff), clippingPlanes: [plane] });
  const tubes = [];
  const brainC = V(0.075, 0.035, 0);
  for (const f of fibers) {
    for (let h = 0; h < 2; h++) {
      const ax = f.b.clone().sub(f.a), L = ax.length(); ax.normalize();
      const u1 = V(0, 0, 1).cross(ax); if (u1.lengthSq() < 1e-4) u1.set(1, 0, 0); u1.normalize();
      const u2 = ax.clone().cross(u1);
      const pts = [], turns = 2 + r() * 2, ph = r() * 6.28;
      for (let i = 0; i <= 40; i++) {
        const u = i / 40, a = ph + u * turns * 6.28, rr = f.rad * (0.55 + 0.45 * Math.sin(Math.PI * u)) * 1.12;
        pts.push(f.a.clone().addScaledVector(ax, u * L).addScaledVector(u1, Math.cos(a) * rr).addScaledVector(u2, Math.sin(a) * rr));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0016, 5, false);
      const m = new THREE.Mesh(g, hyMat); f.parent.add(m); tubes.push({ m, thr: r() * 0.6, n: g.index.count });
    }
  }
  // pontes (tubos de conexão) entre fibras vizinhas do mesmo grupo
  for (let i = 0; i < fibers.length - 1; i++) {
    const A = fibers[i], B = fibers[i + 1]; if (A.parent !== B.parent) continue;
    for (let k = 0; k < 3; k++) {
      const u = 0.2 + r() * 0.6, pa = A.a.clone().lerp(A.b, u), pb = B.a.clone().lerp(B.b, u + (r() - 0.5) * 0.1);
      const mid = pa.clone().lerp(pb, 0.5).add(V(0, 0, 0.006));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pa, mid, pb]), 12, 0.0014, 5, false);
      const m = new THREE.Mesh(g, hyMat); A.parent.add(m); tubes.push({ m, thr: 0.3 + r() * 0.5, n: g.index.count });
    }
  }
  // células do fungo (corpos hifais) entre as fibras, nunca perto do cérebro
  const cellGeo = new THREE.CapsuleGeometry(0.0022, 0.006, 3, 6);
  const cellsH = new THREE.InstancedMesh(cellGeo, hyMat, 90), cellsB = new THREE.InstancedMesh(cellGeo, hyMat, 90);
  const cellDat = [];
  const place = (im, n, box, parent, avoid) => {
    for (let i = 0; i < n; i++) {
      let p; let tries = 0;
      do { p = V(box[0] + r() * (box[1] - box[0]), box[2] + r() * (box[3] - box[2]), box[4] + r() * (box[5] - box[4])); tries++; } while (avoid && p.distanceTo(avoid) < 0.07 && tries < 30);
      cellDat.push({ im, i, p, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), thr: r() * 0.8, s: 0.7 + r() * 0.6 });
    }
    parent.add(im);
  };
  place(cellsH, 90, [-0.05, 0.16, -0.06, 0.09, -0.085, -0.005], w.head, brainC);
  place(cellsB, 90, [-0.1, 0.2, 0.18, 0.31, -0.06, -0.005], w.body, null);
  cellsH.frustumCulled = cellsB.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const _n = new THREE.Vector3();

  function update({ k = 1, t = 0, nod = 0 } = {}) {
    w.update({ t, walk: 0, sway: 0.3, mand: 0.15, nod, inf: 0 });
    // plano de corte em mundo: passa pelo eixo do corpo
    root.updateMatrixWorld(true);
    _n.set(0, 0, -1).transformDirection(root.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(_n, root.getWorldPosition(new THREE.Vector3()));
    for (const tb of tubes) {
      const g = sm((k - tb.thr) / 0.4);
      tb.m.visible = g > 0.01;
      tb.m.geometry.setDrawRange(0, Math.floor(tb.n * g / 3) * 3);
    }
    for (const c of cellDat) {
      const s = sm((k - c.thr) / 0.25) * c.s;
      m4.compose(c.p, c.q, V(s, s, s)); c.im.setMatrixAt(c.i, m4);
    }
    cellsH.instanceMatrix.needsUpdate = cellsB.instanceMatrix.needsUpdate = true;
    brainMat.emissiveIntensity = 0.35 + 0.1 * Math.sin(t * 3);
  }
  update({});
  const brainWorld = (v = new THREE.Vector3()) => brain.getWorldPosition(v);
  return { root, worker: w, update, brainWorld, plane };
}
