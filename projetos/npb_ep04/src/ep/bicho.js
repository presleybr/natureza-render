// EP04 — peixe-pérola (Carapus) + pepino-do-mar leopardo (Bohadschia argus) + figurantes do recife.
// Escala: 1 unidade = 10 cm. Peixe ~14 cm = 1,4 un. Pepino ~40 cm = 4 un.
// Tudo anima só por transformação (bones / escala / opacidade) — nada de refazer geometria por quadro.
import * as THREE from 'three';
import { clamp, smooth, lerp, V } from '../kit/anim.js';
import { resina, olho, amassar } from '../kit/materiais.js';
import { rng } from '../kit/soil.js';
import { softTex } from '../kit/ambientes.js';

// ---------------- peixe-pérola ----------------
// corpo de fita ao longo de -X (focinho em x=0, cauda em x=-L), alto só perto da cabeça, franja dorsal/anal contínua.
const NB = 16; // bones

function fitaGeo(L, prof, { N = 90, R = 28 } = {}) {
  const pos = [], idx = [], si = [], sw = [], uvs = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -u * L, { h, w, f } = prof(u);
    for (let j = 0; j <= R; j++) {
      const th = j / R * Math.PI * 2, s = Math.sin(th), c = Math.cos(th);
      const fin = f * Math.pow(Math.abs(s), 10);
      pos.push(x, s * (h + fin), c * w * (1 - 0.85 * Math.pow(Math.abs(s), 6) * (f > 0 ? 1 : 0)));
      uvs.push(j / R, u);
      const b = u * (NB - 1), b0 = Math.min(NB - 2, Math.floor(b)), k = b - b0;
      si.push(b0, b0 + 1, 0, 0); sw.push(1 - k, k, 0, 0);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
    const a = i * (R + 1) + j, b = a + R + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

let _perolaTex = null;
function perolaTex() { // brilho perolado com faixinhas e pintinhas prateadas
  if (_perolaTex) return _perolaTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rng(44);
  const g = c.createLinearGradient(0, 0, S, 0);
  g.addColorStop(0, '#f6dcd2'); g.addColorStop(0.25, '#fff1e8'); g.addColorStop(0.5, '#f0c6c0'); g.addColorStop(0.75, '#fff1e8'); g.addColorStop(1, '#f6dcd2');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) { c.fillStyle = r() < 0.6 ? 'rgba(255,255,255,0.5)' : 'rgba(190,140,150,0.35)'; c.beginPath(); c.arc(r() * S, r() * S, 0.6 + r() * 1.6, 0, 7); c.fill(); }
  _perolaTex = new THREE.CanvasTexture(cv); _perolaTex.colorSpace = THREE.SRGBColorSpace; _perolaTex.wrapS = _perolaTex.wrapT = THREE.RepeatWrapping; _perolaTex.repeat.set(1, 3);
  return _perolaTex;
}

export function makePeixePerola({ L = 1.4, H = 0.08, seed = 1, tom = 0 } = {}) {
  const root = new THREE.Group();
  const prof = u => {
    const head = Math.sqrt(clamp(u / 0.07));
    const h = H * head * Math.pow(1 - u, 1.45) + 0.0025;
    const w = h * (0.42 + 0.3 * (1 - smooth(u / 0.22))) + 0.0015;
    const f = 0.028 * smooth((u - 0.2) / 0.12) * Math.pow(1 - u, 0.7);
    return { h, w, f };
  };
  const bones = []; const seg = L / (NB - 1);
  for (let i = 0; i < NB; i++) { const b = new THREE.Bone(); b.position.x = i ? -seg : 0; if (i) bones[i - 1].add(b); bones.push(b); }
  const skel = new THREE.Skeleton(bones);
  const corM = new THREE.Color(0xf4d4cc).offsetHSL(tom * 0.02, 0, 0);
  const matCorpo = new THREE.MeshPhysicalMaterial({
    color: corM, map: perolaTex(), roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.58, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.9, iridescenceIOR: 1.35, sheen: 1, sheenColor: new THREE.Color(0xffd6e6),
    emissive: 0x3a1e22, emissiveIntensity: 0.6,
  });
  const corpo = new THREE.SkinnedMesh(fitaGeo(L, prof), matCorpo);
  corpo.add(bones[0]); corpo.bind(skel); corpo.frustumCulled = false; corpo.castShadow = true; corpo.renderOrder = 3;
  root.add(corpo);
  // espinha visível (skinned, mesma armação)
  const matEsp = new THREE.MeshPhysicalMaterial({ color: 0xfff3dc, roughness: 0.3, emissive: 0x5a4030, emissiveIntensity: 0.5, clearcoat: 0.5 });
  const esp = new THREE.SkinnedMesh(fitaGeo(L, u => ({ h: u < 0.08 ? 0.0001 : 0.0055 * (1 - u) + 0.0015, w: u < 0.08 ? 0.0001 : 0.0055 * (1 - u) + 0.0015, f: 0 }), { N: 60, R: 8 }), matEsp);
  esp.position.y = 0.006; esp.bind(skel); esp.frustumCulled = false; root.add(esp);
  // vertebras (pontinhos ao longo da espinha, presos nos bones)
  const vM = new THREE.MeshBasicMaterial({ color: 0xfff3dc });
  for (let i = 1; i < NB - 2; i++) { const v = new THREE.Mesh(new THREE.SphereGeometry(0.009 * (1 - i / NB) + 0.003, 8, 6), vM); v.position.set(-seg * 0.5, 0.006, 0); bones[i].add(v); }
  // olhos grandes e escuros
  const eyes = [-1, 1].map(s => { const e = olho(0.021); e.position.set(-0.045, 0.024, s * 0.032); e.rotation.y = s > 0 ? -0.6 : Math.PI + 0.6; bones[0].add(e); return e; });
  // coração (vermelho, pulsa) e vísceras prateadas
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xc8283a, emissive: 0x6a0a18, emissiveIntensity: 0.7, roughness: 0.3, clearcoat: 1, transparent: true, opacity: 0.85 }));
  heart.scale.set(1.3, 1, 1); heart.position.set(-0.02, -0.032, 0); bones[1].add(heart);
  const gut = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xc9c2cc, metalness: 0.6, roughness: 0.25, emissive: 0x2a2028, clearcoat: 1 }));
  gut.scale.set(0.11, 0.022, 0.016); gut.position.set(-0.07, -0.01, 0); bones[2].add(gut);
  // abertura do intestino: logo abaixo/atrás da cabeça
  const anus = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), new THREE.MeshBasicMaterial({ color: 0x5a2a2a }));
  anus.position.set(-0.02, -0.068, 0); bones[1].add(anus);
  // boca
  const boca = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: 0x7a3a3a }));
  boca.position.set(-0.008, -0.006, 0); boca.rotation.set(0, Math.PI / 2, Math.PI); bones[0].add(boca);
  // capa de muco (pele extra por fora, brilhante)
  const matMuco = new THREE.MeshPhysicalMaterial({
    color: 0xcff8ff, roughness: 0.02, transparent: true, opacity: 0, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0,
    iridescence: 1, iridescenceIOR: 1.6, emissive: 0x58d8e0, emissiveIntensity: 0.0,
  });
  const muco = new THREE.SkinnedMesh(fitaGeo(L * 1.02, u => { const p = prof(u); return { h: p.h * 1.12 + 0.006, w: p.w * 1.25 + 0.007, f: p.f * 1.05 }; }, { N: 70, R: 24 }), matMuco);
  muco.position.x = 0.012; muco.bind(skel); muco.frustumCulled = false; muco.visible = false; muco.renderOrder = 4; root.add(muco);

  const mk = (b, p) => { const o = new THREE.Object3D(); o.position.set(...p); bones[b].add(o); return o; };
  const mCab = mk(0, [-0.04, 0.01, 0]), mAnus = mk(1, [-0.02, -0.08, 0]), mCauda = mk(NB - 1, [0, 0, 0]), mMeio = mk(6, [0, 0, 0]), mCor = mk(1, [-0.02, -0.032, 0]);
  const W = o => { root.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()); };
  const ph = seed * 1.7;

  // amp = ondulação nadando; S = dobra em S; enrola = enrolado em anel; freq em rad/s
  function update(t, { amp = 0.18, freq = 7, S = 0, enrola = 0, pisca = 0, alivio = 0, curva = 0 } = {}) {
    for (let i = 1; i < NB; i++) {
      const u = i / (NB - 1);
      let a = amp * (0.25 + u) * Math.sin(freq * t + ph - i * 0.75) * 0.55;
      a += S * 0.42 * Math.cos(u * Math.PI * 2); // S sem desviar a ponta da cauda do eixo
      a += enrola * (Math.PI * 2 * 0.9) / (NB - 1);
      a += curva / (NB - 1);
      bones[i].rotation.y = a;
      bones[i].rotation.z = 0.04 * Math.sin(freq * 0.4 * t + i * 0.5 + ph) * amp;
    }
    const blink = Math.max(pisca, alivio * 0.55);
    eyes.forEach(e => e.scale.set(1, 1 - 0.85 * blink, 1));
    const hb = 1 + 0.25 * Math.max(0, Math.sin(t * 9 + ph)) ** 6;
    heart.scale.setScalar(hb);
  }
  function setMuco(k, brilho = 0) {
    muco.visible = k > 0.001;
    matMuco.opacity = 0.42 * k; matMuco.emissiveIntensity = (0.25 + brilho) * k;
  }
  update(0);
  return {
    root, bones, update, setMuco, corpo, mat: matCorpo, eyes, L,
    cabecaW: () => W(mCab), anusW: () => W(mAnus), caudaW: () => W(mCauda), meioW: () => W(mMeio), coracaoW: () => W(mCor),
  };
}

