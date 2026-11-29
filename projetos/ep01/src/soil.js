// Terra procedural: textura de ruído (canvas), pedrinhas instanciadas, chão deslocado, grama.
import * as THREE from 'three';

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, y, P = 0, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const w = a => (P ? ((a % P) + P) % P : a);
  const a = hash2(w(xi), w(yi), seed), b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed), d = hash2(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 5, P = 0, seed = 0) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, P ? P * f : 0, seed + i * 17); n += a; a *= 0.5; f *= 2; }
  return s / n;
}

let _tex = null;
export function soilTextures() {
  if (_tex) return _tex;
  const N = 1024;
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const bv = document.createElement('canvas'); bv.width = bv.height = N;
  const cx = cv.getContext('2d'), bx = bv.getContext('2d');
  const img = cx.createImageData(N, N), bimg = bx.createImageData(N, N);
  const dark = [118, 70, 38], light = [206, 146, 92];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const big = fbm(u * 4, v * 4, 3, 4, 3);
    const mid = fbm(u * 16, v * 16, 4, 16, 7);
    const fine = vnoise(u * 160, v * 160, 160, 11);
    let k = 0.25 + 0.55 * mid + 0.35 * (big - 0.5) + 0.22 * (fine - 0.5);
    k = Math.min(1, Math.max(0, k));
    const i = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) img.data[i + c] = dark[c] + (light[c] - dark[c]) * k;
    img.data[i + 3] = 255;
    const h = 0.5 * mid + 0.5 * fine;
    bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = h * 255; bimg.data[i + 3] = 255;
  }
  cx.putImageData(img, 0, 0); bx.putImageData(bimg, 0, 0);
  // grãos: pontinhos claros/escuros
  const r = rng(99);
  for (let i = 0; i < 26000; i++) {
    const x = r() * N, y = r() * N, rad = 0.6 + r() ** 3 * 3.2, lt = r() > 0.45;
    const a = 0.25 + r() * 0.45;
    cx.fillStyle = lt ? `rgba(236,196,150,${a})` : `rgba(70,38,20,${a})`;
    cx.beginPath(); cx.arc(x, y, rad, 0, 7); cx.fill();
    bx.fillStyle = lt ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    bx.beginPath(); bx.arc(x, y, rad, 0, 7); bx.fill();
  }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bv);
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  _tex = { map, bump };
  return _tex;
}

export function soilMaterial(repeat = 4, { tint = 0xffffff, bumpScale = 3, rough = 0.96 } = {}) {
  const { map, bump } = soilTextures();
  const m = map.clone(), b = bump.clone();
  m.repeat.set(repeat, repeat); b.repeat.set(repeat, repeat);
  m.needsUpdate = b.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: m, bumpMap: b, bumpScale, roughness: rough, metalness: 0, color: tint });
}

// pedrinha: icosfera amassada por ruído
function pebbleGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const p = g.attributes.position, v = new THREE.Vector3();
  const r = rng(seed);
  const dirs = Array.from({ length: 6 }, () => [new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), 1.5 + r() * 3, r() * 6]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let d = 1;
    for (const [dir, f, ph] of dirs) d += Math.sin(v.dot(dir) * f + ph) * 0.06;
    v.multiplyScalar(d); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// pedrinhas espalhadas: place(i, r) -> {x,y,z,s,flat, embed} ; normal = 'y' (chão) ou 'z' (parede de corte)
export function pebbles(count, place, { seed = 1, axis = 'y', color = [1.12, 0.98, 0.84] } = {}) {
  const r = rng(seed);
  const tx = soilTextures(), pm = tx.map.clone(), pb = tx.bump.clone();
  pm.repeat.set(0.6, 0.6); pb.repeat.set(0.6, 0.6); pm.needsUpdate = pb.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, map: pm, bumpMap: pb, bumpScale: 9 });
  const mesh = new THREE.InstancedMesh(pebbleGeo(seed + 5), mat, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const o = place(i, r);
    e.set(r() * 6, r() * 6, r() * 6); q.setFromEuler(e);
    const s = o.s, fl = o.flat ?? 0.7;
    const sc = axis === 'y' ? new THREE.Vector3(s, s * fl, s * (0.8 + r() * 0.3)) : new THREE.Vector3(s, s * (0.8 + r() * 0.3), s * fl);
    m4.compose(new THREE.Vector3(o.x, o.y, o.z), q, sc);
    // achatar no eixo normal depois da rotação
    mesh.setMatrixAt(i, m4);
    const k = 0.82 + r() * 0.3, warm = r() * 0.08;
    c.setRGB(color[0] * k + warm, color[1] * k + warm * 0.4, color[2] * k);
    mesh.setColorAt(i, c);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// plano deslocado. hf(x, y) -> altura (ao longo da normal). plano no XY, normal +Z
export function displacedPlane(w, h, sw, sh, mat) {
  const g = new THREE.PlaneGeometry(w, h, sw, sh);
  const mesh = new THREE.Mesh(g, mat);
  const base = g.attributes.position.array.slice();
  mesh.userData.apply = (hf) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, hf(base[i * 3], base[i * 3 + 1]));
    p.needsUpdate = true; g.computeVertexNormals();
  };
  mesh.receiveShadow = true; mesh.castShadow = true;
  return mesh;
}

// grama: lâminas finas instanciadas
export function grass(count, place, o = {}) {
  const grp = new THREE.Group();
  grp.add(grass1(Math.ceil(count / 2), place, { ...o, bend: 0.25 }), grass1(Math.floor(count / 2), place, { ...o, seed: (o.seed ?? 3) + 50, bend: 0.6 }));
  return grp;
}
function grass1(count, place, { seed = 3, h = 1, bend = 0.3 } = {}) {
  const g = new THREE.PlaneGeometry(0.07, 1, 1, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5; // 0..1
    p.setX(i, p.getX(i) * (1 - y * 0.92));
    p.setY(i, y);
    p.setZ(i, y * y * bend + Math.sin(y * 3.1) * 0.03);
  }
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
  const mesh = new THREE.InstancedMesh(g, mat, count);
  const r = rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const o = place(i, r);
    e.set(-0.3 + r() * 0.6, r() * 6.28, -0.3 + r() * 0.6); q.setFromEuler(e);
    const s = (0.5 + r() * 0.8) * h;
    m4.compose(new THREE.Vector3(o.x, o.y, o.z), q, new THREE.Vector3(s * (0.8 + r()), s, s));
    mesh.setMatrixAt(i, m4);
    const yl = r() < 0.18; c.setHSL(yl ? 0.13 + r() * 0.04 : 0.21 + r() * 0.08, 0.45 + r() * 0.3, yl ? 0.32 + r() * 0.12 : 0.16 + r() * 0.2);
    mesh.setColorAt(i, c);
  }
  mesh.castShadow = false; mesh.receiveShadow = true;
  return mesh;
}
