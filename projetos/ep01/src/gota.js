// A GOTA DE ÂMBAR: casca de resina (transmission, ior 1,54, verniz) + miolo que brilha por dentro
// (parede de trás com degradê #D9822B -> #F5B81C) + o que estiver preso dentro (mão-pegada, bicho, imagem).
import * as THREE from 'three';

export const PAL = {
  amarelo: 0xF5B81C, ambar: 0xD9822B, argila: 0xC2562A, terra: 0x7A3420,
  toca: 0x24150E, creme: 0xFFF3DC, capim: 0x5E8C3A,
};

// perfil em lágrima gorda: u=0 ponta (y=1), u=PI fundo (y=-1)
export function dropRadius(y, fat = 1.2, m = 0.95) {
  const u = Math.acos(Math.max(-1, Math.min(1, y)));
  return Math.sin(u) * Math.pow(Math.sin(u / 2), m) * fat;
}
export function dropGeometry({ fat = 1.08, m = 1.35, seg = 128, rows = 110 } = {}) {
  const pts = [];
  for (let i = rows; i >= 0; i--) {
    const u = Math.PI * i / rows;
    // ponta levemente arredondada (brinquedo, não agulha)
    let r = Math.sin(u) * Math.pow(Math.sin(u / 2), m) * fat;
    let y = Math.cos(u);
    const tip = Math.exp(-((u / 0.16) ** 2));
    y -= tip * 0.035;
    pts.push(new THREE.Vector2(Math.max(r, 1e-5), y));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return g;
}

// ambiente de estúdio de fim de tarde para os reflexos: softbox branca no alto à esquerda (o verniz),
// laranja baixo à esquerda (sol), lilás fraco à direita, chão escuro de toca.
let _env = null;
export function warmEnv(renderer) {
  if (_env) return _env;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1a0f0a), side: THREE.BackSide })));
  const soft = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
  const panel = (w, h, pos, col) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, map: soft, transparent: true, side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); return m;
  };
  { // softbox do verniz: oval macio no alto à esquerda
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.2), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(7, 6.6, 6), transparent: true, side: THREE.DoubleSide }));
    m.position.set(-8, 10, 0.5); m.lookAt(0, 0, 0); m.rotateZ(-0.7); s.add(m);
  }
  panel(8, 14, [-10, -1, -7], new THREE.Color(3.2, 1.4, 0.45));  // sol baixo laranja (recorta a borda esquerda)
  panel(4, 10, [12, 2, -3], new THREE.Color(0.35, 0.3, 0.55)); // lilás
  panel(14, 3, [0, 7, -12], new THREE.Color(0.8, 0.55, 0.3));  // contraluz dourada
  _env = pmrem.fromScene(s, 0.01).texture;
  return _env;
}

// miolo: parede interna (lado de trás) que brilha. Opcional: imagem projetada (fechamento).
export function coreMaterial({ img = null, imgMix = 0, glow = 1 } = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      cTop: { value: new THREE.Color(PAL.ambar) }, cBot: { value: new THREE.Color(PAL.amarelo) },
      cDeep: { value: new THREE.Color(PAL.terra) }, cHot: { value: new THREE.Color(0xfff0b8) },
      uImg: { value: img }, uImgMix: { value: imgMix }, uImgRect: { value: new THREE.Vector4(0, -0.3, 1.5, 1.5 * 16 / 9) },
      uGlow: { value: glow }, uImgTint: { value: 0.55 },
    },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP = position; vec4 wp = modelMatrix*vec4(position,1.);
        vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform vec3 cTop, cBot, cDeep, cHot; uniform sampler2D uImg; uniform float uImgMix, uGlow, uImgTint; uniform vec4 uImgRect;
      varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));      // 1 no meio, 0 na borda
        float h = clamp((vP.y + 1.0) * 0.5, 0.0, 1.0);           // 0 fundo, 1 ponta
        vec3 c = mix(cBot, cTop, smoothstep(0.1, 0.85, h));
        // brilho concentrado embaixo à direita (a luz entra pela esquerda e foca do outro lado)
        float hot = exp(-pow(length(vec2(vP.x - 0.28, vP.y + 0.55) * vec2(1.2, 1.5)), 2.0) * 2.2);
        c = mix(c, cHot, hot * 0.55);
        c *= mix(0.42, 1.0, smoothstep(0.0, 0.75, f));
        c = mix(cDeep * 0.75, c, smoothstep(0.02, 0.45, f));
        if (uImgMix > 0.0) {
          vec2 uv = (vP.xy - uImgRect.xy) / uImgRect.zw + 0.5;
          vec3 im = texture2D(uImg, clamp(uv, 0.0, 1.0)).rgb;
          float lum = dot(im, vec3(0.3, 0.59, 0.11));
          vec3 amberIm = mix(im, vec3(lum) * c * 2.1 + im * 0.25, uImgTint) + c * 0.1;
          float edge = smoothstep(0.05, 0.6, f);
          c = mix(c, amberIm * mix(0.55, 1.05, edge), uImgMix * edge);
        }
        gl_FragColor = vec4(c * uGlow, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function shellMaterial(env, o = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transmission: 1, ior: 1.54, thickness: o.thickness ?? 0.35,
    attenuationColor: new THREE.Color(o.att ?? 0xF2A93B), attenuationDistance: o.attD ?? 2.6,
    roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
    specularIntensity: 1, envMap: env, envMapIntensity: o.envI ?? 1.0, dispersion: o.dispersion ?? 0.2,
  });
}

