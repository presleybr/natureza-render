// EP02 FINAL — "Na Pele do Bicho": a mãe polvo (Graneledone boreopacifica). Planos do roteiro.md.
// Escala: 1 unidade = 10 cm. Cada plano é construído do zero ao entrar e descartado ao sair;
// update(lt, t) depende só do tempo. Tempos = audio/vo.words.json (voz já com pausas e atempo).
import * as THREE from 'three';
import { makeOctopus } from './octopus.js';
import { seaStage, seaFloor, rock, cliff, marineSnow, lightRay, eggCluster, makeROV, makeCrab, makeShrimp, softTex } from './deepsea.js';
import { rng } from './soil.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { makeDrop, reliefCard, PAL } from './gota.js';
import { maoPegada } from './marcas.js';

const sm = smooth;
const ROCK_H = 1.15; // altura do topo da pedra (onde ficam os ovos)

// ---------------- helpers ----------------
function integ(f, t, dt = 1 / 60) { let s = 0; for (let x = 0; x < t - 1e-9; x += dt) { const h = Math.min(dt, t - x); s += f(x + h / 2) * h; } return s; }
export function bgPlane({ glowPos = [-0.35, 0.1], glow = 0.35, base = PAL.toca, warm = 0x8a4a1c } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { cBase: { value: new THREE.Color(base) }, cWarm: { value: new THREE.Color(warm) }, gp: { value: new THREE.Vector2(...glowPos) }, g: { value: glow } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 cBase, cWarm; uniform vec2 gp; uniform float g; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float d = length((p - gp) * vec2(0.8, 1.0));
        vec3 c = mix(cBase, cWarm, g * exp(-d * d * 5.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    depthWrite: false, toneMapped: false,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
}
// pedra de topo achatado com o cacho de ovos e a mãe por cima
function rockSet(scene, { seed = 7, eggs = true, mom = true, rockR = 2.3 } = {}) {
  const rk = rock({ r: rockR, seed, squash: [1.25, 0.5, 1.05], color: 0x7a6658 });
  // achata o topo (platô onde ela fica)
  const p = rk.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > ROCK_H) p.setY(i, ROCK_H + (y - ROCK_H) * 0.12); }
  rk.geometry.computeVertexNormals();
  scene.add(rk);
  const base = new THREE.Group(); base.position.set(0, ROCK_H - 0.02, 0); scene.add(base);
  let cl = null, o = null;
  if (eggs) { cl = eggCluster({ n: 160, R: 1.1, len: 0.46 }); base.add(cl.group); }
  if (mom) { o = makeOctopus({ seed: 3 }); o.root.position.y = 0.24; base.add(o.root); }
  return { rk, base, cl, o };
}
// pose de choco padrão
function brood(o, t, x = {}) {
  o.update({ t, spread: 1, web: 0.5, floorY: -0.24, tilt: 1, ...x });
}
const W = (obj, x, y, z) => obj.localToWorld(V(x, y, z));
function seaBits(scene, { snow = 1400, box = [16, 12, 16], ray = true, rayPos = [0.4, 13, -0.6], rayK = 0.32 } = {}) {
  const sn = marineSnow({ n: snow, box, size: 0.07 });
  scene.add(sn.obj);
  let lr = null;
  if (ray) { lr = lightRay({ len: 16, r0: 0.35, r1: 1.8, strength: rayK * 0.3 }); lr.position.set(...rayPos); lr.rotation.z = 0.12; scene.add(lr); }
  // brilho âmbar suave no chão (a presença da narradora)
  const pool = new THREE.PointLight(0xffa640, 1.4, 7, 1.8); pool.position.set(rayPos[0] - 0.4, 3.2, rayPos[2] + 0.4); scene.add(pool);
  return { sn, lr, pool };
}

// =====================================================================================
// S01 (0–5,19) GANCHO: já no 1º quadro, a mãe polvo abraçada aos ovos, luz fria de cima + contraluz âmbar.
// 0–3,19 "Quatro anos e meio sem soltar seus ovos." · 3,19–5,19 "E ninguém nunca te viu comer." (close no olho)
function sGancho({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [4, 20] });
  const hAt = seaFloor(scene, { size: 60, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { rayPos: [0.2, 13, -0.2], rayK: 0.38 });
  const spot = new THREE.SpotLight(0xd8efff, 45, 22, 0.55, 0.7, 1.5); spot.position.set(2.5, 8, 5); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024);
  spot.target.position.set(0, ROCK_H, 0); scene.add(spot, spot.target);
  const c = cam(32);
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 3, { age: 0, eye: 0 });
      R.cl.update({ t, sway: 1 });
      B.sn.update(t + 10, V(0, 0, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      let cp, lk, fo, ap;
      if (t < 3.19) { // 3/4 de cima, aproximando devagar
        const k = easeOut(range(t, 0, 3.19));
        cp = V(lerp(3.0, 2.1, k), ROCK_H + lerp(2.9, 2.2, k), lerp(4.6, 3.4, k)); lk = V(0, ROCK_H + 0.55, 0.25);
        fo = R.o.eyeW(0); ap = 0.03;
      } else { // close no olho, gira um pouco
        const u = t - 3.19, k = easeInOut(range(u, 0, 2.0));
        const e = R.o.eyeW(0);
        cp = V(e.x + lerp(0.95, 0.7, k), e.y + lerp(0.25, 0.35, k), e.z + lerp(1.15, 1.25, k)); lk = V(e.x - 0.25, e.y - 0.1, e.z - 0.2);
        fo = e; ap = 0.06;
      }
      const sh = shake(t, 0.6, 2);
      place(c, [cp.x + sh[0], cp.y + sh[1], cp.z], [lk.x, lk.y, lk.z]);
      return {
        dof: { focus: c.position.distanceTo(fo), aperture: ap, maxblur: 0.014 }, warm: 0.25, bloom: 0.45, vig: 0.55, exposure: 1.2,
        flash: 0.22 * (1 - sm(range(t, 0, 0.3))),
        pts: { ovos: W(R.base, 0.85, 0.18, 0.55), olho: R.o.eyeW(0) },
      };
    },
  };
}