// ---------------- pepino-do-mar leopardo (Bohadschia argus) ----------------
let _leoTex = null;
function leopardoTex() {
  if (_leoTex) return _leoTex;
  const Wt = 1024, Ht = 512, cv = document.createElement('canvas'); cv.width = Wt; cv.height = Ht; const c = cv.getContext('2d'), r = rng(9);
  c.fillStyle = '#d8bf96'; c.fillRect(0, 0, Wt, Ht);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${150 + r() * 60},${115 + r() * 50},${70 + r() * 40},0.25)`; c.beginPath(); c.arc(r() * Wt, r() * Ht, 2 + r() * 10, 0, 7); c.fill(); }
  const spots = [];
  for (let i = 0; i < 400 && spots.length < 120; i++) {
    const x = r() * Wt, y = 30 + r() * (Ht - 60), rr = 10 + r() * 11;
    if (spots.some(([a, b, q]) => Math.hypot(a - x, b - y) < q + rr + 14)) continue;
    spots.push([x, y, rr]);
  }
  for (const [x, y, rr] of spots) for (const dx of [-Wt, 0, Wt]) {
    c.fillStyle = '#f2e2c0'; c.beginPath(); c.ellipse(x + dx, y, rr * 1.35, rr * 1.25, 0, 0, 7); c.fill();
    c.fillStyle = '#2a1a10'; c.beginPath(); c.ellipse(x + dx, y, rr, rr * 0.92, 0, 0, 7); c.fill();
    c.fillStyle = '#c9a676'; c.beginPath(); c.ellipse(x + dx, y, rr * 0.42, rr * 0.38, 0, 0, 7); c.fill();
  }
  _leoTex = new THREE.CanvasTexture(cv); _leoTex.colorSpace = THREE.SRGBColorSpace; _leoTex.wrapS = THREE.RepeatWrapping; _leoTex.anisotropy = 4;
  return _leoTex;
}

// ciclo de respiração do pepino: 0 = fechado, 1 = aberto (puxando água). período em s.
export function respiro(t, periodo = 2.6) {
  const p = ((t / periodo) % 1 + 1) % 1;
  return smooth(p / 0.35) * (1 - smooth((p - 0.55) / 0.35));
}

// eixo ao longo de X: cabeça (boca) em +X, bumbum (cloaca) em -X. Fundo achatado em y≈0 (local).
export function makePepino({ C = 4.0, R = 0.78, seed = 3 } = {}) {
  const root = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    let r = R * Math.pow(Math.sin(Math.PI * u), 0.3) * (0.86 + 0.14 * Math.sin(Math.PI * u * 0.9 + 0.2));
    if (u < 0.02) r = Math.max(r, 0.1 * smooth(u / 0.02)); // bumbum mais aberto
    prof.push(new THREE.Vector2(Math.max(0.001, r), -C / 2 + u * C));
  }
  const g = new THREE.LatheGeometry(prof, 72);
  g.rotateZ(Math.PI / 2); // eixo Y -> X (u=0 em +X... corrigimos abaixo)
  g.rotateY(Math.PI);     // u=0 (bumbum) em -X
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i);
    y = y < 0 ? y * 0.6 : y * 0.95; // barriga achatada, costas gordinhas
    p.setY(i, y + R * 0.6 - 0.07);
  }
  amassar(g, { amp: 0.04, freq: 2.2, seed });
  g.computeVertexNormals();
  // pontas do torno (polos) dão normal degenerada -> estoura no bloom; aponta pro eixo
  const nn = g.attributes.normal;
  for (let i = 0; i < nn.count; i++) {
    const l = Math.hypot(nn.getX(i), nn.getY(i), nn.getZ(i));
    if (!(l > 0.5)) nn.setXYZ(i, Math.sign(p.getX(i)) || 1, 0, 0);
  }
  const tex = leopardoTex();
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: new THREE.Color(0xffd8a0), transparent: false });
  const body = new THREE.Mesh(g, mat); body.castShadow = true; body.receiveShadow = true; root.add(body);
  // papilas (verruguinhas) por cima
  const r = rng(seed + 5), papM = resina(0xc9a676, { rough: 0.4 });
  const pap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), papM, 90); const m4 = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * C * 0.8, a = (r() - 0.5) * 2.4, rr = R * Math.pow(Math.sin(Math.PI * (x / C + 0.5)), 0.3) * 0.9;
    m4.compose(V(x, Math.cos(a) * rr * 0.95 + R * 0.6 - 0.07, Math.sin(a) * rr), new THREE.Quaternion(), V(1, 0.6, 1).multiplyScalar(0.6 + r() * 0.8));
    pap.setMatrixAt(i, m4);
  }
  root.add(pap);
  // cloaca (bumbum) em -X
  const yC = R * 0.6 - 0.07;
  const cloaca = new THREE.Group(); cloaca.position.set(-C / 2 - 0.012, yC, 0); root.add(cloaca);
  const furo = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), new THREE.MeshBasicMaterial({ color: 0x120804 }));
  furo.rotation.y = -Math.PI / 2; cloaca.add(furo);
  const anel = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 10, 32), resina(0xb08a60, { rough: 0.35 }));
  anel.rotation.y = Math.PI / 2; cloaca.add(anel);
  // boca com tentaculozinhos em +X
  const boca = new THREE.Group(); boca.position.set(C / 2 - 0.05, yC - 0.18, 0); root.add(boca);
  const tM = resina(0x9a7048, { rough: 0.35 });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, tt = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), tM);
    tt.position.set(0.04, Math.cos(a) * 0.17, Math.sin(a) * 0.17); tt.rotation.set(a, 0, -Math.PI / 2 + 0.5); boca.add(tt);
  }

  // ----- raio-x: árvore respiratória + brilho do veneno -----
  const xr = new THREE.Group(); xr.visible = false; root.add(xr);
  const arvM = new THREE.MeshPhysicalMaterial({ color: 0xffb08a, emissive: 0xd9822b, emissiveIntensity: 0.6, roughness: 0.3, transparent: true, opacity: 0.9, clearcoat: 1 });
  const ramos = [];
  const tronco = (pts, rad) => { const c = new THREE.CatmullRomCurve3(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 24, rad, 8), arvM); xr.add(m); ramos.push(c); return c; };
  const base = V(-C / 2 + 0.1, yC, 0);
  for (const s of [-1, 1]) {
    const pts = [base, V(-C / 2 + 0.6, yC + 0.02, s * 0.12), V(-0.4, yC + 0.12, s * 0.3), V(0.6, yC + 0.15, s * 0.34), V(1.2, yC + 0.12, s * 0.25)];
    const tc = tronco(pts, 0.05);
    for (let k = 1; k <= 7; k++) {
      const u = 0.15 + k * 0.11, a = tc.getPointAt(u);
      for (const up of [-1, 1]) {
        const b = [a, a.clone().add(V(0.12, up * 0.16, s * 0.1)), a.clone().add(V(0.25, up * 0.3, s * (0.12 + 0.06 * k / 7)))];
        tronco(b, 0.025);
        const bb = b[2]; tronco([bb, bb.clone().add(V(0.1, up * 0.08, s * 0.08))], 0.014);
      }
    }
  }
  const glowM = new THREE.MeshBasicMaterial({ color: 0x7dff6a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), glowM); glow.scale.set(C * 0.42, R * 0.55, R * 0.7); glow.position.set(0, yC + 0.05, 0); xr.add(glow);
  // gotinhas de água (entram e saem pela cloaca seguindo os troncos)
  const nA = 120, aG = new THREE.BufferGeometry(), aP = new Float32Array(nA * 3); aG.setAttribute('position', new THREE.BufferAttribute(aP, 3));
  const agua = new THREE.Points(aG, new THREE.PointsMaterial({ color: 0x5fb8e8, size: 0.03, map: softTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  agua.frustumCulled = false; xr.add(agua);
  agua.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, 12.0);\n#include <fog_vertex>'); };
  const aD = Array.from({ length: nA }, () => [r(), r() < 0.5 ? 0 : 1, (r() - 0.5) * 0.06, (r() - 0.5) * 0.06]);

  let xk = 0;
  function setRaioX(k, { verde = 0, gotas = false } = {}) {
    xk = k; xr.visible = k > 0.01; agua.visible = gotas;
    if (mat.transparent !== k > 0.01) { mat.transparent = k > 0.01; mat.needsUpdate = true; } mat.opacity = 1 - 0.78 * k; mat.depthWrite = k < 0.5; body.renderOrder = k > 0.01 ? 5 : 0;
    pap.visible = k < 0.5;
    arvM.opacity = 0.9 * k;
    arvM.emissive.setHex(0xd9822b).lerp(new THREE.Color(0x4cff4a), verde); arvM.color.setHex(0xffb08a).lerp(new THREE.Color(0x9aff8a), verde);
    glowM.opacity = 0.1 * verde * k;
    mat.color.setHex(0xffffff).lerp(new THREE.Color(0xa8ffa0), verde * 0.6);
    mat.emissive = new THREE.Color(0x000000).lerp(new THREE.Color(0x1f6a18), verde * 0.8);
  }
  // abre = 0..1 (abertura da cloaca); infla = 0..1 (corpo enche)
  function update(t, { abre = 0, infla = abre, vol = abre } = {}) {
    const s = 0.75 + 0.75 * abre;
    furo.scale.setScalar(0.4 + 0.9 * abre); anel.scale.set(s, s, 1);
    body.scale.set(1, 1 + 0.035 * infla, 1 + 0.045 * infla);
    boca.children.forEach((c, i) => { c.rotation.z = -Math.PI / 2 + 0.5 + 0.15 * Math.sin(t * 1.5 + i); });
    if (xr.visible) {
      // a água vai e volta junto com o volume (vol) da respiração
      for (let i = 0; i < nA; i++) {
        const d = aD[i], c = ramos[d[1] ? 0 : Math.floor(ramos.length / 2)];
        const u = ((d[0] + 0.12 * t + 0.35 * vol) % 1 + 1) % 1;
        let q;
        if (u < 0.25) { const k = u / 0.25; q = base.clone().add(V(-1.4 * (1 - k), (d[2]) * 4, d[3] * 4)); }
        else q = c.getPointAt((u - 0.25) / 0.75).add(V(0, d[2], d[3]));
        aP[i * 3] = q.x; aP[i * 3 + 1] = q.y; aP[i * 3 + 2] = q.z;
      }
      aG.attributes.position.needsUpdate = true;
      agua.material.opacity = 0.6 * xk;
    }
  }
  update(0);
  return {
    root, update, setRaioX, body, C, R,
    // ponto do bumbum (mundo) e direção pra fora (mundo)
    cloacaW: () => { root.updateMatrixWorld(true); return cloaca.getWorldPosition(new THREE.Vector3()); },
    foraW: () => V(-1, 0, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())),
  };
}

// põe o peixe na porta: `fora` = quanto do peixe (em un., da ponta do focinho) está pra fora da cloaca.
// O peixe olha pra fora, cauda pra dentro. ang = inclinação pra cima (rad).
export function naPorta(f, P, fora, { ang = 0.12, lado = 0 } = {}) {
  const c = P.cloacaW(), d = P.foraW();
  const yaw = Math.atan2(-d.z, d.x);
  f.root.rotation.set(0, yaw + lado, 0);
  f.root.rotateZ(ang);
  const dir = V(Math.cos(ang) * d.x, Math.sin(ang), Math.cos(ang) * d.z).normalize();
  f.root.position.copy(c).addScaledVector(dir, fora);
}

// ---------------- figurantes ----------------
// peixe comum (donzela/peixe-de-recife): oval com cauda e nadadeiras. comprimento ~ tam.
export function makePeixeComum({ cor = 0xF5B81C, tam = 1.2, escuro = false, seed = 2 } = {}) {
  const root = new THREE.Group();
  const mat = escuro ? new THREE.MeshBasicMaterial({ color: 0x0a2228, fog: true }) : resina(cor, { rough: 0.3, brilho: 0xffd080 });
  const corpo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), mat); corpo.scale.set(1, 0.62, 0.26); root.add(corpo);
  const caudaG = new THREE.Group(); caudaG.position.x = -0.45; root.add(caudaG);
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(-0.35, 0.25); sh.quadraticCurveTo(-0.28, 0, -0.35, -0.25); sh.lineTo(0, 0);
  const cauda = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat); cauda.material.side = THREE.DoubleSide; caudaG.add(cauda);
  const dor = new THREE.Shape(); dor.moveTo(0.25, 0); dor.quadraticCurveTo(0, 0.22, -0.32, 0.05); dor.lineTo(-0.3, 0); dor.lineTo(0.25, 0);
  const d1 = new THREE.Mesh(new THREE.ShapeGeometry(dor), mat); d1.position.y = 0.27; root.add(d1);
  const d2 = new THREE.Mesh(new THREE.ShapeGeometry(dor), mat); d2.position.y = -0.27; d2.scale.set(0.6, -0.7, 1); root.add(d2);
  const eyes = [];
  if (!escuro) {
    for (const s of [-1, 1]) { const e = olho(0.075); e.position.set(0.3, 0.07, s * 0.1); e.rotation.y = s > 0 ? -0.7 : Math.PI + 0.7; root.add(e); eyes.push(e); }
    const faixa = new THREE.Mesh(new THREE.SphereGeometry(0.502, 24, 16, 0, Math.PI * 2, 0, Math.PI), resina(0xfff3dc, { rough: 0.3 }));
    faixa.scale.set(0.12, 0.62, 0.265); faixa.position.x = 0.05; root.add(faixa);
  }
  root.scale.setScalar(tam);
  const ph = seed * 2.1;
  return { root, eyes, update(t, { amp = 1, freq = 9, tonto = 0 } = {}) {
    caudaG.rotation.y = 0.45 * amp * Math.sin(t * freq + ph);
    root.children[0].rotation.y = 0.05 * amp * Math.sin(t * freq + ph + 1);
    eyes.forEach((e, i) => { e.rotation.z = tonto * t * 9 * (i ? 1 : -1); e.scale.set(1, 1 - 0.5 * tonto, 1); });
  } };
}

// pelotinha de cocô
export function makeCoco() {
  return new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), resina(0x7a3420, { rough: 0.5 }));
}
