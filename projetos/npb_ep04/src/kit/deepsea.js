// EP02 — fundo do mar a ~1.400 m: areia âmbar, pedra, paredão, neve marinha, raio dourado,
// ovos (cacho de ~160), cascas vazias, ROV estilizado, caranguejo e camarão.
// Escala: 1 unidade = 10 cm.
import * as THREE from 'three';
import { rng, fbm, vnoise, soilMaterial, displacedPlane, pebbles } from './soil.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export const SEA = { deep: 0x02090c, mid: 0x0a2a33, fog: 0x06171c };

// palco submarino: céu = degradê azul-petróleo -> preto; luz fria fraca de cima, contraluz âmbar.
export function seaStage(makeStage, { fog = [6, 60], fogC = SEA.fog, glow = 1 } = {}) {
  const scene = makeStage({
    shadowSize: 6, sunDir: [-1.5, 6, 2.5], sun: 1.6,
    sky: { top: 0x0c3640, mid: 0x072027, horizon: 0x05161b, floor: 0x030a0c },
    hemi: [0x5a8f9a, 0x1a0f08, 0.55], envI: 0.55, rim: [0xffa23a, 2.2 * glow, [3, 2.5, -5]],
  });
  scene.userData.key.color.setHex(0xbfe6f0);
  scene.userData.key.shadow.bias = -0.002; scene.userData.key.shadow.normalBias = 0.06;
  if (fog) scene.fog = new THREE.Fog(fogC, fog[0], fog[1]);
  return scene;
}

// areia âmbar (textura de terra do ep01, retintada) com ondulação leve
export function seaFloor(scene, { size = 80, seg = 160, seed = 3, flat = [] } = {}) {
  const mat = soilMaterial(size / 6, { tint: 0x9a7356, bumpScale: 2.5, rough: 0.95 });
  const fl = displacedPlane(size, size, seg, seg, mat);
  fl.rotation.x = -Math.PI / 2;
  const hf = (x, y) => {
    let h = (fbm(x * 0.06 + 10, y * 0.06, 4, 0, seed) - 0.5) * 1.2;
    for (const [fx, fz, fr] of flat) { const d = Math.hypot(x - fx, -y - fz); h *= sm(d / fr); }
    return h;
  };
  fl.userData.apply(hf);
  fl.receiveShadow = false; fl.castShadow = false;
  scene.add(fl);
  const hAt = (x, z) => hf(x, -z);
  // pedrinhas e conchinhas espalhadas
  scene.add(pebbles(260, (i, r) => { const x = (r() - 0.5) * size * 0.5, z = (r() - 0.5) * size * 0.5; return { x, y: hAt(x, z), z, s: 0.04 + r() ** 3 * 0.25, flat: 0.5 }; }, { seed: seed + 9, color: [0.75, 0.62, 0.52] }));
  return hAt;
}

