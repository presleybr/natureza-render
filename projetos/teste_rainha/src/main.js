import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SHOTS, CAPTIONS, DURATION, FADES, TITLES, TRANS } from './shots.js';

const W = 720, H = 1280;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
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
// ambiente quente para os reflexos da casca brilhante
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
      // leve aquecimento das sombras e contraste suave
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
composer.addPass(grade);

// ---------- overlays ----------
const capEl = document.getElementById('cap');
const titleEl = document.getElementById('title');
const fadeEl = document.getElementById('fade');
const hud = document.getElementById('hud');
const pill = document.getElementById('pill'), lline = document.getElementById('lline'), ldot = document.getElementById('ldot'), labelEl = document.getElementById('label');
const fmt = s => s.replace(/\*(.+?)\*/g, '<span class="y">$1</span>');
const pop = (dt) => { const k = Math.min(1, dt / 0.16); return 0.82 + 0.18 * (1 - (1 - k) ** 3) + Math.sin(Math.min(1, dt / 0.3) * Math.PI) * 0.06; };

const built = new Map();
function getShot(i) {
  if (!built.has(i)) built.set(i, SHOTS[i].build({ makeStage, W, H }));
  return built.get(i);
}
const _p = new THREE.Vector3();

window.DURATION = DURATION;
window.renderAt = (t) => {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const def = SHOTS[idx];
  const shot = getShot(idx);
  const lt = t - def.start;
  const r = shot.update(lt, t) || {};
  const cam = shot.camera;
  if (cam.userData.fov0 == null) cam.userData.fov0 = cam.fov;
  cam.fov = cam.userData.fov0;
  // transições: whip (giro rápido + borrão) e zoom curto
  let bx = 0, by = 0, bz = 0;
  for (const [tc, type, dir] of TRANS) {
    const d = t - tc, w = 0.14;
    if (Math.abs(d) >= w) continue;
    const k = 1 - Math.abs(d) / w, e = k * k;
    const side = d < 0 ? 1 : -1;
    if (type === 'whip') { cam.rotateY(-dir * side * e * 0.42); bx = 0.09 * e * dir; }
    else if (type === 'whipv') { cam.rotateX(dir * side * e * 0.42); by = 0.07 * e; }
    else { cam.fov = cam.userData.fov0 * (d < 0 ? 1 - 0.45 * e : 1 + 0.5 * e); bz = 0.22 * e; }
  }
  grade.uniforms.uBlur.value.set(bx, by); grade.uniforms.uZoom.value = bz;
  cam.aspect = W / H; cam.updateProjectionMatrix();
  shot.scene.userData.sky.position.copy(cam.position);
  renderPass.scene = bokeh.scene = shot.scene;
  renderPass.camera = bokeh.camera = cam;
  const dof = r.dof || { focus: 3, aperture: 0, maxblur: 0 };
  bokeh.enabled = dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  bokeh.uniforms.aperture.value = dof.aperture;
  bokeh.uniforms.maxblur.value = dof.maxblur ?? 0.012;
  bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
  bloom.strength = (r.bloom ?? 0.3) * 0.6;
  renderer.toneMappingExposure = r.exposure ?? 1.0;
  grade.uniforms.uTime.value = t;
  grade.uniforms.uVig.value = r.vig ?? 0.5;
  composer.render();

  // legenda
  const c = CAPTIONS.filter(c => t >= c[0]).pop();
  if (c && (c[2] == null || t < c[2])) {
    const html = fmt(c[1]); if (capEl.innerHTML !== html) capEl.innerHTML = html;
    capEl.style.transform = `scale(${pop(t - c[0])})`; capEl.style.opacity = 1;
  } else capEl.style.opacity = 0;
  // título
  const T = TITLES.find(x => t >= x[0] && t < x[1]);
  if (T) {
    const html = fmt(T[2]); if (titleEl.innerHTML !== html) titleEl.innerHTML = html;
    const a = Math.min(1, (t - T[0]) / 0.15, (T[1] - t) / 0.15);
    titleEl.style.opacity = a; titleEl.style.transform = `scale(${pop(t - T[0])})`;
  } else titleEl.style.opacity = 0;
  // etiqueta com linha
  const L = r.label;
  if (L && L.o > 0) {
    _p.copy(L.p).project(cam);
    const px = (_p.x * 0.5 + 0.5) * W, py = (1 - (_p.y * 0.5 + 0.5)) * H;
    const [ax, ay] = L.at;
    pill.textContent = L.text;
    pill.style.left = ax + 'px'; pill.style.top = ay + 'px';
    pill.style.transform = `translate(-50%,-50%) scale(${0.7 + 0.3 * Math.min(1, L.o * 1.4)})`;
    // a linha cresce do objeto até a pílula
    const g = Math.min(1, L.o * 1.2);
    const ey = ay + (py > ay ? 20 : -20);
    lline.setAttribute('x1', px); lline.setAttribute('y1', py);
    lline.setAttribute('x2', px + (ax - px) * g); lline.setAttribute('y2', py + (ey - py) * g);
    ldot.setAttribute('cx', px); ldot.setAttribute('cy', py);
    labelEl.style.opacity = Math.min(1, L.o * 2);
    pill.style.opacity = L.o > 0.4 ? 1 : 0;
  } else labelEl.style.opacity = 0;

  let f = 0;
  for (const [a, b, c2, d] of FADES) if (t >= a && t < d) f = Math.max(f, t < b ? (t - a) / (b - a) : t < c2 ? 1 : (d - t) / (d - c2));
  fadeEl.style.opacity = f;
  hud.textContent = `t=${t.toFixed(2)} shot ${idx}`;
  return idx;
};

const qs = new URLSearchParams(location.search);
window.ready = document.fonts.load('700 40px Rnd').then(() => document.fonts.ready).then(() => true);
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  let t0 = null;
  document.body.addEventListener('click', () => { t0 = performance.now(); });
  const loop = () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
