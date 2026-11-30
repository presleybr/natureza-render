// EP02 — mãe polvo (Graneledone boreopacifica) estilizada, brinquedo de resina envernizada.
// Escala: 1 unidade = 10 cm (manto ~2 un). Frente = +Z (olhos), cima = +Y, raiz no chão (y = 0 local).
// update({t, age, eye, spread, lift, crawl, push, floorY}) depende só dos parâmetros.
//   age 0..1  : roxinha e texturizada -> quase branca, lisa, manto murcho
//   eye 0..1  : olho limpo -> turvo/leitoso
//   spread 0..1 : braços recolhidos -> abertos cobrindo os ovos (pose de choco)
//   crawl 0..1 : pose de rastejar (braços para trás, onda)
//   push {arm, k, dir:[x,z]} : levanta um braço e empurra
import * as THREE from 'three';
import { rng } from './soil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;

const PURPLE = new THREE.Color(0x8e3f86), PALE = new THREE.Color(0xeadfe0);
const PURPLE_UNDER = new THREE.Color(0xc98bb8), PALE_UNDER = new THREE.Color(0xf4eeee);

let _wart = null;
export function wartTex() {
  if (_wart) return _wart;
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.fillStyle = '#505050'; c.fillRect(0, 0, N, N);
  const r = rng(733);
  for (let i = 0; i < 1500; i++) {
    const x = r() * N, y = r() * N, rad = 3 + r() ** 1.6 * 11;
    const g = c.createRadialGradient(x - rad * 0.25, y - rad * 0.25, 0, x, y, rad);
    g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#b0b0b0'); g.addColorStop(1, 'rgba(80,80,80,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
  }
  _wart = new THREE.CanvasTexture(cv); _wart.wrapS = _wart.wrapT = THREE.RepeatWrapping; _wart.anisotropy = 8;
  return _wart;
}
// manchas de cor (pele arroxeada não é lisa: pintinhas mais escuras)
let _spot = null;
function spotTex() {
  if (_spot) return _spot;
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, N, N);
  const r = rng(91);
  for (let i = 0; i < 700; i++) {
    const x = r() * N, y = r() * N, rad = 2 + r() ** 2 * 9;
    c.fillStyle = `rgba(${120 + r() * 40},${70 + r() * 30},${110 + r() * 30},${0.25 + r() * 0.35})`;
    c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill();
  }
  _spot = new THREE.CanvasTexture(cv); _spot.colorSpace = THREE.SRGBColorSpace; _spot.wrapS = _spot.wrapT = THREE.RepeatWrapping;
  return _spot;
}

function skinMat(rep = [3, 3]) {
  const b = wartTex().clone(); b.repeat.set(...rep); b.needsUpdate = true;
  const s = spotTex().clone(); s.repeat.set(...rep); s.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({
    color: PURPLE.clone(), map: s, bumpMap: b, bumpScale: 4, roughness: 0.38, metalness: 0,
    clearcoat: 0.9, clearcoatRoughness: 0.18, sheen: 0.6, sheenColor: new THREE.Color(0xffc0e0), sheenRoughness: 0.45,
    side: THREE.DoubleSide,
  });
}

// perfil cabeça + manto (lathe). y de 0 (base dos braços) até o topo do manto.
function headProfile(age) {
  const sag = age;
  const P = [];
  const prof = [ // [y, r]
    [0.0, 0.30], [0.12, 0.40], [0.28, 0.46], [0.42, 0.44], [0.55, 0.38], // cabeça (olhos ~0.33)
    [0.66, 0.42], [0.85, 0.56], [1.08, 0.62], [1.32, 0.58], [1.55, 0.46], [1.72, 0.30], [1.82, 0.12], [1.85, 0.0],
  ];
  for (const [y, r] of prof) {
    const m = y > 0.6 ? 1 - 0.24 * sag * Math.sin(clamp((y - 0.6) / 1.25) * Math.PI * 0.9) : 1 - 0.05 * sag;
    P.push(new THREE.Vector2(Math.max(r * m, 1e-4), y * (y > 0.6 ? 1 - 0.12 * sag : 1)));
  }
  const curve = new THREE.SplineCurve(P);
  return curve.getPoints(40);
}