// pedra isolada (icosfera amassada) — onde ela cola os ovos
export function rock({ r = 1.6, seed = 7, color = 0x6b5a50, squash = [1.3, 0.75, 1.1] } = {}) {
  const g = new THREE.IcosahedronGeometry(r, 6);
  const p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const k = 1 + (fbm(n.x * 2 + 3, n.y * 2 + n.z * 1.3, 5, 0, seed) - 0.5) * 0.55 + (vnoise(n.x * 9, n.z * 9 + n.y * 4, 0, seed + 3) - 0.5) * 0.08;
    v.multiplyScalar(k); v.x *= squash[0]; v.y *= squash[1]; v.z *= squash[2];
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const mat = soilMaterial(2, { tint: color, bumpScale: 6, rough: 0.85 });
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// paredão (plongée do P03): plano vertical deslocado, bem alto
export function cliff({ w = 60, h = 140, seed = 5 } = {}) {
  const mat = soilMaterial(10, { tint: 0x5a4a44, bumpScale: 7, rough: 0.9 });
  const m = displacedPlane(w, h, 120, 240, mat);
  m.userData.apply((x, y) => (fbm(x * 0.08, y * 0.05, 5, 0, seed) - 0.5) * 7 + (vnoise(x * 0.5, y * 0.4, 0, seed + 1) - 0.5) * 0.8);
  return m;
}

// ---------------- neve marinha ----------------
let _soft = null;
export function softTex() {
  if (_soft) return _soft;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  _soft = new THREE.CanvasTexture(cv); return _soft;
}
// partículas numa caixa em volta de center; caem devagar (s = "tempo de neve", acelera no time-lapse)
export function marineSnow({ n = 1400, box = [14, 10, 14], size = 0.06, seed = 21, color = 0xe9efe6, opacity = 0.75 } = {}) {
  const r = rng(seed);
  const D = Array.from({ length: n }, () => [r() - 0.5, r(), r() - 0.5, r() * 6.28, 0.6 + r() * 0.8, 0.5 + r() * 0.8]);
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const mat = new THREE.PointsMaterial({ size, map: softTex(), vertexColors: true, transparent: true, depthWrite: false, opacity, sizeAttenuation: true, fog: true });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; obj.renderOrder = 8;
  const base = new THREE.Color(color);
  function update(s, center = V(0, 0, 0), { speed = 0.25, streak = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const d = D[i];
      const y = ((d[1] * box[1] - s * speed * d[4]) % box[1] + box[1]) % box[1];
      P[i * 3] = center.x + d[0] * box[0] + Math.sin(s * 0.4 * d[5] + d[3]) * 0.15;
      P[i * 3 + 1] = center.y + y - box[1] * 0.35;
      P[i * 3 + 2] = center.z + d[2] * box[2] + Math.cos(s * 0.33 * d[5] + d[3]) * 0.15;
      const edge = Math.min(y, box[1] - y) / (box[1] * 0.12);
      const k = clamp(edge) * d[5] * 0.85;
      C[i * 3] = base.r * k; C[i * 3 + 1] = base.g * k; C[i * 3 + 2] = base.b * k;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    mat.size = size * (1 + streak);
  }
  return { obj, update, mat };
}

// raio de luz dourado (a presença da Âmbar): cone aditivo que some nas bordas e no fim
export function lightRay({ len = 14, r0 = 0.4, r1 = 2.0, color = 0xffb54a, strength = 0.35 } = {}) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 48, 24, true); g.translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: strength }, L: { value: len } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ vY = -position.y; vec4 wp = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition-wp.xyz); gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform vec3 c; uniform float k, L; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.5) * smoothstep(0.0, 0.15*L, vY) * (1.0 - smoothstep(0.35*L, L, vY));
        gl_FragColor = vec4(c * a * k, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 9; mesh.frustumCulled = false;
  return mesh;
}

// ---------------- ovos ----------------
// ovo: gota alongada leitosa presa por um pedúnculo (talo) na pedra. Comprimento ~1 (escala por instância).
function eggGeo() {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40, y = u; // 0 = talo (na pedra), 1 = ponta livre
    let rr = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 0.75) * 0.24 * (0.55 + 0.45 * u);
    if (u < 0.12) rr = 0.035 + (rr - 0.035) * sm(u / 0.12);
    pts.push(new THREE.Vector2(Math.max(rr, 0.001), y));
  }
  const g = new THREE.LatheGeometry(pts, 20); g.computeVertexNormals();
  return g;
}
// casca vazia rasgada (aberta na ponta, borda irregular)
function shellGeo() {
  const pts = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30 * 0.78, y = u;
    let rr = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 0.75) * 0.24 * (0.55 + 0.45 * u);
    if (u < 0.12) rr = 0.035 + (rr - 0.035) * sm(u / 0.12);
    pts.push(new THREE.Vector2(Math.max(rr, 0.001), y));
  }
  const g = new THREE.LatheGeometry(pts, 20);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.6) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, y - (Math.sin(a * 4) * 0.5 + 0.5) * 0.08 * (y - 0.6) / 0.18); } }
  g.computeVertexNormals();
  return g;
}
// cacho: n ovos num disco de raio R sobre a superfície (normal +Y local), apontando pra fora com leve abertura
export function eggCluster({ n = 160, R = 1.05, seed = 13, len = 0.36 } = {}) {
  const r = rng(seed);
  const grp = new THREE.Group();
  const eggM = new THREE.MeshPhysicalMaterial({ color: 0xf3ead6, roughness: 0.18, transmission: 0.35, thickness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), emissive: 0x2a2418, emissiveIntensity: 0.5 });
  const em = new THREE.InstancedMesh(eggGeo(), eggM, n); em.castShadow = true; em.receiveShadow = true;
  const shM = new THREE.MeshPhysicalMaterial({ color: 0xf6f0e4, roughness: 0.25, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, clearcoat: 0.6, emissive: 0x302a20, emissiveIntensity: 0.4 });
  const sh = new THREE.InstancedMesh(shellGeo(), shM, n); sh.renderOrder = 3;
  // embrião (manchinha arroxeada) que aparece nos ovos mais velhos
  const embM = new THREE.MeshStandardMaterial({ color: 0x7a3a70, roughness: 0.5, transparent: true, opacity: 0 });
  const emb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), embM, n);
  grp.add(em, sh, emb);
  const D = [];
  // espiral de Vogel (disco cheio, natural)
  for (let i = 0; i < n; i++) {
    const rr = R * Math.sqrt((i + 0.5) / n) * (0.92 + r() * 0.12), a = i * 2.39996 + r() * 0.3;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const tilt = 0.25 + 0.55 * (rr / R), az = a + (r() - 0.5) * 0.5;
    D.push({ x, z, tilt, az, s: len * (0.85 + r() * 0.3), ord: r(), ph: r() * 6.28 });
  }
  // ordem de postura: de dentro pra fora com ruído
  const order = D.map((d, i) => [Math.hypot(d.x, d.z) / R * 0.7 + d.ord * 0.3, i]).sort((a, b) => a[0] - b[0]);
  const rank = new Array(n); order.forEach(([, i], k) => { rank[i] = k / n; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  function update({ laid = 1, grow = 1, sway = 0, t = 0, empty = 0, embryo = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const d = D[i];
      const on = laid >= 1 ? 1 : sm((laid - rank[i]) / 0.06);
      const sw = Math.sin(t * 0.8 + d.ph) * 0.06 * sway;
      e.set(d.tilt * Math.cos(d.az) * -1 * 0 + sw, 0, 0); // placeholder
      const tl = empty > 0.5 ? d.tilt * 1.5 + 0.35 + d.ord * 0.5 : d.tilt;
      q.setFromEuler(new THREE.Euler(0, -d.az, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -tl - sw)));
      const s = d.s * lerp(0.5, 1, grow) * on;
      const ss = s < 1e-4 ? 0 : s;
      m4.compose(V(d.x, 0, d.z), q, V(ss * 0.9, ss, ss * 0.9));
      if (empty > 0.5) { em.setMatrixAt(i, Z); sh.setMatrixAt(i, m4); emb.setMatrixAt(i, Z); }
      else {
        em.setMatrixAt(i, m4); sh.setMatrixAt(i, Z);
        const pe = V(0, 0.62, 0).applyQuaternion(q).multiplyScalar(ss).add(V(d.x, 0, d.z));
        m4.compose(pe, q, V(ss * 0.9, ss * 1.2, ss * 0.9)); emb.setMatrixAt(i, embryo > 0 ? m4 : Z);
      }
    }
    embM.opacity = 0.55 * embryo;
    em.instanceMatrix.needsUpdate = sh.instanceMatrix.needsUpdate = emb.instanceMatrix.needsUpdate = true;
  }
  update({});
  return { group: grp, update, D };
}

