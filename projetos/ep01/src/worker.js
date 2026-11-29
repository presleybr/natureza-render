// Operária de formiga carpinteira (Camponotus) procedural, derivada do ant.js da v2.
// Frente = +X, cima = +Y, raiz no "chão" (y = 0 local). Sem asas, cabeça grande, mandíbulas dentadas.
// Parâmetro de infecção (inf 0..1): fios/tufos claros de micélio nascem nas juntas e cobrem o corpo.
import * as THREE from 'three';
import { rng } from './soil.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export function shell(color, rough = 0.3, sheen = 0x9a4a28) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: rough, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.14,
    sheen: 0.3, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.5,
  });
}
function ell(rx, ry, rz, mat, seg = 48) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66)), mat);
  m.scale.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function seg(r0, r1, mat) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 12, 1); g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}
const _d = new THREE.Vector3();
function setSeg(m, a, b) {
  _d.copy(b).sub(a); const L = Math.max(1e-5, _d.length());
  m.position.copy(a); m.quaternion.setFromUnitVectors(UP, _d.divideScalar(L)); m.scale.set(1, L, 1);
}
function ball(r, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.castShadow = true; return m; }

// mandíbula curva (foice) com dentes finos na borda interna (s = lado). Forma no plano XY, y+ = para dentro.
function mandibleGeo(s) {
  const bz = (p0, c, p1, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]];
  const P = [];
  const B0 = [0, -0.013], TIP = [0.102, 0.05], BASEIN = [0, 0.016];
  for (let i = 0; i <= 16; i++) P.push(bz(B0, [0.08, -0.022], TIP, i / 16)); // borda externa
  const N = 60, nTeeth = 7;
  for (let i = 1; i <= N; i++) { // borda interna, da ponta para a base, com dentes finos
    const t = i / N, p = bz(TIP, [0.06, 0.026], BASEIN, t);
    const q = bz(TIP, [0.06, 0.026], BASEIN, Math.min(1, t + 0.01));
    let nx = -(q[1] - p[1]), ny = q[0] - p[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    if (ny < 0) { nx = -nx; ny = -ny; } // normal para dentro (+y)
    let amp = 0;
    if (t > 0.04 && t < 0.72) { const f = ((t - 0.04) / 0.68 * nTeeth) % 1; amp = 0.0065 * Math.max(0, 1 - f * 2.2) * (1 - t * 0.6); }
    P.push([p[0] + nx * amp, p[1] + ny * amp]);
  }
  const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1] * s);
  for (let i = 1; i < P.length; i++) sh.lineTo(P[i][0], P[i][1] * s);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -0.0055);
  g.rotateX(-Math.PI / 2); // forma XY -> XZ ; interno do lado +1 vai para -Z
  // leve curvatura para baixo na ponta
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - 0.25 * x * x); }
  g.computeVertexNormals();
  return g;
}

