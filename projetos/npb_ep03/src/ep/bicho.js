// EP03 — bicho-preguiça-de-três-dedos (Bradypus variegatus), estilizada, ~55 cm (≈ 5,5 unidades de corpo).
// Frame local: +Y = cabeça, +Z = barriga/cara, +X = lado direito. Braços bem mais longos que as pernas,
// 3 garras bege curvas em cada pata, pelo desgrenhado marrom-acinzentado com algas, máscara escura nos olhos.
import * as THREE from 'three';
import { pelagem, olho, amassar, membro, resina } from '../kit/materiais.js';
import { aimNegY, clamp, smooth, range, V } from '../kit/anim.js';
import { rng } from '../kit/soil.js';

const BRANCO = new THREE.Color(1, 1, 1), VERDE = new THREE.Color('#a8dc86');

// ponto na superfície do elipsoide do corpo (local), dada uma direção
const elip = (d, s = [1.45, 2.1, 1.25], k = 1) => V(d.x * s[0] * k, d.y * s[1] * k, d.z * s[2] * k);

export function makePreguica({ alga = 0.7, seed = 1 } = {}) {
  const root = new THREE.Group(), r = rng(seed);
  const mat = pelagem({ cores: ['#6e5d48', '#9c8b70', '#3e3226'], alga, rep: [2, 2], relevo: 2.6, sheen: 0xcfd6a8, seed: 11 });
  const matCab = pelagem({ cores: ['#857459', '#b8a88a', '#54432f'], alga: alga * 0.5, rep: [1.4, 1.4], relevo: 2, sheen: 0xd8d0b0, seed: 12 });
  const matGarg = pelagem({ cores: ['#5e432b', '#7a5a3c', '#3c2a1c'], rep: [1, 1], seed: 13 });
  const matGarra = resina(0xdcc79c, { rough: 0.3, verniz: 1, brilho: 0x8a6a3a });
  const matCara = resina(0xe2d1ae, { rough: 0.55, verniz: 0.45, brilho: 0x9a7a50 });
  const matMasc = resina(0x2c1f15, { rough: 0.4, verniz: 0.7, brilho: 0x1a1008 });
  const furMats = [mat, matCab];

  // ---- corpo
  const corpo = new THREE.Mesh(amassar(new THREE.SphereGeometry(1, 56, 40), { amp: 0.1, freq: 2.2, seed }), mat);
  corpo.scale.set(1.45, 2.1, 1.25); corpo.castShadow = corpo.receiveShadow = true; root.add(corpo);
  // tufos de pelo desgrenhado (silhueta peluda)
  // mechas = elipsoides achatados deitados no corpo, caindo pras costas
  const NT = 150, tufos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, NT);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), _b = new THREE.Matrix4();
  const mecha = (p, n, cai, s, alvo) => {
    const y = cai.clone().addScaledVector(n, -cai.dot(n)).normalize(), z = n.clone(), x = V(0, 0, 0).crossVectors(y, z);
    q.setFromRotationMatrix(_b.makeBasis(x, y, z)); m4.compose(p.clone().addScaledVector(n, 0.04).addScaledVector(y, s[1] * 0.5), q, V(...s)); alvo();
  };
  for (let i = 0; i < NT; i++) {
    const d = V(r() - 0.5, r() - 0.5, (r() - 0.6)).normalize();
    const p = elip(d, undefined, 0.97), n = V(d.x / 1.45, d.y / 2.1, d.z / 1.25).normalize();
    const k = 0.8 + r() * 0.5;
    mecha(p, n, V((r() - 0.5) * 0.6, -0.7, -0.8), [0.3 * k, 0.75 * k, 0.13 * k], () => tufos.setMatrixAt(i, m4));
  }
  tufos.castShadow = true; root.add(tufos);
  // garganta marrom
  const garg = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16), matGarg); garg.position.set(0, 1.7, 0.72); garg.scale.set(1, 0.85, 0.6); root.add(garg);
  // rabicho minúsculo
  const rabo = new THREE.Mesh(amassar(new THREE.SphereGeometry(0.34, 16, 12), { amp: 0.15 }), mat); rabo.position.set(0, -2.15, -0.35); rabo.scale.set(1, 1.3, 1); root.add(rabo);
  // brilhinhos de alga no pelo (verde que acende)
  const NA = 160, algaMat = new THREE.MeshBasicMaterial({ color: 0xb8ff8a, transparent: true, opacity: 0, depthWrite: false });
  const algas = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), algaMat, NA);
  for (let i = 0; i < NA; i++) { const d = V(r() - 0.5, r() - 0.5, r() - 0.7).normalize(); const s = 0.6 + r() * 1.2; m4.compose(elip(d, undefined, 1.05), q.identity(), V(s, s, s)); algas.setMatrixAt(i, m4); }
  algas.visible = false; root.add(algas);

  // ---- cabeça (pequena e redonda)
  const cab = new THREE.Group(); cab.position.set(0, 2.5, 0.3); root.add(cab);
  const cranio = new THREE.Mesh(amassar(new THREE.SphereGeometry(1, 40, 30), { amp: 0.07, freq: 2.5, seed: seed + 3 }), matCab);
  cranio.scale.set(1.08, 0.98, 0.95); cranio.castShadow = true; cab.add(cranio);
  const NF = 30, franja = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), matCab, NF);
  for (let i = 0; i < NF; i++) { const a = (i / NF) * Math.PI * 2, d = V(Math.cos(a) * 0.95, Math.sin(a) * 0.9, 0.1 - r() * 0.3).normalize(); const k = 0.8 + r() * 0.4; mecha(d.clone().multiplyScalar(0.9), d, V(Math.cos(a), Math.sin(a), -0.6), [0.22 * k, 0.4 * k, 0.1 * k], () => franja.setMatrixAt(i, m4)); }
  cab.add(franja);
  const cara = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 20), matCara); cara.position.set(0, -0.1, 0.62); cara.scale.set(1, 0.84, 0.48); cab.add(cara);
  const olhos = [];
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), matMasc);
    m.position.set(s * 0.4, 0.04, 0.9); m.scale.set(1.55, 0.6, 0.42); m.rotation.z = -s * 0.38; cab.add(m);
    const o = olho(0.13); o.position.set(s * 0.33, 0.07, 1.04); cab.add(o); olhos.push(o);
  }
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), matMasc); nariz.position.set(0, -0.2, 1.08); nariz.scale.set(1.35, 0.8, 0.8); cab.add(nariz);
  const boca = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.033, 8, 24, Math.PI * 0.75), matMasc);
  boca.position.set(0, -0.3, 1.02); boca.rotation.z = -Math.PI * 0.875; cab.add(boca);
  const bocaAb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), resina(0x3a1410, { rough: 0.5 })); bocaAb.position.set(0, -0.47, 1.0); bocaAb.scale.set(1.2, 0.01, 0.5); cab.add(bocaAb);
  const lingua = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 6, 10), resina(0xd77a78, { rough: 0.35 })); lingua.position.set(0, -0.55, 1.05); lingua.rotation.x = 0.9; lingua.scale.setScalar(0.01); cab.add(lingua);

  // ---- membros (braços longos, pernas curtas), cada um com 3 garras
  const limbs = {};
  function limb(nome, pos, L, r0, r1) {
    const g = new THREE.Group(); g.position.set(...pos);
    g.add(membro([[0, 0.35, 0], [0, -L * 0.5, 0.14], [0, -L, 0]], { r0, r1, mat }));
    const mao = new THREE.Group(); mao.position.set(0, -L, 0); g.add(mao);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(r1 * 1.2, 16, 12), mat); pad.scale.set(1.15, 0.9, 1); pad.castShadow = true; mao.add(pad);
    for (let i = -1; i <= 1; i++) { const c = membro([[i * 0.13, -0.15, 0.06], [i * 0.16, -0.62, 0.14], [i * 0.17, -0.95, 0.46], [i * 0.16, -0.98, 0.8]], { r0: 0.09, r1: 0.022, mat: matGarra, seg: 14, radial: 8 }); mao.add(c); }
    root.add(g); limbs[nome] = { g, L, mao };
  }
  limb('bd', [1.2, 1.25, 0.2], 3.4, 0.4, 0.25); limb('be', [-1.2, 1.25, 0.2], 3.4, 0.4, 0.25);
  limb('pd', [1.0, -1.45, 0.2], 2.3, 0.44, 0.28); limb('pe', [-1.0, -1.45, 0.2], 2.3, 0.44, 0.28);

  // pontos no pelo das costas (pouso das mariposas), local
  const pelo = []; for (let i = 0; i < 60; i++) { const d = V((r() - 0.5) * 1.6, (r() - 0.5) * 1.6, -0.4 - r() * 0.8).normalize(); pelo.push({ p: elip(d, undefined, 1.02), n: V(d.x / 1.45, d.y / 2.1, d.z / 1.25).normalize() }); }

  const _s = V(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const B = {
    root, cab, corpo, limbs, olhos, boca, bocaAb, lingua, algas, furMats, rabo,
    // orienta o corpo: cabeça pra dirY, barriga pra dirZ (mundo)
    orienta(dirY, dirZ) {
      const y = dirY.clone().normalize(), z = dirZ.clone().addScaledVector(y, -dirZ.dot(y)).normalize(), x = V(0, 0, 0).crossVectors(y, z);
      root.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z)); root.updateMatrixWorld(true);
    },
    // pata `nome` agarra o ponto `alvo` (mundo); dica = pra onde as garras curvam (mundo)
    agarra(nome, alvo, dica) {
      const l = limbs[nome]; l.g.scale.set(1, 1, 1); root.updateMatrixWorld(true);
      l.g.getWorldPosition(_s); const d = alvo.clone().sub(_s);
      aimNegY(l.g, d, dica); l.g.scale.y = clamp(d.length() / (l.L * root.getWorldScale(V(0, 0, 0)).x), 0.6, 1.3); l.g.updateMatrixWorld(true);
    },
    // cabeça olha pra direção `frente` (mundo) com o topo pra `cima` (mundo)
    olhaPara(frente, cima = V(0, 1, 0)) {
      const z = frente.clone().normalize(), y = cima.clone().addScaledVector(z, -cima.dot(z)).normalize(), x = V(0, 0, 0).crossVectors(y, z);
      _q.setFromRotationMatrix(_m.makeBasis(x, y, z));
      root.updateMatrixWorld(true); const pq = root.getWorldQuaternion(new THREE.Quaternion()).invert();
      cab.quaternion.copy(pq.multiply(_q)); cab.updateMatrixWorld(true);
    },
    // expressão: olhos (escala), fecha (0..1 pálpebra), boca (0..1 aberta), sorriso (escala), lingua (0..1)
    rosto({ olhos: so = 1, fecha = 0, boca: ab = 0, sorriso = 1, lingua: li = 0 } = {}) {
      for (const o of olhos) o.scale.set(so, so * (1 - 0.9 * fecha), so);
      boca.scale.set(sorriso, sorriso * (1 - 0.4 * ab), 1);
      bocaAb.scale.set(1.2, 0.01 + ab * 1.1, 0.5);
      lingua.scale.setScalar(0.01 + li); lingua.position.y = -0.5 - 0.15 * li;
    },
    // pelo esverdeado (0..1) + brilhinhos de alga (0..1)
    alga(k, brilho = 0) {
      for (const m of furMats) m.color.copy(BRANCO).lerp(VERDE, k);
      algas.visible = brilho > 0.01; algaMat.opacity = brilho;
    },
    respira(t) { const s = 1 + 0.025 * Math.sin(t * 1.4); corpo.scale.set(1.45 * s, 2.1, 1.25 * s); },
    cabecaW: () => cab.localToWorld(V(0, 0, 0.9)),
    maoW: nome => limbs[nome].mao.localToWorld(V(0, -0.6, 0.3)),
    raboW: () => root.localToWorld(rabo.position.clone()),
    peloW(i) { const p = pelo[i % pelo.length]; return { p: root.localToWorld(p.p.clone()), n: p.n.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())) }; },
    corpoW: (x = 0, y = 0, z = 0) => root.localToWorld(V(x, y, z)),
  };
  return B;
}