// ---------------- ROV ----------------
export function makeROV() {
  const g = new THREE.Group();
  const yel = new THREE.MeshPhysicalMaterial({ color: 0xf5b81c, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.5, metalness: 0.4 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa4a8, roughness: 0.3, metalness: 0.8 });
  const rb = (w, h, d, m, r = 0.12) => { const geo = new THREE.BoxGeometry(w, h, d, 6, 6, 6); const p = geo.attributes.position, v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r; const c = V(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz)); const n = v.clone().sub(c); if (n.length() > 1e-6) n.setLength(r); p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z); }
    geo.computeVertexNormals(); const m2 = new THREE.Mesh(geo, m); m2.castShadow = true; return m2; };
  const top = rb(3.2, 1.1, 2.4, yel, 0.3); top.position.y = 0.9; g.add(top);
  const frame = rb(3.4, 0.9, 2.6, dark, 0.08); frame.position.y = -0.2; frame.scale.set(1, 1, 1); g.add(frame);
  for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), metal); b.position.set(x, 0.2, z); g.add(b); }
  for (const x of [-1.85, 1.85]) { const th = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 20, 1, true), dark); th.rotation.x = Math.PI / 2; th.position.set(x, 0.5, -0.6); g.add(th); }
  // faróis (frente = +Z)
  const lampM = new THREE.MeshBasicMaterial({ color: 0xeaf6ff });
  const lamps = [];
  for (const x of [-0.95, 0.95]) {
    const hous = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.35, 20), dark); hous.rotation.x = Math.PI / 2; hous.position.set(x, 0.15, 1.35); g.add(hous);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), lampM); lens.position.set(x, 0.15, 1.53); g.add(lens);
    lamps.push(lens);
  }
  // câmera (olho)
  const camM = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x0a1a24, roughness: 0.05, clearcoat: 1 }));
  camM.position.set(0, 0.55, 1.3); g.add(camM);
  // braço manipulador: ombro, cotovelo, garra
  const sh = new THREE.Group(); sh.position.set(0.8, -0.55, 1.1); g.add(sh);
  const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 10), metal); a1.position.y = -0.65; a1.castShadow = true;
  const s1 = new THREE.Group(); s1.add(a1); sh.add(s1);
  const el = new THREE.Group(); el.position.y = -1.3; s1.add(el);
  const a2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.1, 10), metal); a2.position.y = -0.55; el.add(a2);
  const claw = new THREE.Group(); claw.position.y = -1.1; el.add(claw);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.08), dark); f.position.set(s * 0.08, -0.13, 0); f.rotation.z = s * 0.25; claw.add(f); }
  const bite = new THREE.Group(); bite.position.y = -0.32; claw.add(bite);
  // cabo
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 40, 8), new THREE.MeshStandardMaterial({ color: 0xc8a040, roughness: 0.6 }));
  cable.position.set(0, 21.4, -0.3); g.add(cable);
  // luz dos faróis
  const spot = new THREE.SpotLight(0xdff2ff, 60, 30, 0.5, 0.6, 1.6); spot.position.set(0, 0.15, 1.5); spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005;
  const tgt = new THREE.Object3D(); tgt.position.set(0, -2, 6); g.add(tgt); spot.target = tgt; g.add(spot);
  return { group: g, spot, target: tgt, shoulder: s1, elbow: el, claw, bite, lamps };
}

