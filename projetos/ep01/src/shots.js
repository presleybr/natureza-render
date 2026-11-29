// EP01 FINAL — "Na Pele do Bicho": a formiga-zumbi. 24 planos do roteiro.md montados com a biblioteca v2.
// Escala: 1 unidade = 1 cm (a operária tem ~1,1 cm). Cada plano é construído do zero ao entrar
// e descartado ao sair; update(lt, t) depende só do tempo.
import * as THREE from 'three';
import { makeWorker, HEAD_C, MYC_COLOR } from './worker.js';
import { makeStalk, makeSporeRain, makeSpore, softTex } from './fungus.js';
import { forestFloor, makePlant, makeLeaf, bakeObject } from './forest.js';
import { makeXray } from './xray.js';
import { rng } from './soil.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake } from './anim.js';
import { forestStage, setSun, backdrop, plantScene, cuticleTex, haloTex } from './pecas.js';
import { makeDrop, reliefCard, PAL } from './gota.js';
import { maoPegada } from './marcas.js';

const sm = smooth;
const AMBER = 0xF5B81C;

// ---------------- helpers ----------------
// integral numérica de f(s) em [0, t] (passo fixo: resultado depende só de t)
function integ(f, t, dt = 1 / 60) { let s = 0; for (let x = 0; x < t - 1e-9; x += dt) { const h = Math.min(dt, t - x); s += f(x + h / 2) * h; } return s; }
// luz de fim de tarde: sol laranja, céu com horizonte dourado, contraluz forte
function golden(scene, k = 1) {
  const key = scene.userData.key, rim = scene.userData.rim, hemi = scene.userData.hemi;
  key.color.setHex(0xffc48a); rim.color.setHex(0xffb35a); rim.intensity *= 1.3 * k;
  hemi.color.setHex(0xf4dcb0); hemi.groundColor.setHex(0x3a2414);
  const u = scene.userData.sky.material.uniforms;
  u.horizon.value.setHex(0xe9b877); u.mid.value.setHex(0x9aa36a); u.top.value.setHex(0x55704c);
  if (scene.fog) scene.fog.color.setHex(0xb39a6a);
}
function amberRim(scene, k = 2.6, hemiK = 1.35) {
  const rim = scene.userData.rim, hemi = scene.userData.hemi;
  rim.color.setHex(0xffa23a); rim.intensity *= k; hemi.intensity *= hemiK;
}
const wpt = (w, x, y, z) => w.root.localToWorld(V(x, y, z));
const headC = w => w.head.localToWorld(HEAD_C.clone());
const mandC = w => w.head.localToWorld(V(0.25, -0.05, 0));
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
// trilha de operárias (andar em tripé): devolve update(t) que posiciona todas
function trailAnts(scene, hAt, trail, { n = 9, x0 = -9, gap = 2.1, both = false, seed = 40, avoid = null, tint = 0.9 } = {}) {
  const ants = [];
  for (let i = 0; i < n; i++) { const w = makeWorker({ seed: seed + i, tint: tint + (i % 3) * 0.08 }); scene.add(w.root); ants.push(w); }
  return {
    ants,
    update(t) {
      for (let i = 0; i < n; i++) {
        const back = both && i % 2 === 1;
        const sp = (1.5 + (i % 3) * 0.12) * (back ? -1 : 1);
        const s = x0 + i * gap + t * sp + Math.sin(i * 7.1) * 0.3 + (back ? 6 : 0);
        let z = trail(s) + Math.sin(i * 3.7) * 0.18 + (back ? 0.32 : -0.1);
        if (avoid) { const d = s - avoid[0]; z += Math.sign(z - avoid[1] || 1) * 0.75 * Math.exp(-((d / 0.9) ** 2)); }
        const s2 = s + (back ? -0.2 : 0.2);
        let z2 = trail(s2) + Math.sin(i * 3.7) * 0.18 + (back ? 0.32 : -0.1);
        if (avoid) { const d = s2 - avoid[0]; z2 += Math.sign(z2 - avoid[1] || 1) * 0.75 * Math.exp(-((d / 0.9) ** 2)); }
        const a = Math.atan2(z2 - z, s2 - s);
        ants[i].root.position.set(s, hAt(s, z) + 0.06, z);
        ants[i].root.rotation.y = -a;
        ants[i].update({ t: t + i, dist: Math.abs(t * sp) + i * 0.13, walk: 1, sway: 0.8, mand: 0.2 });
      }
    },
  };
}

// =====================================================================================
// P01 (0–2,0) ABERTURA: Escuro-Toca, a gota cai em câmera lenta e para no ar com a operária dentro;
// a câmera mergulha na gota e o clarão âmbar leva pra floresta (P02).
function sAbertura({ renderer }) {
  const A = new THREE.Scene(); A.background = new THREE.Color(PAL.toca);
  const camA = new THREE.PerspectiveCamera(34, 720 / 1280, 0.01, 100);
  const bg = bgPlane({ glowPos: [-0.4, 0.05], glow: 0.22 }); bg.scale.set(14, 24, 1); bg.position.z = -5; A.add(bg);
  const w = makeWorker({ seed: 3, infectable: false });
  const holder = new THREE.Group();
  w.root.position.set(0.12, -0.22, 0); holder.add(w.root);
  holder.scale.setScalar(0.8 / 1.15); holder.rotation.set(0.3, -0.85, 0.05);
  const d = makeDrop(renderer, { content: holder });
  d.inner.position.y = -0.32;
  A.add(d.group);
  const key = new THREE.DirectionalLight(0xffb067, 2.4); key.position.set(-5, 2.5, 3); A.add(key);
  const rim = new THREE.DirectionalLight(0xffcf9a, 0.5); rim.position.set(4, 1, -2); A.add(rim);
  const inLight = new THREE.PointLight(0xffd28a, 2.0, 3, 1.5); inLight.position.set(0.15, 0.1, 0.35); d.group.add(inLight);
  A.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.6));
  const T_STOP = 1.2, T_CUT = 1.98;
  return {
    scene: A, camera: camA,
    update(t) {
      const f = easeOut(range(t, 0, T_STOP));
      const y = 4.6 * (1 - f);
      const v = (1 - range(t, 0, T_STOP)) ** 2;
      const after = Math.max(0, t - T_STOP);
      const wob = Math.sin(after * 22) * Math.exp(-after * 7) * 0.05;
      d.group.position.set(0, y + 0.18, 0);
      d.group.scale.set(1 - v * 0.06 + wob * 0.6, 1 + v * 0.1 - wob, 1 - v * 0.06 + wob * 0.6);
      d.group.rotation.set(0, Math.sin(t * 1.3) * 0.12, Math.sin(t * 2.0) * 0.03 * (1 - f));
      const reveal = sm(range(t, 0.25, 1.05));
      d.coreMat.uniforms.uGlow.value = 0.25 + 0.75 * reveal;
      inLight.intensity = 1.6 * reveal;
      w.update({ t, sway: 1, mand: 0.25 + Math.sin(t * 3) * 0.05 });
      const dv = clamp((t - T_STOP) / (T_CUT - T_STOP)) ** 2.2;
      camA.position.set(0, 0.04 * (1 - dv) - 0.1 * dv, 6.4 - 5.85 * dv);
      camA.lookAt(0, -0.14 * dv, 0);
      camA.fov = 34 + 26 * dv;
      return { keepFov: true, bloom: (0.25 + 0.5 * dv) / 0.6, bloomT: 0.85, bloomR: 0.5, vig: 0.4, zoom: 0.22 * dv * dv, flash: sm(range(t, T_CUT - 0.12, T_CUT)), noCaption: true };
    },
  };
}

// P02 + P03 (2,0–10,12): a operária na floresta úmida, contraluz dourada; ela para e a câmera gira
// devagar; um brilho âmbar fraco passa por dentro do corpo em "pilotar o seu corpo".
function sOperaria({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [40, 260] });
  const hAt = forestFloor(scene, { size: 220, area: 60, leaves: 900, seed: 2, clear: [[0, 0, 3.5], [1.5, 2.5, 3.5], [0.5, 4, 3.5], [-1.5, 1.5, 3]], clearRemove: true });
  backdrop(scene);
  golden(scene);
  const w = makeWorker({ seed: 3 }); scene.add(w.root);
  const glow = new THREE.PointLight(0xffa020, 0, 0.7, 2); w.body.add(glow);
  const c = cam(30);
  setSun(scene, [1.2, 1.9, -3.2], V(0, 0, 0), 6);
  const vel = s => 0.32 * (1 - sm(range(s, 2.2, 3.3)));
  return {
    scene, camera: c,
    update(T) {
      const x = -0.5 + integ(vel, T);
      w.root.position.set(x, hAt(x, 0) + 0.05, 0);
      const walk = 1 - sm(range(T, 2.4, 3.3));
      const g = Math.sin(Math.PI * range(T, 5.9, 8.0));
      for (const m of [w.mats.mGas, w.mats.mMeso, w.mats.mHead]) { m.emissive.setHex(0xff8a10); m.emissiveIntensity = 0.06 * g * g; }
      glow.position.set(lerp(-0.45, 0.32, range(T, 5.9, 8.0)), 0.24, 0); glow.intensity = 0.45 * g;
      w.update({ t: T + 2, dist: x + 0.5, walk, mand: 0.25 + 0.1 * Math.sin(T * 3), sway: 1 });
      scene.updateMatrixWorld(true);
      const tg = V(x - 0.08, hAt(x, 0) + 0.22, 0);
      const a = kf(T, [[0, 0.5], [3.0, 0.85], [8.12, 2.05]], easeInOut);
      const R = kf(T, [[0, 3.8], [3, 3.1], [8.12, 2.7]], easeInOut);
      const h = kf(T, [[0, 0.55], [3, 0.5], [8.12, 0.62]]);
      const sh = shake(T, 0.8, 1);
      place(c, [tg.x + Math.sin(a) * R + sh[0], tg.y + h + sh[1], tg.z + Math.cos(a) * R], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.05, maxblur: 0.016 }, bloom: 0.35, vig: 0.5, flash: 1 - sm(range(T, 0, 0.32)), pts: { thorax: wpt(w, 0.04, 0.33, 0) } };
    },
  };
}