// S02 (5,19–10,42) "Hoje você não é gente. Você é uma mãe polvo, no fundo do mar." — órbita larga, raio dourado.
function sMae({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [5, 26] });
  seaFloor(scene, { size: 80, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { rayK: 0.45 });
  // pedras de fundo
  for (const [x, z, r, s] of [[-7, -9, 2.6, 11], [8, -12, 3.4, 12], [-12, -3, 2, 14], [11, 2, 1.6, 15]]) { const k = rock({ r, seed: s, color: 0x5a4a42 }); k.position.set(x, 0.2, z); scene.add(k); }
  const c = cam(34);
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 8, { age: 0 });
      R.cl.update({ t: t + 5, sway: 1 });
      B.sn.update(t + 20, V(0, 0, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const a = kf(t, [[0, -0.55], [5.23, 0.35]], easeInOut);
      const Rr = kf(t, [[0, 7.2], [5.23, 6.0]], easeInOut), h = kf(t, [[0, 3.2], [5.23, 2.4]], easeInOut);
      const tg = V(0, ROCK_H + 0.45, 0);
      place(c, [Math.sin(a) * Rr, ROCK_H + h, Math.cos(a) * Rr], [tg.x, tg.y + 0.4, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.012, maxblur: 0.012 }, warm: 0.25, bloom: 0.5, vig: 0.55, exposure: 1.2, pts: { manto: R.o.mantleW() } };
    },
  };
}

// S03 (10,42–17,24) "quase 1.400 m de fundo. Ali, a luz do sol não chega." — plongée enorme junto ao paredão
// + régua de profundidade (HTML) à direita.
function sFundo({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [14, 120], fogC: 0x041014 });
  seaFloor(scene, { size: 160, seg: 200, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { snow: 2600, box: [40, 60, 40], rayK: 0.3 });
  const cl = cliff({ w: 120, h: 160 }); cl.position.set(0, 70, -9); scene.add(cl);
  const c = cam(38); c.far = 400; c.near = 0.3;
  const RX = 628, RT = 250, RB = 900, mToY = m => RT + (RB - RT) * m / 1400;
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 13, {});
      R.cl.update({ t, sway: 1 });
      B.sn.update(t + 30, V(0, 8, 0), { speed: 0.3 });
      scene.updateMatrixWorld(true);
      const up = easeInOut(range(t, 0.2, 6.6));
      const cp = V(lerp(1.5, 4, up), ROCK_H + lerp(3.5, 46, up), lerp(5.5, 16, up));
      const lk = V(0, ROCK_H + lerp(0.4, 0, up), lerp(0, -1, up));
      place(c, [cp.x, cp.y, cp.z], [lk.x, lk.y, lk.z]);
      // régua
      const ap = sm(range(t, 0.1, 0.5));
      const mk = easeInOut(range(t, 0.3, 3.4)), depth = Math.round(1397 * mk);
      const dark = sm(range(t, 4.6, 5.2));
      let h = `<div style="position:absolute;left:${RX - 16}px;top:${RT}px;width:32px;height:${RB - RT}px;border-radius:16px;opacity:${ap};
        background:linear-gradient(#9fd8e6 0%, #3c8aa0 ${100 * 200 / 1400}%, #0d2b33 ${100 * 600 / 1400}%, #000 ${100 * 1000 / 1400}%, #000 100%);box-shadow:0 0 0 3px #FFF3DC,0 0 0 6px #24150E"></div>`;
      for (const m of [0, 500, 1000]) h += `<div class="ink" style="left:${RX - 132}px;top:${mToY(m) - 16}px;font-size:26px;width:100px;text-align:right;opacity:${ap}">${m === 1000 ? '1.000' : m} m</div><div style="position:absolute;left:${RX - 26}px;top:${mToY(m) - 2}px;width:14px;height:4px;background:#FFF3DC;opacity:${ap}"></div>`;
      // linha "sem luz do sol" em 1.000 m
      if (dark > 0) h += `<div style="position:absolute;left:${RX - 250}px;top:${mToY(1000) - 2}px;width:${240 * dark}px;height:0;border-top:4px dashed #F5B81C"></div>`;
      // marcador (ela) descendo até 1.397 m
      const y = mToY(1397 * mk);
      h += `<div style="position:absolute;left:${RX - 15}px;top:${y - 15}px;width:30px;height:30px;border-radius:50%;background:#F5B81C;box-shadow:0 0 0 4px #24150E,0 0 22px #F5B81C;opacity:${ap}"></div>`;
      h += `<div class="ink" style="left:${RX - 210}px;top:${y - 26}px;font-size:40px;color:#F5B81C;width:180px;text-align:right;opacity:${ap}">${depth.toLocaleString('pt-BR')} m</div>`;
      return {
        html: h, dof: { focus: c.position.distanceTo(V(0, ROCK_H, 0)), aperture: 0.002, maxblur: 0.01 }, warm: 0.25, bloom: 0.5, vig: 0.6, exposure: 1.25 - 0.25 * up,
        pts: { luz: W(c, 0, 0, -3) },
      };
    },
  };
}

// S04 (17,24–19,52) "A água tem uns três graus." — close na pele com neve marinha + termômetro (HTML).
function sFrio({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [3, 16] });
  seaFloor(scene, { size: 40, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { snow: 1800, box: [8, 6, 8], rayK: 0.3 });
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 17, {});
      R.cl.update({ t, sway: 1 });
      B.sn.update(t + 40, V(0, ROCK_H, 0), { speed: 0.2 });
      scene.updateMatrixWorld(true);
      const m = R.o.mantleW();
      const k = easeInOut(range(t, 0, 2.28));
      place(c, [m.x + lerp(-1.9, -1.5, k), m.y + lerp(0.2, 0.45, k), m.z + lerp(2.3, 2.0, k)], [m.x + 0.4, m.y - 0.35, m.z]);
      // termômetro
      const ap = sm(range(t, 0.05, 0.3));
      const X = 120, TOP = 300, BOT = 760, cToY = cv => BOT - (BOT - TOP) * cv / 20;
      const lvl = 3 * easeOut(range(t, 0.25, 1.2));
      let h = `<div style="position:absolute;left:${X - 22}px;top:${TOP - 20}px;width:44px;height:${BOT - TOP + 40}px;border-radius:22px;background:#FFF3DC;box-shadow:0 0 0 5px #24150E;opacity:${ap}"></div>`;
      h += `<div style="position:absolute;left:${X - 42}px;top:${BOT - 8}px;width:84px;height:84px;border-radius:50%;background:#7fd0ec;box-shadow:0 0 0 5px #24150E,inset 0 0 0 7px #FFF3DC;opacity:${ap}"></div>`;
      h += `<div style="position:absolute;left:${X - 11}px;top:${cToY(lvl)}px;width:22px;height:${BOT - cToY(lvl) + 20}px;border-radius:11px;background:#7fd0ec;opacity:${ap}"></div>`;
      for (const cv of [0, 10, 20]) h += `<div class="ink" style="left:${X + 34}px;top:${cToY(cv) - 16}px;font-size:26px;opacity:${ap}">${cv} °C</div>`;
      if (t > 1.0) { const s = 1 + 0.15 * Math.sin(Math.min(1, (t - 1.0) / 0.3) * Math.PI); h += `<div class="ink" style="left:${X + 60}px;top:${cToY(3) - 44}px;font-size:76px;color:#F5B81C;transform:scale(${s});transform-origin:0 50%">3 °C</div>`; }
      return { html: h, dof: { focus: c.position.distanceTo(m), aperture: 0.05, maxblur: 0.016 }, warm: 0.25, bloom: 0.45, vig: 0.55, exposure: 1.25 };
    },
  };
}