// ---------------- caranguejo e camarão (fofos, estilizados) ----------------
export function makeCrab() {
  const g = new THREE.Group();
  const shellM = new THREE.MeshPhysicalMaterial({ color: 0xe0582a, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.3, sheenColor: new THREE.Color(0xffc090) });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), shellM); body.scale.set(1, 0.5, 0.82); body.position.y = 0.42; body.castShadow = true; g.add(body);
  const legs = [];
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const L = new THREE.Group(); L.position.set(s * 0.38, 0.38, -0.25 + k * 0.17); g.add(L);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.36, 4, 8), shellM); a.rotation.z = -s * 1.2; a.position.set(s * 0.17, 0.08, 0); L.add(a);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.4, 4, 8), shellM); b.rotation.z = -s * 0.35; b.position.set(s * 0.4, -0.12, 0); L.add(b);
    legs.push({ L, s, k });
  }
  const claws = [];
  for (const s of [-1, 1]) {
    const C = new THREE.Group(); C.position.set(s * 0.3, 0.42, 0.38); g.add(C);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), shellM); arm.rotation.x = Math.PI / 2.4; arm.position.set(0, 0, 0.15); C.add(arm);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), shellM); pin.scale.set(0.8, 0.7, 1.3); pin.position.set(0, 0.05, 0.38); C.add(pin);
    claws.push(C);
  }
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x111111, roughness: 0.05, clearcoat: 1 });
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.18, 8), shellM); st.position.set(s * 0.12, 0.66, 0.3); g.add(st);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), eyeM); e.position.set(s * 0.12, 0.76, 0.3); g.add(e);
  }
  function update(t, walk = 0) {
    for (const { L, s, k } of legs) L.rotation.set(0, 0, Math.sin(t * 9 + k * 1.7 + (s > 0 ? 0 : 3.1)) * 0.25 * walk);
    claws.forEach((C, i) => { C.rotation.x = -0.15 + Math.sin(t * 2 + i) * 0.1; });
    body.position.y = 0.42 + Math.abs(Math.sin(t * 9)) * 0.02 * walk;
  }
  return { group: g, update };
}
export function makeShrimp() {
  const g = new THREE.Group();
  const m = new THREE.MeshPhysicalMaterial({ color: 0xf08a7a, roughness: 0.25, transmission: 0.25, thickness: 0.2, clearcoat: 1, sheen: 0.5, sheenColor: new THREE.Color(0xffd0c0) });
  const segs = [];
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16 * (1 - i * 0.1), 20, 14), m); s.scale.set(1, 0.85, 1.25); s.castShadow = true; g.add(s); segs.push(s);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 4), m); g.add(tail);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x101010, roughness: 0.05, clearcoat: 1 });
  const eyes = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), eyeM); e.position.set(s * 0.09, 0.1, 0.17); g.add(e); return e; });
  const ant = [-1, 1].map(s => { const pts = []; for (let i = 0; i <= 10; i++) pts.push(V(s * (0.05 + i * 0.06), 0.08 + Math.sin(i * 0.3) * 0.25, 0.2 + i * 0.12)); const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.008, 5), m); g.add(tube); return tube; });
  function update(t, curl = 0.4) {
    let x = 0, y = 0, z = 0, a = 0;
    segs.forEach((s, i) => { s.position.set(0, y, z); s.rotation.x = a; const step = 0.2 * (1 - i * 0.08); a += curl * 0.28 + Math.sin(t * 3 + i) * 0.04; z -= Math.cos(a) * step; y -= Math.sin(a) * step; });
    tail.position.set(0, y, z); tail.rotation.x = -Math.PI / 2 + a;
  }
  update(0);
  return { group: g, update };
}