// P04 (10,12–13,12): trilha de formigas, travelling lateral rente ao chão.
function sTrilha({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [25, 220] });
  const trail = x => Math.sin(x * 0.08) * 1.2;
  const hAt = forestFloor(scene, { size: 200, area: 45, leaves: 900, seed: 13, trail, trailW: 1.0, twigs: 30, seg: 220, clear: [[-1, 0, 4], [2, 3.5, 4], [-5, 0, 3], [4, 1, 3]] });
  backdrop(scene);
  golden(scene);
  const T = trailAnts(scene, hAt, trail, { n: 10, both: true });
  const c = cam(30);
  setSun(scene, [-1.5, 2.2, -3], V(2, 0, 0), 8);
  amberRim(scene);
  return {
    scene, camera: c,
    update(t) {
      T.update(t);
      scene.updateMatrixWorld(true);
      const tg = V(-0.5 + t * 1.6, hAt(0, 0) + 0.25, trail(0));
      const sh = shake(t, 1.2, 3);
      place(c, [tg.x + 2.6 + sh[0], tg.y + 0.7 + sh[1], tg.z + 3.6], [tg.x - 0.6, tg.y - 0.05, tg.z]);
      // a irmã mais perto do centro do quadro
      let best = null, bd = 1e9;
      for (const w of T.ants) { const p = wpt(w, 0.04, 0.33, 0); const d = Math.abs(p.x - (tg.x + 0.3)) + Math.abs(p.z - tg.z) * 0.5; if (d < bd) { bd = d; best = p; } }
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.04, maxblur: 0.016 }, bloom: 0.45, vig: 0.45, exposure: 1.18, pts: { irma: best } };
    },
  };
}

// P05 + P06a (13,12–18,8): macro no chão — o esporo fininho esperando; depois a operária passa por cima.
function sEsporo({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [20, 160] });
  const hAt = forestFloor(scene, { size: 160, area: 40, leaves: 700, seed: 21, clear: [[0, 0, 7], [-4, 2, 6], [4, 2, 6], [0, 5, 6]], clearRemove: true, twigs: 20 });
  backdrop(scene);
  golden(scene);
  const sp = makeSpore({ len: 0.5, r: 0.0075 });
  const S0 = V(0.05, hAt(0.05, 0.1) + 0.014, 0.1);
  sp.group.position.copy(S0); sp.group.rotation.set(-Math.PI / 2, 0.35, 0);
  sp.group.traverse(o => { if (o.material) { o.material.emissive?.setHex(0x6a5a30); } });
  scene.add(sp.group);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }));
  halo.rotation.x = -Math.PI / 2; halo.position.copy(S0).add(V(0, -0.008, 0)); halo.scale.set(0.7, 0.4, 1); scene.add(halo);
  const w = makeWorker({ seed: 7 }); scene.add(w.root);
  const c = cam(30);
  setSun(scene, [-1.2, 2.4, -2.2], S0, 3);
  return {
    scene, camera: c,
    update(T) {
      const CUT = 4.44;
      halo.material.opacity = 0.28 + 0.08 * Math.sin(T * 2.2);
      if (T < CUT) {
        w.root.visible = false;
        const R = kf(T, [[0, 1.6], [CUT, 0.95]], easeInOut);
        const a = kf(T, [[0, -0.35], [CUT, 0.2]]);
        const h = kf(T, [[0, 0.5], [CUT, 0.26]]);
        const sh = shake(T, 0.5, 2);
        place(c, [S0.x + Math.sin(a) * R + sh[0], S0.y + h + sh[1], S0.z + Math.cos(a) * R], [S0.x, S0.y + 0.01, S0.z]);
        const d = c.position.distanceTo(S0);
        return { dof: { focus: d, aperture: 0.09, maxblur: 0.018 }, bloom: 0.45, vig: 0.55, pts: { esporo: S0.clone().add(V(-0.1, 0.01, 0.04)), esporo2: S0.clone().add(V(0.12, 0.01, -0.03)) } };
      }
      const T2 = T - CUT;
      w.root.visible = true;
      const x = -1.25 + 1.35 * T2;
      w.root.position.set(x, hAt(x, 0.12) + 0.05, 0.12);
      w.update({ t: T, dist: x + 2, walk: 1, mand: 0.25 });
      scene.updateMatrixWorld(true);
      const sh = shake(T, 0.6, 5);
      place(c, [0.4 + sh[0], S0.y + 0.45 + sh[1], 2.4], [-0.15, S0.y + 0.12, 0.1]);
      return { dof: { focus: c.position.distanceTo(S0), aperture: 0.06, maxblur: 0.016 }, bloom: 0.4, vig: 0.55, pts: {} };
    },
  };
}

// P06b (18,8–22,32): macro da casca — o esporo gruda, solta a "cola", fura e some pra dentro.
function sCasca({ makeStage }) {
  const scene = makeStage({ shadowSize: 3, sunDir: [-2, 6, 3], sun: 2.4, sky: { top: 0x2a3a22, mid: 0x3c5030, horizon: 0x6a7a4a, floor: 0x1a140c }, hemi: [0xf4e8c8, 0x2a2010, 0.55], envI: 0.8, rim: [0xffd0a0, 2.0, [3, 2, -4]] });
  const r = rng(78);
  const cut = new THREE.Mesh(new THREE.SphereGeometry(30, 200, 120), new THREE.MeshPhysicalMaterial({ color: 0x3a1a0c, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, bumpMap: cuticleTex(), bumpScale: 1.2, sheen: 0.5, sheenColor: new THREE.Color(0xb06030), iridescence: 0.15 }));
  cut.position.set(0, -30, 0); cut.receiveShadow = true; scene.add(cut);
  const setaG = new THREE.ConeGeometry(0.007, 1, 5, 4).translate(0, 0.5, 0);
  { const p = setaG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + y * y * 0.18); } setaG.computeVertexNormals(); }
  const se = new THREE.InstancedMesh(setaG, new THREE.MeshPhysicalMaterial({ color: 0xc8a070, roughness: 0.35, clearcoat: 0.6 }), 70);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28, d = 0.9 + r() * 9, p = V(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = Math.sqrt(900 - p.x * p.x - p.z * p.z) - 30;
    const n = p.clone().add(V(0, 30, 0)).normalize().add(V(r() - 0.5, 0.15, r() - 0.5).multiplyScalar(0.9)).normalize();
    q.setFromUnitVectors(V(0, 1, 0), n); q2.setFromAxisAngle(V(0, 1, 0), r() * 6.28); q.multiply(q2);
    m4.compose(p, q, V(1, 0.25 + r() * 0.35, 1)); se.setMatrixAt(i, m4);
  }
  se.castShadow = true; scene.add(se);
  const sp = makeSpore({ len: 2.4, r: 0.085 }); scene.add(sp.group);
  const spMats = []; sp.group.traverse(o => { if (o.material) { o.material.transparent = true; spMats.push(o.material); } });
  const TIP = V(0.98, 0.05, 0);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, 6.29, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xfff6e2, roughness: 0.02, transmission: 1, thickness: 0.08, ior: 1.42, clearcoat: 1, transparent: true, emissive: 0x2a2416, iridescence: 0.4 }));
  scene.add(drop);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  halo.rotation.x = -Math.PI / 2; scene.add(halo);
  // brilho âmbar de "entrou": mancha que acende onde o esporo afundou
  const amber = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), color: 0xffb040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  amber.rotation.x = -Math.PI / 2; amber.position.set(0.6, 0.02, 0); scene.add(amber);
  const germPts = [V(1.1, 0.08, 0), V(1.3, 0.05, 0.05), V(1.45, -0.02, 0.05), V(1.55, -0.25, 0.02)];
  const germ = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(germPts), 40, 0.035, 8), new THREE.MeshPhysicalMaterial({ color: 0xfff3dc, roughness: 0.3, emissive: 0x3a3020 }));
  scene.add(germ);
  const rain = makeSporeRain({ n: 220, rate: 60, life: 4, size: 0.12, fall: 1.2, spread: 3.5, seed: 4 });
  scene.add(rain.obj);
  const c = cam(30);
  return {
    scene, camera: c,
    update(t) {
      const land = 0.4;
      const k = range(t, 0, land);
      const sink = sm(range(t, 2.3, 3.4));
      const y = lerp(3.2, 0.09, easeIn(k)) - 0.2 * sink;
      const x = lerp(-1.6, 0, k);
      sp.group.position.set(x, y + (t > land ? -0.03 * sm(range(t, land, land + 0.15)) : 0), 0);
      sp.group.rotation.set(lerp(0.9, 0, easeOut(k)), 0.3, lerp(-0.7, 0, easeOut(k)));
      for (const m of spMats) m.opacity = 1 - 0.85 * sink;
      const mk = easeOut(range(t, land, land + 0.35)) * (1 - sink);
      const tipW = TIP.clone().applyEuler(sp.group.rotation).add(sp.group.position);
      drop.visible = halo.visible = mk > 0.01;
      drop.position.set(tipW.x, 0.0, tipW.z); drop.scale.set(0.2 * mk + 0.001, 0.11 * mk + 0.001, 0.2 * mk + 0.001);
      halo.position.set(tipW.x, 0.012, tipW.z); const hs = 0.2 + 0.45 * mk; halo.scale.set(hs, hs, hs); halo.material.opacity = 0.45 * mk;
      const gk = range(t, 1.6, 2.75) * (1 - sink);
      germ.visible = gk > 0.01; germ.geometry.setDrawRange(0, Math.floor(germ.geometry.index.count * gk / 3) * 3);
      const ag = sm(range(t, 2.4, 3.2)); amber.material.opacity = 0.55 * ag; amber.scale.setScalar(1.2 + 1.6 * ag);
      rain.update(t + 2, V(0, 9, -6), {});
      const sh = shake(t, 0.8, 9);
      const tg = V(0.2, 0.05, 0);
      place(c, [tg.x + 1.3 + sh[0], tg.y + 4.6 - t * 0.25 + sh[1], tg.z + 7.6 - t * 0.45], [tg.x, tg.y, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.05, maxblur: 0.016 }, bloom: 0.6, vig: 0.6, pts: { casca: V(-0.5, -0.02, 1.1) } };
    },
  };
}