// S05 (19,52–25,98) postura: acha a pedra (rasteja), cola uns 160 ovos (aparecem um a um), cobre com o corpo.
function sPostura({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [4, 20] });
  seaFloor(scene, { size: 60, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { rayK: 0.4 });
  const c = cam(32);
  return {
    scene, camera: c,
    update(t) {
      // 0–1,58 rasteja pelo topo da pedra; 1,58–4,16 ovos aparecem (ela erguida); 4,16–6,46 abaixa e cobre
      const go = easeInOut(range(t, 0, 1.5));
      const lay = range(t, 1.6, 4.0);
      const cover = easeInOut(range(t, 4.16, 5.6));
      const rise = lerp(0.15, 0.95, sm(range(t, 1.2, 1.8))) * (1 - cover) + 0.34 * cover;
      R.o.root.position.set(lerp(-1.6, 0, go), rise, lerp(0.9, 0, go));
      R.o.root.rotation.y = lerp(0.9, 0, go);
      const crawl = 1 - sm(range(t, 1.1, 1.8));
      R.o.update({ t: t + 21, crawl, spread: lerp(0.35, 1, cover), web: lerp(0.3, 0.44, cover), floorY: -rise, reach: lerp(0.9, 1, cover), tilt: 1, rise: 0 });
      R.cl.update({ laid: t < 1.6 ? 0 : lay, t, sway: 1 });
      B.sn.update(t + 50, V(0, 0, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const k = easeInOut(range(t, 0, 6.46));
      const op = R.o.root.getWorldPosition(V(0, 0, 0));
      const tg = V(lerp(op.x * 0.8, 0, sm(range(t, 1.2, 2.2))), ROCK_H + 0.5, lerp(op.z * 0.8, 0.1, sm(range(t, 1.2, 2.2))));
      place(c, [lerp(3.6, 3.3, k), ROCK_H + lerp(2.0, 1.6, k), lerp(5.4, 4.4, k)], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.014 }, warm: 0.25, bloom: 0.45, vig: 0.5, exposure: 1.25, pts: { ovos: W(R.base, 0.7, 0.2, 0.75), pedra: W(R.base, 0.45, 0.05, 0.95), corpo: R.o.mantleW() } };
    },
  };
}

// S06 (25,98–29,37) "Um robô submarino te visita dezoito vezes." — ROV desce com os faróis.
function sROV({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [8, 40] });
  seaFloor(scene, { size: 90, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { box: [30, 20, 30], rayK: 0.3 });
  const rov = makeROV(); rov.group.scale.setScalar(1.6); scene.add(rov.group);
  rov.spot.intensity = 0;
  const c = cam(36); c.far = 300; c.near = 0.1;
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 26, {});
      R.cl.update({ t, sway: 1 });
      B.sn.update(t + 60, V(0, 4, 0), { speed: 0.22 });
      const d = easeOut(range(t, 0, 2.4));
      rov.group.position.set(2.6, ROCK_H + lerp(8, 3.4, d) + Math.sin(t * 1.3) * 0.06, -3.6);
      rov.group.rotation.set(0.22, -0.62, 0);
      const on = sm(range(t, 0.6, 1.0));
      rov.spot.intensity = 160 * on; rov.spot.distance = 30; rov.spot.angle = 0.45;
      rov.target.position.set(0, -2.4, 3.2);
      for (const l of rov.lamps) l.material.color.setScalar(0.3 + 0.7 * on);
      scene.updateMatrixWorld(true);
      const k = easeInOut(range(t, 0, 3.39));
      const tg = V(0.9, ROCK_H + lerp(2.6, 1.9, k), -0.6);
      place(c, [lerp(-3.6, -4.0, k), ROCK_H + lerp(0.9, 1.1, k), lerp(7.2, 6.6, k)], [tg.x, tg.y, tg.z]);
      // contador de visitas
      const n = t < 2.3 ? 0 : Math.min(18, 1 + Math.floor((t - 2.3) / 0.055));
      const html = n ? `<div class="ink" style="left:0;right:0;top:300px;text-align:center;font-size:130px;color:#F5B81C;-webkit-text-stroke:11px #24150E">${n}<span style="font-size:44px;color:#FFF3DC"> VISITAS</span></div>` : '';
      return { html, dof: { focus: c.position.distanceTo(tg), aperture: 0.004, maxblur: 0.01 }, warm: 0.25, bloom: 0.55, vig: 0.55, exposure: 1.15, pts: { rov: W(rov.group, 0, 1.3, 0) } };
    },
  };
}