// monta a gota. content: Object3D posto no miolo (centro do bojo em y = -0.3)
export function makeDrop(renderer, { fat = 1.08, content = null, core = {}, shell = {}, bubbles: o_bubbles = false } = {}) {
  const env = warmEnv(renderer);
  const g = new THREE.Group();
  const geo = dropGeometry({ fat });
  const sh = new THREE.Mesh(geo, shellMaterial(env, shell));
  sh.renderOrder = 2;
  const coreM = coreMaterial(core);
  const co = new THREE.Mesh(geo, coreM); co.scale.setScalar(0.975);
  g.add(co, sh);
  const inner = new THREE.Group(); inner.position.set(0, -0.3, 0); g.add(inner);
  if (content) inner.add(content);
  // bolhinhas de ar presas na resina (detalhe de material, bem discreto)
  if (o_bubbles) {
    const bm = new THREE.MeshPhysicalMaterial({ color: 0xffe2a0, roughness: 0.05, transmission: 0, clearcoat: 1, emissive: 0x6a3a08, envMap: env });
    for (const [x, y, z, r] of [[0.16, 0.42, 0.18, 0.03], [0.22, 0.5, 0.05, 0.018], [-0.3, -0.62, 0.3, 0.022], [0.42, -0.3, 0.25, 0.014]]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), bm); b.position.set(x, y, z); g.add(b);
    }
  }
  return { group: g, shell: sh, core: co, coreMat: coreM, inner, geo };
}

// ---------- peças em relevo a partir de um desenho 2D (canvas) ----------
// draw(ctx, S) pinta de branco a silhueta num quadrado S x S. Sai um "cartão" em relevo almofadado,
// recortado pela silhueta (alphaTest), com normais reais (dá luz e verniz).
export function reliefCard(draw, { size = 1, res = 1024, seg = 300, depth = 0.08, color = PAL.terra, rough = 0.32, cc = 0.7, emissive = 0x000000 } = {}) {
  const S = res;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const mask = mk(), mc = mask.getContext('2d');
  mc.fillStyle = '#000'; mc.fillRect(0, 0, S, S); mc.fillStyle = '#fff'; mc.strokeStyle = '#fff';
  draw(mc, S);
  // altura almofadada: soma de desfoques do recorte, depois recortada pelo próprio recorte
  const hc = mk(), hx = hc.getContext('2d');
  const blurAt = (px) => { hx.filter = `blur(${px}px)`; hx.drawImage(mask, 0, 0); hx.filter = 'none'; return hx.getImageData(0, 0, S, S).data; };
  const b1 = blurAt(S * 0.01), b2 = (hx.clearRect(0, 0, S, S), blurAt(S * 0.016)), b3 = (hx.clearRect(0, 0, S, S), blurAt(S * 0.035));
  const md = mc.getImageData(0, 0, S, S).data;
  const hgt = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const v = (b1[i * 4] * 0.25 + b2[i * 4] * 0.35 + b3[i * 4] * 0.4) / 255;
    hgt[i] = Math.pow(Math.max(0, (v - 0.12) / 0.88), 0.75);
  }
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = Math.min(S - 1, Math.round(uv.getX(i) * (S - 1))), y = Math.min(S - 1, Math.round((1 - uv.getY(i)) * (S - 1)));
    p.setZ(i, hgt[y * S + x] * depth);
  }
  geo.computeVertexNormals();
  const tex = new THREE.CanvasTexture(mask); tex.anisotropy = 8;
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: cc, clearcoatRoughness: 0.2, alphaMap: tex, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, emissive });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.mask = mask;
  return mesh;
}