// P07 (22,32–27,56): raio-x da operária — pontinhos âmbar acendem por dentro: tórax, cabeça, barriga, pernas.
function sEspalha({ makeStage }) {
  const scene = makeStage({ shadowSize: 2, sunDir: [-2, 4, 4], sun: 1.5, sky: { top: 0x150c07, mid: 0x24150e, horizon: 0x3c2414, floor: 0x120a06 }, hemi: [0xffe0c0, 0x24150e, 0.7], envI: 1.0, rim: [0xffc080, 1.6, [3, 2, -4]] });
  const bg = bgPlane({ glowPos: [0.0, 0.05], glow: 0.35 }); bg.scale.set(14, 24, 1); bg.position.set(-0.2, 0.2, -4); scene.add(bg);
  const w = makeWorker({ seed: 3, infectable: false }); scene.add(w.root);
  w.update({ t: 0, sway: 0.4 }); scene.updateMatrixWorld(true);
  for (const m of Object.values(w.mats)) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; }
  const r = rng(33);
  // grupos: 0 tórax (entrada), 1 cabeça, 2 barriga, 3 pernas
  const grp = [[], [], [], []];
  const ellip = (g, n, c, rr, t0, t1) => { for (let i = 0; i < n; i++) { let v; do v = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1); grp[g].push({ p: V(c[0] + v.x * rr[0], c[1] + v.y * rr[1], c[2] + v.z * rr[2]), t: t0 + r() * (t1 - t0), ph: r() * 6.28, s: 0.6 + r() * 0.7 }); } };
  // coordenadas do corpo (body); cabeça convertida pra corpo pela matriz atual
  ellip(0, 80, [0.05, 0.245, 0], [0.15, 0.06, 0.055], 0.25, 2.3);
  const hc = w.body.worldToLocal(headC(w));
  ellip(1, 70, [hc.x, hc.y, hc.z], [0.12, 0.08, 0.1], 2.5, 3.2);
  ellip(2, 130, [-0.44, 0.235, 0], [0.22, 0.15, 0.15], 3.4, 4.1);
  for (const L of w.legs) {
    const H = V(L.hip[0], L.hip[1], L.hip[2] * L.s), K = L.knee.position.clone(), A = L.ankle.position.clone();
    for (let i = 0; i < 22; i++) { const u = r(), p = u < 0.5 ? H.clone().lerp(K, u * 2) : K.clone().lerp(A, (u - 0.5) * 2); grp[3].push({ p, t: 4.48 + r() * 0.6, ph: r() * 6.28, s: 0.6 + r() * 0.5 }); }
  }
  const all = grp.flat();
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(all.length * 3), C = new Float32Array(all.length * 3);
  all.forEach((d, i) => { P[i * 3] = d.p.x; P[i * 3 + 1] = d.p.y; P[i * 3 + 2] = d.p.z; });
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.05, map: softTex(), vertexColors: true, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  pts.renderOrder = 20; pts.frustumCulled = false; w.body.add(pts);
  const base = new THREE.Color(AMBER);
  const c = cam(28);
  return {
    scene, camera: c,
    update(t) {
      w.update({ t, sway: 0.4, mand: 0.2 });
      all.forEach((d, i) => {
        const a = sm((t - d.t) / 0.35) * (0.75 + 0.25 * Math.sin(t * 5 + d.ph)) * d.s;
        C[i * 3] = base.r * a * 1.6; C[i * 3 + 1] = base.g * a * 1.4; C[i * 3 + 2] = base.b * a;
      });
      geo.attributes.color.needsUpdate = true;
      scene.updateMatrixWorld(true);
      const tg = V(-0.08, 0.22, 0);
      const a = kf(t, [[0, -0.35], [5.24, 0.15]]);
      const R = kf(t, [[0, 5.6], [5.24, 5.0]]);
      place(c, [tg.x + Math.sin(a) * R, tg.y + 0.5, tg.z + Math.cos(a) * R], [tg.x, tg.y - 0.02, tg.z]);
      const leg = w.legs.find(L => L.s > 0 && L.i === 1);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.015, maxblur: 0.01 }, bloom: 0.9, bloomT: 0.7, vig: 0.6, pts: { cabeca: headC(w), barriga: wpt(w, -0.5, 0.3, 0.1), perna: leg.knee.getWorldPosition(V(0, 0, 0)) } };
    },
  };
}

// P08 (27,56–31,2): plongée — a operária infectada para no meio da trilha; as irmãs desviam e passam.
function sDesobedece({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [40, 260] });
  const trail = x => Math.sin(x * 0.08) * 1.2;
  const hAt = forestFloor(scene, { size: 200, area: 45, leaves: 900, seed: 13, trail, trailW: 1.0, twigs: 30, seg: 220, clear: [[0, 0, 7]], clearRemove: true });
  backdrop(scene);
  golden(scene);
  const T = trailAnts(scene, hAt, trail, { n: 12, both: true, x0: -12, gap: 2.0, avoid: [0, trail(0)] });
  const sick = makeWorker({ seed: 2 }); scene.add(sick.root);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex(), color: 0xffb040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  spot.rotation.x = -Math.PI / 2; spot.position.set(-0.1, hAt(0, trail(0)) + 0.03, trail(0)); spot.scale.setScalar(3.2); scene.add(spot);
  sick.root.position.set(0, hAt(0, trail(0)) + 0.05, trail(0)); sick.root.rotation.y = -0.5;
  const c = cam(32);
  setSun(scene, [-1.5, 3, -2], V(0, 0, 0), 6);
  amberRim(scene);
  return {
    scene, camera: c,
    update(t) {
      T.update(t + 3);
      const tw = Math.sin(t * 13) * 0.04 * (0.5 + 0.5 * Math.sin(t * 2.3));
      sick.update({ t, walk: 0.6, dist: 0.04 * Math.sin(t * 9), inf: 0.22, sway: 0.2, mand: 0.15, roll: tw, nod: -0.08 });
      scene.updateMatrixWorld(true);
      const tg = V(0, hAt(0, trail(0)) + 0.2, trail(0));
      const k = easeInOut(range(t, 0, 3.64));
      place(c, [tg.x + 0.6, tg.y + lerp(5.5, 8.5, k), tg.z + lerp(2.2, 3.2, k)], [tg.x, tg.y - 0.05, tg.z - 0.05]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.075, maxblur: 0.02 }, bloom: 0.5, vig: 0.62, exposure: 1.15, pts: { formiga: wpt(sick, 0.04, 0.3, 0) } };
    },
  };
}

// P09 (31,2–35,92): ela larga a trilha e anda sem rumo entre as folhas; câmera na altura dela.
function sSemRumo({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [30, 240] });
  const trail = x => -4.2 + Math.sin(x * 0.08) * 0.4;
  const theta = s => 0.55 + 0.55 * Math.sin(1.9 * s) + 0.3 * Math.sin(0.7 * s + 1);
  const pathAt = s => { let x = -1.2, z = -1.2; for (let u = 0; u < s; u += 1 / 60) { const th = theta(u); x += Math.cos(th) * 0.42 / 60; z += Math.sin(th) * 0.42 / 60; } return [x, z]; };
  const clear = []; for (let s = 0; s <= 5; s += 0.4) { const [x, z] = pathAt(s); clear.push([x, z, 1.4]); clear.push([x + 1.2, z + 4.5, 4.5]); clear.push([x + 0.6, z + 2.2, 3]); }
  const hAt = forestFloor(scene, { size: 200, area: 45, leaves: 1100, seed: 31, trail, trailW: 0.9, twigs: 30, seg: 220, clear, clearRemove: true });
  backdrop(scene);
  golden(scene);
  const T = trailAnts(scene, hAt, trail, { n: 10, both: true, x0: -10, seed: 60 });
  const w = makeWorker({ seed: 2 }); scene.add(w.root);
  const c = cam(30);
  setSun(scene, [-1.5, 2.4, -3], V(0, 0, 0), 8);
  return {
    scene, camera: c,
    update(t) {
      T.update(t);
      const [x, z] = pathAt(t), th = theta(t);
      const st = 0.12 * Math.sin(5.3 * t) * (0.5 + 0.5 * Math.sin(1.1 * t));
      w.root.position.set(x, hAt(x, z) + 0.05, z); w.root.rotation.y = -th;
      w.update({ t, dist: t * 0.42, walk: 1, inf: 0.28, roll: st, sway: 1.3, mand: 0.15 });
      scene.updateMatrixWorld(true);
      const tg = V(x, hAt(x, z) + 0.2, z);
      const sh = shake(t, 1.4, 7);
      place(c, [tg.x + 0.7 + sh[0], tg.y + 1.15 + sh[1], tg.z + 4.6], [tg.x - 0.25, tg.y - 0.25, tg.z - 0.6]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.09, maxblur: 0.02 }, bloom: 0.35, vig: 0.5, exposure: 1.1, pts: { formiga: wpt(w, 0.04, 0.32, 0) } };
    },
  };
}

// P10 (35,92–40,32): tremedeira — ela tremelica na folha, cai na folhagem; depois sobe um talo de novo.
function sTremedeira({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [30, 260], shadow: 12 });
  const hAt = forestFloor(scene, { size: 200, area: 45, leaves: 1000, seed: 41, twigs: 30, seg: 220, clear: [[-3, 0.6, 3.5], [14, 0, 3]], clearRemove: true });
  backdrop(scene);
  golden(scene);
  // muda baixinha com uma folha a ~2,6 cm do chão
  const g0 = hAt(0, 0);
  const leaf = makeLeaf(7, 3, { droop: 0.06, cup: 0.08 });
  leaf.group.position.set(-3.2, g0 + 2.6, 0); scene.add(leaf.group);
  const stemM = new THREE.MeshPhysicalMaterial({ color: 0x5c7a34, roughness: 0.55 });
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.8, 10), stemM); st.position.set(-3.2, g0 + 1.3, 0); st.castShadow = true; scene.add(st);
  const w = makeWorker({ seed: 2 }); scene.add(w.root);
  // talo pra subir (outra planta, ao lado)
  const plant = makePlant({ height: 45, biteH: 999, seed: 9, nLeaves: 6 });
  plant.group.position.set(14, hAt(14, 0) - 0.5, 0); scene.add(plant.group);
  const c = cam(30);
  setSun(scene, [-1.4, 2.6, -2.6], V(0, g0 + 1, 0), 8);
  const LP = leaf.info.mid(0.5);
  const leafTop = V(-3.2 + LP.x, g0 + 2.6 + LP.y + 0.02, 0);
  return {
    scene, camera: c,
    update(t) {
      const CUT = 2.46;
      if (t < CUT) {
        const trem = sm(range(t, 0.35, 0.9)) * (1 - range(t, 1.25, 1.3));
        const fall = range(t, 1.25, 1.82);
        let p = leafTop.clone(), rx = 0, rz = 0;
        if (fall > 0) {
          const e = easeIn(fall);
          p = V(leafTop.x + 0.6 * fall, lerp(leafTop.y, g0 + 0.05, e), leafTop.z + 1.1 * fall);
          rx = Math.PI * 2 * easeOut(fall); rz = 0.4 * Math.sin(fall * 3);
        }
        const land = range(t, 1.82, 2.2), bounce = Math.sin(land * Math.PI) * 0.18 * (1 - land);
        if (t >= 1.82) { p = V(leafTop.x + 0.6, hAt(leafTop.x + 0.6, 1.1) + 0.05 + bounce, leafTop.z + 1.1); rx = 0; rz = 0; }
        w.root.position.copy(p); w.root.rotation.set(rx + trem * 0.22 * Math.sin(t * 21), 0.4, rz);
        w.update({ t, walk: t > 1.82 ? 0.6 : 0, dist: t > 1.82 ? 0.08 * Math.sin(t * 15) : 0.05 * trem * Math.sin(t * 17), inf: 0.3, sway: 1.6 * (0.3 + trem), roll: trem * 0.05 * Math.sin(t * 29), mand: 0.2 });
        scene.updateMatrixWorld(true);
        const tg = V(leafTop.x + 0.3 * sm(range(t, 1.2, 2.0)), lerp(leafTop.y - 0.6, g0 + 0.9, sm(range(t, 1.2, 2.0))), 0.4);
        const sh = shake(t, 1, 3);
        place(c, [tg.x + 1.6 + sh[0], tg.y + 2.6 + sh[1], tg.z + 6.2], [tg.x, tg.y + 0.45, tg.z]);
        return { dof: { focus: c.position.distanceTo(w.root.position), aperture: 0.03, maxblur: 0.016 }, bloom: 0.3, vig: 0.55 };
      }
      // subindo o talo (contra-plongée)
      const T2 = t - CUT;
      const u = 0.03 + 0.045 * T2;
      const C0 = plant.stemC.getPointAt(u), tan = plant.stemC.getTangentAt(u);
      const base = plant.group.position;
      const pos = C0.clone().add(base);
      const nrm = V(0.35, 0, 1).addScaledVector(tan, -V(0.35, 0, 1).dot(tan)).normalize();
      const fwd = tan.clone().normalize(), up = nrm, zz = new THREE.Vector3().crossVectors(fwd, up).normalize();
      w.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, zz));
      const rad = 0.55 * (1 - u * 0.6);
      w.root.position.copy(pos).addScaledVector(nrm, rad - 0.02);
      w.update({ t, dist: T2 * 0.9, walk: 1, inf: 0.3, sway: 1, mand: 0.2 });
      scene.updateMatrixWorld(true);
      const tg = w.root.localToWorld(V(0, 0.15, 0));
      place(c, [tg.x + nrm.x * 3.2 + 0.6, tg.y - 1.5, tg.z + nrm.z * 3.2], [tg.x, tg.y + 0.4, tg.z]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.04, maxblur: 0.016 }, bloom: 0.3, vig: 0.55 };
    },
  };
}

