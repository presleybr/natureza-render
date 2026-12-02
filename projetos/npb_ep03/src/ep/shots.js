// EP03 — Bicho-preguiça-de-três-dedos. Planos sincronizados com a voz (captions.js).
// Escala: 1 unidade = 10 cm. Cada plano é construído do zero ao entrar; update(lt, tA) depende só do tempo.
import * as THREE from 'three';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam } from '../kit/anim.js';
import { florestaStage, chaoFloresta, arvore, fundoFloresta, cipo, raioLuz, poeiraLuz, sol, cascaTex } from '../kit/ambientes.js';
import { resina, membro } from '../kit/materiais.js';
import { leafShape, leafCanvas, makePlant } from '../kit/forest.js';
import { rng } from '../kit/soil.js';
import { orbita, viagem, segue, fixa } from '../kit/camera.js';
import { planoEscuro, planoGrafico, planoFinal } from '../kit/planos.js';
import { numeroGrande, selo } from '../kit/graficos.js';
import { makePreguica, poseGalho, poseTronco, makeMariposa } from './bicho.js';

const GY = 200; // altura do galho da copa (20 m)
const X = V(1, 0, 0), UP = V(0, 1, 0);
const LOOK = { warm: 0.8, bloom: 0.4, vig: 0.5 };
const dofF = (d, ap = 0.03, mb = 0.013) => ({ focus: d, aperture: ap, maxblur: mb });

// ---------------------------------------------------------------- peças de cenário
let _bark = null;
const barkMat = () => _bark ?? (_bark = new THREE.MeshStandardMaterial({ map: cascaTex(), roughness: 0.95, color: 0xb8a890 }));
function galhoReto(scene, a, b, raio = 1.1) {
  const L = a.distanceTo(b), g = new THREE.CylinderGeometry(raio * 0.8, raio, L, 18, Math.max(2, Math.round(L / 3)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.12 * Math.sin(y * 0.7) * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3); p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k); }
  g.computeVertexNormals(); g.translate(0, L / 2, 0);
  const m = new THREE.Mesh(g, barkMat()); m.position.copy(a); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  m.castShadow = m.receiveShadow = true; scene.add(m); return m;
}
let _leafM = null;
const leafMat = () => _leafM ?? (_leafM = new THREE.MeshStandardMaterial({ map: leafCanvas('top'), roughness: 0.6, side: THREE.DoubleSide }));
function folhagem(parent, centros, { n = 600, R = 9, seed = 3, s0 = 2, s1 = 3.6 } = {}) {
  const r = rng(seed), lg = leafShape(1, 0.42, { droop: 0.2, cup: 0.15, sx: 10, sy: 5 }).geo;
  const im = new THREE.InstancedMesh(lg, leafMat(), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const ce = centros[i % centros.length], d = V(r() - 0.5, (r() - 0.4) * 0.7, r() - 0.5).normalize().multiplyScalar(R * Math.cbrt(r()));
    e.set(r() * 6.28, r() * 6.28, r() * 6.28); q.setFromEuler(e); const s = s0 + r() * (s1 - s0);
    m4.compose(ce.clone().add(d), q, V(s, s, s)); im.setMatrixAt(i, m4);
    c.setHSL(0.23 + r() * 0.07, 0.45 + r() * 0.2, 0.3 + r() * 0.22); im.setColorAt(i, c);
  }
  im.castShadow = true; parent.add(im); return im;
}
function mariposas(scene, n, seed = 7) { const l = []; for (let i = 0; i < n; i++) { const m = makeMariposa(seed + i); scene.add(m.group); l.push(m); } return l; }
// posição de uma mariposa em volta do pelo: k = 0 pousada .. 1 longe
function voo(b, i, k, t, R = 3) {
  const { p, n } = b.peloW(i), r = rng(100 + i); const d = V(r() - 0.5, r() * 0.6, r() - 0.5).normalize().add(n).normalize();
  return p.addScaledVector(n, 0.12).addScaledVector(d, R * (0.6 + r()) * k).add(V(Math.sin(t * 2.3 + i) * 0.4 * k, Math.sin(t * 3.1 + i * 2) * 0.3 * k, Math.cos(t * 1.9 + i) * 0.4 * k));
}
function poeMariposa(m, pos, pos2, t, voa) { m.group.position.copy(pos); if (pos2.distanceToSquared(pos) > 1e-6) m.group.lookAt(pos2); m.update(t, voa); }

// COPA: galho horizontal a 20 m, folhas, fundo de mata. dir = 'x' (galho de lado) ou 'z' (galho fugindo pro fundo)
function copa(makeStage, { dir = 'x', fog = [50, 520], folhas = 900 } = {}) {
  const scene = florestaStage(makeStage, { fog });
  fundoFloresta(scene, { r0: 70, r1: 420, n: 46, altura: 300, seed: 5 });
  const A = arvore({ altura: 290, raio: 5, galhos: 3, seed: 9, pos: [-40, -5, -14], folhasCopa: 600 }); scene.add(A.group);
  const d = dir === 'x' ? X.clone() : V(0, 0, -1);
  const a = dir === 'x' ? V(-38, GY, -2) : V(0, GY, 40), b = dir === 'x' ? V(70, GY, 2) : V(0, GY, -440);
  galhoReto(scene, dir === 'x' ? V(-38, GY - 0.5, 0) : a, b, 1.1);
  const cs = dir === 'x' ? [V(-12, GY + 9, -13), V(14, GY + 10, -12), V(32, GY + 4, -8), V(-2, GY + 17, -4), V(44, GY + 9, 3), V(-24, GY + 5, -9), V(24, GY + 18, -2)]
    : [V(-10, GY + 8, -20), V(9, GY + 10, -40), V(-8, GY + 12, -70), V(14, GY + 12, -100)];
  folhagem(scene, cs, { n: folhas, R: 9 });
  scene.add(cipo([-22, GY + 30, -8], [26, GY + 26, -12], { queda: 30 }));
  const P = poeiraLuz(scene, { caixa: [50, 40, 50] });
  raioLuz(scene, { pos: [12, GY + 70, -14], comprimento: 130, r0: 5, r1: 26, forca: 0.22 });
  return { scene, A, P, dir: d, gal: s => dir === 'x' ? V(s, GY, 0) : V(0, GY, -s) };
}