// S07 (29,37–31,37) "Quem chega perto, você empurra." — caranguejo chega, ela levanta um braço e empurra; camarão passa.
function sEmpurra({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [3, 18] });
  seaFloor(scene, { size: 40, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { box: [10, 8, 10], rayK: 0.35 });
  const crab = makeCrab(); crab.group.scale.setScalar(0.85); scene.add(crab.group);
  const shrimp = makeShrimp(); shrimp.group.scale.setScalar(1.2); // (camarão ficou fora do quadro: não entra na cena)
  const spot = new THREE.SpotLight(0xd8efff, 40, 20, 0.6, 0.7, 1.5); spot.position.set(3, 7, 5); spot.castShadow = true; spot.target.position.set(1, ROCK_H, 1); scene.add(spot, spot.target);
  const c = cam(32);
  // braço que aponta pro caranguejo
  const AZ = Math.atan2(2.4, 1.5);
  let best = 0, bd = 9; R.o.armData.forEach((a, i) => { let d = Math.abs(Math.atan2(Math.sin(a.az - AZ), Math.cos(a.az - AZ))); if (d < bd) { bd = d; best = i; } });
  return {
    scene, camera: c,
    update(t) {
      // caranguejo vem até t=0,7, leva o empurrão em 0,9–1,3, volta
      const inC = easeOut(range(t, 0, 0.75)), back = easeOut(range(t, 0.95, 1.8));
      const dist = lerp(3.6, 2.15, inC) + 1.5 * back;
      crab.group.position.set(Math.sin(AZ) * dist, ROCK_H - 0.02, Math.cos(AZ) * dist);
      crab.group.rotation.y = AZ + Math.PI + back * 0.6;
      crab.update(t, 1 - 0.7 * range(t, 0.7, 0.9) + back);
      const pk = sm(range(t, 0.45, 0.95)) * (1 - sm(range(t, 1.5, 2.0)));
      brood(R.o, t + 29, { push: { arm: best, k: pk, dir: [Math.sin(AZ), Math.cos(AZ)] } });
      R.cl.update({ t, sway: 1 });
      shrimp.group.position.set(lerp(1.2, 2.0, t / 2), ROCK_H + 1.5 + Math.sin(t * 2) * 0.05, lerp(3.0, 3.3, t / 2)); shrimp.group.rotation.y = Math.PI / 2 + 0.5; shrimp.update(t, 0.35);
      B.sn.update(t + 70, V(0, ROCK_H, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const tg = V(0.9, ROCK_H + 0.45, 1.0);
      place(c, [lerp(5.8, 5.4, t / 2), ROCK_H + 2.0, lerp(4.6, 4.2, t / 2)], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.014 }, warm: 0.25, bloom: 0.45, vig: 0.5, exposure: 1.25, pts: { crab: W(crab.group, 0, 0.6, 0), shrimp: W(shrimp.group, 0, 0.1, 0) } };
    },
  };
}

// S08 (31,37–34,45) "Te oferecem caranguejo. Você nem liga." — a garra do ROV oferece um pedaço; ela não se mexe.
function crabBit() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xe0582a, roughness: 0.3, clearcoat: 1 });
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.4, 4, 10), m); g.add(a);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), m); pin.scale.set(0.8, 1.4, 0.7); pin.position.y = -0.38; g.add(pin);
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 8), m); f.position.set(0.08, -0.6, 0); f.rotation.z = 0.3; g.add(f);
  return g;
}
function sOferta({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [3, 18] });
  seaFloor(scene, { size: 40, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { box: [10, 8, 10], rayK: 0.35 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa4a8, roughness: 0.3, metalness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.5, metalness: 0.4 });
  const arm = new THREE.Group(); scene.add(arm);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6, 12), metal); rod.position.y = 3; rod.castShadow = true;
  const rodG = new THREE.Group(); rodG.add(rod); rodG.rotation.set(-0.25, 0, -0.42); arm.add(rodG);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 14), dark); arm.add(wrist);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.07), dark); f.position.set(sx * 0.07, -0.15, 0); f.rotation.z = sx * 0.2; arm.add(f); }
  const bit = crabBit(); bit.scale.setScalar(0.5); bit.position.set(0, -0.22, 0); bit.rotation.z = 0.3; arm.add(bit);
  const lamp = new THREE.SpotLight(0xdff2ff, 70, 25, 0.5, 0.7, 1.5); lamp.position.set(3, 6, 5); lamp.castShadow = true; lamp.target.position.set(0.4, ROCK_H + 0.6, 0.6); scene.add(lamp, lamp.target);
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      brood(R.o, t + 31, {});
      R.cl.update({ t, sway: 1 });
      const r = easeInOut(range(t, 0.0, 1.2));
      arm.position.set(lerp(2.8, 1.3, r) + Math.sin(t * 1.3) * 0.02, ROCK_H + lerp(3.2, 1.25, r), lerp(1.8, 1.45, r));
      B.sn.update(t + 80, V(0, ROCK_H, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const e = R.o.eyeW(0);
      const tg = V(0.55, ROCK_H + 0.9, 0.8);
      place(c, [lerp(3.6, 3.3, t / 3), ROCK_H + 1.5, lerp(3.8, 3.5, t / 3)], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(e), aperture: 0.025, maxblur: 0.012 }, warm: 0.25, bloom: 0.45, vig: 0.5, exposure: 1.2, pts: { bit: bit.localToWorld(V(0, -0.3, 0)), olho: e } };
    },
  };
}

// S09 (34,45–35,8) corte seco pro Escuro-Toca.
function sSoQue() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
  const c = cam(30); c.position.set(0, 0, 5);
  return { scene, camera: c, update: () => (c.position.set(0, 0, 5), c.quaternion.identity(), { dark: 1, noCaption: true, vig: 0, bloom: 0 }) };
}

// S10 (35,8–44,34) time-lapse: mesma polvo, mesmo enquadramento; roxo -> quase branco, olhos turvos, manto murcha.
// Neve marinha acelerada marca o tempo; datas mai/2007 -> set/2011 (fonte 4.1).
const MES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
function sTempo({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [3, 18] });
  seaFloor(scene, { size: 40, flat: [[0, 0, 4]] });
  const R = rockSet(scene);
  const B = seaBits(scene, { box: [10, 8, 10], rayK: 0.38 });
  const spot = new THREE.SpotLight(0xd8efff, 35, 20, 0.6, 0.7, 1.5); spot.position.set(2.5, 7, 5); spot.castShadow = true; spot.target.position.set(0, ROCK_H, 0); scene.add(spot, spot.target);
  const c = cam(30);
  const T0 = 35.8;
  return {
    scene, camera: c,
    update(t, tA) {
      const age = easeInOut(range(tA, 36.0, 43.6)) * 0.85 + 0.15 * sm(range(tA, 42.9, 44.0));
      const eye = sm(range(tA, 40.7, 42.4));
      // tempo acelerado: braços quase parados, neve rápida
      const s = integ(x => 1 + 9 * sm(range(x, 0.3, 1.0)) * (1 - sm(range(x, 7.9, 8.5))), t);
      brood(R.o, 30 + t * 0.4, { age, eye, tilt: 1 + 0.15 * age });
      R.cl.update({ t: s * 0.3, sway: 1, grow: lerp(0.6, 1, age), embryo: sm(range(tA, 39, 43)) });
      B.sn.update(s + 90, V(0, ROCK_H, 0), { speed: 0.25, streak: 0.4 * sm(range(t, 0.3, 1)) });
      scene.updateMatrixWorld(true);
      const m = R.o.mantleW();
      const tg = V(0.1, ROCK_H + 0.75, 0.25);
      place(c, [2.2 + 0.1 * Math.sin(t * 0.2), ROCK_H + 1.65, 3.3], [tg.x, tg.y, tg.z]);
      // data
      const mi = Math.min(52, Math.floor(52 * range(tA, 36.0, 43.97)));
      const mm = (4 + mi) % 12, yy = 2007 + Math.floor((4 + mi) / 12);
      const html = `<div class="ink" style="left:0;right:0;top:215px;text-align:center;font-size:46px;color:#F5B81C">${MES[mm]} ${yy}</div>`;
      return { html, dof: { focus: c.position.distanceTo(tg), aperture: 0.02, maxblur: 0.012 }, warm: 0.25, bloom: 0.45, vig: 0.55, exposure: 1.2, pts: { manto: m, olho: R.o.eyeW(0) } };
    },
  };
}