// P11 (40,32–45,56): infográfico régua de altura — faixa 60–180 cm e marcador em 109 cm; a formiga sobe.
function rulerTex() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 2048; const c = cv.getContext('2d');
  c.fillStyle = '#FFF3DC'; c.fillRect(0, 0, 128, 2048);
  const yOf = cm => 2048 - cm / 200 * 2048;
  c.fillStyle = '#24150E';
  for (let cm = 0; cm <= 200; cm += 5) { const y = yOf(cm); const big = cm % 50 === 0, mid = cm % 10 === 0; c.fillRect(0, y - (big ? 4 : 2), big ? 70 : mid ? 46 : 26, big ? 8 : 4); }
  c.font = '800 58px "Baloo 2"'; c.textAlign = 'right';
  for (const cm of [50, 100, 150]) c.fillText(String(cm), 126, yOf(cm) + 20);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function antSilhouette() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d');
  c.translate(128, 128); c.rotate(-Math.PI / 2);
  const draw = (fill, lw) => {
    c.fillStyle = fill; c.strokeStyle = fill; c.lineWidth = lw; c.lineCap = 'round';
    for (const [x, y, rx, ry] of [[-55, 0, 38, 28], [0, 0, 26, 14], [42, 0, 22, 19]]) { c.beginPath(); c.ellipse(x, y, rx + lw / 2, ry + lw / 2, 0, 0, 7); c.fill(); }
    for (const s of [1, -1]) for (const [x0, x1, y1] of [[10, 40, 46], [0, 0, 52], [-10, -40, 46]]) { c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + (x1 - x0) * 0.5, s * 30); c.lineTo(x1, s * y1); c.stroke(); }
    for (const s of [1, -1]) { c.beginPath(); c.moveTo(58, s * 6); c.lineTo(80, s * 28); c.lineTo(100, s * 22); c.stroke(); }
  };
  draw('#F5B81C', 14); draw('#24150E', 6);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sRegua({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [250, 1400], shadow: 160 });
  const hAt = forestFloor(scene, { size: 900, area: 200, leaves: 1400, seed: 11, twigs: 90, seg: 200 });
  backdrop(scene, { r0: 700, r1: 1500, n: 40, shrubs: 50 });
  golden(scene);
  const plant = makePlant({ height: 195, biteH: 109, seed: 4, nLeaves: 18 }); scene.add(plant.group);
  const g0 = hAt(0, 0); plant.group.position.y = g0 - 1;
  for (const [x, z, h, sd] of [[-80, -70, 150, 7], [110, -120, 120, 9], [-140, 30, 90, 12], [170, -30, 160, 13]]) { const p = makePlant({ height: h, biteH: 999, seed: sd, nLeaves: 8 }); p.group.position.set(x, hAt(x, z) - 1, z); p.group.rotation.y = sd; scene.add(p.group); }
  // régua
  const RX = 34, RZ = 10;
  const ruler = new THREE.Mesh(new THREE.BoxGeometry(17, 200, 1.5), [0, 0, 0, 0, 0, 0].map((_, i) => i === 4 ? new THREE.MeshStandardMaterial({ map: rulerTex(), roughness: 0.5 }) : new THREE.MeshStandardMaterial({ color: 0xe8d8b8, roughness: 0.6 })));
  ruler.position.set(RX, g0 + 100, RZ); ruler.castShadow = true; scene.add(ruler);
  const band = new THREE.Mesh(new THREE.BoxGeometry(15, 1, 2.4), new THREE.MeshStandardMaterial({ color: AMBER, emissive: 0xc07a08, emissiveIntensity: 0.6, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(band);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(1, 1.6, 1.6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 0.8 }));
  scene.add(mark);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: antSilhouette(), depthTest: false })); sprite.renderOrder = 10; scene.add(sprite);
  const c = cam(38); c.far = 3000; c.near = 1;
  setSun(scene, [-1.4, 2.2, 2.0], V(0, 100, 0), 160, 600);
  const stemAt = h => plant.stemC.getPointAt(clamp(h / 195)).add(plant.group.position);
  return {
    scene, camera: c,
    update(t) {
      // faixa cresce de 60 a 180 cm junto com a fala (42,5 -> 44,6)
      const b = easeOut(range(t, 2.2, 4.3));
      const top = 60 + 120 * b;
      band.visible = b > 0.001;
      band.scale.set(1, Math.max(0.01, top - 60), 1); band.position.set(RX, g0 + (60 + top) / 2, RZ + 0.5);
      const mk = sm(range(t, 4.1, 4.5));
      const p109 = stemAt(109);
      mark.visible = mk > 0.01; mark.scale.set((RX - p109.x) * mk, 1, 1); mark.position.set(p109.x + (RX - p109.x) * mk / 2, g0 + 109, lerp(p109.z, RZ, 0.5));
      const h = lerp(4, 109, easeInOut(range(t, 0.4, 4.6)));
      const sp = stemAt(h); sprite.position.set(sp.x - 9, sp.y, sp.z + 2); sprite.scale.set(26, 26, 1);
      const k = easeInOut(range(t, 0, 5.24));
      const look = V(10, g0 + lerp(80, 105, k), 0);
      place(c, [look.x + lerp(70, 40, k), look.y + lerp(-5, 5, k), lerp(330, 300, k)], [look.x, look.y, look.z]);
      return { dof: { focus: c.position.distanceTo(V(0, 100, 0)), aperture: 0.0006, maxblur: 0.01 }, bloom: 0.35, vig: 0.45, pts: { faixa: V(RX - 6, g0 + 120, RZ), marca: V(p109.x, g0 + 109, p109.z) } };
    },
  };
}

// P12 + P13 + P14 (45,56–59,6): embaixo da folha ela crava a mandíbula na nervura, trava,
// e fica pendurada enquanto a luz baixa.
function sMordida({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [150, 800], shadow: 8 });
  const S = plantScene(scene, { infected: 0.25, withStalk: false });
  golden(scene);
  const c = cam(26); c.far = 1500; c.near = 0.01;
  scene.updateMatrixWorld(true);
  const key = scene.userData.key, hemi = scene.userData.hemi, rim = scene.userData.rim;
  setSun(scene, [-1, 6, 2], S.dead.head.localToWorld(V(0.12, -0.02, 0)), 6, 200);
  const k0 = key.intensity, h0 = hemi.intensity, r0 = rim.intensity;
  return {
    scene, camera: c,
    update(t) {
      // pose: cabeça baixa e boca aberta -> sobe e crava (46,9) -> trava (51,3)
      const bite = easeInOut(range(t, 1.2, 1.9));
      const trem = Math.sin(t * 31) * 0.01 * sm(range(t, 5.1, 5.5)) * (1 - sm(range(t, 5.75, 5.85)));
      const nod = lerp(-0.12, -0.42, bite), bob = lerp(-0.1, -0.04, bite), mand = lerp(1.25, 0.82, bite) - 0.04 * sm(range(t, 5.7, 5.8));
      const sw = 0.25 * (1 - sm(range(t, 5.6, 6.2)));
      S.dead.update({ t, inf: 0.25, grip: 1, mand, sway: sw, nod: nod + trem, bob, droop: 0.4 * sm(range(t, 5.6, 8.0)) + 0.1, roll: trem });
      scene.updateMatrixWorld(true);
      // a luz baixa devagar no plano parado
      const dim = sm(range(t, 8.8, 14));
      key.intensity = k0 * (1 - 0.6 * dim); hemi.intensity = h0 * (1 - 0.45 * dim); rim.intensity = r0 * (1 + 0.4 * dim);
      let cp, ct, fo, ap;
      const R = S.dead.root;
      if (t < 4.92) { // por baixo da folha, olhando ao longo da nervura
        const sh = shake(t, 0.8, 6);
        cp = R.localToWorld(V(1.25 + 0.1 * t / 4.92 + sh[0] * 3, 1.05 + sh[1] * 3, 1.85 - 0.25 * t / 4.92)); ct = R.localToWorld(V(0.4, 0.1, 0));
        fo = mandC(S.dead); ap = 0.08;
      } else if (t < 8.64) { // close na mandíbula
        const u = t - 4.92;
        cp = R.localToWorld(V(0.91 - 0.04 * u / 3.7, 0.67, 1.11 - 0.08 * u / 3.7)); ct = R.localToWorld(V(0.48, 0.1, 0));
        fo = mandC(S.dead); ap = 0.1;
      } else { // plano aberto e parado
        const u = t - 8.64;
        cp = R.localToWorld(V(-1.6 - 0.15 * u / 5.4, 4.6, 9.2 + 0.3 * u / 5.4)); ct = R.localToWorld(V(0.1, 0.15, 0));
        fo = R.localToWorld(V(0, 0.2, 0)); ap = 0.025;
      }
      place(c, [cp.x, cp.y, cp.z], [ct.x, ct.y, ct.z]);
      return {
        dof: { focus: c.position.distanceTo(fo), aperture: ap, maxblur: 0.014 }, bloom: 0.3, vig: 0.55 + 0.15 * dim, exposure: 1 - 0.28 * dim,
        pts: { nervura: R.localToWorld(V(0.55, -0.02, 0)), mand: mandC(S.dead) },
      };
    },
  };
}

// P15 (59,6–60,25): corte seco pro Escuro-Toca, 0,5 s de silêncio visual.
function sSoQue() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
  const c = cam(30); c.position.set(0, 0, 5);
  return { scene, camera: c, update: () => (c.position.set(0, 0, 5), c.quaternion.identity(), { dark: 1, noCaption: true, vig: 0, bloom: 0 }) };
}

