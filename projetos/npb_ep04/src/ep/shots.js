// EP04 — Peixe-pérola: mora dentro do pepino-do-mar e entra de ré.
// Escala: 1 unidade = 10 cm. Pepino na origem, ao longo de X, bumbum (cloaca) em -X.
import * as THREE from 'three';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam } from '../kit/anim.js';
import { seaFloor, rock, marineSnow, lightRay, softTex } from '../kit/ambientes.js';
import { makeShrimp } from '../kit/deepsea.js';
import { resina } from '../kit/materiais.js';
import { orbita, viagem, segue, fixa } from '../kit/camera.js';
import { planoEscuro, planoGrafico, planoFinal, comGrafico } from '../kit/planos.js';
import { numeroGrande } from '../kit/graficos.js';
import { rng } from '../kit/soil.js';
import { makePeixePerola, makePepino, naPorta, respiro, makePeixeComum, makeCoco } from './bicho.js';

// ---------------- cenário: recife raso ----------------
const HORAS = {
  dia: { sky: { top: 0x8fe0ea, mid: 0x2b93a8, horizon: 0x15606f, floor: 0x0b3a44 }, hemi: [0xa8e4ee, 0x6a4022, 0.95], sun: 2.6, key: 0xfff0d8, rim: [0xffb54a, 1.8, [3, 2.5, -5]], fogC: 0x1d6f80, fog: [7, 60], ray: 0xfff0c0 },
  noite: { sky: { top: 0x2a4f7a, mid: 0x0c2036, horizon: 0x071424, floor: 0x03080e }, hemi: [0x5a7aa8, 0x120a06, 0.45], sun: 1.6, key: 0xbcd4ff, rim: [0x8ab0ff, 1.4, [3, 2.5, -5]], fogC: 0x08182a, fog: [4, 34], ray: 0xbcd8ff },
  aurora: { sky: { top: 0x6aa8c0, mid: 0x4f8c98, horizon: 0xe8a060, floor: 0x2a3036 }, hemi: [0xffd0a0, 0x5a3020, 0.9], sun: 2.6, key: 0xffc888, rim: [0xff9040, 2.2, [-3, 2.5, -5]], fogC: 0x4a7a80, fog: [7, 55], ray: 0xffc070 },
};
function recife(makeStage, { hora = 'dia', pepino = true, seed = 4 } = {}) {
  const H = HORAS[hora];
  const scene = makeStage({ shadowSize: 5, sunDir: [-2, 8, 3], sun: H.sun, sky: H.sky, hemi: H.hemi, envI: 0.7, rim: H.rim });
  scene.userData.key.color.setHex(H.key);
  scene.userData.key.shadow.bias = -0.002; scene.userData.key.shadow.normalBias = 0.04;
  scene.fog = new THREE.Fog(H.fogC, H.fog[0], H.fog[1]);
  const hAt = seaFloor(scene, { size: 90, flat: [[0, 0, 6]], seed });
  const r = rng(seed);
  // pedras e corais em volta
  const cores = [0xc2562a, 0xd9822b, 0x7a3420, 0xe8a070, 0x8a6a5a];
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (1.05 + 0.9 * r()), d = 7 + r() * 16, x = Math.cos(a) * d, z = Math.sin(a) * d - 3;
    const k = rock({ r: 0.8 + r() * 1.8, seed: 10 + i, color: cores[i % cores.length], squash: [1.2, 0.6 + r() * 0.5, 1.1] });
    k.position.set(x, hAt(x, z) - 0.2, z); scene.add(k);
  }
  const corM = [resina(0xe8724a, { rough: 0.4 }), resina(0xf5b81c, { rough: 0.4 }), resina(0xc2562a, { rough: 0.4 })];
  const ramo = new THREE.CapsuleGeometry(0.12, 1.2, 4, 8);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.1 + 0.8 * r()), d = 6 + r() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d - 2;
    const g = new THREE.Group(); g.position.set(x, hAt(x, z), z);
    for (let j = 0; j < 7; j++) { const m = new THREE.Mesh(ramo, corM[i % 3]); m.position.y = 0.6; m.rotation.set((r() - 0.5) * 1.1, 0, (r() - 0.5) * 1.1); m.scale.setScalar(0.6 + r() * 0.8); m.position.x = (r() - 0.5) * 0.4; m.position.z = (r() - 0.5) * 0.4; g.add(m); }
    scene.add(g);
  }
  // raios de luz de cima
  for (let i = 0; i < 4; i++) { const l = lightRay({ len: 26, r0: 0.5, r1: 3.5, color: H.ray, strength: hora === 'noite' ? 0.18 : 0.22 }); l.position.set(-14 + i * 7, 24, -16 + (i % 2) * 3); l.rotation.z = 0.25; scene.add(l); }
  const snow = marineSnow({ n: 700, box: [10, 7, 10], size: 0.035, color: hora === 'noite' ? 0xbcd4ff : 0xfff3dc, opacity: 0.55 }); scene.add(snow.obj);
  // partícula colada na câmera não vira borrão gigante
  snow.mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, 10.0);\n#include <fog_vertex>'); };
  let P = null;
  if (pepino) { P = makePepino(); scene.add(P.root); }
  return { scene, hAt, P, upd: (t, c) => snow.update(t, c, { speed: 0.04 }) };
}
const pos3 = v => [v.x, v.y, v.z];
const look = (c, p, a, roll = 0) => { c.position.set(...p); c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(...a); return c.position.distanceTo(V(...a)); };
const fx = (d, ap = 0.02, mb = 0.01) => ({ dof: { focus: d, aperture: ap, maxblur: mb } });
const BASE = { warm: 0.55, bloom: 0.45, vig: 0.5 };