// passo lento (garra por garra): devolve [avanço em passos, levantar 0..1] pra uma pata com fase 0..1
export function passo(t, fase, periodo, fracSwing = 0.35) {
  const c = t / periodo + fase, n = Math.floor(c), f = c - n, k = smooth(range(f, 0, fracSwing));
  return [n + k - fase, Math.sin(Math.PI * range(f, 0, fracSwing))];
}

// pose pendurada (barriga pra cima) sob um galho. p = ponto no eixo do galho, dir = sentido do galho (cabeça), raio = do galho
// andar = passos já dados (ou função), devolve centro do corpo
export function poseGalho(b, p, dir, t, { raio = 1, anda = 0, periodo = 3, passoL = 1.4, bal = 1 } = {}) {
  const up = V(0, 1, 0), side = V(0, 0, 0).crossVectors(dir, up).normalize();
  const v = passoL / periodo, base = p.clone().addScaledVector(dir, anda * v * t);
  const sw = 0.05 * Math.sin(t * 0.8) * bal;
  const c = base.clone().addScaledVector(up, -4.1 - 0.12 * Math.sin(t * 0.8) * bal).addScaledVector(side, sw * 4);
  b.root.position.copy(c); b.orienta(dir, up.clone().addScaledVector(side, -sw));
  const pata = (nome, frente, lado, fase) => {
    let av = 0, lev = 0;
    if (anda) { const [a, l] = passo(t, fase, periodo); av = a * passoL - v * t; lev = l; }
    const alvo = base.clone().addScaledVector(dir, frente + av).addScaledVector(side, lado * (raio * 0.75)).addScaledVector(up, -raio * 0.55 - lev * 0.8);
    b.agarra(nome, alvo, up.clone().multiplyScalar(0.6).addScaledVector(side, -lado));
  };
  pata('bd', 1.9, 1, 0); pata('be', 1.6, -1, 0.5); pata('pd', -1.9, 1, 0.25); pata('pe', -2.1, -1, 0.75);
  return c;
}