function eye(skin) {
  const g = new THREE.Group();
  const bulge = new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 20), skin); bulge.scale.set(1, 0.9, 0.8); g.add(bulge);
  const ballM = new THREE.MeshPhysicalMaterial({ color: 0xf4d58a, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0x3a2808, emissiveIntensity: 0.4 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 20), ballM); ball.position.set(0, 0.02, 0.07); g.add(ball);
  const pupM = new THREE.MeshPhysicalMaterial({ color: 0x120808, roughness: 0.1, clearcoat: 1, transparent: true });
  const pup = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), pupM); pup.scale.set(0.075, 0.026, 0.03); pup.position.set(0, 0.02, 0.18); g.add(pup);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
  glint.position.set(-0.035, 0.07, 0.175); g.add(glint);
  const milkM = new THREE.MeshPhysicalMaterial({ color: 0xe8eef0, roughness: 0.6, transparent: true, opacity: 0, depthWrite: false, emissive: 0x404850, emissiveIntensity: 0.3 });
  const milk = new THREE.Mesh(new THREE.SphereGeometry(0.122, 32, 20), milkM); milk.position.copy(ball.position); g.add(milk);
  return { g, ballM, pupM, milkM, glint };
}

export function makeOctopus({ seed = 1, arms = 8, len = 2.1, baby = false } = {}) {
  const r = rng(seed);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const skin = skinMat([3, 3]);
  const armSkin = skinMat([10, 1.2]);
  const webSkin = skinMat([4, 2]);
  const underM = new THREE.MeshPhysicalMaterial({ color: PURPLE_UNDER.clone(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  // cabeça + manto
  const head = new THREE.Mesh(new THREE.LatheGeometry(headProfile(0), 48), skin);
  head.castShadow = true; head.receiveShadow = true;
  const headG = new THREE.Group(); headG.position.y = 0.12; headG.add(head); body.add(headG);
  let lastAge = -1;
  const E = [eye(skin), eye(skin)];
  E[0].g.position.set(0.3, 0.42, 0.22); E[0].g.rotation.set(0, 0.75, 0);
  E[1].g.position.set(-0.3, 0.42, 0.22); E[1].g.rotation.set(0, -0.75, 0);
  for (const e of E) headG.add(e.g);
  // braços
  const N = 36, RAD = 12;
  const armMeshes = [], armData = [];
  for (let i = 0; i < arms; i++) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), armSkin); m.castShadow = true; m.receiveShadow = true;
    body.add(m); armMeshes.push(m);
    armData.push({ az: (i + 0.5) / arms * Math.PI * 2 + (r() - 0.5) * 0.12, L: len * (0.92 + r() * 0.16), ph: r() * 6.28 });
  }
  // ventosas (fileira única, como na espécie)
  const SPA = 13;
  const suck = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), underM, arms * SPA); suck.castShadow = false; body.add(suck);
  // membrana entre os braços
  const WU = 10, WV = 8;
  const webMeshes = [];
  for (let i = 0; i < arms; i++) {
    const g = new THREE.BufferGeometry();
    const idx = [];
    for (let a = 0; a < WU; a++) for (let b = 0; b < WV; b++) { const p = a * (WV + 1) + b, q = p + WV + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((WU + 1) * (WV + 1) * 3), 3));
    const uv = new Float32Array((WU + 1) * (WV + 1) * 2);
    for (let a = 0; a <= WU; a++) for (let b = 0; b <= WV; b++) { const k = a * (WV + 1) + b; uv[k * 2] = a / WU; uv[k * 2 + 1] = b / WV; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, webSkin); m.castShadow = true; m.receiveShadow = true; body.add(m); webMeshes.push(m);
  }
  const radiusAt = u => lerp(0.17, 0.016, Math.pow(u, 0.8)) * (1 + 0.35 * Math.exp(-u * 10));
  const pts = Array.from({ length: arms }, () => Array.from({ length: N + 1 }, () => V(0, 0, 0)));
  const nrmD = Array.from({ length: arms }, () => Array.from({ length: N + 1 }, () => V(0, 0, 0)));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tmp = V(0, 0, 0);

  function buildArm(i, o) {
    const d = armData[i];
    const { t = 0, spread = 1, crawl = 0, push = null, floorY = -0.02, reach = 1 } = o;
    let az = d.az;
    const L = d.L * reach;
    const pk = push && push.arm === i ? push.k : 0;
    if (pk > 0) { const ta = Math.atan2(push.dir[0], push.dir[1]); let da = ta - az; da = Math.atan2(Math.sin(da), Math.cos(da)); az += da * pk * 0.8; }
    // pitch inicial e curvatura (pose de choco: desce cobrindo os ovos, deita na pedra e a ponta enrola de lado)
    const sway = 0.05 * Math.sin(t * 0.7 + d.ph);
    let p0 = lerp(0.9, 0.05, spread) + sway, k0 = lerp(0.2, 1.1, spread), curl = lerp(1.0, 5.5, spread);
    // rastejar: braços quase rentes, ponta pouco enrolada, onda lateral
    p0 = lerp(p0, -0.05, crawl); k0 = lerp(k0, 0.3, crawl); curl = lerp(curl, 1.6, crawl);
    // braço levantado empurrando
    p0 = lerp(p0, 0.85, pk); k0 = lerp(k0, -0.15, pk); curl = lerp(curl, 2.5, pk);
    const cside = (i % 2 ? 1 : -1) * (d.ph > 3.14 ? 1 : -1);
    const Rd = V(Math.sin(az), 0, Math.cos(az)), Td = V(Math.cos(az), 0, -Math.sin(az));
    const P0 = V(0, 0.12, 0).addScaledVector(Rd, 0.26);
    let pitch = p0, lat = 0;
    const step = L / N, fl = floorY - (body.position.y || 0);
    const dir = V(0, 0, 0), dn = V(0, 0, 0), Y = V(0, 1, 0);
    for (let s = 0; s <= N; s++) {
      const u = s / N, rad = radiusAt(u);
      const wav = crawl * 0.5 * Math.sin(u * 5 - t * 3.2 + d.ph) * u + (1 - crawl) * 0.05 * Math.sin(u * 4 + t * 0.9 + d.ph) * u;
      if (P0.y < fl + rad * 0.85) { P0.y = fl + rad * 0.85; if (pitch < 0) pitch *= 0.5; }
      pts[i][s].copy(P0);
      const la = lat + wav;
      dir.copy(Rd).multiplyScalar(Math.cos(la)).addScaledVector(Td, Math.sin(la)).multiplyScalar(Math.cos(pitch)).addScaledVector(Y, Math.sin(pitch)).normalize();
      dn.copy(Y).multiplyScalar(-1).addScaledVector(dir, dir.y); // baixo, perpendicular ao braço
      if (dn.lengthSq() < 1e-4) dn.copy(Rd); nrmD[i][s].copy(dn.normalize());
      const onFloor = P0.y <= fl + rad * 0.86;
      const bump = 0.6 * Math.sin(u * 9 + d.ph) * spread * (1 - crawl);
      pitch -= (onFloor ? 0 : k0 + bump) * step;
      if (onFloor) lat += cside * curl * Math.pow(u, 1.6) * step * 1.4;
      else lat += cside * curl * 0.25 * Math.pow(u, 2) * step;
      P0.addScaledVector(dir, step);
    }
    // tubo
    const P = [], NN = [], UV = [], I = [];
    const tg = V(0, 0, 0), side = V(0, 0, 0), nn = V(0, 0, 0), up = V(0, 0, 0);
    for (let s = 0; s <= N; s++) {
      const u = s / N, p = pts[i][s];
      const a = pts[i][Math.max(0, s - 1)], b = pts[i][Math.min(N, s + 1)];
      tg.copy(b).sub(a).normalize();
      up.copy(nrmD[i][s]).negate();
      side.crossVectors(tg, up).normalize();
      up.crossVectors(side, tg).normalize();
      const rad = radiusAt(u);
      for (let j = 0; j <= RAD; j++) {
        const ang = j / RAD * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        nn.copy(up).multiplyScalar(ca).addScaledVector(side, sa);
        const flat = ca < 0 ? 0.8 : 1; // barriga mais achatada
        P.push(p.x + nn.x * rad * flat, p.y + nn.y * rad * flat, p.z + nn.z * rad * flat);
        NN.push(nn.x, nn.y, nn.z); UV.push(u, j / RAD);
      }
    }
    for (let s = 0; s < N; s++) for (let j = 0; j < RAD; j++) { const a = s * (RAD + 1) + j, b = a + RAD + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I);
    armMeshes[i].geometry.dispose(); armMeshes[i].geometry = g;
    // ventosas
    for (let k = 0; k < SPA; k++) {
      const u = 0.12 + 0.8 * k / (SPA - 1), s = Math.round(u * N);
      const rad = radiusAt(u);
      tmp.copy(pts[i][s]).addScaledVector(nrmD[i][s], rad * 0.78);
      q.setFromUnitVectors(V(0, 1, 0), nrmD[i][s]);
      const sr = rad * 0.55;
      m4.compose(tmp, q, V(sr, sr * 0.45, sr)); suck.setMatrixAt(i * SPA + k, m4);
    }
  }
  function buildWeb(i, o) {
    const j = (i + 1) % arms;
    const W = o.web ?? 0.42;
    const g = webMeshes[i].geometry, P = g.attributes.position;
    for (let a = 0; a <= WU; a++) for (let b = 0; b <= WV; b++) {
      const v = b / WV;
      const ue = W * (1 - 0.38 * Math.sin(Math.PI * v)); // borda recortada (festão)
      const u = a / WU * ue;
      const s = Math.min(N, Math.round(u * N));
      const A = pts[i][s], B = pts[j][s];
      tmp.copy(A).lerp(B, v);
      // pele frouxa: afunda um pouco entre os braços
      const sag = Math.sin(Math.PI * v) * (0.05 + 0.18 * u) ;
      tmp.y -= sag * 0.7;
      const rr = Math.hypot(tmp.x, tmp.z) || 1;
      tmp.x -= tmp.x / rr * sag * 0.25; tmp.z -= tmp.z / rr * sag * 0.25;
      P.setXYZ(a * (WV + 1) + b, tmp.x, tmp.y, tmp.z);
    }
    P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  const state = {};
  function update(o = {}) {
    const age = clamp(o.age ?? 0), eyeT = clamp(o.eye ?? 0);
    const ak = Math.round(age * 40);
    if (ak !== lastAge) {
      lastAge = ak;
      head.geometry.dispose(); head.geometry = new THREE.LatheGeometry(headProfile(ak / 40), 48);
    }
    const col = PURPLE.clone().lerp(PALE, Math.pow(age, 0.9));
    for (const m of [skin, armSkin, webSkin]) {
      m.color.copy(col); m.bumpScale = lerp(4.5, 0.6, age);
      m.sheenColor.setHex(0xffc0e0).lerp(new THREE.Color(0xffffff), age);
    }
    // pintinhas somem com a idade: map vai pra branco via mistura (usa emissive leve)
    underM.color.copy(PURPLE_UNDER).lerp(PALE_UNDER, age);
    for (const e of E) {
      e.milkM.opacity = 0.82 * eyeT; e.pupM.opacity = 1 - 0.55 * eyeT;
      e.ballM.color.setHex(0xf4d58a).lerp(new THREE.Color(0xd9dfe2), eyeT);
      e.glint.material.opacity = 1 - 0.8 * eyeT;
    }
    const t = o.t ?? 0;
    // respiração do manto (bem lenta e fraca, mais fraca quando velha)
    const br = 1 + 0.025 * Math.sin(t * 1.6) * (1 - 0.5 * age);
    head.scale.set(br, 1, br);
    headG.rotation.x = -0.45 * (o.tilt ?? 1) - 0.12 * age;
    headG.position.y = 0.12 + (o.rise ?? 0);
    for (let i = 0; i < arms; i++) buildArm(i, o);
    suck.instanceMatrix.needsUpdate = true;
    if ((o.web ?? 0.42) > 0.01) for (let i = 0; i < arms; i++) { webMeshes[i].visible = true; buildWeb(i, o); }
    else for (const m of webMeshes) m.visible = false;
    state.age = age;
  }
  update({});
  const eyeW = (k = 0, target = new THREE.Vector3()) => E[k].g.localToWorld(target.set(0, 0.02, 0.12));
  const tipW = (i, u = 1, target = new THREE.Vector3()) => body.localToWorld(target.copy(pts[i][Math.round(u * N)]));
  const mantleW = (target = new THREE.Vector3()) => head.localToWorld(target.set(0, 1.15, 0));
  return { root, body, head, update, eyeW, tipW, mantleW, armData, mats: { skin, armSkin, webSkin } };
}