// S11 (44,34–50,23) "Guarda esse número: 53 meses. Quatro anos e meio, sem soltar." — calendário mai/2007–set/2011.
function sNumero({ makeStage, renderer }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
  const c = new THREE.PerspectiveCamera(30, 720 / 1280, 0.1, 100); c.position.set(0, 0, 8); c.lookAt(0, 0, 0);
  const bg = bgPlane({ glowPos: [0.0, 0.12], glow: 0.42 }); bg.scale.set(12, 22, 1); bg.position.z = -4; scene.add(bg);
  const hand = reliefCard(maoPegada, { size: 1.3, depth: 0.1, color: PAL.terra, rough: 0.22, cc: 1, emissive: 0x3c1306 });
  const d = makeDrop(renderer, { fat: 1.1, content: hand }); hand.position.set(0.03, 0.06, 0);
  scene.add(d.group);
  const key = new THREE.DirectionalLight(0xffb067, 2.2); key.position.set(-5, 2.5, 3); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.6));
  const hh = 8 * Math.tan(15 * Math.PI / 180), hw = hh * 720 / 1280;
  const toW = (px, py) => V((px / 720 * 2 - 1) * hw, (1 - py / 1280 * 2) * hh, 0);
  // grade: linhas = anos 2007..2011, colunas = meses; acende de mai/2007 a set/2011 (53 meses)
  const CX = 168, CY = 560, CS = 38, GAP = 6;
  const cells = [];
  for (let y = 2007; y <= 2011; y++) for (let m = 0; m < 12; m++) { const idx = (y - 2007) * 12 + m - 4; if (idx >= 0 && idx < 53) cells.push([y - 2007, m, idx]); }
  return {
    scene, camera: c,
    update(t, tA, opt = {}) {
      c.position.set(0, 0, 8); c.quaternion.identity(); c.lookAt(0, 0, 0);
      const g = clamp(t / 0.35), pop = g < 1 ? easeOut(g) * (1 + 0.25 * Math.sin(g * Math.PI)) : 1;
      d.group.position.copy(toW(622, 300)); d.group.scale.setScalar(0.21 * pop * (1 + 0.05 * Math.sin(t * 4)));
      d.group.rotation.set(0, -0.25 + 0.15 * Math.sin(t * 1.2), -0.06);
      // número conta junto com "cinquenta e três meses" (45,55 -> 47,0)
      const lit = easeOut(range(tA, 45.5, 47.2)) * 53;
      const show = tA >= 45.5, num = Math.round(lit);
      let h = '';
      const pn = show ? 1 + 0.12 * Math.sin(Math.min(1, (tA - 45.5) / 0.3) * Math.PI) : 0;
      if (show) h += `<div class="ink" style="left:0;right:0;top:250px;text-align:center;font-size:230px;line-height:.8;color:#F5B81C;-webkit-text-stroke:12px #24150E;transform:scale(${pn})">${num}</div><div class="ink" style="left:0;right:0;top:442px;text-align:center;font-size:44px">MESES</div>`;
      const ga = opt.noGrid ? 0 : sm(range(t, 0.15, 0.6));
      // cabeçalho dos meses
      ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].forEach((L, m) => { h += `<div class="ink" style="left:${CX + m * (CS + GAP)}px;width:${CS}px;text-align:center;top:${CY - 40}px;font-size:22px;-webkit-text-stroke:5px #24150E;opacity:${ga}">${L}</div>`; });
      for (let y = 0; y < 5; y++) h += `<div class="ink" style="left:${CX - 100}px;top:${CY + y * (CS + GAP) + 5}px;font-size:26px;-webkit-text-stroke:6px #24150E;opacity:${ga}">${2007 + y}</div>`;
      if (ga > 0) for (const [y, m, idx] of cells) {
        const on = lit > idx + 0.5;
        const p = on ? 1 + 0.25 * Math.sin(Math.min(1, (lit - idx - 0.5) / 1.5) * Math.PI) : 1;
        h += `<div style="position:absolute;left:${CX + m * (CS + GAP)}px;top:${CY + y * (CS + GAP)}px;width:${CS}px;height:${CS}px;border-radius:8px;opacity:${ga};transform:scale(${p});
          background:${on ? '#F5B81C' : 'rgba(255,243,220,.08)'};box-shadow:0 0 0 2px ${on ? '#24150E' : 'rgba(255,243,220,.35)'}${on ? ',0 0 14px rgba(245,184,28,.6)' : ''}"></div>`;
      }
      if (tA >= 47.6) { const s = 1 + 0.1 * Math.sin(Math.min(1, (tA - 47.6) / 0.3) * Math.PI); h += `<div class="ink" style="left:0;right:0;top:810px;text-align:center;font-size:52px;transform:scale(${s})">≈ <span class="y">4 ANOS E MEIO</span></div>`; }
      return { html: h, bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.35 };
    },
  };
}

// S12 (50,23–56,62) "Nenhum bicho foi visto chocando por tanto tempo. O recorde de polvo era de catorze meses." — barras.
function sRecorde({ makeStage, renderer }) {
  const base = sNumero({ makeStage, renderer });
  const BASE = 830, K = 8.6;
  return {
    scene: base.scene, camera: base.camera,
    update(t, tA) {
      base.camera.position.set(0, 0, 8); base.camera.quaternion.identity(); base.camera.lookAt(0, 0, 0);
      const r = base.update(0.5 + t, 0, { noGrid: true }); // reaproveita a gota pulsando (sem número nem grade)
      let h = '';
      const b53 = easeOut(range(tA, 50.4, 51.8)), b14 = easeOut(range(tA, 54.8, 55.8));
      const bar = (x, v, col, lab, val, a) => {
        const hgt = v * K;
        return `<div style="position:absolute;left:${x}px;top:${BASE - hgt}px;width:170px;height:${hgt}px;border-radius:18px 18px 6px 6px;background:${col};box-shadow:0 0 0 4px #24150E,0 0 24px ${col}55;opacity:${a}"></div>` +
          `<div class="ink" style="left:${x - 40}px;width:250px;text-align:center;top:${BASE + 14}px;font-size:30px;opacity:${a}">${lab}</div>` +
          (v > 0.5 ? `<div class="ink" style="left:${x - 40}px;width:250px;text-align:center;top:${BASE - hgt - 92}px;font-size:76px;color:${col}">${val}</div>` : '');
      };
      if (tA >= 54.6) h += bar(140, 14 * b14, '#C2562A', 'OUTRO POLVO', Math.round(14 * b14), sm(range(tA, 54.6, 54.9)));
      h += bar(410, 53 * b53, '#F5B81C', 'VOCÊ', Math.round(53 * b53), sm(range(tA, 50.3, 50.6)));
      if (tA >= 55.0) h += `<div class="ink" style="left:0;right:0;text-align:center;top:${BASE + 52}px;font-size:24px;-webkit-text-stroke:6px #24150E;opacity:.9">MESES CHOCANDO</div>`;
      return { ...r, html: h };
    },
  };
}