// ---------------- planos ----------------
// S01 gancho: pepino gordinho, câmera desce até o bumbum e a cauda some lá dentro
function s01({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.6 + 0.3 * respiro(t, 1.6) });
    f.update(t, { amp: 0.1, freq: 5 });
    naPorta(f, M.P, lerp(1.0, 0.35, easeInOut(range(t, 0.1, 3.1))), { ang: 0.3 });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = viagem(c, t, [cl.x - 0.3, cl.y + 0.2, 0], [cl.x - 3.6, cl.y + 2.6, cl.z + 4.4], [cl.x - 1.7, cl.y + 0.45, cl.z + 0.8], { dur: 3.17, alvoFim: [cl.x - 0.35, cl.y + 0.12, cl.z] });
    return { ...BASE, ...fx(d, 0.015), pts: { peixe: f.cabecaW() } };
  } };
}
// S02 entra de ré: só a cabecinha fica de fora, piscando
function s02({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.8 });
    const pis = Math.max(0, 1 - Math.abs(t - 1.55) / 0.08) + Math.max(0, 1 - Math.abs(t - 1.85) / 0.08);
    f.update(t, { amp: 0.06, freq: 4, pisca: clamp(pis) });
    naPorta(f, M.P, lerp(0.5, 0.15, easeInOut(range(t, 0, 1.3))), { ang: 0.12 });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = viagem(c, t, [cl.x - 0.12, cl.y + 0.03, cl.z], [cl.x - 1.3, cl.y + 0.35, cl.z + 0.9], [cl.x - 0.85, cl.y + 0.15, cl.z + 0.55], { dur: 2.2 });
    return { ...BASE, ...fx(d, 0.02, 0.012) };
  } };
}
// S03 você é um peixe-pérola: câmera gira em volta do peixe flutuando (coração e espinha aparecendo)
function s03({ makeStage }) {
  const M = recife(makeStage); M.P.root.position.set(3, 0, -5);
  const f = makePeixePerola(); M.scene.add(f.root); f.root.position.set(0.5, 1.6, 0); f.root.rotation.z = 1.05;
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    f.update(t, { amp: 0.22, freq: 5, S: 0.35 });
    f.root.position.y = 1.6 + 0.05 * Math.sin(t * 1.2);
    const m = f.meioW(); M.upd(t, m);
    const d = orbita(c, t, [m.x, m.y + 0.05, m.z], { raio: 2.6, altura: 0.25, a0: -0.6, a1: 0.9, dur: 4.1 });
    return { ...BASE, ...fx(d, 0.02), pts: { coracao: f.coracaoW() } };
  } };
}
// S04 quase transparente: luz atravessa, areia aparece do outro lado (câmera por cima)
function s04({ makeStage }) {
  const M = recife(makeStage); M.P.root.position.set(4, 0, -4);
  const f = makePeixePerola(); M.scene.add(f.root);
  const sh = lightRay({ len: 8, r0: 0.2, r1: 1.2, color: 0xfff0c0, strength: 0.45 }); sh.position.set(0, 6, 0); M.scene.add(sh);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    f.update(t, { amp: 0.25, freq: 6, S: 0.15 });
    const x = lerp(0.4, -0.2, t / 3.8); f.root.position.set(x, M.hAt(x, 0) + 0.28, 0); f.root.rotation.set(0, 0.25, 0);
    const m = f.meioW(); M.upd(t, m); sh.position.set(m.x + 0.6, m.y + 6, m.z);
    const d = look(c, [m.x - 1.05 - 0.15 * t / 3.8, m.y + 2.2 - 0.25 * t / 3.8, m.z + 0.35], [m.x - 0.05, m.y - 0.1, m.z]);
    return { ...BASE, warm: 0.6, bloom: 0.6, ...fx(d, 0.015) };
  } };
}
// S05 perigo + acha a casa: sombras de peixes grandes passando por cima; o peixinho nada rente à areia até o pepino
function s05({ makeStage }) {
  const M = recife(makeStage); M.P.root.rotation.y = 0.5;
  const f = makePeixePerola(); M.scene.add(f.root);
  const grandes = [0, 1, 2].map(i => { const g = makePeixeComum({ escuro: true, tam: 2.6 + i * 0.8, seed: i }); M.scene.add(g.root); return g; });
  const somM = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: softTex(), transparent: true, opacity: 0.4, depthWrite: false });
  const sombras = grandes.map(() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), somM); s.rotation.x = -Math.PI / 2; M.scene.add(s); return s; });
  const c = cam(40);
  const cl0 = M.P.cloacaW(), out = M.P.foraW();
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.5 * respiro(t, 2) });
    grandes.forEach((g, i) => {
      const x = -4 + lerp(-10, 10, (t + 0.6 - i * 0.7) / 3.6), y = 4.2 + i * 1.1, z = -5 - i * 2.5;
      g.root.position.set(x, y, z); g.update(t, { amp: 0.6, freq: 4 });
      sombras[i].position.set(x - 1, M.hAt(x - 1, z + 1) + 0.04, z + 1);
    });
    // trajeto do peixe: de longe, rente à areia, até a frente do bumbum
    const alvo = cl0.clone().addScaledVector(out, 1.3);
    const k = easeInOut(range(t, 0, 4.6));
    const p = V(lerp(-4.5, alvo.x, k), 0, lerp(3.5, alvo.z, k));
    p.y = M.hAt(p.x, p.z) + 0.25 + 0.15 * Math.sin(k * Math.PI);
    const p2 = V(lerp(-4.5, alvo.x, k + 0.01), 0, lerp(3.5, alvo.z, k + 0.01));
    f.root.position.copy(p); f.root.rotation.set(0, Math.atan2(-(p2.z - p.z), p2.x - p.x), 0);
    f.update(t, { amp: 0.3 * (1 - 0.6 * range(t, 4.2, 5)), freq: 8 });
    M.upd(t, p);
    // câmera: começa baixa olhando pra cima (sombras), depois acompanha o peixe até o pepino
    const up = 1 - smooth(range(t, 1.6, 3.4));
    const cp = [lerp(p.x + 0.3, -5.6, 1 - up), lerp(p.y + 0.1, 2.4, 1 - up), lerp(p.z + 2.0, 4.4, 1 - up)];
    const ca = [lerp(p.x - 0.05, -2.2, 1 - up), lerp(p.y + 0.75, 0.5, 1 - up), lerp(p.z - 1.2, 0.9, 1 - up)];
    const d = fixa(c, t, cp, ca);
    return { ...BASE, ...fx(Math.max(1.5, c.position.distanceTo(p)), 0.012), pts: { peixe: f.cabecaW() } };
  } };
}
// S06 raio-x: a água entra e sai pelo bumbum, enchendo a "árvore" de tubinhos
function s06({ makeStage }) {
  const M = recife(makeStage);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const r = respiro(t + 0.3, 1.8);
    M.P.setRaioX(smooth(range(t, 0.1, 0.7)), { gotas: true });
    M.P.update(t, { abre: r, vol: r });
    M.upd(t, V(-1, 0.5, 0));
    const d = orbita(c, t, [-1.0, 0.45, 0], { raio: 6.2, altura: 3.4, a0: -1.1, a1: -0.75, dur: 3.6 });
    return { ...BASE, bloom: 0.6, ...fx(d, 0.01), pts: { bumbum: M.P.cloacaW() } };
  } };
}
// S07 espera a respirada e entra de ré, respiração por respiração
function s07({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  const T = [2.0, 3.25, 4.5];
  return { scene: M.scene, camera: c, update(t) {
    const abre = t < 1.9 ? smooth(range(t, 0, 1.6)) * 0.9 : 0.35 + 0.65 * Math.max(...T.map(a => Math.max(0, Math.sin(clamp((t - a + 0.15) / 0.9) * Math.PI))));
    M.P.update(t, { abre });
    let fora = 1.42 - 0.03 * smooth(range(t, 0.8, 1.6));
    for (const a of T) fora -= 0.36 * easeInOut(range(t, a, a + 0.55));
    naPorta(f, M.P, fora, { ang: 0.32 });
    f.update(t, { amp: 0.1, freq: 4, S: 0.25 * (1 - range(t, 1.9, 5)) });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = viagem(c, t, [cl.x - 0.5, cl.y + 0.3, cl.z], [cl.x - 2.6, cl.y + 1.4, cl.z + 2.2], [cl.x - 1.6, cl.y + 0.8, cl.z + 1.5], { dur: 5.7, alvoFim: [cl.x - 0.25, cl.y + 0.12, cl.z] });
    return { ...BASE, ...fx(d, 0.015) };
  } };
}
// S08 lá dentro, ninguém te pega: peixe de fora esbarra e vai embora; raio-x mostra o peixe-pérola enroladinho
function s08({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  f.root.position.set(0.55, 0.42, -0.05); f.root.rotation.set(0, 0, 0);
  const o = makePeixeComum({ cor: 0xf5b81c, tam: 0.9 }); M.scene.add(o.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.2 });
    M.P.setRaioX(0.85 * smooth(range(t, 1.0, 1.5)));
    f.update(t, { amp: 0.04, freq: 2, enrola: 0.82 });
    f.mat.opacity = 0.9; f.mat.emissiveIntensity = 1.4;
    // peixe de fora: chega pela lateral, bate no pepino (t≈0.7) e vai embora
    const A = V(-3.4, 1.0, 2.2), B = V(-1.1, 0.75, 0.82), Cf = V(-3.6, 1.5, 3.0);
    const p = t < 0.7 ? A.clone().lerp(B, easeIn(t / 0.7)) : B.clone().lerp(Cf, easeOut((t - 0.7) / 1.5));
    o.root.position.copy(p);
    const yA = Math.atan2(-(B.z - A.z), B.x - A.x), yC = Math.atan2(-(Cf.z - B.z), Cf.x - B.x);
    o.root.rotation.set(0, t < 0.7 ? yA : lerp(yA, yC, smooth((t - 0.7) / 0.5)), 0.25 * Math.sin(t * 22) * range(t, 0.65, 0.8) * (1 - range(t, 0.9, 1.3)));
    o.update(t, { amp: 1, freq: 10 });
    M.upd(t, V(0, 0.5, 0));
    const d = viagem(c, t, [-0.5, 0.4, 0.2], [-6.4, 6.2, 2.4], [-5.8, 5.5, 2.9], { dur: 2.2 });
    return { ...BASE, bloom: 0.5, ...fx(d, 0.012) };
  } };
}
// S09 de noite: sai do pepino e caça camarãozinho
function s09({ makeStage }) {
  const M = recife(makeStage, { hora: 'noite' }); const f = makePeixePerola(); M.scene.add(f.root);
  const cams = [0, 1, 2].map(i => { const s = makeShrimp(); s.group.scale.setScalar(0.13); M.scene.add(s.group); return s; });
  const lua = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false, transparent: true, opacity: 0.6 }));
  lua.position.set(-20, 40, -30); lua.lookAt(0, 0, 0); M.scene.add(lua);
  const c = cam(32);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.6 });
    const fora = lerp(0.3, 3.6, easeIn(range(t, 0.1, 1.6)) * 0.4 + 0.6 * range(t, 0.9, 3.4));
    naPorta(f, M.P, fora, { ang: 0.22, lado: 0.4 * smooth(range(t, 1.2, 3.4)) });
    f.update(t, { amp: 0.1 + 0.35 * range(t, 0.8, 1.6), freq: 9 });
    const h = f.cabecaW(), dir = V(-1, 0.25, -0.4).normalize();
    cams.forEach((s, i) => {
      const p = h.clone().addScaledVector(dir, 0.45 + i * 0.25 + 0.1 * Math.sin(t * 3 + i)).add(V(0.12 * Math.sin(t * 5 + i * 2), 0.1 * (i - 1) + 0.05 * Math.sin(t * 7 + i), 0.15 * (i - 1)));
      s.group.position.copy(p); s.group.rotation.set(0, -Math.PI / 2 - 0.4, 0); s.update(t * 2 + i, 0.3 + 0.2 * Math.sin(t * 6 + i));
    });
    M.upd(t, h);
    const d = segue(c, t, h, { offset: [-0.1, 0.7, 2.8], olhar: [0.05, 0.05, -0.1] });
    return { ...BASE, warm: 0.3, bloom: 0.55, exposure: 1.15, ...fx(d, 0.015) };
  } };
}
// seta amarela 3D
function setaAmarela() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xf5b81c });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 16), m); cone.position.y = 0.03;
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 10), m); haste.position.y = -0.06;
  g.add(cone, haste); return g; // aponta pra +Y (ponta em y=0.06)
}
// S10 o bumbum fica perto da cabeça: seta amarela na saída do intestino
function s10({ makeStage }) {
  const M = recife(makeStage); M.P.root.position.set(2, 0, -5);
  const f = makePeixePerola(); M.scene.add(f.root); f.root.position.set(0, 1.2, 0); f.root.rotation.set(0, -0.3, 0.12);
  const s = setaAmarela(); M.scene.add(s);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    f.update(t, { amp: 0.12, freq: 4, S: 0.2 });
    const a = f.anusW(), h = f.cabecaW();
    s.position.copy(a).add(V(0, -0.14 - 0.03 * Math.abs(Math.sin(t * 5)), 0)); s.scale.setScalar(easeOut(range(t, 0.2, 0.6)) + 0.001);
    M.upd(t, h);
    const d = viagem(c, t, [h.x - 0.12, h.y - 0.04, h.z], [h.x + 0.35, h.y + 0.05, h.z + 1.25], [h.x + 0.05, h.y + 0.12, h.z + 0.75], { dur: 2.5 });
    return { ...BASE, ...fx(d, 0.02, 0.012), pts: { anus: a } };
  } };
}
// S11 cocô do lado de fora: só a cabeça pra fora, cara de alívio, pontinho vai embora com a corrente
function s11({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  const co = makeCoco(); M.scene.add(co);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.8 });
    naPorta(f, M.P, 0.24, { ang: 0.1 });
    f.update(t, { amp: 0.03, freq: 3, alivio: smooth(range(t, 1.3, 1.7)) * (1 - smooth(range(t, 3.6, 4))) });
    const a = f.anusW(), u = range(t, 1.5, 4.2);
    co.visible = t > 1.5;
    co.position.copy(a).add(V(-0.02 - 0.9 * u, -0.02 - 0.08 * u + 0.05 * u * u, 0.6 * u * u + 0.08 * u));
    co.scale.setScalar(smooth(range(t, 1.5, 1.8)) + 0.001);
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = fixa(c, t, [cl.x - 0.95, cl.y + 0.12, cl.z + 0.8], [cl.x - 0.35, cl.y - 0.01, cl.z + 0.1], { zoom: 0.1 });
    return { ...BASE, ...fx(d, 0.02, 0.012), pts: { coco: co.position.clone() } };
  } };
}
// S12 tem vizinho: um segundo peixe-pérola chega na porta
function s12({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); const g = makePeixePerola({ seed: 3, tom: 1 }); M.scene.add(f.root, g.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.9 });
    naPorta(f, M.P, 0.22, { ang: 0.05, lado: -0.12 });
    f.update(t, { amp: 0.03, freq: 3, pisca: Math.max(0, 1 - Math.abs(t - 2.3) / 0.08) });
    const k = easeOut(range(t, 0, 2.0));
    naPorta(g, M.P, lerp(1.45, 0.55, smooth(range(t, 1.5, 3))), { ang: 0.45, lado: 0.2 });
    g.root.position.add(V(-1.4, 0.5, -0.9).multiplyScalar(1 - k));
    g.update(t, { amp: 0.3 * (1 - k) + 0.08, freq: 8, S: 0.2 * k });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = viagem(c, t, [cl.x - 0.6, cl.y + 0.35, cl.z], [cl.x - 3.6, cl.y + 1.6, cl.z + 3.4], [cl.x - 3.0, cl.y + 1.3, cl.z + 2.7], { dur: 3 });
    return { ...BASE, ...fx(d, 0.015) };
  } };
}
// S13 catorze peixes saindo do mesmo pepino; contador sobe até 14
function s13({ makeStage }) {
  const M = recife(makeStage);
  const N = 14, F = Array.from({ length: N }, (_, i) => { const f = makePeixePerola({ seed: i + 2, tom: (i % 3) - 1 }); M.scene.add(f.root); return f; });
  const c = cam(32);
  const t0 = i => 0.15 + i * 0.25;
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 1 });
    F.forEach((f, i) => {
      const u = t - t0(i);
      f.root.visible = u > -0.05;
      const fora = lerp(0.05, 5.5, easeIn(clamp(u / 2.2)) * 0.5 + 0.5 * clamp(u / 2.2));
      const sai = smooth((fora - 1.2) / 1.5);
      naPorta(f, M.P, fora, { ang: 0.1 + sai * 0.5 * ((i * 0.37) % 1), lado: sai * (((i * 0.61) % 1) - 0.5) * 1.6 });
      f.update(t, { amp: 0.32, freq: 9 });
    });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = orbita(c, t, [cl.x - 1.2, cl.y + 0.6, cl.z], { raio: 5.4, altura: 1.8, a0: -1.0, a1: -1.35, dur: 4 });
    const n = Math.max(0, Math.min(14, Math.floor((t - t0(0)) / 0.25) + 1));
    const pulo = 1 + 0.12 * Math.max(0, 1 - ((t - t0(0)) % 0.25) / 0.15);
    const html = n ? `<div class="ink" style="left:0;right:0;top:300px;text-align:center;font-size:${200}px;line-height:.8;color:#F5B81C;-webkit-text-stroke:12px #24150E;transform:scale(${n < 14 ? pulo : 1.08})">${n}</div>` : '';
    return { ...BASE, ...fx(d, 0.01), html };
  } };
}
// S15 veneno: interior verde; um peixinho comum chega perto e recua tonto
function s15({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  f.root.position.set(-0.3, 0.42, 0.05); f.root.rotation.set(0, Math.PI, 0);
  const o = makePeixeComum({ cor: 0xe8724a, tam: 0.55 }); M.scene.add(o.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const vd = smooth(range(t, 0.1, 0.9));
    M.P.setRaioX(0.8 * (1 - 0.45 * smooth(range(t, 2.0, 2.6))), { verde: vd });
    M.P.update(t, { abre: 0.6 + 0.2 * Math.sin(t * 2) });
    f.update(t, { amp: 0.06, freq: 3, S: 0.3 });
    const cl = M.P.cloacaW();
    // peixinho: chega (2.1–3.3), recua tonto (3.3–5)
    const a = smooth(range(t, 2.0, 3.3)), b = easeOut(range(t, 3.3, 5));
    o.root.position.set(cl.x - lerp(1.7, 0.5, a) - 0.9 * b, cl.y + 0.15 + 0.25 * b + 0.06 * Math.sin(t * 7) * b, cl.z + lerp(0.6, 0.05, a) - 0.6 * b);
    o.root.rotation.set(0.5 * Math.sin(t * 6) * b, b > 0.02 ? lerp(0, Math.PI * 0.85, smooth(range(t, 3.3, 3.8))) : 0, 0.4 * Math.sin(t * 4.5) * b);
    o.update(t, { amp: 1 - 0.5 * b, freq: 10, tonto: b });
    M.upd(t, cl);
    const cp = kf(t, [[0, [cl.x - 1.6, cl.y + 4.0, cl.z + 2.0]], [2.0, [cl.x - 1.4, cl.y + 2.6, cl.z + 4.4]], [5, [cl.x - 2.2, cl.y + 1.6, cl.z + 4.6]]], easeInOut);
    const ca0 = kf(t, [[0, [cl.x + 1.6, cl.y, cl.z]], [2.0, [cl.x - 0.5, cl.y, cl.z]], [5, [cl.x - 1.0, cl.y + 0.1, cl.z]]], easeInOut);
    const op = o.root.position, mid = [(op.x + cl.x) / 2, (op.y + cl.y) / 2, (op.z + cl.z) / 2], km = smooth(range(t, 1.6, 2.4));
    const ca = ca0.map((v, i) => lerp(v, mid[i], km));
    const d = fixa(c, t, cp, ca);
    return { ...BASE, bloom: 0.6, ...fx(d, 0.012), pts: { peixinho: o.root.position.clone() } };
  } };
}
// S16 capa de muco: película envolve o corpo; ele desliza fácil pra dentro e o verde fica do lado de fora da pele
function s16({ makeStage }) {
  const M = recife(makeStage); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    const mk = smooth(range(t, 0.2, 1.8));
    f.setMuco(mk, 0.6 * Math.max(0, Math.sin(t * 3)) * mk);
    M.P.setRaioX(0.75 * smooth(range(t, 2.6, 3.4)), { verde: 1 });
    M.P.update(t, { abre: 0.8 });
    naPorta(f, M.P, lerp(1.48, 0.15, easeInOut(range(t, 2.4, 4.8))), { ang: 0.35 });
    f.update(t, { amp: 0.08, freq: 4, S: 0.35 * (1 - range(t, 2.2, 3.5)) });
    const cl = M.P.cloacaW(), m = f.meioW(); M.upd(t, cl);
    const alvo = [lerp(m.x, cl.x - 0.3, smooth(range(t, 2, 4))), lerp(m.y, cl.y + 0.1, smooth(range(t, 2, 4))), m.z];
    const d = orbita(c, t, alvo, { raio: lerp(2.6, 2.2, range(t, 0, 6)), altura: 0.7, a0: -2.3, a1: -1.2, dur: 5.9 });
    return { ...BASE, bloom: 0.65, ...fx(d, 0.015), pts: { muco: f.meioW() } };
  } };
}
// cronômetros (outros peixes param cedo; o do peixe-pérola continua)
function cronometros(t) {
  const relogio = (cx, cy, k, parou, cor, rot, val) => {
    const a = k * Math.PI * 2 - Math.PI / 2, x = cx + Math.cos(a) * 92, y = cy + Math.sin(a) * 92;
    return `<svg style="position:absolute;inset:0" width="720" height="1280">
      <circle cx="${cx}" cy="${cy}" r="120" fill="#24150Ecc" stroke="${cor}" stroke-width="10"/>
      <rect x="${cx - 18}" y="${cy - 150}" width="36" height="26" rx="6" fill="${cor}"/>
      <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${cor}" stroke-width="9" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="12" fill="${cor}"/></svg>
      <div class="ink" style="left:${cx - 170}px;width:340px;text-align:center;top:${cy + 140}px;font-size:30px">${rot}</div>
      <div class="ink" style="left:${cx - 170}px;width:340px;text-align:center;top:${cy + 186}px;font-size:58px;color:${cor}">${val}${parou ? ' ✕' : ''}</div>`;
  };
  const a = smooth(range(t, 0, 0.3));
  if (a <= 0) return '';
  const k1 = Math.min(t, 0.9) * 0.6, k2 = t * 0.6;
  const v2 = Math.max(1, Math.min(45, Math.round(1 + 44 * easeIn(range(t, 0.9, 3.9)))));
  return `<div style="position:absolute;inset:0;opacity:${a}">` +
    relogio(185, 470, k1, t > 0.9, '#C2562A', 'OUTROS PEIXES', '1×') +
    relogio(535, 470, k2, false, '#F5B81C', 'PEIXE-PÉROLA', `${v2}×`) + '</div>';
}
function s18({ makeStage }) {
  const M = recife(makeStage); M.P.root.position.set(0.8, 0, -1.2);
  const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.setRaioX(0.5, { verde: 1 }); M.P.update(t, { abre: 0.5 });
    f.setMuco(0.8, 0.3);
    f.root.position.set(-1.6 + 0.3 * t, 0.75 + 0.05 * Math.sin(t * 2), 1.0); f.root.rotation.set(0, 0.2, 0.35);
    f.update(t, { amp: 0.25, freq: 6, S: 0.2 });
    const m = f.meioW(); M.upd(t, m);
    const d = orbita(c, t, [m.x, m.y + 0.55, m.z], { raio: 3.6, altura: 0.5, a0: 0.2, a1: 0.45, dur: 4.1 });
    return { ...BASE, bloom: 0.5, ...fx(d, 0.012), html: cronometros(t - 0.2) };
  } };
}
// S19 amanhecer: volta nadando até o pepino e entra de ré, sem pressa
function s19({ makeStage }) {
  const M = recife(makeStage, { hora: 'aurora' }); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30);
  return { scene: M.scene, camera: c, update(t) {
    M.P.update(t, { abre: 0.5 + 0.4 * range(t, 2, 2.6) });
    // chega pela lateral virando de frente pro mar e entra de ré
    naPorta(f, M.P, lerp(1.48, 0.2, easeInOut(range(t, 2.7, 4.5))), { ang: 0.25 });
    const k = easeOut(range(t, 0, 2.6));
    const out = M.P.foraW(), yaw0 = Math.atan2(-out.z, out.x);
    if (k < 1) {
      f.root.position.add(V(-0.6, 0.7, 3.2).multiplyScalar(1 - k));
      f.root.rotation.set(0, lerp(yaw0 - Math.PI / 2, yaw0, smooth(k)), 0); f.root.rotateZ(0.25 * k);
    }
    f.update(t, { amp: 0.32 * (1 - k) + 0.07, freq: 8, S: 0.15 });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const d = viagem(c, t, [cl.x - 0.9, cl.y + 0.35, cl.z + 0.6], [cl.x - 3.4, cl.y + 1.6, cl.z + 3.6], [cl.x - 2.2, cl.y + 0.8, cl.z + 1.6], { dur: 4.6, alvoFim: [cl.x - 0.4, cl.y + 0.15, cl.z] });
    return { ...BASE, warm: 0.85, bloom: 0.6, ...fx(d, 0.015) };
  } };
}
// cena do fechamento: câmera se afasta — pepino pequenininho no azul enorme, só a carinha na porta
function cenaFinal({ makeStage }) {
  const M = recife(makeStage, { hora: 'aurora' }); const f = makePeixePerola(); M.scene.add(f.root);
  const c = cam(30); c.far = 300;
  return { scene: M.scene, camera: c, pose(t) {
    M.P.update(t, { abre: 0.8 });
    naPorta(f, M.P, 0.2 - 0.12 * smooth(range(t, 2.4, 2.9)), { ang: 0.1 });
    f.update(t, { amp: 0.03, freq: 3, pisca: Math.max(0, 1 - Math.abs(t - 0.9) / 0.08) });
    const cl = M.P.cloacaW(); M.upd(t, cl);
    const k = easeInOut(range(t, 0, 2.9));
    const r = lerp(0.9, 22, k * k), h = lerp(0.12, 12, k * k);
    const d = look(c, [cl.x - r * 0.75, cl.y + h, cl.z + r * 0.66], [lerp(cl.x - 0.05, 0, k), cl.y, cl.z]);
    return { ...BASE, warm: 0.8, bloom: 0.55, ...fx(d, 0.01 * (1 - k) + 0.002) };
  } };
}

