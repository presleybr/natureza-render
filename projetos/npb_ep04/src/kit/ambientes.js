// KIT — ambientes prontos. ESCALA PADRÃO DO KIT: 1 unidade = 10 cm (uma preguiça de 60 cm = 6 unidades).
// Cada função recebe a cena (ou makeStage) e devolve o que você precisa pra posicionar o bicho.
//   floresta:  florestaStage + chaoFloresta + arvore + fundoFloresta + cipo + poeiraLuz + raioLuz
//   mar:       seaStage, seaFloor, rock, cliff, marineSnow, lightRay (reexportados de deepsea.js)
//   campo:     campoStage + clayGround + grassTufts + farHills (reexportados de mundo.js)
import * as THREE from 'three';
import { forestFloor, leafShape, leafCanvas } from './forest.js';
import { rng, fbm, soilMaterial } from './soil.js';
import { lightRay, marineSnow } from './deepsea.js';
export { seaStage, seaFloor, rock, cliff, marineSnow, lightRay, softTex, SEA } from './deepsea.js';
export { skyDome, clayGround, grassTufts, farHills } from './mundo.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- textura de casca
let _bark = null;
export function cascaTex() {
  if (_bark) return _bark;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const c = cv.getContext('2d'), r = rng(404);
  c.fillStyle = '#6a5a48'; c.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,24,18' : '150,140,110'},${0.1 + r() * 0.2})`; c.fillRect(r() * 256, r() * 512, 1 + r() * 3, 10 + r() * 50); }
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(90,120,60,${0.15 + r() * 0.25})`; c.beginPath(); c.ellipse(r() * 256, r() * 512, 10 + r() * 30, 15 + r() * 50, 0, 0, 7); c.fill(); }
  _bark = new THREE.CanvasTexture(cv); _bark.colorSpace = THREE.SRGBColorSpace; _bark.wrapS = _bark.wrapT = THREE.RepeatWrapping; _bark.repeat.set(2, 6);
  return _bark;
}

// ---------------------------------------------------------------- floresta tropical
// Palco: céu verde-dourado, sol quente filtrado, névoa verde. fog = [perto, longe] em unidades.
export function florestaStage(makeStage, { fog = [40, 420], fogC = 0x6f8a62, sol = 2.2, sunDir = [-3, 6, 4] } = {}) {
  const scene = makeStage({
    shadowSize: 40, sunDir, sun: sol,
    sky: { top: 0x4e6a4a, mid: 0x7f9a6a, horizon: 0xb8c08a, floor: 0x2a2014 },
    hemi: [0xf4ecc8, 0x2c3018, 0.85], envI: 0.9, rim: [0xffd9a0, 1.3, [4, 3, -5]],
  });
  if (fog) scene.fog = new THREE.Fog(fogC, fog[0], fog[1]);
  return scene;
}
// ajusta o sol (direção, alvo, tamanho da sombra) pro enquadramento do plano
export function sol(scene, dir, alvo, tamanho = 30, dist = 300) {
  const key = scene.userData.key, d = V(...dir).normalize();
  key.target.position.copy(alvo); key.position.copy(alvo).addScaledVector(d, dist);
  const c = key.shadow.camera; c.left = c.bottom = -tamanho; c.right = c.top = tamanho; c.near = 1; c.far = dist * 2; c.updateProjectionMatrix();
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02 * tamanho / 3;
}
// chão de floresta: terra + folhas secas + gravetos + pedrinhas (+ mudinhas se musgo). Devolve hAt(x, z) = altura do chão.
// livre = [[x, z, raio], ...] áreas limpas (onde o bicho pisa / a câmera chega perto).
export function chaoFloresta(scene, { tamanho = 300, area = 120, folhas = 1600, seed = 1, livre = [], musgo = true } = {}) {
  return forestFloor(scene, { size: tamanho, area, leaves: folhas, seed, clear: livre, moss: musgo, leafScale: 0.12, twigs: 50 });
}
// ÁRVORE: tronco com casca + galhos + copa de folhas. Devolve { group, galho(i) -> {a: Vector3, b: Vector3, raio}, topo }.
// altura e raio em unidades (10 cm). galhos = quantos galhos laterais. pos = [x, y, z].
export function arvore({ altura = 160, raio = 3, galhos = 4, seed = 2, pos = [0, 0, 0], copa = true, folhasCopa = 900 } = {}) {
  const r = rng(seed), g = new THREE.Group(); g.position.set(...pos);
  const bark = new THREE.MeshStandardMaterial({ map: cascaTex(), roughness: 0.95, color: 0xb8a890 });
  const tg = new THREE.CylinderGeometry(raio * 0.7, raio * 1.15, altura, 24, 24); tg.translate(0, altura / 2, 0);
  const p = tg.attributes.position; // tronco levemente torto e com nós
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x); const k = 1 + 0.08 * Math.sin(a * 5 + y * 0.05) + 0.12 * (fbm(a * 2, y * 0.02, 2, 0, seed) - 0.5); p.setXYZ(i, x * k + Math.sin(y * 0.01 + seed) * raio * 0.4, y, z * k); }
  tg.computeVertexNormals();
  const tronco = new THREE.Mesh(tg, bark); tronco.castShadow = tronco.receiveShadow = true; g.add(tronco);
  const list = [];
  for (let i = 0; i < galhos; i++) {
    const h = altura * (0.35 + 0.55 * (i + r() * 0.6) / galhos), az = i * 2.39 + r(), L = altura * (0.22 + r() * 0.18), rr = raio * (0.32 + r() * 0.15);
    const a = V(Math.cos(az) * raio * 0.7, h, Math.sin(az) * raio * 0.7);
    const b = a.clone().add(V(Math.cos(az) * L, L * (0.12 + r() * 0.3), Math.sin(az) * L));
    const gg = new THREE.CylinderGeometry(rr * 0.55, rr, a.distanceTo(b), 12, 6); gg.translate(0, a.distanceTo(b) / 2, 0);
    const m = new THREE.Mesh(gg, bark); m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = m.receiveShadow = true; g.add(m);
    list.push({ a, b, raio: rr });
  }
  if (copa) {
    const lg = leafShape(1, 0.42, { droop: 0.2, cup: 0.15, sx: 10, sy: 5 }).geo;
    const lm = new THREE.MeshStandardMaterial({ map: leafCanvas('top'), roughness: 0.6, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(lg, lm, folhasCopa);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    const centros = [V(0, altura, 0), ...list.map(x => x.b)];
    for (let i = 0; i < folhasCopa; i++) {
      const ce = centros[i % centros.length], R = altura * 0.13;
      const d = V(r() - 0.5, (r() - 0.35) * 0.7, r() - 0.5).normalize().multiplyScalar(R * Math.cbrt(r()));
      e.set(r() * 6.28, r() * 6.28, r() * 6.28); q.setFromEuler(e); const s = 1.8 + r() * 1.6;
      m4.compose(ce.clone().add(d), q, V(s, s, s)); im.setMatrixAt(i, m4);
      c.setHSL(0.23 + r() * 0.07, 0.45 + r() * 0.2, 0.3 + r() * 0.22); im.setColorAt(i, c);
    }
    im.castShadow = true; g.add(im);
  }
  g.updateMatrixWorld(true);
  return {
    group: g, galhos: list, topo: V(0, altura, 0),
    // ponto no galho i, u = 0 (perto do tronco) .. 1 (ponta), em coordenadas do MUNDO
    galho(i, u = 0.5) { const x = list[i]; return g.localToWorld(x.a.clone().lerp(x.b, u)); },
    // ponto no tronco na altura y (unidades), lado az (rad), em coordenadas do MUNDO (na casca)
    tronco(y, az = 0) { return g.localToWorld(V(Math.cos(az) * raio * 0.95, y, Math.sin(az) * raio * 0.95)); },
  };
}
// fundo de floresta em camadas (troncos instanciados + tufos de copa), pra profundidade. Fica atrás, some na névoa.
export function fundoFloresta(scene, { cx = 0, cz = 0, r0 = 80, r1 = 380, n = 40, seed = 3, altura = 400 } = {}) {
  const r = rng(seed);
  const bark = new THREE.MeshStandardMaterial({ map: cascaTex(), roughness: 0.95, color: 0x9a8c74 });
  const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.25, 1, 14), bark, n);
  const cop = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0x3f5a2c, roughness: 0.9, flatShading: true }), n * 3);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r0 + r() ** 0.8 * (r1 - r0), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, rad = 2 + r() * 5, h = altura * (0.6 + r() * 0.5);
    m4.compose(V(x, h / 2 - 2, z), q.identity(), V(rad, h, rad)); tr.setMatrixAt(i, m4);
    for (let k = 0; k < 3; k++) { const s = 25 + r() * 35; m4.compose(V(x + (r() - 0.5) * 30, h * (0.8 + r() * 0.2), z + (r() - 0.5) * 30), q, V(s, s * 0.6, s)); cop.setMatrixAt(i * 3 + k, m4); c.setHSL(0.24 + r() * 0.05, 0.35, 0.22 + r() * 0.12); cop.setColorAt(i * 3 + k, c); }
  }
  scene.add(tr, cop);
}
// CIPÓ pendurado entre dois pontos (catenária). Devolve o mesh.
export function cipo(a, b, { queda = 20, raio = 0.35, cor = 0x5a5a2a } = {}) {
  const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(V(...a).lerp(V(...b), u).add(V(0, -queda * 4 * u * (1 - u), 0))); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, raio, 6), new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8 }));
  m.castShadow = true; return m;
}
// RAIO DE LUZ dourado (a presença da Âmbar). pos = topo do raio. Some nas bordas.
export function raioLuz(scene, { pos = [0, 120, 0], comprimento = 160, r0 = 4, r1 = 22, forca = 0.3, cor = 0xffc860, incl = 0.15 } = {}) {
  const l = lightRay({ len: comprimento, r0, r1, color: cor, strength: forca }); l.position.set(...pos); l.rotation.z = incl; scene.add(l); return l;
}
// POEIRA/ESPOROS dourados flutuando na luz (vida no ar). update(t, centro) a cada quadro.
export function poeiraLuz(scene, { n = 900, caixa = [60, 50, 60], tamanho = 0.25, cor = 0xffe2a0 } = {}) {
  const p = marineSnow({ n, box: caixa, size: tamanho, color: cor, opacity: 0.6 }); scene.add(p.obj);
  return { update: (t, centro = V(0, 0, 0)) => p.update(t, centro, { speed: 0.05 }) };
}

// ---------------------------------------------------------------- campo / cerrado de fim de tarde
export function campoStage(makeStage, { fog = [60, 600] } = {}) {
  const scene = makeStage({ shadowSize: 30, sunDir: [-4, 3, 2], sun: 2.6, sky: { top: 0x6f5a8c, mid: 0xe89458, horizon: 0xffcf86, floor: 0x7a3420 }, hemi: [0xffe0b0, 0x5a2a14, 0.7], envI: 0.9, rim: [0xffc080, 1.4, [4, 3, -5]] });
  if (fog) scene.fog = new THREE.Fog(0xe8a868, fog[0], fog[1]);
  return scene;
}