// S13 (56,62–61,44) "Um mês depois, a pedra está vazia. Só sobraram as cascas dos ovos." — farol do ROV, cascas balançando.
function sVazia({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [4, 20] });
  seaFloor(scene, { size: 60, flat: [[0, 0, 4]] });
  const R = rockSet(scene, { mom: false });
  const B = seaBits(scene, { rayK: 0.42 });
  const spot = new THREE.SpotLight(0xd8efff, 70, 24, 0.5, 0.7, 1.5); spot.position.set(3.5, 8, 6); spot.castShadow = true; spot.target.position.set(0, ROCK_H, 0); scene.add(spot, spot.target);
  const c = cam(32);
  return {
    scene, camera: c,
    update(t) {
      R.cl.update({ t, sway: 2.5, empty: 1 });
      B.sn.update(t + 110, V(0, 0, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const k = easeInOut(range(t, 0, 4.82));
      const tg = V(0, ROCK_H + 0.2, 0);
      place(c, [lerp(5.4, 4.2, k), ROCK_H + lerp(3.8, 3.0, k), lerp(6.6, 5.2, k)], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.03, maxblur: 0.014 }, warm: 0.25, bloom: 0.45, vig: 0.55, exposure: 1.25, pts: { cascas: W(R.base, 0.35, 0.3, 0.45) } };
    },
  };
}

// filhotes: polvinhos (mesma peça da mãe, pequenos, roxinhos) rastejando pra fora da pedra
function babies(parent, n = 4, seed = 5) {
  const r = rng(seed), list = [];
  for (let i = 0; i < n; i++) {
    const o = makeOctopus({ seed: 20 + i, len: 1.9 });
    o.root.scale.setScalar(0.26 + r() * 0.04);
    parent.add(o.root);
    list.push({ o, a: -0.6 + i * 0.45 + (r() - 0.5) * 0.2, ph: r() * 2, sp: 0.85 + r() * 0.3 });
  }
  return list;
}
function babyPos(b, s, hAt) {
  // sai do centro da pedra, desce a borda e segue pela areia
  const d = s * b.sp;
  const x = Math.sin(b.a) * (0.3 + d), z = Math.cos(b.a) * (0.3 + d);
  const rr = Math.hypot(x, z);
  const yRock = ROCK_H - 0.02 - Math.max(0, rr - 1.9) * 0.9;
  const y = Math.max(hAt(x, z) + 0.01, yRock);
  return [x, y, z];
}
// S14 (61,44–67,75) "Seus filhotes saíram prontinhos, como adultos em miniatura. E você não estava mais lá."
function sFilhotes({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [3, 18] });
  const hAt = seaFloor(scene, { size: 50, flat: [[0, 0, 4]] });
  const R = rockSet(scene, { mom: false });
  const B = seaBits(scene, { rayPos: [1.6, 13, 2.2], rayK: 0.5 });
  const bb = babies(scene, 4);
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      R.cl.update({ t, sway: 2.5, empty: 1 });
      bb.forEach((b, i) => {
        const s = Math.max(0, t * 0.32 - i * 0.12 + 0.35);
        const [x, y, z] = babyPos(b, s, hAt);
        b.o.root.position.set(x, y, z); b.o.root.rotation.y = b.a;
        b.o.update({ t: t + b.ph, crawl: 1, spread: 0.4, web: 0.3, floorY: -0.02, tilt: 0.9 });
      });
      B.sn.update(t + 130, V(0, 0, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const k = easeInOut(range(t, 0, 6.31));
      const f = bb[1].o.root.position;
      const tg = V(lerp(0.6, f.x, 0.7), ROCK_H + 0.1, lerp(1.4, f.z, 0.7));
      place(c, [tg.x + lerp(1.3, 2.4, k), tg.y + lerp(0.7, 1.4, k), tg.z + lerp(2.0, 3.2, k)], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(f), aperture: 0.04, maxblur: 0.016 }, warm: 0.25, bloom: 0.5, vig: 0.5, exposure: 1.25, pts: { filhote: W(bb[1].o.root, 0, 1.2, 0) } };
    },
  };
}
// S15 (67,75–72,74) "Os cientistas não viram o seu fim. Mãe polvo, em geral, só tem uma ninhada." — plano aberto subindo.
function sAberto({ makeStage }) {
  const scene = seaStage(makeStage, { fog: [8, 40] });
  const hAt = seaFloor(scene, { size: 90, flat: [[0, 0, 4]] });
  const R = rockSet(scene, { mom: false });
  const B = seaBits(scene, { box: [30, 20, 30], rayPos: [0.6, 15, 0.6], rayK: 0.55 });
  const bb = babies(scene, 4);
  const c = cam(34); c.far = 300; c.near = 0.1;
  return {
    scene, camera: c,
    update(t) {
      R.cl.update({ t, sway: 2.5, empty: 1 });
      bb.forEach((b, i) => {
        const s = Math.max(0, (t + 6.3) * 0.32 - i * 0.12 + 0.35);
        const [x, y, z] = babyPos(b, s, hAt);
        b.o.root.position.set(x, y, z); b.o.root.rotation.y = b.a;
        b.o.update({ t: t + b.ph, crawl: 1, spread: 0.4, web: 0.3, floorY: -0.02, tilt: 0.9 });
      });
      B.sn.update(t + 150, V(0, 4, 0), { speed: 0.22 });
      scene.updateMatrixWorld(true);
      const k = easeInOut(range(t, 0, 4.99));
      const tg = V(0.3, ROCK_H, 1.6);
      place(c, [lerp(4.5, 6.5, k), ROCK_H + lerp(3.2, 9, k), lerp(8, 12.5, k)], [tg.x, tg.y + lerp(0.3, 0, k), tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.004, maxblur: 0.01 }, warm: 0.25, bloom: 0.55, vig: 0.55, exposure: 1.25 };
    },
  };
}

