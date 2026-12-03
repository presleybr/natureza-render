// KIT — planos prontos (iguais em todo episódio). Cada função devolve um objeto de plano no formato do motor:
//   build({ makeStage, renderer, W, H }) -> { scene, camera, update(lt, tA) -> {html, dof, bloom, ...}, freeze? }
// Use assim no SHOTS: { name: 'S09 só que', start: 34.4, end: 35.8, build: planoEscuro() }
import * as THREE from 'three';
import { makeDrop, reliefCard, PAL } from './gota.js';
import { maoPegada } from './marcas.js';
import { clamp, smooth as sm, easeOut, easeInOut, range, V } from './anim.js';

// fundo 2D escuro com brilho âmbar (para planos de gráfico)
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

// CORTE SECO pro escuro (o "Só que..."). Sem legenda, título grande no meio vem do TITLES (use {static:true,y:590,size:84}).
export function planoEscuro() {
  return () => {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
    const c = new THREE.PerspectiveCamera(30, 720 / 1280, 0.1, 100); c.position.set(0, 0, 5);
    return { scene, camera: c, update: () => (c.position.set(0, 0, 5), c.quaternion.identity(), { dark: 1, noCaption: true, vig: 0, bloom: 0 }) };
  };
}

// PLANO DE GRÁFICO: fundo escuro âmbar + a gota com a mão-pegada pulsando num canto + o HTML que você mandar.
// html(lt, tA) -> string (use as funções de graficos.js). gota: [x, y] em pixels da tela ou null pra esconder.
export function planoGrafico(html, { gota = [622, 300], escalaGota = 0.21, glow = [0.0, 0.12] } = {}) {
  return ({ renderer }) => {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.toca);
    const c = new THREE.PerspectiveCamera(30, 720 / 1280, 0.1, 100); c.position.set(0, 0, 8); c.lookAt(0, 0, 0);
    const bg = bgPlane({ glowPos: glow, glow: 0.42 }); bg.scale.set(12, 22, 1); bg.position.z = -4; scene.add(bg);
    let d = null;
    if (gota) {
      const hand = reliefCard(maoPegada, { size: 1.3, depth: 0.1, color: PAL.terra, rough: 0.22, cc: 1, emissive: 0x3c1306 });
      d = makeDrop(renderer, { fat: 1.1, content: hand }); hand.position.set(0.03, 0.06, 0);
      scene.add(d.group);
    }
    const key = new THREE.DirectionalLight(0xffb067, 2.2); key.position.set(-5, 2.5, 3); scene.add(key);
    scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.6));
    const hh = 8 * Math.tan(15 * Math.PI / 180), hw = hh * 720 / 1280;
    const toW = (px, py) => V((px / 720 * 2 - 1) * hw, (1 - py / 1280 * 2) * hh, 0);
    return {
      scene, camera: c,
      update(t, tA) {
        c.position.set(0, 0, 8); c.quaternion.identity(); c.lookAt(0, 0, 0);
        if (d) {
          const g = clamp(t / 0.35), pop = g < 1 ? easeOut(g) * (1 + 0.25 * Math.sin(g * Math.PI)) : 1;
          d.group.position.copy(toW(...gota)); d.group.scale.setScalar(escalaGota * pop * (1 + 0.05 * Math.sin(t * 4)));
          d.group.rotation.set(0, -0.25 + 0.15 * Math.sin(t * 1.2), -0.06);
        }
        return { html: html(t, tA), bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.35 };
      },
    };
  };
}

// PLANO 3D + GRÁFICO: qualquer plano seu, com HTML de gráfico somado por cima. plano = build function.
export function comGrafico(plano, html) {
  return (ctx) => {
    const sh = plano(ctx);
    const up = sh.update.bind(sh);
    sh.update = (t, tA) => { const r = up(t, tA) || {}; return { ...r, html: (r.html || '') + html(t, tA) }; };
    return sh;
  };
}

// FECHAMENTO (igual em todo episódio): a última cena 3D congela em "Pronto.", a resina âmbar fecha a imagem
// numa gota, aparece o logo NA PELE DO BICHO e o crédito da fonte (OBRIGATÓRIO, vem do roteiro).
// cena({ makeStage, renderer }) -> { scene, camera, pose(t) -> retorno de update (dof, warm...), pts? }
// congelaEm = segundos (locais) em que a cena congela (= tempo da palavra "Pronto" - start).
// credito = 'Fonte: Fulano et al., 2014 (Revista) · Instituto'. semLegendaDepois = tempo absoluto em que a legenda some.
export function planoFinal(cena, { start, congelaEm = 1.8, credito, semLegendaDepois = 9999 }) {
  if (!credito) throw new Error('planoFinal: credito da fonte é obrigatório');
  return ({ makeStage, renderer }) => {
    const C = cena({ makeStage, renderer });
    const D = new THREE.Scene(); D.background = new THREE.Color(PAL.toca);
    const camD = new THREE.PerspectiveCamera(34, 720 / 1280, 0.01, 100);
    const bg = bgPlane({ glowPos: [-0.4, 0.1], glow: 0.26 }); bg.scale.set(16, 28, 1); bg.position.z = -5; D.add(bg);
    let drop = null;
    const keyD = new THREE.DirectionalLight(0xffb067, 2.2); keyD.position.set(-5, 2.5, 3); D.add(keyD);
    D.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1208, 0.5));
    const T_F = congelaEm;
    const shot = {
      scene: C.scene, camera: C.camera, extraScenes: [D],
      freeze() { const r = C.pose(T_F) || {}; return { scene: C.scene, camera: C.camera, t: start + T_F, ...r }; },
      update(t, tAbs) {
        if (t < T_F) return C.pose(t) || {};
        C.pose(T_F);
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
          html += `<div class="ink" id="credito" style="left:20px;right:20px;top:1145px;text-align:center;font-size:23px;line-height:1.25;white-space:normal;-webkit-text-stroke:5px #24150E;opacity:${ca}">${credito}<br>Narração: Âmbar, uma IA · animação 3D em código</div>`;
        }
        return {
          scene: D, camera: camD, keepFov: true, html,
          resin: { img: fz.raw, w: fz.w, h: fz.h, uT, alpha },
          bloom: 0.37, bloomT: 0.9, bloomR: 0.5, vig: 0.38 + 0.1 * p,
          zoom: 0.08 * Math.sin(range(u, T_X0 - 0.1, T_X1 + 0.2) * Math.PI),
          noCaption: tAbs >= semLegendaDepois,
        };
      },
    };
    return shot;
  };
}