export const SHOTS = [
  { name: 'S01 casa é um bumbum', start: 0, end: 3.17, build: s01 },
  { name: 'S02 entra de ré', start: 3.17, end: 5.33, build: s02 },
  { name: 'S03 você é um peixe-pérola', start: 5.33, end: 9.41, build: s03 },
  { name: 'S04 quase transparente', start: 9.41, end: 13.2, build: s04 },
  { name: 'S05 perigo e acha a casa', start: 13.2, end: 18.19, build: s05 },
  { name: 'S06 respira pelo bumbum', start: 18.19, end: 21.81, build: s06 },
  { name: 'S07 espera e entra', start: 21.81, end: 27.59, build: s07 },
  { name: 'S08 lá dentro seguro', start: 27.59, end: 29.77, build: s08 },
  { name: 'S09 noite caça', start: 29.77, end: 33.19, build: s09 },
  { name: 'S10 bumbum na cabeça', start: 33.19, end: 35.74, build: s10 },
  { name: 'S11 cocô lá fora', start: 35.74, end: 39.98, build: s11 },
  { name: 'S12 vizinho', start: 39.98, end: 43.06, build: s12 },
  { name: 'S13 catorze', start: 43.06, end: 47.148, build: s13 },
  { name: 'S14 só que', start: 47.148, end: 47.654, build: planoEscuro() },
  { name: 'S15 veneno', start: 47.654, end: 52.69, build: s15 },
  { name: 'S16 capa de muco', start: 52.69, end: 58.64, build: s16 },
  { name: 'S17 guarda 45', start: 58.64, end: 61.96, build: planoGrafico((t) => numeroGrande(t, { valor: 45, conta: [0.4, 1.6], rotulo: 'VEZES', sub: 'MAIS RESISTENTE AO VENENO', y: 420 })) },
  { name: 'S18 cronômetro', start: 61.96, end: 66.07, build: s18 },
  { name: 'S19 volta pra casa', start: 66.07, end: 70.66, build: s19 },
  { name: 'S20 final', start: 70.66, end: 999, build: planoFinal(cenaFinal, { start: 70.66, congelaEm: 73.59 - 70.66, credito: 'Fonte: Yong, 2016 (National Geographic) · Crew, 2014 (Australian Geographic) · DeLoach, 2022 (Alert Diver/DAN)', semLegendaDepois: 76.14 }) },
];
export const TRANS = [[5.33, 'whip', 1], [13.2, 'blur'], [18.19, 'zoom'], [29.77, 'whipv', 1], [33.19, 'zoom'], [43.06, 'whip', -1], [58.64, 'zoom'], [66.07, 'blur']];
export const TITLES = [
  [0, 3.17, 'SUA CASA É UM *BUMBUM*'],
  [3.17, 5.33, 'ENTRA DE *RÉ*'],
  [5.33, 9.41, 'VOCÊ É UM *PEIXE-PÉROLA*', { size: 54 }],
  [9.41, 13.2, 'QUASE *TRANSPARENTE*'],
  [13.2, 16.09, 'DE DIA, *PERIGO*'],
  [16.09, 18.19, 'ACHOU A *CASA*'],
  [18.19, 21.81, 'RESPIRA PELO *BUMBUM*'],
  [21.81, 23.69, 'ESPERA A *RESPIRADA*'],
  [23.69, 27.59, 'UMA *RESPIRAÇÃO* POR VEZ', { size: 54 }],
  [27.59, 29.77, 'LÁ DENTRO, *SEGURO*'],
  [29.77, 33.19, 'DE NOITE, *CAÇA*'],
  [33.19, 35.74, 'BUMBUM NA *CABEÇA*?'],
  [35.74, 39.98, 'COCÔ *DO LADO DE FORA*', { size: 54 }],
  [39.98, 43.06, 'TEM *VIZINHO*'],
  [43.06, 47.148, '*CATORZE* NUM PEPINO SÓ', { size: 54 }],
  [47.148, 47.654, 'SÓ QUE*...*', { static: true, y: 590, size: 84 }],
  [47.654, 49.78, 'SÓ QUE… *VENENO*'],
  [49.78, 52.69, 'OUTRO PEIXE *NÃO AGUENTA*', { size: 54 }],
  [52.69, 55.17, 'CAPA DE *MUCO*'],
  [55.17, 58.64, 'ESCORREGA E *PROTEGE*'],
  [58.64, 61.96, 'GUARDA: *45 VEZES*'],
  [61.96, 66.07, 'AGUENTOU *45 VEZES* MAIS', { size: 54 }],
  [66.07, 68.83, 'VOLTA PRA *CASA*'],
  [68.83, 70.66, 'DE RÉ, *SEM PRESSA*'],
  [70.66, 73.59, 'O MAR FICA *LÁ FORA*'],
  [73.59, 999, 'PODE VOLTAR A SER *GENTE*'],
];
export const PILLS = [
  { t: 1.0, t1: 3.1, text: 'PEIXE-PÉROLA', at: [470, 380], pt: 'peixe' },
  { t: 6.4, t1: 9.3, text: 'CORAÇÃO À MOSTRA', at: [440, 400], pt: 'coracao' },
  { t: 10.0, t1: 13.1, text: 'SEM ESCAMAS', at: [500, 900] },
  { t: 18.8, t1: 21.7, text: 'ENTRADA DE ÁGUA', at: [210, 860], pt: 'bumbum' },
  { t: 33.6, t1: 35.7, text: 'SAÍDA DO INTESTINO', at: [400, 880], pt: 'anus' },
  { t: 37.4, t1: 39.9, text: 'COCÔ', at: [520, 860], pt: 'coco' },
  { t: 43.6, t1: 47.1, text: '14 NUM PEPINO SÓ', data: 1, at: [360, 900] },
  { t: 50.4, t1: 52.6, text: 'TONTO!', at: [200, 420], pt: 'peixinho' },
  { t: 53.2, t1: 55.1, text: 'MUCO', at: [500, 420], pt: 'muco' },
  { t: 62.6, t1: 66.0, text: 'AGUENTOU 45× MAIS VENENO', data: 1, at: [360, 800] },
];