// S16 (72,74–fim) um filhote parado na pedra, no raio dourado; "Pronto." (74,59) congela; a resina fecha numa gota; logo.
function sFinal({ makeStage, renderer }) {
  const F = seaStage(makeStage, { fog: [3, 18] });
  seaFloor(F, { size: 50, flat: [[0, 0, 4]] });
  const R = rockSet(F, { mom: false });
  const B = seaBits(F, { rayPos: [0.9, 13, 1.0], rayK: 0.6 });
  const baby = makeOctopus({ seed: 22, len: 1.9 }); baby.root.scale.setScalar(0.3);
  baby.root.position.set(1.0, ROCK_H - 0.02, 1.0); baby.root.rotation.y = 0.75; F.add(baby.root);
  const c = cam(30);
  const T_F = 1.85; // 74,59: "Pronto." — a cena congela
  function poseF(t) {
    R.cl.update({ t, sway: 2.5, empty: 1 });
    baby.update({ t: t + 3, crawl: 0.2, spread: 0.55, web: 0.32, floorY: -0.02, tilt: 0.85 });
    B.sn.update(t + 170, V(0, 0, 0), { speed: 0.2 });
    F.updateMatrixWorld(true);
    const a = baby.root.localToWorld(V(0, 0.6, 0));
    const k = easeInOut(range(t, 0, 1.8));
    place(c, [a.x + lerp(1.3, 1.05, k), a.y + lerp(0.55, 0.45, k), a.z + lerp(1.6, 1.3, k)], [a.x, a.y - 0.05, a.z]);
    return { dof: { focus: c.position.distanceTo(a), aperture: 0.045, maxblur: 0.016 }, warm: 0.25, bloom: 0.5, vig: 0.5, exposure: 1.25 };
  }
  const D = new THREE.Scene(); D.background = new THREE.Color(PAL.toca);
  const camD = new THREE.PerspectiveCamera(34, 720 / 1280, 0.01, 100);
  const bg = bgPlane({ glowPos: [-0.4, 0.1], glow: 0.26 }); bg.scale.set(16, 28, 1); bg.position.z = -5; D.add(bg);
  let drop = null;
  const keyD = new THREE.DirectionalLight(0xffb067, 2.2); keyD.position.set(-5, 2.5, 3); D.add(keyD);
  D.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.5));
  const START = 72.74;
  const shot = {
    scene: F, camera: c, extraScenes: [D],
    freeze() { const r = poseF(T_F); return { scene: F, camera: c, t: START + T_F, ...r }; },
    update(t, tAbs) {
      if (t < T_F) return { ...poseF(t), pts: { filhote: baby.root.localToWorld(V(0, 1.2, 0)) } };
      poseF(T_F);
      const fz = shot.frozen;
      if (!drop) {
        drop = makeDrop(renderer, { core: { img: fz.lin, imgMix: 1 } });
        drop.coreMat.uniforms.uImgTint.value = 0.6;
        D.add(drop.group);
      }
      const u = t - T_F;
      const T_X0 = 1.22, T_X1 = 1.55, T_LOGO = 2.05;
      const uT = 1.25 * easeInOut(range(u, 0.05, 1.35)) + 0.1 * range(u, 1.35, 2);
      const alpha = 1 - sm(range(u, T_X0, T_X1));
      const p = easeInOut(range(u, T_X0 - 0.05, 2.45));
      const DROP_Y = 0.62, CAM_FAR = 6.9;
      const camZ = 1.3 + (CAM_FAR - 1.3) * p;
      camD.position.set(0, DROP_Y - 0.3 * (1 - p) + 0.1 * p, camZ);
      camD.lookAt(0, DROP_Y - 0.3 * (1 - p) - 0.12 * p, 0);
      camD.fov = 34;
      drop.group.position.set(0, DROP_Y, 0);
      drop.group.rotation.set(0, -0.3 + 0.52 * easeOut(range(u, T_X0, 3.0)) + 0.06 * Math.sin(u * 0.9) * range(u, 3, 4), 0.04 * Math.sin(u * 1.4));
      const dist = camZ + 0.75, vh = 2 * dist * Math.tan(17 * Math.PI / 180);
      const h0 = vh, w0 = vh * 720 / 1280, w1 = 1.32, h1 = w1 * 1280 / 720;
      drop.coreMat.uniforms.uImgRect.value.set(0, -0.3 + 0.08 * p, w0 + (w1 - w0) * p, h0 + (h1 - h0) * p);
      const lt = u - T_LOGO;
      let html = '';
      if (lt > 0) {
        const kk = Math.min(1, lt / 0.18), s = 0.8 + 0.2 * (1 - (1 - kk) ** 3) + Math.sin(Math.min(1, lt / 0.32) * Math.PI) * 0.07;
        html = `<div class="wm" style="left:0;right:0;top:930px;font-size:94px;text-align:center;opacity:${Math.min(1, lt / 0.12)};transform:scale(${s})">NA <span class="y">PELE</span><br>DO BICHO</div>`;
        const ca = sm(range(lt, 0.3, 0.7));
        html += `<div class="ink" style="left:0;right:0;top:1150px;text-align:center;font-size:24px;line-height:1.25;-webkit-text-stroke:5px #24150E;opacity:${ca}">Fonte: Robison, Seibel e Drazen, 2014 (PLOS ONE) · MBARI<br>Narração: Âmbar, uma IA · animação 3D em código</div>`;
      }
      return {
        scene: D, camera: camD, keepFov: true, html,
        resin: { img: fz.raw, w: fz.w, h: fz.h, uT, alpha },
        bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.38 + 0.1 * p,
        zoom: 0.08 * Math.sin(range(u, T_X0 - 0.1, T_X1 + 0.2) * Math.PI),
        noCaption: tAbs >= 76.6,
      };
    },
  };
  return shot;
}