// CHÃO: base do tronco, raízes, sub-bosque. Tronco em (0,0,0), raio 4.
const SEED_T = 5, RT = 4;
const eixoX = y => Math.sin(y * 0.01 + SEED_T) * RT * 0.4;
function chao(makeStage, { fog = [30, 380], fogC = 0x6f8a62, plantas = true } = {}) {
  const scene = florestaStage(makeStage, { fog, fogC });
  const hAt = chaoFloresta(scene, { tamanho: 400, area: 110, folhas: 1500, livre: [[0, 6, 9], [4, 9, 6], [-8, 10, 9]] });
  const A = arvore({ altura: 260, raio: RT, galhos: 4, seed: SEED_T, pos: [0, hAt(0, 0) - 1, 0] }); scene.add(A.group);
  const h0 = hAt(0, 0) - 1, r = rng(31);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 2.4 + r() * 0.4; if (Math.abs(((a % 6.283) - 1.45)) < 0.45) continue;
    const c = Math.cos(a), s = Math.sin(a), L = 10 + r() * 8;
    scene.add(membro([[c * 2.5 + eixoX(h0), h0 + 3.5, s * 2.5], [c * 5, h0 + 1.6, s * 5], [c * L * 0.7, h0 + 0.6, s * L * 0.7], [c * L, h0 - 0.4, s * L]], { r0: 1.5, r1: 0.25, mat: barkMat() }));
  }
  fundoFloresta(scene, { r0: 60, r1: 360, n: 40 });
  const plants = [];
  if (plantas) for (const [x, z, h, sd] of [[12, -10, 70, 3], [18, 4, 55, 6], [-8, -16, 90, 8], [22, -14, 80, 9], [-20, -10, 60, 11], [-26, 24, 80, 12]]) {
    const p = makePlant({ height: h, biteH: h * 0.8, seed: sd }); p.group.scale.setScalar(0.12); p.group.position.set(x, hAt(x, z), z); scene.add(p.group); plants.push(p.group);
  }
  const P = poeiraLuz(scene, { caixa: [40, 30, 40] });
  const ray = raioLuz(scene, { pos: [6, 120, 8], comprimento: 140, r0: 3, r1: 18, forca: 0.22 });
  return { scene, hAt, A, P, plants, ray, eixo: y => V(eixoX(y), y, 0) };
}
const NT = V(0.35, 0, 1).normalize(); // lado do tronco onde a preguiça fica (de frente pra câmera)
const SIDE = V(0, 0, 0).crossVectors(NT, UP).normalize();
// offset de câmera em volta do tronco: ds = de lado (perfil), dn = pra fora do tronco, dy = altura
const offT = (ds, dn, dy) => [SIDE.x * ds + NT.x * dn, dy, SIDE.z * ds + NT.z * dn];
const addT = (p, ds, dn, dy) => { const o = offT(ds, dn, dy); return [p.x + o[0], p.y + o[1], p.z + o[2]]; };