// cabeça em forma de coração: larga atrás, entalhe na margem posterior, mais estreita na frente
export const HEAD_C = new THREE.Vector3(0.065, 0.012, 0);
function headPoint(x, y, z) { // x,y,z na esfera unitária -> ponto na cabeça (coordenadas da cabeça)
  const sm2 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  let X = x * 0.132, Y = y * 0.088 * (y > 0 ? 0.94 : 1), Z = z * 0.112;
  Z *= 1 + 0.3 * Math.max(0, -x) - 0.2 * Math.max(0, x) ** 1.5;
  const notch = Math.exp(-((z / 0.32) ** 2)) * sm2((-x - 0.55) / 0.45);
  X += 0.05 * notch;
  Y -= 0.018 * Math.max(0, x) ** 2; // frente desce um pouco
  return new THREE.Vector3(X + HEAD_C.x, Y + HEAD_C.y, Z + HEAD_C.z);
}
function heartHeadGeo() {
  const g = new THREE.SphereGeometry(1, 72, 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = headPoint(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}

// textura de "feltro" para a casca de micélio
let _fuzz = null;
export function fuzzTexture() {
  if (_fuzz) return _fuzz;
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, N, N);
  const r = rng(808);
  for (let i = 0; i < 2600; i++) {
    const x = r() * N, y = r() * N, rad = 3 + r() ** 2 * 22;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.25 + r() * 0.5;
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.2;
  for (let i = 0; i < 900; i++) { // fios
    let x = r() * N, y = r() * N, a = r() * 6.28; c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.2; x += Math.cos(a) * 7; y += Math.sin(a) * 7; c.lineTo(x, y); }
    c.stroke();
  }
  _fuzz = new THREE.CanvasTexture(cv); _fuzz.wrapS = _fuzz.wrapT = THREE.RepeatWrapping; _fuzz.anisotropy = 8;
  return _fuzz;
}
export const MYC_COLOR = 0xeee6d2;

export function makeWorker({ seed = 1, tint = 1, infectable = true } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const k = tint;
  const c = (hex) => new THREE.Color(hex).multiplyScalar(k);
  const mGas = shell(c(0x1e0e08), 0.26), mMeso = shell(c(0x3a1a0c), 0.3), mHead = shell(c(0x2a1209), 0.3), mLeg = shell(c(0x4f2412), 0.36);
  const mDark = shell(0x0d0503, 0.12), mMand = shell(c(0x1e0c06), 0.2, 0x7a3010);
  const parts = { gaster: [], meso: [], head: [] };

  // gáster oval, ligeiramente inclinado para baixo
  const gaster = ell(0.25, 0.175, 0.18, mGas, 64); gaster.position.set(-0.44, 0.235, 0); gaster.rotation.z = -0.14; body.add(gaster); parts.gaster.push(gaster);
  const rings = [];
  for (const [x, s] of [[-0.29, 0.93], [-0.38, 1.0], [-0.48, 0.97], [-0.57, 0.85]]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.009, 8, 48), mGas);
    r.rotation.y = Math.PI / 2; r.rotation.x = 0;
    const dx = (x + 0.44) / 0.25, kk = Math.sqrt(Math.max(0, 1 - dx * dx));
    r.position.set(x, 0.235 - (x + 0.44) * 0.14, 0);
    r.scale.set(0.18 * kk * s, 0.175 * kk * s, 1); r.visible = false; body.add(r); rings.push(r);
  }
  // pecíolo em forma de escama
  const stalk = seg(0.022, 0.024, mMeso); setSeg(stalk, V(-0.06, 0.215, 0), V(-0.22, 0.225, 0)); body.add(stalk);
  const pet = ell(0.022, 0.058, 0.042, mMeso, 24); pet.position.set(-0.15, 0.25, 0); pet.rotation.z = 0.15; body.add(pet);
  // mesossoma em arco contínuo
  const tor = ell(0.16, 0.08, 0.072, mMeso); tor.position.set(0.04, 0.24, 0); tor.rotation.z = -0.08; body.add(tor); parts.meso.push(tor);
  const pron = ell(0.075, 0.075, 0.078, mMeso); pron.position.set(0.15, 0.255, 0); body.add(pron); parts.meso.push(pron);
  const prop = ell(0.065, 0.062, 0.058, mMeso); prop.position.set(-0.06, 0.24, 0); body.add(prop); parts.meso.push(prop);

  // cabeça grande, mais larga atrás, margem posterior levemente côncava
  const neck = new THREE.Group(); neck.position.set(0.22, 0.25, 0); body.add(neck);
  const nk = seg(0.03, 0.03, mMeso); setSeg(nk, V(-0.04, 0, 0), V(0.05, 0, 0)); neck.add(nk);
  const head = new THREE.Group(); head.position.set(0.1, 0.02, 0); head.scale.setScalar(1.18); neck.add(head);
  const hMain = new THREE.Mesh(heartHeadGeo(), mHead); hMain.castShadow = hMain.receiveShadow = true; head.add(hMain); parts.head.push(hMain); hMain.userData.surf = headPoint;
  for (const s of [1, -1]) {
    // olhos laterais, pequenos, um pouco atrás do meio
    const d = new THREE.Vector3(0.22, 0.3, 0.93 * s).normalize();
    const ep = headPoint(d.x, d.y, d.z);
    const eye = ell(0.017, 0.021, 0.009, mDark, 20); eye.position.copy(ep); eye.rotation.y = 0.35 * s; head.add(eye);
  }
  const clyp = ell(0.03, 0.016, 0.042, mHead, 24); clyp.position.set(0.178, -0.026, 0); head.add(clyp);
  const mands = [];
  for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(0.172, -0.038, 0.046 * s); head.add(piv);
    const m = new THREE.Mesh(mandibleGeo(s), mMand); m.castShadow = true; m.scale.set(0.95, 1, 0.95); piv.add(m);
    piv.rotation.z = -0.18;
    mands.push({ piv, s });
  }
  // antenas geniculadas sem clava (escapo longo + funículo filiforme)
  const ants = [1, -1].map(s => {
    const scape = seg(0.0085, 0.0105, mLeg), fun1 = seg(0.008, 0.0075, mLeg), fun2 = seg(0.0075, 0.007, mLeg), fun3 = seg(0.007, 0.0065, mLeg);
    const elbow = ball(0.0105, mLeg), j1 = ball(0.0078, mLeg), j2 = ball(0.0072, mLeg), tip = ball(0.0066, mLeg);
    head.add(scape, fun1, fun2, fun3, elbow, j1, j2, tip);
    return { s, scape, fun1, fun2, fun3, elbow, j1, j2, tip };
  });

  // pernas um pouco mais grossas e mais curtas que as da rainha
  const legDef = [
    { hip: [0.15, 0.19, 0.045], a: 0.17, b: 0.19, nx: 0.34, nz: 0.23, grp: 0 },
    { hip: [0.05, 0.18, 0.05], a: 0.18, b: 0.2, nx: 0.07, nz: 0.27, grp: 1 },
    { hip: [-0.04, 0.18, 0.05], a: 0.2, b: 0.23, nx: -0.26, nz: 0.27, grp: 0 },
  ];
  const legs = [];
  for (const s of [1, -1]) legDef.forEach((d, i) => {
    const fem = seg(0.034, 0.027, mLeg), tib = seg(0.025, 0.018, mLeg), tar = seg(0.015, 0.011, mLeg), tar2 = seg(0.011, 0.007, mLeg);
    const knee = ball(0.028, mLeg), ankle = ball(0.018, mLeg), coxa = ell(0.036, 0.032, 0.028, mLeg, 16);
    body.add(fem, tib, tar, tar2, knee, ankle, coxa);
    legs.push({ ...d, s, i, fem, tib, tar, tar2, knee, ankle, coxa, T1: V(0, 0, 0), T2: V(0, 0, 0), grp: (d.grp + (s < 0 ? 1 : 0)) % 2 });
  });

  // ---------------- micélio ----------------
  const anchors = []; // {get:()=>Vector3 body-space, n:Vector3 (fixo ou fn), thr, r, hairs}
  const r = rng(seed * 31 + 7);
  const rdir = () => { const v = V(r() - 0.5, r() - 0.5, r() - 0.5); return v.lengthSq() < 1e-4 ? V(0, 1, 0) : v.normalize(); };
  const headM = new THREE.Matrix4();
  const toBody = (p, inHead) => inHead ? p.clone().applyMatrix4(headM) : p.clone();
  const surfPts = (mesh, n, thr0, thr1, inHead, rad = [0.012, 0.024]) => {
    for (let i = 0; i < n; i++) {
      const dir = rdir();
      const sc = mesh.scale, rot = new THREE.Quaternion().setFromEuler(mesh.rotation);
      let p, nrm;
      if (mesh.userData.surf) { p = mesh.userData.surf(dir.x, dir.y, dir.z); nrm = p.clone().sub(HEAD_C).multiply(V(1 / 0.0174, 1 / 0.0077, 1 / 0.0125)).normalize(); }
      else {
        p = V(dir.x * sc.x, dir.y * sc.y, dir.z * sc.z).applyQuaternion(rot).add(mesh.position);
        nrm = V(dir.x / sc.x, dir.y / sc.y, dir.z / sc.z).applyQuaternion(rot).normalize();
      }
      anchors.push({ local: p, nl: nrm, inHead, thr: thr0 + r() * (thr1 - thr0), r: rad[0] + r() * (rad[1] - rad[0]), hairs: 2 });
    }
  };
  if (infectable) {
    // juntas das pernas (primeiro sinal)
    for (const L of legs) for (const [key, thr, n] of [['coxa', 0.02, 5], ['knee', 0.06, 5], ['ankle', 0.12, 4], ['T1', 0.2, 3]]) {
      for (let j = 0; j < n; j++) anchors.push({ fn: () => (L[key].position ?? L[key]), off: rdir().multiplyScalar(0.012), nl: rdir(), thr: thr + r() * 0.12, r: 0.009 + r() * 0.01, hairs: 4 });
      // fios ao longo do segmento (fase tardia)
      for (let j = 0; j < 3; j++) { const u = r(); anchors.push({ seg: [key === 'coxa' ? 'coxa' : 'knee', key === 'coxa' ? 'knee' : 'ankle'], u, L, nl: rdir(), off: V(0, 0, 0), thr: 0.45 + r() * 0.35, r: 0.012 + r() * 0.01, hairs: 2 }); }
    }
    // feixes de fios saindo das juntas (aparecem por volta de inf 0,3-0,5)
    for (const L of legs) for (const key of ['coxa', 'knee', 'ankle']) for (let j = 0; j < 2; j++)
      anchors.push({ fn: () => L[key].position, off: rdir().multiplyScalar(0.01), nl: rdir(), thr: 0.22 + r() * 0.22, r: 0.004, hairs: 8, long: 3.4 });
    // pescoço, pecíolo e membranas entre os anéis do gáster (listras brancas típicas)
    for (let j = 0; j < 14; j++) { const a = r() * 6.28; anchors.push({ local: V(0.2 + r() * 0.06, 0.25 + Math.sin(a) * 0.05, Math.cos(a) * 0.05), nl: V(0, Math.sin(a), Math.cos(a)), thr: 0.05 + r() * 0.15, r: 0.012 + r() * 0.01, hairs: 3 }); }
    for (let j = 0; j < 12; j++) { const a = r() * 6.28; anchors.push({ local: V(-0.07 - r() * 0.12, 0.225 + Math.sin(a) * 0.035, Math.cos(a) * 0.035), nl: V(0, Math.sin(a), Math.cos(a)), thr: 0.1 + r() * 0.2, r: 0.01 + r() * 0.01, hairs: 2 }); }
    for (const ring of rings) for (let j = 0; j < 22; j++) {
      const a = r() * 6.28, rr = ring.scale.x;
      anchors.push({ local: V(ring.position.x, ring.position.y + Math.sin(a) * ring.scale.y, Math.cos(a) * rr), nl: V(0.1, Math.sin(a), Math.cos(a)).normalize(), thr: 0.25 + r() * 0.3, r: 0.01 + r() * 0.012, hairs: 2 });
    }
    // superfície inteira (fase final)
    for (const m of parts.gaster) surfPts(m, 170, 0.45, 0.95, false, [0.018, 0.034]);
    for (const m of parts.meso) surfPts(m, 45, 0.4, 0.95, false);
    for (const m of parts.head) surfPts(m, 40, 0.5, 0.97, true);
  }
  const NA = anchors.length, NH = anchors.reduce((s, a) => s + a.hairs, 0);
  const mycMat = new THREE.MeshPhysicalMaterial({ color: MYC_COLOR, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.3, emissive: 0x2a2620 });
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  { const p = puffGeo.attributes.position, v = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + (Math.sin(v.x * 9) * Math.sin(v.y * 11) * Math.sin(v.z * 7)) * 0.18); p.setXYZ(i, v.x, v.y, v.z); } puffGeo.computeVertexNormals(); }
  const puffs = new THREE.InstancedMesh(puffGeo, mycMat, Math.max(1, NA));
  const hairGeo = new THREE.ConeGeometry(0.06, 1, 5, 1, true); hairGeo.translate(0, 0.5, 0);
  const hairs = new THREE.InstancedMesh(hairGeo, mycMat, Math.max(1, NH));
  puffs.castShadow = hairs.castShadow = true; puffs.frustumCulled = hairs.frustumCulled = false;
  body.add(puffs, hairs);
  const hairDat = anchors.flatMap(a => Array.from({ length: a.hairs }, () => ({ d: rdir(), len: (0.012 + r() * 0.022) * (a.long ?? 1), ph: r() * 6 })));
  // casca de feltro sobre o corpo para o estágio "quase coberta"
  const fuzzMat = new THREE.MeshStandardMaterial({ color: MYC_COLOR, roughness: 1, alphaMap: fuzzTexture(), transparent: true, opacity: 0, depthWrite: false, emissive: 0x1c1a16 });
  fuzzMat.alphaMap.repeat.set(3, 2);
  const shells = [];
  for (const m of [...parts.gaster, ...parts.meso, ...parts.head]) {
    const f = new THREE.Mesh(m.geometry, fuzzMat); f.position.copy(m.position); f.rotation.copy(m.rotation); f.scale.copy(m.scale).multiplyScalar(1.07);
    f.renderOrder = 3; m.parent.add(f); shells.push(f);
  }
  const fuzzMat2 = fuzzMat.clone(); fuzzMat2.alphaMap = fuzzTexture().clone(); fuzzMat2.alphaMap.repeat.set(5, 3); fuzzMat2.alphaMap.offset.set(0.37, 0.21); fuzzMat2.alphaMap.needsUpdate = true;
  for (const f of shells.slice()) { const g = f.clone(); g.material = fuzzMat2; g.scale.multiplyScalar(1.05); f.parent.add(g); shells.push(g); }

  const inv = new THREE.Matrix4(), tmp = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pp = new THREE.Vector3(), nn = new THREE.Vector3();
  // update(o) depende só de o: cada chamada parte dos valores padrão (nada fica do quadro anterior)
  const DEF = { dist: 0, walk: 0, t: 0, nod: 0, mand: 0.2, sway: 1, bob: 0, pitch: 0, roll: 0, inf: 0, grip: 0, droop: 0, headYaw: 0 };
  const st = { ...DEF };

  function update(o = {}) {
    Object.assign(st, DEF, o);
    const { t } = st;
    const stride = 0.15, cyc = st.dist / (2 * stride);
    body.position.y = st.bob + st.walk * Math.abs(Math.sin(cyc * Math.PI * 2)) * 0.01;
    body.rotation.z = st.pitch;
    body.rotation.x = st.roll + st.walk * Math.sin(cyc * Math.PI * 2) * 0.025;
    body.updateMatrix(); inv.copy(body.matrix).invert();
    neck.rotation.z = st.nod + Math.sin(t * 1.3) * 0.03 * st.sway;
    neck.rotation.y = st.headYaw + Math.sin(t * 0.9) * 0.07 * st.sway;
    for (const m of mands) m.piv.rotation.y = -m.s * (st.mand * 0.6 - 0.12);
    // antenas geniculadas: escapo para trás/cima, cotovelo, funículo curvo para a frente; balanço leve
    for (const A of ants) {
      const s = A.s, sw = st.sway, dr = st.droop;
      const ph = t * 2.1 + (s > 0 ? 0 : 1.9);
      const base = V(0.158, 0.03, 0.036 * s);
      const el = base.clone().add(V(-0.035 + Math.sin(ph) * 0.012 * sw, 0.118 - dr * 0.05, (0.085 + Math.sin(ph * 0.7) * 0.015 * sw) * s));
      let dir = V(0.85 + Math.sin(ph * 1.3) * 0.08 * sw, 0.28 + Math.sin(ph * 0.8 + 1) * 0.12 * sw - dr * 0.7, (0.42 + Math.cos(ph) * 0.1 * sw) * s).normalize();
      const pts = [el];
      for (let k = 0; k < 3; k++) {
        const p = pts[k].clone().addScaledVector(dir, 0.072);
        pts.push(p);
        dir = dir.clone().add(V(0, -0.32 - dr * 0.2 + Math.sin(ph * 1.7 + k) * 0.06 * sw, 0.04 * s)).normalize();
      }
      setSeg(A.scape, base, el); A.elbow.position.copy(el);
      setSeg(A.fun1, pts[0], pts[1]); setSeg(A.fun2, pts[1], pts[2]); setSeg(A.fun3, pts[2], pts[3]);
      A.j1.position.copy(pts[1]); A.j2.position.copy(pts[2]); A.tip.position.copy(pts[3]);
    }
    // pernas: andar em tripé (dois grupos alternados) ou agarradas (grip)
    for (const L of legs) {
      const s = L.s;
      const H = V(L.hip[0], L.hip[1], L.hip[2] * s);
      let p = (cyc + L.grp * 0.5) % 1; if (p < 0) p += 1;
      let ox, lift;
      if (p < 0.5) { ox = stride / 2 - stride * (p / 0.5); lift = 0; }
      else { const qq = (p - 0.5) / 0.5; ox = -stride / 2 + stride * sm(qq); lift = Math.sin(Math.PI * qq) * 0.07; }
      const W = st.walk;
      const ground = V(L.nx + ox * W, 0.03 + lift * W, L.nz * s);
      const gripP = V(L.nx * 1.3 + (L.i - 1) * 0.06, 0.03, L.nz * 1.45 * s);
      const F = ground.lerp(gripP, st.grip).applyMatrix4(inv);
      const D = F.clone().sub(H); const d = Math.min(D.length(), L.a + L.b - 1e-3); const dir = D.normalize();
      const cosA = Math.min(1, Math.max(-1, (L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d)));
      const sinA = Math.sqrt(1 - cosA * cosA);
      const pole = V(0, 1, 0.5 * s); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const K = H.clone().addScaledVector(dir, L.a * cosA).addScaledVector(pole, L.a * sinA);
      const Fp = H.clone().addScaledVector(dir, d);
      setSeg(L.fem, H, K); setSeg(L.tib, K, Fp);
      L.knee.position.copy(K); L.ankle.position.copy(Fp);
      L.coxa.position.copy(H).add(V(0, -0.01, -0.005 * s));
      tmp.set(Fp.x - H.x, 0, Fp.z - H.z).normalize();
      L.T1.copy(Fp).addScaledVector(tmp, 0.05).add(V(0, -0.026, 0));
      L.T2.copy(L.T1).addScaledVector(tmp, 0.038).add(V(0, -0.004, 0));
      setSeg(L.tar, Fp, L.T1); setSeg(L.tar2, L.T1, L.T2);
    }
    // micélio
    const inf = st.inf;
    puffs.visible = hairs.visible = inf > 0.001;
    if (puffs.visible) {
      neck.updateMatrix(); head.updateMatrix();
      headM.multiplyMatrices(neck.matrix, head.matrix);
      let hi = 0;
      for (let i = 0; i < NA; i++) {
        const a = anchors[i];
        const g = sm((inf - a.thr) / 0.22);
        if (a.fn) { pp.copy(a.fn()).add(a.off); nn.copy(a.nl); }
        else if (a.seg) { pp.lerpVectors(a.L[a.seg[0]].position, a.L[a.seg[1]].position, a.u); nn.copy(a.nl); }
        else { pp.copy(a.local); nn.copy(a.nl); if (a.inHead) { pp.applyMatrix4(headM); nn.transformDirection(headM); } }
        const rr = a.r * g * (0.8 + 0.5 * sm((inf - 0.6) / 0.4));
        q.setFromUnitVectors(UP, nn);
        m4.compose(pp.clone().addScaledVector(nn, rr * 0.25), q, V(rr, rr * 0.75, rr));
        puffs.setMatrixAt(i, m4);
        for (let h = 0; h < a.hairs; h++, hi++) {
          const hd = hairDat[hi];
          const dd = nn.clone().multiplyScalar(1.4).add(hd.d).normalize();
          q2.setFromUnitVectors(UP, dd);
          const len = hd.len * sm((inf - a.thr - 0.04) / 0.25);
          m4.compose(pp, q2, V(0.032 * (len > 0 ? 1 : 0), len, 0.032 * (len > 0 ? 1 : 0)));
          hairs.setMatrixAt(hi, m4);
        }
      }
      puffs.instanceMatrix.needsUpdate = hairs.instanceMatrix.needsUpdate = true;
    }
    const so = sm((inf - 0.55) / 0.4);
    fuzzMat.opacity = so * 0.95; fuzzMat2.opacity = so * 0.7;
    for (const f of shells) f.visible = so > 0.001;
  }
  update({});
  // ponto da nuca (onde nasce o talo), em coordenadas da cabeça
  const nape = V(-0.03, 0.095, 0);
  return { root, body, head, neck, legs, mands, update, st, nape, parts, mats: { mGas, mMeso, mHead, mLeg, mDark, mMand } };
}
