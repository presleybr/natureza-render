// KIT Na Pele do Bicho — MOTOR (derivado do main.js aprovado do ep01/ep02). NÃO EDITAR por episódio.
// O episódio mora em src/ep/: shots.js (SHOTS, TRANS, TITLES, PILLS) e captions.js (gerado).
// Regra: só o plano atual fica vivo; ao trocar, o anterior é descartado e recriado do zero.
// renderAt(t) depende só de t.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SHOTS, TRANS, TITLES, PILLS } from './ep/shots.js';
import { CAPTIONS, DURATION } from './ep/captions.js';
import { RESIN_FRAG } from './kit/resina.js';

const W = 720, H = 1280;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.localClippingEnabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').prepend(renderer.domElement);

const SKY_FRAG = `
  uniform vec3 top, mid, horizon, floorC; varying vec3 vDir;
  void main(){
    vec3 d = normalize(vDir); float y = d.y;
    vec3 c = y > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0,0.15,y)), top, smoothstep(0.1,0.8,y))
                     : mix(horizon, floorC, smoothstep(0.0,-0.1,y));
    gl_FragColor = vec4(c,1.0);
    #include <colorspace_fragment>
  }`;
export function skyMaterial(cols = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(cols.top ?? 0x8fb4d8) }, mid: { value: new THREE.Color(cols.mid ?? 0xbdd3e4) },
      horizon: { value: new THREE.Color(cols.horizon ?? 0xf1e2c6) }, floorC: { value: new THREE.Color(cols.floor ?? 0x9a6a44) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, toneMapped: false,
  });
}
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
{
  const s = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 32), skyMaterial({ top: 0x8a7a6a, mid: 0xa89276, horizon: 0xd8c0a0, floor: 0x4a2c18 }));
  s.material.toneMapped = true; envScene.add(s);
  const panel = (w, h, pos, col) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
  };
  panel(8, 4, [-6, 8, 6], new THREE.Color(3.2, 2.9, 2.5));
  panel(4, 10, [9, 3, -2], new THREE.Color(1.6, 1.3, 1.0));
  panel(10, 3, [0, 4, -9], new THREE.Color(0.9, 0.8, 0.7));
}
const envTex = pmrem.fromScene(envScene, 0.02).texture;

export function makeStage({ shadowSize = 3, sunDir = [-3, 6, 4], sun = 2.3, sky = {}, hemi = [0xffe8cc, 0x6a4022, 0.7], envI = 1.0, rim = [0xffd9b0, 1.0, [4, 3, -5]] } = {}) {
  const scene = new THREE.Scene();
  scene.environment = envTex;
  scene.environmentIntensity = envI;
  const skym = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), skyMaterial(sky));
  skym.frustumCulled = false; skym.renderOrder = -10;
  scene.add(skym); scene.userData.sky = skym;
  const hl = new THREE.HemisphereLight(hemi[0], hemi[1], hemi[2]); scene.add(hl);
  const key = new THREE.DirectionalLight(0xffefd8, sun);
  key.position.set(...sunDir); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const c = key.shadow.camera; c.left = c.bottom = -shadowSize; c.right = c.top = shadowSize; c.near = 0.5; c.far = 40;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
  scene.add(key, key.target);
  const rl = new THREE.DirectionalLight(rim[0], rim[1]); rl.position.set(...rim[2]); scene.add(rl);
  scene.userData.key = key; scene.userData.hemi = hl; scene.userData.rim = rl;
  return scene;
}