// ---------------------------------------------------------------- props
function rolo() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.7, 28, 1, true), resina(0xfff6e6, { rough: 0.6, verniz: 0.3 })); g.add(m);
  const tampa = new THREE.RingGeometry(0.33, 0.9, 28); tampa.rotateX(-Math.PI / 2);
  for (const s of [-1, 1]) { const t = new THREE.Mesh(tampa, resina(0xf2e8d6, { rough: 0.6 })); t.position.y = s * 0.85; if (s < 0) t.rotation.x = Math.PI; g.add(t); }
  const nucleo = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.74, 20, 1, true), resina(0xb08850, { rough: 0.7 })); nucleo.material.side = THREE.DoubleSide; g.add(nucleo);
  const fita = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4.5), resina(0xfff6e6, { rough: 0.6 })); fita.material.side = THREE.DoubleSide; fita.position.set(0.92, 0, -2.2); fita.rotation.y = Math.PI / 2; fita.rotation.x = 0.15; g.add(fita);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function textoSprite(txt, { cor = '#F5B81C', fundo = '#24150E', w = 256, h = 96, tam = 60 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  c.fillStyle = fundo; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, h / 2 - 4); c.fill();
  c.fillStyle = cor; c.font = `900 ${tam}px Archivo Black, Arial Black, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true })); s.renderOrder = 5;
  return s;
}
// ícones HTML do "folha pobre e meio venenosa": bateria fraca + caveirinha simpática
function iconesFolha(t) {
  const a1 = easeOut(range(t, 0, 0.35)), a2 = easeOut(range(t, 0.9, 1.25)), pisca = 0.55 + 0.45 * Math.cos(t * 7);
  let h = `<div style="position:absolute;left:70px;top:300px;transform:scale(${a1});transform-origin:50% 50%;opacity:${a1}">
    <div style="position:relative;width:150px;height:74px;border-radius:14px;border:7px solid #FFF3DC;box-shadow:0 0 0 5px #24150E;background:rgba(36,21,14,.55)">
      <div style="position:absolute;right:-22px;top:18px;width:12px;height:26px;border-radius:0 6px 6px 0;background:#FFF3DC;box-shadow:0 0 0 4px #24150E"></div>
      <div style="position:absolute;left:8px;top:8px;width:28px;height:44px;border-radius:5px;background:#E04A2A;opacity:${pisca}"></div></div>
    <div class="ink" style="left:-10px;top:96px;width:190px;text-align:center;font-size:30px">POBRE</div></div>`;
  h += `<div style="position:absolute;left:500px;top:286px;transform:scale(${a2}) rotate(${8 * Math.sin(t * 3)}deg);opacity:${a2}">
    <svg width="140" height="150" viewBox="0 0 140 150"><path d="M70 8 C30 8 12 36 14 66 C15 86 26 96 34 100 L36 126 C36 134 44 138 52 136 L88 136 C96 138 104 134 104 126 L106 100 C114 96 125 86 126 66 C128 36 110 8 70 8Z" fill="#FFF3DC" stroke="#24150E" stroke-width="7"/>
    <ellipse cx="48" cy="70" rx="15" ry="18" fill="#24150E"/><ellipse cx="92" cy="70" rx="15" ry="18" fill="#24150E"/><circle cx="53" cy="64" r="5" fill="#FFF3DC"/><circle cx="97" cy="64" r="5" fill="#FFF3DC"/>
    <path d="M50 108 Q70 122 90 108" fill="none" stroke="#24150E" stroke-width="6" stroke-linecap="round"/><path d="M66 88 L74 88 L70 96Z" fill="#24150E"/></svg>
    <div class="ink" style="left:-30px;top:150px;width:200px;text-align:center;font-size:30px">VENENINHO</div></div>`;
  return h;
}

// ---------------------------------------------------------------- planos na copa
// S01 gancho: pendurada de cabeça pra baixo, olha pra câmera segurando o riso; rolo de papel passa caindo
function sGancho({ makeStage }) {
  const M = copa(makeStage); const b = makePreguica(); M.scene.add(b.root);
  const R = rolo(); M.scene.add(R);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 14);
  const c = cam(30); c.far = 700;
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseGalho(b, M.gal(0), M.dir, t); b.respira(t);
    b.olhaPara(V(0.1, -0.15, 1), V(0.25, 1, 0));
    const ri = 0.5 + 0.5 * Math.sin(t * 9) * range(t, 0.6, 1.2);
    b.rosto({ fecha: 0.4 + 0.15 * ri, sorriso: 1.25 + 0.1 * ri, boca: 0.05 });
    const k = range(t, 1.2, 4.0); R.position.set(5.6 - 1.2 * k, GY + 4 - 24 * k * k, 5); R.rotation.set(t * 2.2, 0.4, t * 1.3);
    M.P.update(t, cc);
    const alvo = cc.clone().add(V(0.6, 0.2, 0));
    const d = orbita(c, t, alvo, { raio: 23, altura: 0, a0: -0.18, a1: 0.16, dur: 5 });
    return { ...LOOK, dof: dofF(d, 0.025), pts: { bicho: b.cabecaW() } };
  } };
}
// S02 "você é uma preguiça": gira em volta e chega nos 3 dedos com garras
function sGira({ makeStage }) {
  const M = copa(makeStage); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 14);
  const c = cam(30); c.far = 700;
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseGalho(b, M.gal(0), M.dir, t); b.respira(t);
    b.olhaPara(V(0.4, -0.2, 1), V(0.3, 1, 0)); b.rosto({ sorriso: 1.1, fecha: 0.1 });
    M.P.update(t, cc);
    const alvo = cc.clone().add(V(1.3, 0.8, 0)), a1 = 0.75, raio = 17, alt = 2.5;
    let d;
    if (t < 2.4) d = orbita(c, t, alvo, { raio, altura: alt, a0: -0.95, a1, dur: 2.4 });
    else {
      const g = b.maoW('bd'), ini = [alvo.x + Math.sin(a1) * raio, alvo.y + alt, alvo.z + Math.cos(a1) * raio];
      d = viagem(c, t - 2.4, alvo, ini, [g.x + 2.6, g.y - 1.2, g.z + 4.6], { dur: 1.6, alvoFim: g });
    }
    return { ...LOOK, dof: dofF(d, 0.03), pts: { bicho: b.cabecaW(), garra: b.maoW('bd') } };
  } };
}
// S03 copa aberta com névoa -> chega na preguiça mastigando folha (bateria fraca + caveirinha)
function sCopaFolha({ makeStage }) {
  const M = copa(makeStage, { fog: [40, 480] }); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 14);
  const folha = new THREE.Mesh(leafShape(1, 0.45, { droop: 0.15, cup: 0.1, sx: 16, sy: 8 }).geo, leafMat()); folha.scale.setScalar(1.7);
  folha.position.set(0, -0.4, 0.6); folha.rotation.set(-0.4, 0, 1.3); b.limbs.bd.mao.add(folha);
  const c = cam(32); c.far = 800;
  return { scene: M.scene, camera: c, update(t, tA) {
    const cc = poseGalho(b, M.gal(0), M.dir, t); b.respira(t);
    const fr = V(0.15, -0.1, 1);
    b.olhaPara(fr, V(0.2, 1, 0));
    const mast = range(t, 2.7, 3.0), boca = b.cab.localToWorld(V(0.15, -0.75, 1.3));
    if (mast > 0) b.agarra('bd', boca.clone().add(V(0.4, -1.2, 0.6)), V(-0.3, 1, 0.2));
    folha.scale.setScalar(1.7 * (1 - 0.35 * range(t, 3, 5.7)));
    b.rosto({ boca: mast * (0.5 + 0.5 * Math.sin(t * 2.6)), sorriso: 1, fecha: 0.2 });
    M.P.update(t, cc);
    const head = b.cabecaW();
    const d = viagem(c, t, V(10, GY + 5, 0), [70, GY + 40, 150], [head.x + 4.5, head.y - 1.6, head.z + 12], { dur: 2.6, alvoFim: head.clone().add(V(0.4, -1.4, 0)) });
    return { ...LOOK, dof: dofF(d, t < 2.4 ? 0.006 : 0.03), html: t > 2.9 ? iconesFolha(t - 2.9) : '' };
  } };
}
// S04 digestão: barriga com esteira rolante em câmera lenta
function sBarriga({ makeStage }) {
  const M = copa(makeStage); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-2, 5, 6], V(0, GY - 6, 0), 14);
  const jan = new THREE.Group(); jan.position.set(0, -0.35, 1.3); b.root.add(jan);
  jan.add(new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshStandardMaterial({ color: 0x5a2a14, emissive: 0x3a1508, roughness: 0.6 })));
  const aro = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.13, 12, 48), resina(0xf5b81c, { rough: 0.2, verniz: 1, brilho: 0xd9822b })); jan.add(aro);
  const esteira = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.4), resina(0x2a2420, { rough: 0.5 })); esteira.position.set(0, -0.3, 0.2); jan.add(esteira);
  const rolos = []; for (const x of [-0.8, 0.8]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 12), resina(0xd9822b, { rough: 0.3 })); r.rotation.x = Math.PI / 2; r.position.set(x, -0.3, 0.2); jan.add(r); rolos.push(r); }
  const pedacos = []; for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(leafShape(1, 0.5, { sx: 8, sy: 4 }).geo, leafMat()); p.scale.setScalar(0.32); p.rotation.x = -1.2; jan.add(p); pedacos.push(p); }
  const tracos = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.41), resina(0xf5b81c)); tracos.position.set(0, -0.23, 0.2); jan.add(tracos);
  const c = cam(30); c.far = 700;
  return { scene: M.scene, camera: c, update(t) {
    const p0 = V(0, GY - 6.2, 0.4);
    b.root.position.copy(p0).add(V(0.15 * Math.sin(t * 0.7), 0, 0)); b.orienta(V(0.03 * Math.sin(t * 0.7), 1, 0), V(0, 0, 1)); b.respira(t);
    b.agarra('bd', V(1.3, GY - 0.5, 0.7), V(0, 0.6, -1)); b.agarra('be', V(-1.3, GY - 0.5, 0.7), V(0, 0.6, -1));
    b.agarra('pd', b.corpoW(1.3, -4, 1.2), V(0, 0, 1)); b.agarra('pe', b.corpoW(-1.3, -4, 1.2), V(0, 0, 1));
    b.olhaPara(V(0, -0.05, 1)); b.rosto({ fecha: 0.55, sorriso: 1.1 });
    for (const r of rolos) r.rotation.y = -t * 0.5;
    pedacos.forEach((p, i) => { const u = ((t * 0.09 + i * 0.25) % 1); p.position.set(-0.7 + 1.4 * u, -0.18, 0.2); p.visible = u > 0.03 && u < 0.97; });
    M.P.update(t, p0);
    const d = fixa(c, t, [1.5, GY - 6.6, 17], b.corpoW(0, 0.9, 0.6), { zoom: 0.15 });
    return { ...LOOK, dof: dofF(d, 0.03) };
  } };
}
// S05 40 metros por dia: fita métrica se estende ao longo do galho (galho fugindo pro fundo)
function sFita({ makeStage }) {
  const M = copa(makeStage, { dir: 'z', fog: [60, 700] }); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 4], V(0, GY - 4, 0), 16);
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const cx = cv.getContext('2d');
  cx.fillStyle = '#F5B81C'; cx.fillRect(0, 0, 64, 256); cx.fillStyle = '#24150E';
  for (let i = 0; i < 10; i++) cx.fillRect(0, i * 25.6, i % 5 ? 18 : 34, 4);
  cx.fillRect(0, 0, 64, 6);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapT = THREE.RepeatWrapping;
  const fg = new THREE.PlaneGeometry(1.1, 1); fg.rotateX(-Math.PI / 2); fg.translate(0, 0, -0.5);
  const fita = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.4, emissive: 0x3a2400 })); fita.position.set(0, GY + 1.3, 3); M.scene.add(fita);
  const placas = [10, 20, 30, 40].map(m => { const s = textoSprite(`${m} M`, m === 40 ? { fundo: '#F5B81C', cor: '#24150E' } : {}); s.position.set(0, GY + 2.6, 3 - m * 10); M.scene.add(s); return [s, m]; });
  const c = cam(34); c.far = 900;
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseGalho(b, M.gal(-1), M.dir, t, { anda: 1, periodo: 2.6, passoL: 1.2 }); b.respira(t);
    b.olhaPara(V(0.8, 0.1, -0.6)); b.rosto({ fecha: 0.35 });
    const k = easeInOut(range(t, 0.6, 3.8)), L = 400 * k;
    fita.scale.z = Math.max(0.01, L); tx.repeat.set(1, Math.max(0.01, 40 * k)); fita.visible = L > 0.05;
    for (const [s, m] of placas) { const on = range(L, m * 10 - 2, m * 10 + 6); s.visible = on > 0; s.scale.set(0.09 * on, 0.034 * on, 1); }
    M.P.update(t, cc);
    const d = viagem(c, t, cc.clone().add(V(0, 1, -2)), [cc.x + 7, cc.y + 1, cc.z + 11], [cc.x + 7, GY + 9, cc.z + 22], { dur: 3.6, alvoFim: V(0, GY - 3, -45) });
    return { ...LOOK, dof: dofF(d, 0.012), html: t > 0.6 ? selo(t - 0.6, `${Math.round(40 * k)} METROS`, { y: 300, tamanho: 84 }) : '' };
  } };
}
// S06 algas: close no pelo que fica verde e brilha
function sAlga({ makeStage }) {
  const M = copa(makeStage); const b = makePreguica({ alga: 1 }); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 12);
  const c = cam(30); c.far = 700;
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseGalho(b, M.gal(0), M.dir, t, { bal: 0.5 }); b.respira(t);
    b.olhaPara(V(0.3, -0.4, 1), V(0.4, 1, 0)); b.rosto({ fecha: 0.6, sorriso: 1.1 });
    const k = smooth(range(t, 0.6, 3.4)); b.alga(k * 0.85, k * (0.55 + 0.25 * Math.sin(t * 5)));
    M.P.update(t, cc);
    const alvo = b.corpoW(0.6, -0.2, -0.3);
    const d = orbita(c, t, alvo, { raio: 10 - 1.5 * smooth(range(t, 0, 4.3)), altura: -2.5, a0: 0.35, a1: -0.15, dur: 4.3 });
    return { ...LOOK, bloom: 0.5, dof: dofF(d, 0.03), pts: { alga: b.corpoW(1.1, -0.4, -0.7) } };
  } };
}
// S07/S08 mariposas de carona (sai = saindo e voltando; conta = contador até 39)
function sMariposas(modo) {
  return ({ makeStage }) => {
    const M = copa(makeStage); const b = makePreguica({ alga: 1 }); M.scene.add(b.root);
    sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 14);
    const N = 39, ms = mariposas(M.scene, N);
    const c = cam(30); c.far = 700;
    const T = 0;
    const pos = (i, t) => {
      const r = rng(300 + i), per = 2.2 + r() * 1.6, ph = r();
      let k;
      if (modo === 'sai') k = 0.5 - 0.5 * Math.cos(Math.PI * 2 * clamp(t / per + ph - 0.25 - Math.floor(t / per + ph - 0.25)) ) * (i % 3 === 0 ? 0.3 : 1);
      else k = 0.35 + 0.25 * Math.sin(t * 1.3 + i);
      return [voo(b, i, k, t + T, modo === 'sai' ? 3.4 : 2.4), k];
    };
    return { scene: M.scene, camera: c, update(t) {
      const cc = poseGalho(b, M.gal(0), M.dir, t, { bal: 0.5 }); b.respira(t);
      b.olhaPara(V(0.2, -0.2, 1), V(0.3, 1, 0)); b.rosto({ fecha: 0.3, sorriso: 1.15 });
      b.alga(0.6, 0);
      const vis = modo === 'conta' ? Math.round(N * easeOut(range(t, 0.3, 2.9))) : N;
      ms.forEach((m, i) => {
        m.group.visible = i < vis; if (!m.group.visible) return;
        const [p, k] = pos(i, t), [p2] = pos(i, t + 0.06);
        poeMariposa(m, p, p2, t, k > 0.06 ? 1 : 0);
      });
      M.P.update(t, cc);
      const alvo = b.corpoW(0, 0.3, -0.3);
      const d = modo === 'sai' ? orbita(c, t, alvo, { raio: 18, altura: -2, a0: -0.3, a1: 0.25, dur: 3.2 })
        : orbita(c, t, alvo, { raio: 20, altura: -2.5, a0: 0.3, a1: -0.1, dur: 3.7 });
      const html = modo === 'conta' ? numeroGrande(t, { valor: 39, conta: [0.3, 2.9], rotulo: 'MARIPOSAS', y: 640, tamanho: 190 }) : '';
      return { ...LOOK, dof: dofF(d, 0.022), html, pts: { mariposa: ms[3].group.position.clone() } };
    } };
  };
}
// S09 aí, aperta: olhos arregalando devagarinho
function sAperta({ makeStage }) {
  const M = copa(makeStage); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 12);
  const c = cam(30); c.far = 700;
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseGalho(b, M.gal(0), M.dir, t, { bal: 0.3 }); b.respira(t * (1 + range(t, 2, 3.5)));
    b.olhaPara(V(0, -0.15, 1), V(0.15, 1, 0));
    const k = smooth(range(t, 0.5, 2.8));
    b.rosto({ olhos: 1 + 0.75 * k, fecha: 0.2 * (1 - k), sorriso: 1.1 - 0.55 * k, boca: 0.45 * k });
    M.P.update(t, cc);
    const h = b.cabecaW(), tr = range(t, 2.9, 3.9) * 0.08 * Math.sin(t * 40);
    const d = fixa(c, t, [h.x + 0.6 + tr, h.y - 0.5, h.z + 9], h, { zoom: 0.55 });
    const html = t > 2.9 ? `<div class="ink" style="left:470px;top:300px;font-size:150px;color:#F5B81C;transform:scale(${easeOut(range(t, 2.9, 3.1)) * (1 + 0.1 * Math.sin(Math.min(1, (t - 2.9) / 0.3) * Math.PI))});transform-origin:50% 80%">!</div>` : '';
    return { ...LOOK, dof: dofF(d, 0.03), html };
  } };
}

// ---------------------------------------------------------------- planos no chão
// S10 descida em câmera lenta pelo tronco, garra por garra
function sDescida({ makeStage }) {
  const M = chao(makeStage); const b = makePreguica(); M.scene.add(b.root);
  const c = cam(32);
  sol(M.scene, [-3, 6, 5], V(0, 30, 6), 16);
  return { scene: M.scene, camera: c, update(t) {
    const y = 34;
    const cc = poseTronco(b, M.eixo(y), NT, t, { raio: 4.4, sobe: -1, periodo: 1.6, passoL: 1.5 }); b.respira(t);
    M.P.update(t, cc); M.scene.updateMatrixWorld(true);
    const d = segue(c, t, cc, { offset: offT(13 - t * 0.5, 5, 1.5), olhar: [0, -0.5, 0] });
    b.olhaPara(c.position.clone().sub(b.cabecaW()).normalize().add(V(0, -0.5, 0)), V(0, 1, 0)); b.rosto({ fecha: 0.3 });
    return { ...LOOK, dof: dofF(d, 0.025), pts: { garra: b.maoW('pd') } };
  } };
}
// S11 cava com o rabinho + moitas cobrem com discrição, carinha aliviada
function sRabo({ makeStage }) {
  const M = chao(makeStage); const b = makePreguica(); M.scene.add(b.root);
  const g0 = M.hAt(2, 6);
  sol(M.scene, [-3, 6, 5], V(1, g0 + 3, 5), 12);
  const cova = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshStandardMaterial({ color: 0x24150e, roughness: 1 })); cova.rotation.x = -Math.PI / 2; M.scene.add(cova);
  const terra = []; const rr = rng(77); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09 + rr() * 0.08, 8, 6), resina(0x5a3a20, { rough: 0.8 })); M.scene.add(m); terra.push([m, rr() * 6.28, 0.6 + rr() * 0.6, rr() * 1.6]); }
  const moitas = [-1, 1].map((s, i) => { const g = new THREE.Group(); folhagem(g, [V(0, 2, 0), V(s * 1.5, 4, 0.5), V(0, 6, -0.5)], { n: 180, R: 3.2, seed: 40 + i, s0: 2.2, s1: 3.8 }); M.scene.add(g); return [g, s]; });
  const c = cam(32);
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseTronco(b, V(eixoX(g0), g0 + 2.4, 0), NT, t, { raio: 4.4 }); b.respira(t);
    const cav = range(t, 0.2, 2.3), wig = Math.sin(t * 9) * cav * (1 - range(t, 2.3, 2.5));
    b.rabo.position.set(0.18 * wig, -2.15 - 0.15 * Math.abs(wig), -0.35);
    const rb = b.raboW();
    cova.position.set(rb.x, M.hAt(rb.x, rb.z) + 0.04, rb.z - 0.2); cova.scale.setScalar(0.25 + 0.75 * cav);
    for (const [m, a, R, ph] of terra) { const u = ((t * 1.4 + ph) % 1.6) / 1.6; const on = cav > 0 && t < 2.6; m.visible = on; m.position.set(rb.x + Math.cos(a) * R * u, M.hAt(rb.x, rb.z) + 0.1 + 1.2 * u * (1 - u) * 2, rb.z - 0.2 + Math.sin(a) * R * u); }
    const alivio = smooth(range(t, 3.2, 4.2));
    const mk = easeInOut(range(t, 2.2, 3.4));
    const cd = V(...offT(13, 6, 0)).normalize(), perp = V(0, 0, 0).crossVectors(UP, cd);
    for (const [g, s] of moitas) { const p = cc.clone().addScaledVector(cd, 5).addScaledVector(perp, s * lerp(14, 2.3, mk)); g.position.set(p.x, M.hAt(p.x, p.z) - 0.5, p.z); }
    M.P.update(t, cc); M.scene.updateMatrixWorld(true);
    let d;
    const perto = addT(rb, 4.5, 2.5, 1.0);
    if (t < 2.2) d = fixa(c, t, perto, rb.clone().add(V(0, 0.3, 0)), { zoom: 0.2 });
    else d = viagem(c, t - 2.2, rb.clone().add(V(0, 0.3, 0)), perto, addT(cc, 13, 6, 2.5), { dur: 1.6, alvoFim: cc.clone().add(V(0, 1.6, 0)) });
    const camDir = c.position.clone().sub(b.cabecaW()).normalize();
    b.olhaPara(camDir, V(0, 1, 0));
    b.rosto({ fecha: 0.2 + 0.7 * alivio, sorriso: 1 + 0.35 * alivio, boca: 0.15 * alivio });
    return { ...LOOK, dof: dofF(d, 0.03), pts: { rabo: rb } };
  } };
}
// olhos brilhando ao longe (pares)
function olhosEscuro(scene, n, hAt, centro, cd, seed = 9) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd36a }), l = [], r = rng(seed), perp = V(0, 0, 0).crossVectors(UP, cd);
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group(); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat); e.position.x = s * 0.6; g.add(e); }
    const p = centro.clone().addScaledVector(cd, -(14 + r() * 16)).addScaledVector(perp, (i - (n - 1) / 2) * 7 + (r() - 0.5) * 3);
    g.position.set(p.x, hAt(p.x, p.z) + 1.2 + r() * 2.5, p.z); g.lookAt(g.position.clone().add(cd)); scene.add(g); l.push([g, r() * 6]);
  }
  return l;
}
// S13 o chão é perigoso: luz cai, sombras nas raízes, olhos brilhando
function sPerigo({ makeStage }) {
  const M = chao(makeStage, { fog: [20, 200], fogC: 0x2a3424 }); const b = makePreguica(); M.scene.add(b.root);
  const g0 = M.hAt(2, 6); const cd = V(...offT(10, 5, 0)).normalize();
  const ol = olhosEscuro(M.scene, 5, M.hAt, V(eixoX(g0), g0, 0).addScaledVector(NT, 5.5), cd);
  sol(M.scene, [-3, 6, 5], V(1, g0 + 3, 5), 14);
  const key = M.scene.userData.key, hemi = M.scene.userData.hemi, rim = M.scene.userData.rim; M.ray.visible = false;
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseTronco(b, V(eixoX(g0), g0 + 2.4, 0), NT, t, { raio: 4.4 }); b.respira(t);
    b.olhaPara(V(...offT(1, 0.6, -0.1))); b.rosto({ olhos: 1.25, fecha: 0 });
    const k = smooth(range(t, 0, 1.2));
    key.intensity = lerp(2.2, 0.35, k); hemi.intensity = lerp(0.85, 0.18, k); rim.intensity = lerp(1.3, 0.6, k);
    ol.forEach(([g, ph], i) => { const on = range(t, 0.6 + i * 0.22, 0.9 + i * 0.22); const pis = Math.sin(t * 2 + ph) > 0.93 ? 0.1 : 1; g.scale.set(on, on * pis, on); });
    M.P.update(t, cc);
    const d = viagem(c, t, cc.clone().add(V(0, 0.5, 0)), addT(cc, 15, 8, 1.5), addT(cc, 10, 5, -0.3), { dur: 2.2 });
    return { warm: 0.5, bloom: 0.7, vig: 0.75, exposure: lerp(1, 0.6, k), dof: dofF(d, 0.02) };
  } };
}
// S15 parada perto da raiz, silêncio -> silhueta (só sombra)
function sQuieto({ makeStage }) {
  const M = chao(makeStage, { fog: [25, 260] }); const b = makePreguica(); M.scene.add(b.root);
  const g0 = M.hAt(2, 6);
  sol(M.scene, [3, 4, -6], V(1, g0 + 3, 5), 14);
  const key = M.scene.userData.key, hemi = M.scene.userData.hemi, rim = M.scene.userData.rim, fogC0 = M.scene.fog.color.clone();
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.scale.set(1, 0.5, 1); M.scene.add(sombra);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseTronco(b, V(eixoX(g0), g0 + 2.4, 0), NT, t, { raio: 4.4 }); b.respira(t * 0.6);
    b.olhaPara(V(...offT(1, 0.3, -0.1))); b.rosto({ fecha: 0.1, olhos: 1.1, sorriso: 0.8 });
    M.plants.forEach((p, i) => { p.rotation.z = 0.06 * Math.sin(t * 1.3 + i); p.rotation.x = 0.04 * Math.sin(t * 1.1 + i * 2); });
    const s = smooth(range(t, 3.0, 3.8));
    key.intensity = lerp(2.0, 0.05, s); hemi.intensity = lerp(0.8, 0.05, s); rim.intensity = lerp(1.3, 2.6, s);
    M.scene.fog.color.copy(fogC0).lerp(new THREE.Color(0xd9b070), s); M.scene.fog.near = lerp(25, 6, s); M.scene.fog.far = lerp(260, 90, s);
    const sx = lerp(-30, 12, range(t, 3.4, 5.4)); { const sp = cc.clone().addScaledVector(NT, 3).addScaledVector(SIDE, -sx); sombra.position.set(sp.x, M.hAt(sp.x, sp.z) + 0.15, sp.z); } sombra.material.opacity = 0.55 * s;
    M.P.update(t, cc);
    const d = fixa(c, t, addT(cc, 16, 7, 0.8), cc.clone().add(V(0, 0.8, 0)), { zoom: 0.25 });
    return { warm: 0.8, bloom: 0.5, vig: lerp(0.55, 0.8, s), exposure: lerp(1, 0.85, s), dof: dofF(d, 0.02) };
  } };
}
// S16 mariposas botam ovos no cocô
function sOvos({ makeStage }) {
  const M = chao(makeStage); const b = makePreguica(); M.scene.add(b.root);
  const g0 = M.hAt(2, 6);
  const P0 = V(eixoX(g0), 0, 0).addScaledVector(NT, 7.2).addScaledVector(SIDE, 2.5); P0.y = M.hAt(P0.x, P0.z);
  const aB = Math.atan2(...offT(13, 6, 0).filter((_, i) => i !== 1));
  sol(M.scene, [-3, 6, 5], P0, 8);
  const r = rng(55), cocoM = resina(0x5a3a1e, { rough: 0.3, verniz: 0.9, brilho: 0x3a2010 }), pel = new THREE.SphereGeometry(0.16, 14, 10);
  const monte = new THREE.Group(); monte.position.copy(P0); M.scene.add(monte);
  const tops = [];
  for (let i = 0; i < 34; i++) { const lay = i < 18 ? 0 : i < 28 ? 1 : 2, R = [0.75, 0.45, 0.2][lay] * Math.sqrt(r()), a = r() * 6.28; const m = new THREE.Mesh(pel, cocoM); m.scale.set(1, 0.75, 1.6); m.position.set(Math.cos(a) * R, 0.1 + lay * 0.2, Math.sin(a) * R); m.rotation.y = r() * 6; m.castShadow = true; monte.add(m); if (lay > 0) tops.push(m.position.clone()); }
  const ovoM = new THREE.MeshBasicMaterial({ color: 0xfff3dc }), ovos = [];
  for (let i = 0; i < 26; i++) { const p = tops[i % tops.length].clone().add(V((r() - 0.5) * 0.3, 0.13, (r() - 0.5) * 0.3)); const o = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), ovoM); o.position.copy(p); monte.add(o); ovos.push(o); }
  const ms = mariposas(M.scene, 5, 70);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseTronco(b, V(eixoX(g0), g0 + 2.4, 0), NT, t, { raio: 4.4 }); b.respira(t);
    b.olhaPara(V(...offT(1, 0.5, -0.3))); b.rosto({ fecha: 0.5, sorriso: 1.1 });
    ms.forEach((m, i) => {
      const alvo = P0.clone().add(tops[(i * 3) % tops.length]).add(V(0, 0.18, 0));
      const f = (tt) => { const k = easeOut(range(tt, 0.1 + i * 0.25, 1.4 + i * 0.25)); return alvo.clone().add(V(Math.sin(i * 2) * 4 * (1 - k) + Math.sin(tt * 3 + i) * 0.3 * (1 - k), 3.5 * (1 - k), Math.cos(i * 2) * 3 * (1 - k))); };
      poeMariposa(m, f(t), f(t + 0.05), t, 1 - range(t, 1.3 + i * 0.25, 1.5 + i * 0.25));
    });
    ovos.forEach((o, i) => { const k = easeOut(range(t, 1.6 + i * 0.05, 1.9 + i * 0.05)); o.scale.setScalar(Math.max(0.01, k * (1 + 0.15 * Math.sin(t * 4 + i)))); });
    M.P.update(t, P0);
    const d = orbita(c, t, P0.clone().add(V(0, 0.35, 0)), { raio: 5.2, altura: 2.2, a0: aB + 0.35, a1: aB - 0.05, dur: 3.4 });
    return { ...LOOK, bloom: 0.6, dof: dofF(d, 0.04), pts: { ovos: P0.clone().add(V(0, 0.6, 0)) } };
  } };
}
// S17/S18 o combinado: preguiça -> mariposa -> alga (ícones ligados por setas; depois ciclo girando)
function sCombinado(modo) {
  return ({ makeStage }) => {
    const scene = florestaStage(makeStage, { fog: [20, 260] });
    fundoFloresta(scene, { r0: 40, r1: 300, n: 40, altura: 300 });
    folhagem(scene, [V(-14, 46, -12), V(16, 54, -14), V(0, 62, -18), V(-10, 38, -16), V(10, 36, -18), V(0, 30, -22)], { n: 800, R: 10 });
    const P = poeiraLuz(scene, { caixa: [40, 30, 40] });
    const C = V(0, 50, 0), dia = new THREE.Group(); dia.position.copy(C); scene.add(dia);
    sol(scene, [-2, 4, 6], C, 10);
    const R = 3.7, angs = [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 - 2.094]; // mariposa (topo), preguiça (esq.), alga (dir.)
    const discoM = resina(0xd9822b, { rough: 0.25, verniz: 1, brilho: 0xf5b81c });
    const nos = angs.map(a => { const g = new THREE.Group(); g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); const d = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.3, 40), discoM); d.rotation.x = Math.PI / 2; d.position.z = -0.6; g.add(d); dia.add(g); return g; });
    const mar = makeMariposa(3); mar.group.scale.setScalar(4.5); mar.group.rotation.set(Math.PI / 2, 0, 0); mar.group.position.z = 0.2; nos[0].add(mar.group);
    const pg = makePreguica({ alga: 1 }); pg.root.scale.setScalar(0.3); pg.root.position.set(0, -0.15, 0.3); nos[1].add(pg.root);
    const algaG = new THREE.Group(); nos[2].add(algaG);
    const ar = rng(5), aM = resina(0x6fbf4a, { rough: 0.3, verniz: 1, brilho: 0xb8ff8a });
    const pelo = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), makePreguica().furMats[0]); pelo.scale.set(1, 0.6, 0.35); algaG.add(pelo);
    const bolas = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + ar() * 0.14, 12, 8), aM); m.position.set((ar() - 0.5) * 1.8, (ar() - 0.5) * 0.9, 0.38 + ar() * 0.1); algaG.add(m); bolas.push(m); }
    // setas (arcos) mariposa -> alga -> preguiça -> mariposa (sentido horário)
    const setaM = resina(0xf5b81c, { rough: 0.2, verniz: 1 }), setas = [];
    for (let i = 0; i < 3; i++) {
      const a0 = angs[i === 0 ? 0 : i === 1 ? 2 : 1] - 0.62, a1 = angs[i === 0 ? 2 : i === 1 ? 1 : 0] + 0.62 - (i === 2 ? 0 : 0);
      const A0 = a0, A1 = (a1 > A0 ? a1 - Math.PI * 2 : a1);
      const pts = []; for (let k = 0; k <= 30; k++) { const a = lerp(A0, A1, k / 30); pts.push(V(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, 0.2)); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.14, 8); const tube = new THREE.Mesh(tg, setaM); dia.add(tube);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.8, 16), setaM); const pe = pts[30], pa = pts[28];
      cone.position.copy(pe); cone.quaternion.setFromUnitVectors(UP, pe.clone().sub(pa).normalize()); dia.add(cone);
      setas.push([tube, cone, tg.index.count]);
    }
    const nomes = ['MARIPOSA', 'PREGUIÇA', 'ALGA'];
    const c = cam(32);
    const _p = V(0, 0, 0);
    return { scene, camera: c, update(t) {
      const ciclo = modo === 'ciclo';
      dia.rotation.set(0.12 * Math.sin(t * 0.5), -0.25 + 0.5 * smooth(range(t, 0, 5.7)) * (ciclo ? 1 : 0.4), ciclo ? -t * 0.18 : 0);
      // nó ativo no ciclo: mariposa aduba (0-2,3) -> alga cresce (2,3-3,8) -> preguiça come (3,8+)
      const at = ciclo ? (t < 2.3 ? 0 : t < 3.77 ? 2 : 1) : -1;
      nos.forEach((g, i) => { const pop = ciclo ? 1 : easeOut(range(t, 0.15 + i * 0.4, 0.55 + i * 0.4)) * (1 + 0.15 * Math.sin(Math.PI * range(t, 0.15 + i * 0.4, 0.75 + i * 0.4))); const hi = i === at ? 1.22 + 0.04 * Math.sin(t * 6) : 1; g.scale.setScalar(Math.max(0.001, pop * hi)); g.rotation.z = -dia.rotation.z; });
      setas.forEach(([tube, cone, n], i) => { const k = ciclo ? 1 : easeInOut(range(t, 1.3 + i * 0.4, 1.9 + i * 0.4)); tube.geometry.setDrawRange(0, Math.floor(n * k / 3) * 3); cone.visible = k > 0.97; cone.scale.setScalar(1 + (ciclo && at === [2, 0, 1][i] ? 0.15 * Math.sin(t * 6) : 0)); });
      mar.update(t, 1);
      const verde = ciclo ? smooth(range(t, 2.3, 3.6)) : 0.4;
      bolas.forEach((m, i) => m.scale.setScalar(Math.max(0.01, 0.4 + 0.9 * verde * smooth(range(verde, i / 20, i / 20 + 0.3)))));
      pg.root.updateMatrixWorld(true); pg.orienta(UP, V(0, 0, 1)); pg.respira(t);
      const lambe = ciclo ? smooth(range(t, 3.9, 4.4)) : 0;
      pg.agarra('bd', pg.cab.localToWorld(V(0.2, -1.3, 1.6)).lerp(pg.corpoW(1.6, -2.4, 0.8), 1 - lambe), V(0, 0, 1));
      pg.agarra('be', pg.corpoW(-1.6, -2.4, 0.8), V(0, 0, 1)); pg.agarra('pd', pg.corpoW(1.2, -4.2, 0.6), V(0, 0, 1)); pg.agarra('pe', pg.corpoW(-1.2, -4.2, 0.6), V(0, 0, 1));
      pg.alga(0.4 + 0.4 * verde, 0);
      pg.olhaPara(pg.corpoW(0, 0, 0).sub(pg.corpoW(0, 0, -1)).normalize().add(V(0.25 * lambe, -0.2 * lambe, 0)), V(0, 1, 0));
      pg.rosto({ fecha: 0.25 + 0.4 * lambe, sorriso: 1.1, lingua: 0.9 * lambe * (0.7 + 0.3 * Math.sin(t * 8)) });
      P.update(t, C);
      const d = fixa(c, t, [0.8, 51.5, ciclo ? 31 : 34], C.clone().add(V(0, -0.4, 0)), { zoom: 0.08 });
      c.updateMatrixWorld(true);
      let html = '';
      nos.forEach((g, i) => { const vis = ciclo ? 1 : range(t, 0.4 + i * 0.4, 0.6 + i * 0.4); if (vis <= 0) return; g.getWorldPosition(_p); _p.y -= 1.9 * g.scale.x; _p.project(c); const x = (_p.x * 0.5 + 0.5) * 720, y = (1 - (_p.y * 0.5 + 0.5)) * 1280; html += `<div class="ink" style="left:${x - 140}px;top:${y}px;width:280px;text-align:center;font-size:${i === at ? 40 : 32}px;color:${i === at ? '#F5B81C' : '#FFF3DC'};opacity:${vis}">${nomes[i]}</div>`; });
      return { ...LOOK, bloom: 0.45, dof: dofF(d, 0.012), html };
    } };
  };
}
// S19 subindo de volta, devagar, com o sol voltando
function sSobe({ makeStage }) {
  const M = chao(makeStage); const b = makePreguica(); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, 14, 6), 14);
  const key = M.scene.userData.key, hemi = M.scene.userData.hemi;
  const c = cam(32);
  return { scene: M.scene, camera: c, update(t) {
    const cc = poseTronco(b, M.eixo(11), NT, t, { raio: 4.4, sobe: 1, periodo: 1.5, passoL: 1.5 }); b.respira(t);
    b.olhaPara(V(...offT(1, 0.4, 0.5))); b.rosto({ fecha: 0.35, sorriso: 1.15 });
    const k = smooth(range(t, 0, 2.2)); key.intensity = lerp(0.6, 2.6, k); hemi.intensity = lerp(0.35, 0.9, k);    M.P.update(t, cc); M.scene.updateMatrixWorld(true);
    const d = segue(c, t, cc, { offset: offT(12, 5, -3.5 + t * 0.4), olhar: [0, 1.5, 0] });
    return { warm: 0.9, bloom: lerp(0.3, 0.6, k), vig: 0.5, exposure: lerp(0.7, 1.05, k), dof: dofF(d, 0.025) };
  } };
}
// FINAL: dorme de novo no galho, pelo verdinho, mariposas em volta; câmera se afasta até a floresta inteira
function cenaFinal({ makeStage }) {
  const M = copa(makeStage, { fog: [60, 600] }); const b = makePreguica({ alga: 1 }); M.scene.add(b.root);
  sol(M.scene, [-3, 6, 5], V(0, GY - 4, 0), 16);
  const ms = mariposas(M.scene, 9, 90);
  const c = cam(32); c.far = 900;
  return { scene: M.scene, camera: c, pose(t) {
    const cc = poseGalho(b, M.gal(0), M.dir, t, { bal: 0.6 }); b.respira(t * 0.7);
    b.olhaPara(V(0.2, -0.3, 1), V(0.4, 1, 0)); b.rosto({ fecha: 1, sorriso: 1.2 });
    b.alga(0.8, 0.35);
    ms.forEach((m, i) => { const k = 0.4 + 0.3 * Math.sin(t * 0.9 + i * 1.7); poeMariposa(m, voo(b, i * 5, k, t, 3), voo(b, i * 5, k, t + 0.05, 3), t, 1); });
    M.P.update(t, cc);
    const d = viagem(c, t, cc.clone().add(V(1.2, 0.5, 0)), [cc.x + 3, cc.y + 0.5, cc.z + 13], [cc.x + 16, cc.y + 12, cc.z + 46], { dur: 3.18, alvoFim: cc.clone().add(V(2, 2, 0)) });
    return { ...LOOK, dof: dofF(d, 0.015) };
  } };
}

export const SHOTS = [
  { name: 'S01 gancho pendurada', start: 0, end: 5.01, build: sGancho },
  { name: 'S02 você é preguiça', start: 5.01, end: 9.34, build: sGira },
  { name: 'S03 copa -> folha', start: 9.34, end: 15.03, build: sCopaFolha },
  { name: 'S04 digestão esteira', start: 15.03, end: 18.22, build: sBarriga },
  { name: 'S05 40 metros', start: 18.22, end: 22.80, build: sFita },
  { name: 'S06 algas no pelo', start: 22.80, end: 27.15, build: sAlga },
  { name: 'S07 mariposas carona', start: 27.15, end: 30.29, build: sMariposas('sai') },
  { name: 'S08 39 mariposas', start: 30.29, end: 33.93, build: sMariposas('conta') },
  { name: 'S09 aperta', start: 33.93, end: 37.84, build: sAperta },
  { name: 'S10 descida', start: 37.84, end: 42.02, build: sDescida },
  { name: 'S11 rabinho + moitas', start: 42.02, end: 47.737, build: sRabo },
  { name: 'S12 só que', start: 47.737, end: 48.427, build: planoEscuro() },
  { name: 'S13 chão perigoso', start: 48.427, end: 50.62, build: sPerigo },
  { name: 'S14 mais da metade', start: 50.62, end: 54.22, build: planoGrafico(t => numeroGrande(t, { valor: 50, conta: [0.4, 1.6], prefixo: '+ DE ', sufixo: '%', tamanho: 150, y: 400, rotulo: 'MAIS DA METADE', sub: 'CAÇADAS NO CHÃO' })) },
  { name: 'S15 silêncio -> silhueta', start: 54.22, end: 59.69, build: sQuieto },
  { name: 'S16 ovos no cocô', start: 59.69, end: 63.06, build: sOvos },
  { name: 'S17 combinado', start: 63.06, end: 65.96, build: sCombinado('icones') },
  { name: 'S18 horta no pelo', start: 65.96, end: 71.68, build: sCombinado('ciclo') },
  { name: 'S19 subindo', start: 71.68, end: 74.16, build: sSobe },
  { name: 'S20 final', start: 74.16, end: 999, build: planoFinal(cenaFinal, { start: 74.16, congelaEm: 77.34 - 74.16, credito: 'Fonte: Pauli et al., 2014 (Proceedings of the Royal Society B) · University of Wisconsin-Madison · Xenarthrans.org (IUCN SSC)', semLegendaDepois: 79.48 }) },
];
export const TRANS = [
  [5.01, 'whip', 1], [9.34, 'zoom'], [15.03, 'whipv', 1], [18.22, 'whip', -1], [22.80, 'zoom'], [27.15, 'blur'], [30.29, 'zoom'],
  [33.93, 'zoom'], [37.84, 'whipv', -1], [42.02, 'blur'], [48.427, 'zoom'], [50.62, 'zoom'], [54.22, 'blur'], [59.69, 'whip', 1],
  [63.06, 'zoom'], [65.96, 'blur'], [71.68, 'whipv', 1], [74.16, 'blur'],
];
export const TITLES = [
  [0, 5.01, 'UMA VEZ POR SEMANA, SÓ PRA *COCÔ*', { size: 54 }],
  [5.01, 9.34, 'VOCÊ É UMA *PREGUIÇA*'],
  [9.34, 11.76, 'NO ALTO DA *FLORESTA*'],
  [11.76, 15.03, 'CARDÁPIO: *FOLHA*'],
  [15.03, 18.22, 'DIGESTÃO *MAIS LENTA*'],
  [18.22, 22.80, '*40 METROS* POR DIA'],
  [22.80, 27.15, 'ALGAS NO *PELO*'],
  [27.15, 30.29, 'MARIPOSAS DE *CARONA*'],
  [30.29, 33.93, '*39* MARIPOSAS'],
  [33.93, 37.84, 'AÍ *APERTA*'],
  [37.84, 42.02, 'DESCENDO *DEVAGARINHO*'],
  [42.02, 44.38, 'CAVA COM O *RABINHO*'],
  [44.38, 47.737, 'PODE *ISSO*?'],
  [47.737, 48.427, 'SÓ QUE*...*', { static: true, y: 590, size: 84 }],
  [48.427, 50.62, 'O *CHÃO* É PERIGOSO'],
  [50.62, 54.22, '*MAIS DA METADE*'],
  [54.22, 57.38, 'O QUE OS CIENTISTAS *VIRAM*'],
  [57.38, 59.69, 'CAÇADAS NO *CHÃO*'],
  [59.69, 63.06, 'OVOS NO *COCÔ*'],
  [63.06, 65.96, 'UM *COMBINADO*'],
  [65.96, 71.68, 'UMA *HORTA* NO PELO'],
  [71.68, 74.16, 'TODA *SEMANA*'],
  [74.16, 77.34, 'A HORTINHA NAS *COSTAS*'],
  [77.34, 999, 'PODE VOLTAR A SER *GENTE*'],
];
export const PILLS = [
  { t: 1.2, t1: 5.0, text: '1 VEZ POR SEMANA', data: 1, at: [360, 860] },
  { t: 5.6, t1: 7.6, text: 'BICHO-PREGUIÇA', at: [470, 330], pt: 'bicho' },
  { t: 7.9, t1: 9.3, text: '3 DEDOS', at: [200, 330], pt: 'garra' },
  { t: 15.8, t1: 18.2, text: 'A MAIS LENTA DOS MAMÍFEROS', data: 1, at: [360, 860] },
  { t: 20.9, t1: 22.8, text: '~40 M POR DIA', data: 1, at: [360, 860] },
  { t: 25.3, t1: 27.1, text: 'ALGAS', at: [520, 380], pt: 'alga' },
  { t: 28.0, t1: 30.2, text: 'MARIPOSAS', at: [500, 330], pt: 'mariposa' },
  { t: 31.2, t1: 33.9, text: '39 NUMA PREGUIÇA SÓ', data: 1, at: [360, 900] },
  { t: 42.8, t1: 44.3, text: 'RABINHO', at: [200, 380], pt: 'rabo' },
  { t: 51.8, t1: 54.2, text: 'ADULTAS QUE MORRERAM', data: 1, at: [360, 860] },
  { t: 57.8, t1: 59.6, text: 'CAÇADAS NO CHÃO', data: 1, at: [360, 860] },
  { t: 60.9, t1: 63.0, text: 'OVOS', at: [500, 380], pt: 'ovos' },
  { t: 63.8, t1: 65.9, text: 'HIPÓTESE DOS CIENTISTAS', data: 1, at: [360, 880] },
];