// ---------------------------------------------------------------------------------
export const SHOTS = [
  { name: 'S01 gancho', start: 0, end: 5.19, build: sGancho },
  { name: 'S02 mãe polvo', start: 5.19, end: 10.42, build: sMae },
  { name: 'S03 1.400 m', start: 10.42, end: 17.24, build: sFundo },
  { name: 'S04 3 graus', start: 17.24, end: 19.52, build: sFrio },
  { name: 'S05 postura', start: 19.52, end: 25.98, build: sPostura },
  { name: 'S06 ROV', start: 25.98, end: 29.37, build: sROV },
  { name: 'S07 empurra', start: 29.37, end: 31.37, build: sEmpurra },
  { name: 'S08 oferta', start: 31.37, end: 34.45, build: sOferta },
  { name: 'S09 só que', start: 34.45, end: 35.8, build: sSoQue },
  { name: 'S10 tempo', start: 35.8, end: 44.34, build: sTempo },
  { name: 'S11 53 meses', start: 44.34, end: 50.23, build: sNumero },
  { name: 'S12 recorde', start: 50.23, end: 56.62, build: sRecorde },
  { name: 'S13 vazia', start: 56.62, end: 61.44, build: sVazia },
  { name: 'S14 filhotes', start: 61.44, end: 67.75, build: sFilhotes },
  { name: 'S15 aberto', start: 67.75, end: 72.74, build: sAberto },
  { name: 'S16 final', start: 72.74, end: 999, build: sFinal },
];

export const TRANS = [
  [3.19, 'zoom'], [5.19, 'whip', 1], [10.42, 'whipv', -1], [17.24, 'zoom'], [19.52, 'whip', -1], [25.98, 'whipv', 1],
  [29.37, 'whip', 1], [31.37, 'zoom'], [44.34, 'zoom'], [50.23, 'whip', 1], [56.62, 'whip', -1],
  [61.44, 'zoom'], [67.75, 'blur'], [72.74, 'zoom'],
];

// [início, fim, texto (*palavra* = amarelo), {y, size, static}]
export const TITLES = [
  [0, 3.19, '4 ANOS E MEIO SEM *SOLTAR*', { size: 56 }],
  [3.19, 5.19, 'NINGUÉM TE VIU *COMER*', { size: 56 }],
  [5.19, 7.1, 'HOJE VOCÊ NÃO É *GENTE*'],
  [7.1, 10.42, 'MÃE *POLVO*'],
  [10.42, 14.85, '*1.400 m* DE FUNDO'],
  [14.85, 17.24, '*SEM* LUZ DO SOL'],
  [17.24, 19.52, '*3 GRAUS*'],
  [19.52, 21.1, 'UMA *PEDRA*'],
  [21.1, 23.68, 'UNS *160 OVOS*'],
  [23.68, 25.98, 'COBRE COM O *CORPO*'],
  [25.98, 29.37, 'ROBÔ *SUBMARINO*'],
  [29.37, 31.37, 'CHEGOU PERTO? *EMPURRA*'],
  [31.37, 34.45, '*NEM* LIGA'],
  [34.45, 35.8, 'SÓ QUE*...*', { static: true, y: 590, size: 84 }],
  [35.8, 37.35, 'O TEMPO *PASSA*'],
  [37.35, 40.74, 'PELE QUASE *BRANCA*'],
  [40.74, 42.87, 'OLHOS *EMBAÇADOS*'],
  [42.87, 44.34, 'CORPO *MURCHO*'],
  [44.34, 50.23, 'GUARDA ESSE *NÚMERO*'],
  [50.23, 56.62, '*RECORDE*'],
  [56.62, 59.14, 'A PEDRA *VAZIA*'],
  [59.14, 61.44, 'SÓ AS *CASCAS*'],
  [61.44, 65.51, '*ADULTOS* EM MINIATURA'],
  [65.51, 67.75, 'VOCÊ NÃO ESTAVA *MAIS LÁ*'],
  [67.75, 69.7, 'NINGUÉM VIU O *FIM*'],
  [69.7, 72.74, 'EM GERAL, *1 NINHADA*'],
  [72.74, 74.59, 'VOCÊ DEU *TUDO*'],
  [74.59, 999, 'PODE VOLTAR A SER *GENTE*'],
];

// pílulas: t..t1 (absoluto), at = posição na tela (720x1280), pt = ponto 3D devolvido pelo plano (linha)
export const PILLS = [
  { t: 0.5, t1: 3.19, text: 'SEUS OVOS', at: [530, 340], pt: 'ovos' },
  { t: 8.43, t1: 10.42, text: 'GRANELEDONE', at: [470, 330], pt: 'manto' },
  { t: 13.3, t1: 17.24, text: '1.397 m', data: 1, at: [250, 330] },
  { t: 15.5, t1: 17.24, text: 'ABAIXO DE 1.000 m: ESCURO', data: 1, at: [300, 820] },
  { t: 18.2, t1: 19.52, text: '2,8 A 3,4 °C', data: 1, at: [470, 820] },
  { t: 21.4, t1: 23.68, text: 'COLADOS NA PEDRA', at: [470, 330], pt: 'pedra' },
  { t: 22.6, t1: 23.68, text: '~160 OVOS', data: 1, at: [300, 830], pt: 'ovos' },
  { t: 26.4, t1: 29.37, text: 'ROBÔ DOS CIENTISTAS', at: [430, 820], pt: 'rov' },
  { t: 28.5, t1: 29.37, text: '18 VISITAS EM 4,5 ANOS', data: 1, at: [360, 480] },
  { t: 29.5, t1: 31.37, text: 'CARANGUEJO', at: [520, 820], pt: 'crab' },
  { t: 31.9, t1: 34.45, text: 'PEDAÇO DE CARANGUEJO', at: [430, 330], pt: 'bit' },
  { t: 33.1, t1: 34.45, text: 'NUNCA VISTA COMENDO', data: 1, at: [330, 830] },
  { t: 38.46, t1: 40.74, text: 'ERA ROXINHA', at: [470, 330], pt: 'manto' },
  { t: 41.5, t1: 44.34, text: 'OLHOS TURVOS', at: [200, 830], pt: 'olho' },
  { t: 47.1, t1: 50.23, text: 'MAI/2007 – SET/2011', data: 1, at: [360, 890] },
  { t: 51.5, t1: 54.6, text: 'MAIOR CHOCO JÁ REGISTRADO', data: 1, at: [360, 240] },
  { t: 55.6, t1: 56.62, text: 'ANTES: 14 MESES (LABORATÓRIO)', data: 1, at: [360, 240] },
  { t: 57.6, t1: 59.14, text: 'OUT/2011', data: 1, at: [360, 330] },
  { t: 59.9, t1: 61.44, text: 'CASCAS VAZIAS', at: [480, 330], pt: 'cascas' },
  { t: 63.7, t1: 65.51, text: 'FILHOTE', at: [480, 330], pt: 'filhote' },
  { t: 68.3, t1: 69.7, text: 'O FIM NÃO FOI VISTO', data: 1, at: [360, 330] },
  { t: 70.4, t1: 72.74, text: 'POLVOS: EM GERAL, 1 VEZ NA VIDA', data: 1, at: [360, 330] },
];