// P16 + P17 (60,25–79,4): raio-x — fungo âmbar no corpo inteiro, cérebro limpo; a rede abraça os
// músculos; zoom no músculo da mandíbula; recua: um fungo vestido de formiga.
function sRaioX({ makeStage }) {
  const scene = makeStage({ shadowSize: 2, sunDir: [-2, 5, 4], sun: 1.6, sky: { top: 0x140c07, mid: 0x22140c, horizon: 0x3a2214, floor: 0x120a06 }, hemi: [0xfff0e0, 0x2a180c, 0.9], envI: 1.2, rim: [0xffc890, 1.6, [3, 2, -4]] });
  const bg = bgPlane({ glowPos: [0.1, 0.1], glow: 0.3 }); bg.scale.set(10, 18, 1); bg.position.set(0.2, 0.2, -3); scene.add(bg);
  const x = makeXray(); scene.add(x.root);
  // a rede do fungo em âmbar (cor da narradora), como no roteiro
  x.root.traverse(o => { if (o.material && o.material.color && o.material.color.getHex() === MYC_COLOR) { o.material.color.setHex(0xffc23a); o.material.emissive.setHex(0x9a5206); } });
  const fill = new THREE.PointLight(0xffe8d0, 1.2, 3, 1.5); fill.position.set(0.3, 0.4, 0.6); scene.add(fill);
  const bh = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: 0xdfe8ff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  bh.renderOrder = 30; scene.add(bh);
  const brainObjs = [], hyMats = new Set();
  x.root.traverse(o => { if (o.material && o.material.color) { const h = o.material.color.getHex(); if (h === 0x8fb0ff) brainObjs.push(o); if (h === 0xffc23a) hyMats.add(o.material); } });
  const c = cam(28);
  return {
    scene, camera: c,
    update(t) {
      const k = easeInOut(range(t, 2.9, 6.1));
      x.update({ k, t });
      const mz = sm(range(t, 12.2, 12.6)) * (1 - sm(range(t, 16.3, 16.6)));
      for (const o of brainObjs) o.visible = mz < 0.5;
      for (const m of hyMats) { m.color.setHex(mz > 0.01 ? 0xf5a010 : 0xffc23a); m.emissive.setHex(mz > 0.01 ? 0xff8a00 : 0x9a5206); m.emissiveIntensity = 1 + 1.4 * mz; }
      scene.updateMatrixWorld(true);
      const brain = x.brainWorld();
      // destaque do cérebro limpo em "No cérebro, nenhum" (67,1)
      const hb = sm(range(t, 6.8, 7.4)) * (1 - 0.4 * sm(range(t, 8.6, 9.2)));
      bh.position.copy(brain); bh.scale.setScalar(0.18 + 0.03 * Math.sin(t * 4)); bh.material.opacity = 0.55 * hb * (1 - mz);
      // câmera
      const W0 = V(0.28, 0.25, -0.02);
      const keys = [
        [0, [0.43, 0.62, 2.1], W0.toArray()],
        [6.6, [0.36, 0.45, 1.25], [0.33, 0.27, -0.02]],
        [8.99, [0.37, 0.42, 1.1], [0.35, 0.28, -0.02]],
        [9.3, [0.18, 0.4, 0.85], [0.12, 0.25, -0.03]],       // tórax: a rede nos músculos
        [12.0, [0.2, 0.36, 0.7], [0.14, 0.24, -0.03]],
        [12.4, [0.5, 0.3, 0.62], [0.42, 0.26, -0.05]],         // músculo da mandíbula
        [16.4, [0.52, 0.29, 0.5], [0.43, 0.26, -0.05]],
        [17.4, [0.1, 0.55, 2.6], [0.05, 0.24, -0.02]],         // recua: corpo inteiro
        [19.2, [0.0, 0.6, 2.9], [0.02, 0.24, -0.02]],
      ];
      let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
      const [ta, pa, la] = keys[i], [tb, pb, lb] = keys[i + 1];
      const u = easeInOut(range(t, ta, tb));
      const pos = pa.map((v, j) => lerp(v, pb[j], u)), lk = la.map((v, j) => lerp(v, lb[j], u));
      const sh = shake(t, 0.6, 8);
      place(c, [pos[0] + sh[0] * 0.3, pos[1] + sh[1] * 0.3, pos[2]], lk);
      const foc = V(...lk);
      return {
        dof: { focus: c.position.distanceTo(foc), aperture: 0.02, maxblur: 0.01 }, bloom: 0.7, vig: 0.62,
        dark: 1 - sm(range(t, 0, 0.35)),
        pts: { cerebro: brain, musculo: x.worker.body.localToWorld(V(0.01, 0.245, -0.03)), mandib: x.worker.head.localToWorld(V(0.06, 0.0, -0.05)) },
      };
    },
  };
}

// P18 (79,4–85,72): da nuca nasce a haste; dela chove esporo no chão.
function sHaste({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [150, 800], shadow: 12 });
  const S = plantScene(scene, { infected: 0.85 });
  golden(scene);
  const spores = makeSporeRain({ n: 800, rate: 160, life: 4.5, size: 0.06, fall: 0.9, spread: 0.3 });
  scene.add(spores.obj);
  const c = cam(30); c.far = 1500; c.near = 0.05;
  const o = new THREE.Vector3();
  S.stalk.update(0); scene.updateMatrixWorld(true);
  setSun(scene, [-1, 6, 2], S.dead.root.localToWorld(V(0.1, 0.7, 0)), 6, 200);
  return {
    scene, camera: c,
    update(t) {
      const g = easeOut(range(t, 1.4, 3.4));
      S.stalk.update(g);
      S.dead.update({ t: 0, inf: 0.88 + 0.12 * range(t, 0, 3), grip: 1, droop: 1, mand: 0.05, sway: 0, nod: -0.3, bob: -0.05 });
      scene.updateMatrixWorld(true);
      S.stalk.capsuleWorld(o);
      spores.update(t, o, { start: 3.6, wind: [0.02, 0, 0.01] });
      const R = S.dead.root;
      const k1 = easeInOut(range(t, 0, 3.4)), k2 = easeInOut(range(t, 3.6, 6.3));
      const cpL = V(lerp(-0.2, -0.35, k1), lerp(0.9, 1.75, k1), lerp(1.5, 3.4, k1)).lerp(V(-0.6, 2.7, 5.6), k2);
      const ctL = V(-0.02, lerp(0.45, 0.85, k1), 0).lerp(V(0, 1.75, 0), k2);
      const sh = shake(t, 1, 2);
      const cp = R.localToWorld(cpL.add(V(sh[0] * 8, sh[1] * 8, 0))), ct = R.localToWorld(ctL);
      place(c, [cp.x, cp.y, cp.z], [ct.x, ct.y, ct.z]);
      const nuca = S.stalk.group.getWorldPosition(V(0, 0, 0));
      const down = o.clone().add(V(0.1, -0.9, 0.05));
      return { dof: { focus: c.position.distanceTo(ct), aperture: 0.03, maxblur: 0.014 }, bloom: 0.6, vig: 0.55, pts: { nuca, esporos: down } };
    },
  };
}

// P19 (85,72–94,72): o cemitério ao redor do ninho — câmera baixa, 7 corpos com talo em profundidade
// em volta da base do tronco onde fica o ninho; a trilha viva passa no meio.
function sCemiterio({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [40, 420], shadow: 24 });
  golden(scene, 1.2);
  const TR = V(0.5, 0, -17);       // tronco do ninho
  const spots = [[0.9, 0.6, 0.7], [-1.7, -1.6, 2.2], [2.1, -4.2, 4.1], [-2.6, -6.8, 1.0], [3.0, -9.4, 5.3], [-1.2, -11.8, 3.1], [3.6, -13.2, 0.4]];
  const tpath = s => V(0.2 + Math.sin(s * 0.25) * 0.5, 0, 2 - s);
  const clear = [[0.3, 4, 3.5]];
  for (const [x, z] of spots) clear.push([x, z, 1.6]);
  for (let s = -2; s < 20; s += 1.5) { const p = tpath(s); clear.push([p.x, p.z, 0.9]); }
  const hAt = forestFloor(scene, { size: 400, area: 100, leaves: 1600, seed: 17, twigs: 50, seg: 220, clear, clearRemove: true });
  backdrop(scene, { r0: 200, r1: 900 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.95 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 260, 28, 1), bark);
  trunk.position.set(TR.x, hAt(TR.x, TR.z) + 128, TR.z); trunk.castShadow = trunk.receiveShadow = true; scene.add(trunk);
  // entrada do ninho: buraco escuro na base
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: 0x120a05 }));
  hole.position.set(TR.x, hAt(TR.x, TR.z) + 1.6, TR.z + 9.6); hole.scale.set(1, 0.7, 1); scene.add(hole);
  const proto = makeWorker({ seed: 61 });
  proto.update({ inf: 0.97, grip: 0.7, droop: 1, mand: 0, sway: 0, nod: -0.1 });
  const st = makeStalk({ len: 1.6 }); st.update(1); st.group.position.set(0.2, 0.31, 0); st.group.rotation.z = 0.3; proto.body.add(st.group);
  const parts = bakeObject(proto.root, { instanced: false });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const mats = spots.map(([x, z, a]) => { e.set(0, a, 0); q.setFromEuler(e); return m4.compose(V(x, hAt(x, z) + 0.06, z), q, V(1, 1, 1)).clone(); });
  for (const { geo, mat } of parts) { const im = new THREE.InstancedMesh(geo, mat, spots.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; scene.add(im); }
  const NA = 7, ants = [];
  for (let i = 0; i < NA; i++) { const w = makeWorker({ seed: 80 + i, tint: 0.95 + (i % 3) * 0.08 }); scene.add(w.root); ants.push(w); }
  const c = cam(34); c.far = 2000; c.near = 0.05;
  setSun(scene, [-1.2, 1.5, -2.6], V(0, 0, -6), 24, 300);
  amberRim(scene, 2.2, 1.5);
  return {
    scene, camera: c,
    update(t) {
      for (let i = 0; i < NA; i++) {
        const back = i % 2 === 1;
        const s = ((back ? 18 - i * 2.6 - t * 1.2 : -2 + i * 2.9 + t * 1.3) % 20 + 20) % 20 - 2;
        const p = tpath(s), p2 = tpath(s + (back ? -0.2 : 0.2));
        p.x += back ? 0.25 : -0.1;
        ants[i].root.position.set(p.x, hAt(p.x, p.z) + 0.06, p.z);
        ants[i].root.rotation.y = -Math.atan2(p2.z - p.z, p2.x - p.x);
        ants[i].update({ t: t + i, dist: t * 1.3 + i * 0.3, walk: 1, sway: 0.8, mand: 0.2 });
      }
      const k = easeInOut(range(t, 0, 9));
      const g = hAt(0, 2);
      const sh = shake(t, 0.8, 4);
      place(c, [lerp(1.6, 0.9, k) + sh[0], g + lerp(1.5, 1.0, k) + sh[1], lerp(5.2, 3.6, k)], [0, g + 0.35, -7]);
      const f0 = V(0.9, hAt(0.9, 0.6) + 0.3, 0.6);
      return { dof: { focus: c.position.distanceTo(V(0, g, -2)), aperture: 0.012, maxblur: 0.012 }, bloom: 0.4, vig: 0.45, exposure: 1.25 };
    },
  };
}