// ---------- pós ----------
const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const dummyScene = new THREE.Scene(), dummyCam = new THREE.PerspectiveCamera();
const renderPass = new RenderPass(dummyScene, dummyCam);
const bokeh = new BokehPass(dummyScene, dummyCam, { focus: 2, aperture: 0.002, maxblur: 0.01 });
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.25, 0.4, 1.6);
const resin = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uImg: { value: null }, uT: { value: 0 }, uAsp: { value: W / H }, uAlpha: { value: 1 }, uTime: { value: 0 }, uImgAsp: { value: new THREE.Vector2(W, H) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: RESIN_FRAG,
});
resin.enabled = false;
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.5 }, uWarm: { value: 1.0 }, uBlur: { value: new THREE.Vector2() }, uZoom: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uWarm, uZoom; uniform vec2 uBlur; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
    void main(){ vec4 c = vec4(0.0);
      for (int i = 0; i < 16; i++) { float k = float(i) / 15.0 - 0.5;
        vec2 uv = vUv + uBlur * k + (vUv - 0.5) * uZoom * k;
        c += texture2D(tDiffuse, clamp(uv, 0.001, 0.999)); }
      c /= 16.0;
      c.rgb = mix(c.rgb, c.rgb * vec3(1.04, 0.99, 0.9), uWarm);
      c.rgb = mix(vec3(dot(c.rgb, vec3(.299,.587,.114))), c.rgb, 1.06);
      vec2 q = vUv - 0.5; q.x *= 0.5625;
      c.rgb *= 1.0 - uVig * smoothstep(0.14, 0.66, length(q));
      c.rgb += (h(vUv*1280.0) - 0.5) * 0.022;
      gl_FragColor = c; }`,
});
composer.addPass(renderPass);
composer.addPass(bokeh);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(resin);
composer.addPass(grade);

// ---------- overlays ----------
const capEl = document.getElementById('cap');
const titleEl = document.getElementById('title');
const fadeEl = document.getElementById('fade');
const flashEl = document.getElementById('flash');
const hud = document.getElementById('hud');
const infoEl = document.getElementById('info');
const svg = document.getElementById('lsvg');
const pillBox = document.getElementById('pills');
const fmt = s => s.replace(/\*(.+?)\*/g, '<span class="y">$1</span>');
// pop elástico (DNA): maior e depois volta, em ~0,25 s
const popEl = dt => { if (dt < 0) return 0; const k = Math.min(1, dt / 0.25); return 1 + 0.18 * Math.sin(k * Math.PI) * (1 - k * 0.3) - 0.35 * (1 - Math.min(1, dt / 0.09)) ** 2; };
// pulo da palavra-chave: 100 -> 112 -> 100 %
const jump = dt => dt < 0 ? 1 : 1 + 0.12 * Math.sin(Math.min(1, dt / 0.22) * Math.PI);
const DROP_SVG = '<svg viewBox="0 0 20 26" width="15" height="20" style="margin-right:7px;vertical-align:-2px"><path d="M10 1 C10 1 2 11 2 16.5 A8 8 0 0 0 18 16.5 C18 11 10 1 10 1Z" fill="#F5B81C" stroke="#FFF3DC" stroke-width="1.2"/><ellipse cx="7" cy="15" rx="1.8" ry="3" fill="#fff" opacity=".6"/></svg>';

const pillEls = [], lineEls = [], dotEls = [];
for (let i = 0; i < 4; i++) {
  const d = document.createElement('div'); d.className = 'pill'; pillBox.appendChild(d); pillEls.push(d);
  const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('class', 'lline'); svg.appendChild(l); lineEls.push(l);
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('class', 'ldot'); c.setAttribute('r', 5); svg.appendChild(c); dotEls.push(c);
}

const built = new Map();
function disposeShot(sh) {
  sh.scene?.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) m.dispose();
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
  });
  for (const s of sh.extraScenes || []) s.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  sh.dispose?.();
  renderer.renderLists.dispose();
}
function getShot(i) {
  for (const [k, sh] of built) if (k !== i) { disposeShot(sh); built.delete(k); }
  if (!built.has(i)) built.set(i, SHOTS[i].build({ makeStage, W, H, renderer }));
  return built.get(i);
}
const _p = new THREE.Vector3();
const toScreen = (v, cam) => { _p.copy(v).project(cam); return [(_p.x * 0.5 + 0.5) * W, (1 - (_p.y * 0.5 + 0.5)) * H, _p.z]; };

// render de uma vista (cena + câmera + parâmetros) pelo composer
function renderView(sc, cam, r, t) {
  cam.aspect = W / H; cam.updateProjectionMatrix();
  if (sc.userData.sky) sc.userData.sky.position.copy(cam.position);
  renderPass.scene = bokeh.scene = sc;
  renderPass.camera = bokeh.camera = cam;
  const dof = r.dof || { focus: 3, aperture: 0, maxblur: 0 };
  bokeh.enabled = dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  bokeh.uniforms.aperture.value = dof.aperture;
  bokeh.uniforms.maxblur.value = dof.maxblur ?? 0.012;
  bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
  bloom.strength = (r.bloom ?? 0.3) * 0.6;
  bloom.threshold = r.bloomT ?? 1.6; bloom.radius = r.bloomR ?? 0.4;
  renderer.toneMappingExposure = r.exposure ?? 1.0;
  grade.uniforms.uTime.value = t;
  grade.uniforms.uVig.value = r.vig ?? 0.5;
  grade.uniforms.uWarm.value = r.warm ?? 1.0;
  composer.render();
}

window.DURATION = DURATION;
window.__erros = [];
window.addEventListener('error', e => window.__erros.push(String(e.message || e)));
window.renderAt = (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const def = SHOTS[idx];
  const shot = getShot(idx);
  const lt = t - def.start;

  // congelamento (fechamento): a última cena é renderizada uma vez num tempo fixo e vira textura
  if (shot.freeze && !shot.frozen) {
    const fr = shot.freeze();
    resin.enabled = false; grade.uniforms.uBlur.value.set(0, 0); grade.uniforms.uZoom.value = 0;
    renderView(fr.scene, fr.camera, fr, fr.t);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').drawImage(renderer.domElement, 0, 0);
    const raw = new THREE.CanvasTexture(cv); raw.colorSpace = THREE.NoColorSpace;
    const lin = new THREE.CanvasTexture(cv); lin.colorSpace = THREE.SRGBColorSpace;
    shot.frozen = { raw, lin, w: W, h: H };
  }

  const r = shot.update(lt, t) || {};
  const sc = r.scene ?? shot.scene, cam = r.camera ?? shot.camera;
  if (cam.userData.fov0 == null) cam.userData.fov0 = cam.fov;
  if (!r.keepFov) cam.fov = cam.userData.fov0; else cam.userData.fov0 = cam.fov;
  // transições: whip (giro rápido + borrão) e zoom curto (borrão radial)
  let bx = 0, by = 0, bz = 0;
  for (const [tc, type, dir = 1] of TRANS) {
    const d = t - tc, w = 0.16;
    if (Math.abs(d) >= w) continue;
    const k = 1 - Math.abs(d) / w, e = k * k;
    const side = d < 0 ? 1 : -1;
    if (type === 'whip') { cam.rotateY(-dir * side * e * 0.42); bx = 0.11 * e * dir; }
    else if (type === 'whipv') { cam.rotateX(dir * side * e * 0.42); by = 0.09 * e * dir; }
    else if (type === 'zoom') { cam.fov = cam.fov * (d < 0 ? 1 - 0.4 * e : 1 + 0.45 * e); bz = 0.24 * e; }
    else if (type === 'blur') { bz = 0.12 * e; }
  }
  grade.uniforms.uBlur.value.set(bx, by); grade.uniforms.uZoom.value = bz + (r.zoom ?? 0);
  // resina do fechamento
  if (r.resin) {
    resin.enabled = true;
    resin.uniforms.uImg.value = r.resin.img; resin.uniforms.uImgAsp.value.set(r.resin.w, r.resin.h);
    resin.uniforms.uT.value = r.resin.uT; resin.uniforms.uAlpha.value = r.resin.alpha; resin.uniforms.uTime.value = t;
  } else resin.enabled = false;
  renderView(sc, cam, r, t);

  // ----- legenda (palavra a palavra) -----
  const c = r.noCaption ? null : CAPTIONS.find(c => t >= c[0] && t < c[1]);
  if (c) {
    const key = c[0].toFixed(2);
    if (capEl.dataset.k !== key) {
      capEl.dataset.k = key;
      capEl.innerHTML = c[2].map(([ts, txt, k]) => `<span class="w${k ? ' y' : ''}">${txt}</span>`).join(' ');
    }
    const spans = capEl.children;
    c[2].forEach(([ts, , k], i) => {
      const s = spans[i]; const on = t >= ts - 0.02;
      s.style.display = on ? 'inline-block' : 'none';
      s.style.transform = `scale(${k ? jump(t - ts) : 1 + 0.05 * Math.sin(Math.min(1, (t - ts) / 0.14) * Math.PI)})`;
    });
    capEl.style.opacity = 1;
    capEl.style.top = (r.capY ?? 958) + 'px';
  } else capEl.style.opacity = 0;

  // ----- título do topo -----
  const T = TITLES.find(x => t >= x[0] && t < x[1]);
  if (T && !r.noTitle) {
    const html = fmt(T[2]); if (titleEl.innerHTML !== html) titleEl.innerHTML = html;
    const a = Math.min(1, (t - T[0]) / 0.12, (T[1] - t) / 0.12);
    titleEl.style.opacity = a;
    titleEl.style.transform = `scale(${T[3]?.static ? 1 : popEl(t - T[0])})`;
    titleEl.style.top = (T[3]?.y ?? r.titleY ?? 118) + 'px';
    titleEl.style.fontSize = (T[3]?.size ?? 50) + 'px';
  } else titleEl.style.opacity = 0;

  // ----- pílulas com linha -----
  const P = PILLS.filter(p => t >= p.t && t < p.t1);
  const pts = r.pts || {};
  for (let i = 0; i < pillEls.length; i++) {
    const el = pillEls[i], ln = lineEls[i], dt = dotEls[i];
    const p = P[i];
    if (!p) { el.style.opacity = 0; ln.style.opacity = 0; dt.style.opacity = 0; continue; }
    const age = t - p.t, out = p.t1 - t;
    const html = (p.data ? DROP_SVG : '') + `<span>${p.text}</span>`;
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    el.className = 'pill' + (p.data ? ' data' : '');
    const at = (r.pillAt && r.pillAt[p.text]) || p.at;
    el.style.left = at[0] + 'px'; el.style.top = at[1] + 'px';
    const fadeOut = Math.min(1, out / 0.12);
    el.style.opacity = fadeOut;
    el.style.transform = `translate(-50%,-50%) scale(${popEl(age) * (0.85 + 0.15 * fadeOut)})`;
    const v = p.pt && pts[p.pt];
    if (v) {
      const [px, py, pz] = toScreen(v, cam);
      const g = Math.min(1, age / 0.25);
      // a linha sai da borda da pílula mais próxima do ponto
      const ey = at[1] + (py > at[1] ? 18 : -18);
      ln.setAttribute('x1', px); ln.setAttribute('y1', py);
      ln.setAttribute('x2', px + (at[0] - px) * g); ln.setAttribute('y2', py + (ey - py) * g);
      dt.setAttribute('cx', px); dt.setAttribute('cy', py);
      const vis = pz < 1 ? fadeOut : 0;
      ln.style.opacity = vis; dt.style.opacity = vis;
    } else { ln.style.opacity = 0; dt.style.opacity = 0; }
  }

  // ----- infográfico / logo (HTML do plano) -----
  const ih = r.html ?? '';
  if (infoEl.innerHTML !== ih) infoEl.innerHTML = ih;

  // ----- escuro (corte seco) e clarão âmbar (abertura) -----
  fadeEl.style.opacity = r.dark ?? 0;
  flashEl.style.opacity = r.flash ?? 0;
  hud.textContent = `t=${t.toFixed(2)} plano ${idx} (${def.name || ''})`;
  return idx;
};

const qs = new URLSearchParams(location.search);
window.ready = Promise.all([document.fonts.load('800 40px "Baloo 2"'), document.fonts.load('900 40px Nunito')]).then(() => document.fonts.ready).then(() => true);
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  let t0 = null;
  document.body.addEventListener('click', () => { t0 = performance.now(); });
  const loop = () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
