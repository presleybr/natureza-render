// Mundo de fim de tarde (capa e saída da abertura): chão de argila, céu dourado, morros, grama em tufos.
import * as THREE from 'three';
import { fbm, rng } from './soil.js';
import { PAL } from './gota.js';

export function skyDome({ top = 0x6f5a8c, mid = 0xe89458, hor = 0xffcf86, sun = [-0.85, 0.12, -0.5], sunC = 0xfff0c0 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, hor: { value: new THREE.Color(hor) }, sd: { value: new THREE.Vector3(...sun).normalize() }, sc: { value: new THREE.Color(sunC) } },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top, mid, hor, sc, sd; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float y = d.y;
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, y)); c = mix(c, top, smoothstep(0.15, 0.7, y));
        float s = max(dot(d, sd), 0.0); c += sc * (pow(s, 10.0) * 0.35 + pow(s, 120.0) * 0.9);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), m); s.renderOrder = -10; s.frustumCulled = false;
  return s;
}

let _clay = null;
export function clayTexture() {
  if (_clay) return _clay;
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  const A = new THREE.Color(0xc27a4e), B = new THREE.Color(PAL.argila), O = new THREE.Color(0xd2a479), tmp = new THREE.Color();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * 8, v = y / N * 8;
    const n = fbm(u, v, 5, 8, 3), n2 = fbm(u * 3.1, v * 3.1, 3, 24.8, 9);
    tmp.copy(A).lerp(O, 0.35 + Math.max(0, (0.5 - n)) * 1.2 + n2 * 0.15).lerp(B, Math.max(0, (n - 0.58) * 1.4));
    const k = 0.92 + n2 * 0.16, i = (y * N + x) * 4;
    d[i] = tmp.r * 255 * k; d[i + 1] = tmp.g * 255 * k; d[i + 2] = tmp.b * 255 * k; d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  _clay = new THREE.CanvasTexture(cv); _clay.wrapS = _clay.wrapT = THREE.RepeatWrapping; _clay.colorSpace = THREE.SRGBColorSpace; _clay.anisotropy = 8;
  return _clay;
}

export function clayGround({ size = 160, seg = 300, rep = 6, hill = 0.25 } = {}) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const far = Math.min(1, Math.max(0, -z - 8) / 30);
    p.setY(i, (fbm(x * 0.18 + 50, z * 0.18 + 50, 4) - 0.5) * hill + far * 2.2 * (fbm(x * 0.05, z * 0.05, 3, 0, 4) - 0.2));
  }
  g.computeVertexNormals();
  const tex = clayTexture().clone(); tex.repeat.set(rep, rep); tex.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0, bumpMap: tex, bumpScale: 1 });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
  return mesh;
}

// tufos de grama estilizada (lâminas largas e arredondadas, verde-capim com pontas douradas)
export function grassTufts(spots, { seed = 5, h = 0.5, blades = 14 } = {}) {
  const geo = new THREE.PlaneGeometry(0.06, 1, 1, 6), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5; p.setX(i, p.getX(i) * (1 - y * 0.85)); p.setY(i, y); p.setZ(i, y * y * 0.35); }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  const N = spots.length * blades, mesh = new THREE.InstancedMesh(geo, mat, N);
  const r = rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), base = new THREE.Color(PAL.capim), gold = new THREE.Color(0xc9a443);
  let k = 0;
  for (const [x, y, z, s = 1] of spots) for (let b = 0; b < blades; b++) {
    e.set(-0.15 + r() * 0.3 - 0.25, r() * 6.28, (r() - 0.5) * 0.8); q.setFromEuler(e);
    const hh = h * s * (0.55 + r() * 0.7);
    m4.compose(new THREE.Vector3(x + (r() - 0.5) * 0.12 * s, y, z + (r() - 0.5) * 0.12 * s), q, new THREE.Vector3(hh * 1.6, hh, hh));
    mesh.setMatrixAt(k, m4);
    c.copy(base).lerp(gold, r() * 0.45).multiplyScalar(0.7 + r() * 0.5); mesh.setColorAt(k, c); k++;
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

// mancha no chão: sombra de contato + cáustica âmbar que a gota joga
export function dropFloorFx(scale = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, '#8c8c8c'); gr.addColorStop(1, '#000');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv);
  const g = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ alphaMap: t, color: 0x2a0f05, transparent: true, opacity: 0.6, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set(1.1 * scale, 0.6 * scale, 1); sh.position.y = 0.004;
  const ca = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ alphaMap: t, color: new THREE.Color(0.9, 0.42, 0.06), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
  ca.rotation.x = -Math.PI / 2; ca.scale.set(0.9 * scale, 0.45 * scale, 1); ca.position.set(0.35 * scale, 0.006, 0.25 * scale);
  g.add(sh, ca);
  return g;
}

// morros ao longe (dão profundidade e recortam o horizonte)
export function farHills(list) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: clayTexture(), roughness: 0.9, color: 0xd09070 });
  for (const [x, z, w, h, d] of list) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    m.scale.set(w, h, d); m.position.set(x, -0.05, z); m.receiveShadow = true; g.add(m);
  }
  return g;
}