// pose abraçada no tronco vertical. eixo = ponto do eixo do tronco na altura do corpo, n = direção (horizontal) do tronco pra fora
// sobe = +1 subindo / -1 descendo / 0 parada. Devolve centro do corpo.
export function poseTronco(b, eixo, n, t, { raio = 4, sobe = 0, periodo = 2.4, passoL = 1.3, y0 = 0 } = {}) {
  const up = V(0, 1, 0), side = V(0, 0, 0).crossVectors(n, up).normalize();
  const v = passoL / periodo * sobe, cy = eixo.y + y0 + v * t;
  const c = V(eixo.x, cy, eixo.z).addScaledVector(n, raio + 1.15);
  b.root.position.copy(c); b.orienta(up, n.clone().negate());
  const pata = (nome, alt, lado, fase) => {
    let av = 0, lev = 0;
    if (sobe) { const [a, l] = passo(t, fase, periodo); av = (a * passoL - Math.abs(v) * t) * Math.sign(sobe); lev = l; }
    const ang = lado * 0.75;
    const dirS = n.clone().multiplyScalar(Math.cos(ang)).addScaledVector(side, Math.sin(ang));
    const alvo = V(eixo.x, cy + alt + av, eixo.z).addScaledVector(dirS, raio + 0.35 + lev * 0.7);
    b.agarra(nome, alvo, dirS.clone().negate().addScaledVector(up, 0.2));
  };
  pata('bd', 2.9, 1, 0); pata('be', 2.4, -1, 0.5); pata('pd', -2.6, 1, 0.75); pata('pe', -2.3, -1, 0.25);
  return c;
}