// P20 (94,72–100,0): a folha vira pedra — folha fóssil de Messel com a mesma mordida na nervura.
function slabTex() {
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), r = rng(501);
  c.fillStyle = '#5c5246'; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '40,34,28' : '120,108,92'},${0.08 + r() * 0.12})`; const y = r() * N; c.fillRect(0, y, N, 2 + r() * 9); }
  for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '30,26,22' : '150,140,120'},${0.1 + r() * 0.2})`; c.fillRect(r() * N, r() * N, 1 + r() * 3, 1 + r() * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const SCARS = [0.36, 0.5];
function fossilTex(L) {
  const Wc = 1024, Hc = 448, cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const c = cv.getContext('2d');
  const len = 16, wid = 7;
  const X = x => x / len * Wc, Y = z => Hc / 2 - z / wid * Hc;
  c.beginPath();
  for (let i = 0; i <= 60; i++) { const u = i / 60; const x = X(u * len), y = Y(L.half(u)); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  for (let i = 60; i >= 0; i--) { const u = i / 60; c.lineTo(X(u * len), Y(-L.half(u))); }
  c.closePath();
  c.fillStyle = 'rgba(52,36,22,0.82)'; c.fill();
  c.save(); c.clip();
  const r = rng(7);
  for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '90,64,40' : '30,20,12'},${0.1 + r() * 0.2})`; c.beginPath(); c.arc(r() * Wc, r() * Hc, 2 + r() * 14, 0, 7); c.fill(); }
  c.strokeStyle = 'rgba(150,120,85,0.75)'; c.lineCap = 'round';
  c.lineWidth = 7; c.beginPath(); c.moveTo(X(0), Hc / 2); c.lineTo(X(len * 0.97), Hc / 2); c.stroke();
  for (let i = 1; i < 12; i++) { const x0 = X(i / 12 * len * 0.92); for (const s of [1, -1]) { c.lineWidth = 3; c.beginPath(); c.moveTo(x0, Hc / 2); c.bezierCurveTo(x0 + 30, Hc / 2 - s * 50, x0 + 70, Hc / 2 - s * 110, x0 + 100, Hc / 2 - s * 170); c.stroke(); } }
  c.restore();
  // cicatrizes de mordida em halteres, cruzando a nervura central
  for (const u of SCARS) {
    const x = X(u * len);
    c.fillStyle = 'rgba(18,10,6,0.95)';
    for (const s of [1, -1]) { c.beginPath(); c.ellipse(x, Hc / 2 + s * 17, 9, 11, 0, 0, 7); c.fill(); }
    c.fillRect(x - 3.5, Hc / 2 - 17, 7, 34);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function sFossil({ makeStage }) {
  const scene = makeStage({ shadowSize: 20, sunDir: [-3, 5, 2], sun: 2.4, sky: { top: 0x1c120b, mid: 0x2a1a10, horizon: 0x4a2e18, floor: 0x1a100a }, hemi: [0xffe6c4, 0x2a180c, 0.8], envI: 0.8, rim: [0xffb870, 1.4, [4, 3, -5]] });
  const bg = bgPlane({ glowPos: [-0.2, 0.15], glow: 0.4 }); bg.scale.set(120, 200, 1); bg.position.set(0, -10, -40); bg.rotation.x = -0.6; scene.add(bg);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(34, 3, 24, 1, 1, 1), new THREE.MeshStandardMaterial({ map: slabTex(), roughness: 0.85, bumpMap: slabTex(), bumpScale: 0.6 }));
  slab.position.set(8, -1.5, 0); slab.receiveShadow = slab.castShadow = true; scene.add(slab);
  const leaf = makeLeaf(16, 7, { droop: 0.0, cup: 0.02 });
  leaf.group.position.set(0, 0.08, 0); scene.add(leaf.group);
  const lmats = []; leaf.group.traverse(o => { if (o.material) { o.material.transparent = true; lmats.push(o.material); } });
  const imp = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), new THREE.MeshStandardMaterial({ map: fossilTex(leaf.info), transparent: true, roughness: 0.8, depthWrite: false, opacity: 0 }));
  imp.rotation.x = -Math.PI / 2; imp.position.set(8, 0.015, 0); imp.receiveShadow = true; scene.add(imp);
  // anel âmbar em volta das mordidas
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 48), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; scene.add(ring);
  const ring2 = ring.clone(); ring2.material = ring.material; scene.add(ring2);
  const c = cam(32); c.far = 800;
  setSun(scene, [-2, 4, 1.5], V(8, 0, 0), 22, 120);
  return {
    scene, camera: c,
    update(t) {
      // 96,3: vira pedra
      const st = sm(range(t, 1.5, 2.9));
      const green = new THREE.Color(0xffffff), stone = new THREE.Color(0x6a5a48);
      for (const m of lmats) { m.opacity = 1 - st; if (m.color) m.color.copy(green).lerp(stone, Math.min(1, st * 1.6)); }
      leaf.group.visible = st < 0.999;
      imp.material.opacity = st;
      const rk = sm(range(t, 3.84, 4.2));
      const s0 = V(SCARS[0] * 16, 0.05, 0), s1 = V(SCARS[1] * 16, 0.05, 0);
      ring.position.copy(s0); ring2.position.copy(s1);
      ring.material.opacity = 0.9 * rk; ring.scale.setScalar(1 + 0.08 * Math.sin(t * 6));
      const k = easeInOut(range(t, 0, 5.28));
      const tg = V(lerp(7, 6.8, k), 0, 0);
      const cp = V(tg.x + lerp(-3, 0.5, k), lerp(22, 14, k), lerp(14, 9.5, k));
      place(c, [cp.x, cp.y, cp.z], [tg.x, tg.y, tg.z - 0.5]);
      return { dof: { focus: c.position.distanceTo(tg), aperture: 0.004, maxblur: 0.012 }, bloom: 0.4, vig: 0.6, pts: { mordida: s0.clone().add(V(0, 0, 0.7)) } };
    },
  };
}

// P21 (100,0–107,72): infográfico 48 milhões de anos; a gota pequena pulsa no canto ("Guarda esse número").
function sNumero({ makeStage, renderer }) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
  const c = new THREE.PerspectiveCamera(30, 720 / 1280, 0.1, 100); c.position.set(0, 0, 8); c.lookAt(0, 0, 0);
  const bg = bgPlane({ glowPos: [0.0, 0.12], glow: 0.42 }); bg.scale.set(12, 22, 1); bg.position.z = -4; scene.add(bg);
  const hand = reliefCard(maoPegada, { size: 1.3, depth: 0.1, color: PAL.terra, rough: 0.22, cc: 1, emissive: 0x3c1306 });
  const d = makeDrop(renderer, { fat: 1.1, content: hand }); hand.position.set(0.03, 0.06, 0);
  scene.add(d.group);
  const key = new THREE.DirectionalLight(0xffb067, 2.2); key.position.set(-5, 2.5, 3); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.6));
  // poeira âmbar flutuando
  const r = rng(12), n = 160, P = new Float32Array(n * 3), D = [];
  for (let i = 0; i < n; i++) D.push([r() * 8 - 4, r() * 14 - 7, r() * 3 - 2, r() * 6.28, 0.05 + r() * 0.1]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.05, map: softTex(), color: 0xffc860, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
  scene.add(dust);
  const hh = 8 * Math.tan(15 * Math.PI / 180), hw = hh * 720 / 1280;
  const toW = (px, py) => V((px / 720 * 2 - 1) * hw, (1 - py / 1280 * 2) * hh, 0);
  // linha do tempo proporcional: 66 Ma -> hoje
  const XL = 110, XR = 610, xOf = ma => XL + (66 - ma) / 66 * (XR - XL), YT = 700;
  return {
    scene, camera: c,
    update(t) {
      const T = t;
      // a câmera é fixa: recolocada a cada quadro (o whip do motor gira a câmera no lugar)
      c.position.set(0, 0, 8); c.quaternion.identity(); c.lookAt(0, 0, 0);
      D.forEach(([x, y, z, ph, sp], i) => { P[i * 3] = x + Math.sin(T * 0.3 + ph) * 0.2; P[i * 3 + 1] = ((y + T * sp + 7) % 14) - 7; P[i * 3 + 2] = z; });
      geo.attributes.position.needsUpdate = true;
      // gota no canto: entra com pop e pulsa
      const g = clamp(T / 0.35), pop = g < 1 ? easeOut(g) * (1 + 0.25 * Math.sin(g * Math.PI)) : 1;
      const p = toW(622, 300); d.group.position.copy(p);
      d.group.scale.setScalar(0.21 * pop * (1 + 0.05 * Math.sin(T * 4)));
      d.group.rotation.set(0, -0.25 + 0.15 * Math.sin(T * 1.2), -0.06);
      // número: conta até 48 com a fala (101,5 -> 102,9)
      const nk = easeOut(range(T, 1.5, 2.9)), num = Math.round(48 * nk);
      const show = T >= 1.5;
      const pn = T >= 1.5 ? 1 + 0.14 * Math.sin(Math.min(1, (T - 1.5) / 0.3) * Math.PI) : 0;
      const pm = T >= 2.56 ? 1 + 0.12 * Math.sin(Math.min(1, (T - 2.56) / 0.3) * Math.PI) : 0;
      const lineW = easeOut(range(T, 3.2, 3.9));
      const m48 = T >= 3.35, m66 = T >= 4.1, br = range(T, 6.5, 6.9);
      let h = '';
      if (show) h += `<div class="ink" style="left:0;right:0;top:330px;text-align:center;font-size:250px;line-height:.8;color:#F5B81C;-webkit-text-stroke:12px #24150E;transform:scale(${pn})"><span style="font-size:120px;vertical-align:60px">~</span>${num}</div>`;
      if (T >= 2.56) h += `<div class="ink" style="left:0;right:0;top:545px;text-align:center;font-size:46px;transform:scale(${pm})">MILHÕES DE ANOS</div>`;
      if (lineW > 0) {
        h += `<div style="position:absolute;left:${XL}px;top:${YT - 3}px;width:${(XR - XL) * lineW}px;height:6px;border-radius:3px;background:#FFF3DC;box-shadow:0 0 0 2px #24150E"></div>`;
        h += `<div style="position:absolute;left:${XR - 14 + (lineW - 1) * 500}px;top:${YT - 9}px;width:0;height:0;border-left:16px solid #FFF3DC;border-top:9px solid transparent;border-bottom:9px solid transparent;opacity:${lineW}"></div>`;
        if (lineW > 0.95) h += `<div class="ink" style="left:${XR - 60}px;top:${YT + 22}px;font-size:28px">HOJE</div>`;
      }
      const dot = (x, col, s) => `<div style="position:absolute;left:${x - s / 2}px;top:${YT - s / 2}px;width:${s}px;height:${s}px;border-radius:50%;background:${col};box-shadow:0 0 0 3px #24150E,0 0 18px ${col}"></div>`;
      if (m66) { const s = 1 + 0.3 * Math.sin(Math.min(1, (T - 4.1) / 0.25) * Math.PI); h += dot(xOf(66), '#C2562A', 22 * s) + `<div class="ink" style="left:${xOf(66) - 40}px;top:${YT + 22}px;font-size:28px">66 Ma</div><div class="ink" style="left:${xOf(66) - 46}px;top:${YT + 56}px;font-size:20px;-webkit-text-stroke:6px #24150E">FIM DOS<br>DINOSSAUROS</div>`; }
      if (m48) { const s = 1 + 0.3 * Math.sin(Math.min(1, (T - 3.35) / 0.25) * Math.PI); h += dot(xOf(48), '#F5B81C', 30 * s) + `<div class="ink" style="left:${xOf(48) - 34}px;top:${YT + 22}px;font-size:28px;color:#F5B81C">48 Ma</div><div class="ink" style="left:${xOf(48) - 30}px;top:${YT + 56}px;font-size:20px;-webkit-text-stroke:6px #24150E">A FOLHA</div>`; }
      if (br > 0) {
        const x0 = xOf(66), x1 = xOf(48);
        h += `<div style="position:absolute;left:${x0}px;top:${YT - 58}px;width:${(x1 - x0) * easeOut(br)}px;height:22px;border:4px solid #F5B81C;border-bottom:none;border-radius:8px 8px 0 0;filter:drop-shadow(0 0 2px #24150E)"></div>`;
        h += `<div class="ink" style="left:${(x0 + x1) / 2 - 40}px;top:${YT - 104}px;font-size:32px;color:#F5B81C;opacity:${br}">18 Ma</div>`;
      }
      return { html: h, bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.35, pts: { m48: toW(xOf(48), YT + 8), m66: toW((xOf(66) + xOf(48)) / 2, YT - 60) } };
    },
  };
}

// P22 (107,72–119,16): de volta à infectada com a haste; um fungo branco como neve cobre a haste
// e a garoa de esporos para.
function sInimigo({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [150, 800], shadow: 12 });
  const S = plantScene(scene, { infected: 1.0 });
  golden(scene);
  const spores = makeSporeRain({ n: 800, rate: 160, life: 4.5, size: 0.06, fall: 0.9, spread: 0.3 });
  scene.add(spores.obj);
  // hiperparasita: tufos brancos ao longo da haste (coordenadas da haste)
  const r = rng(808), NP = 340;
  const pg = new THREE.IcosahedronGeometry(1, 2);
  const pm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0xffffff), emissive: 0x2c2a26 });
  const puffs = new THREE.InstancedMesh(pg, pm, NP); puffs.castShadow = true; puffs.frustumCulled = false;
  S.stalk.group.add(puffs);
  const PD = [];
  for (let i = 0; i < NP; i++) {
    const u = Math.min(0.99, r() ** 0.8), p = S.stalk.curve.getPointAt(u), tg = S.stalk.curve.getTangentAt(u);
    const a = r() * 6.28, n1 = V(1, 0, 0).cross(tg).normalize(), n2 = tg.clone().cross(n1);
    const nearCap = Math.abs(u - 0.58) < 0.08;
    const rad = (0.026 - 0.014 * u) * (nearCap ? 2.6 : 1.1);
    PD.push({ u, p: p.addScaledVector(n1, Math.cos(a) * rad).addScaledVector(n2, Math.sin(a) * rad), s: (0.012 + r() * 0.014) * (nearCap ? 1.8 : 1) });
  }
  const capMat = S.stalk.cap.material, capC0 = capMat.color.clone();
  const c = cam(30); c.far = 1500; c.near = 0.05;
  const o = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  scene.updateMatrixWorld(true);
  setSun(scene, [-1, 6, 2], S.dead.root.localToWorld(V(0.1, 0.9, 0)), 6, 200);
  return {
    scene, camera: c,
    update(t) {
      S.stalk.update(1);
      S.dead.update({ t: 0, inf: 1, grip: 1, droop: 1, mand: 0.05, sway: 0, nod: -0.3, bob: -0.05 });
      const front = easeInOut(range(t, 2.2, 5.0));
      PD.forEach((d, i) => { const g = sm((front * 1.15 - d.u) / 0.12); m4.compose(d.p, q, V(1, 1, 1).multiplyScalar(d.s * g + 1e-5)); puffs.setMatrixAt(i, m4); });
      puffs.instanceMatrix.needsUpdate = true;
      capMat.color.copy(capC0).lerp(new THREE.Color(0x6a5a4a), sm(range(t, 7.4, 8.4)));
      scene.updateMatrixWorld(true);
      S.stalk.capsuleWorld(o);
      spores.update(t + 4, o, { on: 1 - sm(range(t, 4.4, 5.5)), wind: [0.02, 0, 0.01] });
      const R = S.dead.root;
      const k = easeInOut(range(t, 0, 8.2)), k2 = easeInOut(range(t, 8.28, 11.44));
      const cpL = V(lerp(-0.9, 0.4, k), lerp(1.6, 1.3, k), lerp(3.6, 3.0, k)).lerp(V(-1.6, 3.6, 11), k2);
      const ctL = V(0, lerp(0.9, 0.95, k), 0).lerp(V(0, 1.2, 0), k2);
      const sh = shake(t, 0.8, 11);
      const cp = R.localToWorld(cpL.add(V(sh[0] * 6, sh[1] * 6, 0))), ct = R.localToWorld(ctL);
      place(c, [cp.x, cp.y, cp.z], [ct.x, ct.y, ct.z]);
      return { dof: { focus: c.position.distanceTo(ct), aperture: 0.03 * (1 - 0.6 * k2), maxblur: 0.014 }, bloom: 0.55, vig: 0.55, pts: { coat: S.stalk.group.localToWorld(S.stalk.curve.getPointAt(0.35)) } };
    },
  };
}

// P23 (119,16–128,36): a trilha viva de novo, luz de fim de tarde; uma irmã leva um corpo embora;
// a câmera sobe pra floresta.
function sColonia({ makeStage }) {
  const scene = forestStage(makeStage, { fog: [60, 700] });
  const trail = x => Math.sin(x * 0.08) * 1.2;
  const hAt = forestFloor(scene, { size: 260, area: 60, leaves: 1200, seed: 13, trail, trailW: 1.0, twigs: 40, seg: 220, clear: [[-1, 0, 4], [2, 3.5, 4], [-5, 0, 3], [4, 1, 3]] });
  backdrop(scene, { r0: 300, r1: 1100, n: 44, shrubs: 70 });
  golden(scene, 1.3);
  const T = trailAnts(scene, hAt, trail, { n: 14, both: true, x0: -14 });
  // irmã carregando um corpo
  const car = makeWorker({ seed: 70 }); scene.add(car.root);
  const corpse = makeWorker({ seed: 61 });
  corpse.update({ inf: 0.62, grip: 0.7, droop: 1, mand: 0, sway: 0, nod: -0.1 });
  corpse.root.scale.setScalar(0.72); corpse.root.position.set(0.3, -0.02, 0); corpse.root.rotation.set(0.25, 0.0, 0.95);
  // (v2) a irmã carregando o corpo não ficou legível: trilha viva e limpa seguindo em frente
  const c = cam(32); c.far = 3000; c.near = 0.05;
  setSun(scene, [-1.3, 1.6, -3], V(3, 0, 0), 10);
  amberRim(scene, 2.0);
  return {
    scene, camera: c,
    update(t) {
      T.update(t + 5);
      const x = -2.2 + t * 1.25, z = trail(x) + 0.35;
      car.root.position.set(x, hAt(x, z) + 0.06, z);
      car.root.rotation.y = -Math.atan2(trail(x + 0.2) - trail(x), 0.2);
      car.update({ t, dist: t * 1.25, walk: 1, sway: 0.8, mand: 0.22 });
      scene.updateMatrixWorld(true);
      const tg = V(x + 0.3, hAt(x, z) + 0.25, z);
      const up = easeInOut(range(t, 5.0, 9.2));
      const sh = shake(t, 1, 3);
      const cp = V(tg.x + lerp(0.15, 6, up) + sh[0], tg.y + lerp(0.3, 38, up) + sh[1], tg.z + lerp(2.7, 46, up));
      const lk = V(tg.x - lerp(0.05, -8, up), tg.y + lerp(0.0, 30, up), tg.z - lerp(0, 60, up));
      place(c, [cp.x, cp.y, cp.z], [lk.x, lk.y, lk.z]);
      return { dof: { focus: c.position.distanceTo(up > 0.5 ? lk : tg), aperture: lerp(0.05, 0.002, up), maxblur: 0.018 }, bloom: 0.4, vig: 0.5, exposure: 1.12 };
    },
  };
}

// P24 (128,36–136,86): a operária saudável numa folha, serena; a resina escorre, envolve a cena e
// vira uma gota de âmbar com a imagem dentro; logo e "Pode voltar a ser gente".
function sFinal({ makeStage, renderer }) {
  const F = forestStage(makeStage, { fog: [80, 600], shadow: 10 });
  const hAt = forestFloor(F, { size: 400, area: 100, leaves: 1400, seed: 5, twigs: 60, seg: 200 });
  backdrop(F, { r0: 300, r1: 1100 });
  golden(F, 1.2);
  const plant = makePlant({ height: 45, biteH: 30, seed: 5, nLeaves: 9 }); F.add(plant.group);
  plant.group.position.y = hAt(0, 0) - 1;
  const leaf = plant.bite.leaf;
  const w = makeWorker({ seed: 3 });
  // em cima da folha, no meio, de lado pra câmera
  const u0 = 0.42, P0 = leaf.info.mid(u0), P1 = leaf.info.mid(u0 + 0.02);
  const tan = P1.clone().sub(P0).normalize(), nrm = V(-tan.y, tan.x, 0).normalize();
  const yaw = 0.9, fwd = tan.clone().applyAxisAngle(nrm, yaw), zz = new THREE.Vector3().crossVectors(fwd, nrm).normalize();
  w.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, nrm, zz));
  w.root.position.copy(P0).addScaledVector(nrm, 0.02);
  leaf.group.add(w.root);
  const c = cam(30); c.far = 3000; c.near = 0.05;
  F.updateMatrixWorld(true);
  const antW = () => w.root.localToWorld(V(-0.05, 0.25, 0));
  setSun(F, [-1.6, 1.6, -2.6], antW(), 8, 200);
  const T_F = 3.16; // 131,52: "Pronto." — a cena congela
  function poseF(t) {
    w.update({ t, sway: 0.7, mand: 0.22 + 0.04 * Math.sin(t * 2), nod: 0.02 });
    F.updateMatrixWorld(true);
    const a = antW();
    const k = easeInOut(range(t, 0, 2.8));
    const ang = lerp(0.25, 0.95, k), R = lerp(5.0, 4.3, k), h = lerp(1.9, 1.4, k);
    // câmera em volta, relativa à formiga (ângulo em torno do eixo y do mundo)
    place(c, [a.x + Math.sin(ang) * R, a.y + h, a.z + Math.cos(ang) * R], [a.x, a.y - 0.03, a.z]);
    return { dof: { focus: c.position.distanceTo(a), aperture: 0.05, maxblur: 0.018 }, bloom: 0.4, vig: 0.5 };
  }
  // ---- cena da gota (fechamento)
  const D = new THREE.Scene(); D.background = new THREE.Color(PAL.toca);
  const camD = new THREE.PerspectiveCamera(34, 720 / 1280, 0.01, 100);
  const bg = bgPlane({ glowPos: [-0.4, 0.1], glow: 0.26 }); bg.scale.set(16, 28, 1); bg.position.z = -5; D.add(bg);
  let drop = null;
  const keyD = new THREE.DirectionalLight(0xffb067, 2.2); keyD.position.set(-5, 2.5, 3); D.add(keyD);
  D.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.5));
  const shot = {
    scene: F, camera: c, extraScenes: [D],
    freeze() { const r = poseF(T_F); return { scene: F, camera: c, t: 128.36 + T_F, ...r }; },
    update(t, tAbs) {
      if (t < T_F) {
        const r = poseF(t);
        return { ...r, pts: { formiga: antW() } };
      }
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
      }
      return {
        scene: D, camera: camD, keepFov: true, html,
        resin: { img: fz.raw, w: fz.w, h: fz.h, uT, alpha },
        bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.38 + 0.1 * p,
        zoom: 0.08 * Math.sin(range(u, T_X0 - 0.1, T_X1 + 0.2) * Math.PI),
        noCaption: tAbs >= 133.55,
      };
    },
  };
  return shot;
}

// ---------------------------------------------------------------------------------
export const SHOTS = [
  { name: 'P01 abertura', start: 0, end: 2.0, build: sAbertura },
  { name: 'P02-03 operária', start: 2.0, end: 10.12, build: sOperaria },
  { name: 'P04 trilha', start: 10.12, end: 13.12, build: sTrilha },
  { name: 'P05-06a esporo', start: 13.12, end: 18.8, build: sEsporo },
  { name: 'P06b casca', start: 18.8, end: 22.32, build: sCasca },
  { name: 'P07 espalha', start: 22.32, end: 27.56, build: sEspalha },
  { name: 'P08 desobedece', start: 27.56, end: 31.2, build: sDesobedece },
  { name: 'P09 sem rumo', start: 31.2, end: 35.92, build: sSemRumo },
  { name: 'P10 tremedeira', start: 35.92, end: 40.32, build: sTremedeira },
  { name: 'P11 régua', start: 40.32, end: 45.56, build: sRegua },
  { name: 'P12-14 mordida', start: 45.56, end: 59.6, build: sMordida },
  { name: 'P15 só que', start: 59.6, end: 60.25, build: sSoQue },
  { name: 'P16-17 raio-x', start: 60.25, end: 79.4, build: sRaioX },
  { name: 'P18 haste', start: 79.4, end: 85.72, build: sHaste },
  { name: 'P19 cemitério', start: 85.72, end: 94.72, build: sCemiterio },
  { name: 'P20 fóssil', start: 94.72, end: 100.0, build: sFossil },
  { name: 'P21 48 Ma', start: 100.0, end: 107.72, build: sNumero },
  { name: 'P22 inimigo', start: 107.72, end: 119.16, build: sInimigo },
  { name: 'P23 colônia', start: 119.16, end: 128.36, build: sColonia },
  { name: 'P24 final', start: 128.36, end: 999, build: sFinal },
];

export const TRANS = [
  [10.12, 'whip', 1], [13.12, 'zoom'], [17.56, 'whip', -1], [18.8, 'zoom'], [22.32, 'zoom'], [27.56, 'whip', 1],
  [31.2, 'whip', -1], [35.92, 'whip', 1], [38.38, 'whipv', 1], [40.32, 'zoom'], [45.56, 'zoom'], [50.48, 'zoom'],
  [54.2, 'blur'], [69.24, 'zoom'], [72.44, 'zoom'], [76.76, 'blur'], [79.4, 'whip', 1], [85.72, 'whip', -1], [94.72, 'zoom'],
  [100.0, 'whip', 1], [107.72, 'whip', -1], [119.16, 'whip', 1], [128.36, 'zoom'],
];

// [início, fim, texto (*palavra* = amarelo), {y, size, static}]
export const TITLES = [
  [0, 2.49, 'HOJE VOCÊ NÃO É *GENTE*', { size: 60, y: 140 }],
  [2.49, 5.0, 'FORMIGA *CARPINTEIRA*'],
  [5.0, 10.12, '*3 SEMANAS*'],
  [10.12, 13.12, 'A *TRILHA*'],
  [13.12, 17.56, 'UM *ESPORO*'],
  [17.56, 22.32, 'GRUDOU NA *CASCA*'],
  [22.32, 27.56, 'ELE SE *ESPALHA*'],
  [27.56, 31.2, 'O CORPO *DESOBEDECE*'],
  [31.2, 35.92, '*SEM RUMO*'],
  [35.92, 40.32, '*TREMEDEIRA*'],
  [40.32, 45.56, '*60 a 180 cm* DO CHÃO'],
  [45.56, 50.48, 'NA *NERVURA*'],
  [50.48, 54.2, '*TRAVOU*'],
  [54.2, 59.6, '*ATÉ 6 HORAS*'],
  [59.6, 60.25, 'SÓ QUE*...*', { static: true, y: 590, size: 84 }],
  [60.25, 69.24, 'O CÉREBRO FICOU *LIMPO*'],
  [69.24, 79.4, 'UM FUNGO *VESTIDO* DE FORMIGA'],
  [79.4, 85.72, 'NASCE DA *NUCA*'],
  [85.72, 94.72, 'CEMITÉRIO NA *PORTA DE CASA*'],
  [94.72, 100.0, '*FÓSSIL*'],
  [100.0, 107.72, 'GUARDA ESSE *NÚMERO*'],
  [107.72, 119.16, 'O FUNGO TEM *INIMIGO*'],
  [119.16, 128.36, 'A COLÔNIA *CONTINUA*'],
  [131.52, 999, 'PODE VOLTAR A SER *GENTE*'],
];

// pílulas: t..t1 (absoluto), at = posição na tela (720x1280), pt = ponto 3D devolvido pelo plano (linha)
export const PILLS = [
  { t: 3.05, t1: 5.0, text: 'CAMPONOTUS', at: [470, 330], pt: 'thorax' },
  { t: 6.03, t1: 10.12, text: 'CERCA DE 3 SEMANAS', data: 1, at: [360, 300] },
  { t: 12.03, t1: 13.12, text: 'SUAS IRMÃS', at: [420, 330], pt: 'irma' },
  { t: 14.68, t1: 17.56, text: 'ESPORO', at: [230, 330], pt: 'esporo' },
  { t: 15.92, t1: 17.56, text: 'FININHO COMO FIO', at: [450, 820], pt: 'esporo2' },
  { t: 20.05, t1: 22.32, text: 'CASCA', at: [190, 330], pt: 'casca' },
  { t: 24.82, t1: 27.56, text: 'CABEÇA', at: [560, 330], pt: 'cabeca' },
  { t: 25.72, t1: 27.56, text: 'BARRIGA', at: [170, 330], pt: 'barriga' },
  { t: 26.8, t1: 27.56, text: 'PERNAS', at: [380, 840], pt: 'perna' },
  { t: 32.05, t1: 35.92, text: 'FORA DA TRILHA', at: [400, 330], pt: 'formiga' },
  { t: 41.84, t1: 45.56, text: 'BRASIL: 60–180 cm', data: 1, at: [430, 300], pt: 'faixa' },
  { t: 44.4, t1: 45.56, text: 'MÉDIA EM MANAUS: 109 cm', data: 1, at: [330, 820], pt: 'marca' },
  { t: 47.31, t1: 50.48, text: 'MANDÍBULA', at: [520, 820], pt: 'mand' },
  { t: 48.26, t1: 50.48, text: 'NERVURA', at: [200, 330], pt: 'nervura' },
  { t: 52.13, t1: 54.2, text: 'CÃIBRA QUE NÃO SOLTA', data: 1, at: [360, 820] },
  { t: 55.42, t1: 59.6, text: 'ATÉ 6 HORAS', data: 1, at: [360, 820] },
  { t: 62.09, t1: 69.24, text: 'CÉREBRO', at: [520, 330], pt: 'cerebro' },
  { t: 67.61, t1: 69.24, text: 'NO CÉREBRO: 0', data: 1, at: [360, 820] },
  { t: 71.16, t1: 72.44, text: 'MÚSCULOS', at: [220, 330], pt: 'musculo' },
  { t: 72.97, t1: 76.76, text: 'ATÉ 1/3 DA MANDÍBULA', data: 1, at: [360, 820], pt: 'mandib' },
  { t: 81.11, t1: 83.08, text: 'NUCA', at: [520, 330], pt: 'nuca' },
  { t: 84.11, t1: 85.72, text: 'ESPOROS', at: [520, 820], pt: 'esporos' },
  { t: 85.87, t1: 90.4, text: 'MINAS GERAIS', at: [360, 330] },
  { t: 90.57, t1: 94.72, text: '17 DE 17 NINHOS', data: 1, at: [360, 330] },
  { t: 97.33, t1: 100.0, text: 'ALEMANHA', at: [360, 300] },
  { t: 98.56, t1: 100.0, text: 'MESMA MORDIDA', at: [470, 820], pt: 'mordida' },
  { t: 103.19, t1: 106.5, text: '~48 MILHÕES DE ANOS', data: 1, at: [360, 860], pt: 'm48' },
  { t: 106.66, t1: 107.72, text: '18 Ma DEPOIS DOS DINOSSAUROS', data: 1, at: [360, 860], pt: 'm66' },
  { t: 110.27, t1: 116.0, text: 'OUTRO FUNGO', at: [520, 330], pt: 'coat' },
  { t: 116.42, t1: 119.16, text: 'MAIS DA METADE: 55%', data: 1, at: [360, 330] },
  { t: 126.27, t1: 128.36, text: 'NÃO PEGA EM GENTE', data: 1, at: [360, 330] },
  { t: 128.62, t1: 131.45, text: '1 FUNGO = 1 FORMIGA', at: [360, 330], pt: 'formiga' },
];