// MARIPOSA estilizada (~0,7 de envergadura). update(t, voando 0..1)
export function makeMariposa(seed = 1) {
  const g = new THREE.Group(), r = rng(seed);
  const mc = resina(new THREE.Color().setHSL(0.08, 0.35, 0.28 + r() * 0.1), { rough: 0.5, verniz: 0.4 });
  const corpo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mc); corpo.scale.set(1, 1, 3); g.add(corpo);
  const sh = new THREE.Shape(); sh.moveTo(0, 0.08); sh.quadraticCurveTo(0.22, 0.2, 0.36, 0.04); sh.quadraticCurveTo(0.3, -0.14, 0.1, -0.16); sh.lineTo(0, -0.08);
  const wg = new THREE.ShapeGeometry(sh, 6); wg.rotateX(-Math.PI / 2);
  const wm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.07, 0.35, 0.22 + r() * 0.1), roughness: 0.7, side: THREE.DoubleSide });
  const asas = [];
  for (const s of [-1, 1]) { const a = new THREE.Group(); const m = new THREE.Mesh(wg, wm); m.scale.x = s; a.add(m); g.add(a); asas.push([a, s]); }
  const fr = 18 + r() * 8, ph = r() * 6;
  return { group: g, update(t, voa = 1) { const ang = voa > 0.02 ? 0.25 + 0.85 * Math.sin(t * fr + ph) : -0.15; for (const [a, s] of asas) a.rotation.z = s * ang * Math.max(voa, 0.25); } };
}
