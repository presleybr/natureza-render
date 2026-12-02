// KIT — materiais do "bicho de resina brilhante" (visual aprovado no teste_rainha / ep01 / ep02).
// O bicho é estilizado (desenho 3D), cores quentes, verniz (clearcoat) e um leve brilho por dentro (sheen).
import * as THREE from 'three';
import { rng, fbm } from './soil.js';

// pele/casca de resina: cor base + verniz. rough baixo = mais brilhante.
export function resina(cor = 0x9a6a44, { rough = 0.38, verniz = 0.8, brilho = 0x6a3a18, mapa = null, relevo = 0 } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: cor, roughness: rough, metalness: 0, clearcoat: verniz, clearcoatRoughness: 0.25,
    sheen: 0.6, sheenColor: new THREE.Color(brilho), sheenRoughness: 0.5,
    map: mapa, bumpMap: relevo ? mapa : null, bumpScale: relevo,
  });
}
// PELAGEM estilizada (sem pelo de verdade): textura em mechas + relevo. cores = [base, mecha clara, mecha escura].
// manchas = [[u, v, raioU, raioV, '#cor'], ...] em 0..1 (ex.: máscara do rosto, faixa nas costas).
export function pelagemTex({ cores = ['#8a7258', '#b9a184', '#4e3d2c'], manchas = [], seed = 3, rep = [2, 2], alga = 0 } = {}) {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rng(seed);
  c.fillStyle = cores[0]; c.fillRect(0, 0, S, S);
  for (const [u, v, ru, rv, col] of manchas) { c.fillStyle = col; c.beginPath(); c.ellipse(u * S, v * S, ru * S, rv * S, 0, 0, 7); c.fill(); }
  if (alga > 0) for (let i = 0; i < 260 * alga; i++) { c.fillStyle = `rgba(${90 + r() * 30},${120 + r() * 40},${50 + r() * 20},${0.12 + r() * 0.18})`; c.beginPath(); c.ellipse(r() * S, r() * S, 6 + r() * 26, 8 + r() * 30, r() * 3, 0, 7); c.fill(); }
  c.lineCap = 'round';
  for (let i = 0; i < 2600; i++) { // mechas
    const x = r() * S, y = r() * S, L = 8 + r() * 22, a = Math.PI / 2 + (r() - 0.5) * 0.6;
    c.strokeStyle = r() < 0.5 ? cores[1] + '88' : cores[2] + '77'; c.lineWidth = 1 + r() * 2.5;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + 3, y + Math.sin(a) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4;
  return t;
}
export function pelagem(opts = {}) {
  const mapa = pelagemTex(opts);
  return new THREE.MeshPhysicalMaterial({ map: mapa, bumpMap: mapa, bumpScale: opts.relevo ?? 2.2, roughness: 0.72, sheen: 1, sheenColor: new THREE.Color(opts.sheen ?? 0xd8c0a0), sheenRoughness: 0.4, clearcoat: 0.15 });
}
// olho de desenho (esfera preta com verniz + reflexo creme). Devolve group; raio em unidades.
export function olho(raio = 0.3) {
  const g = new THREE.Group();
  const e = new THREE.Mesh(new THREE.SphereGeometry(raio, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x120a06, roughness: 0.1, clearcoat: 1 }));
  const b = new THREE.Mesh(new THREE.SphereGeometry(raio * 0.28, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff3dc }));
  b.position.set(raio * 0.35, raio * 0.4, raio * 0.75); g.add(e, b);
  return g;
}
// deforma uma geometria com ruído (bichos menos "de bolinha"). amp em unidades.
export function amassar(geo, { amp = 0.08, freq = 1.5, seed = 1 } = {}) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + amp * (fbm(x * freq + 10, y * freq + z * freq * 0.7, 3, 0, seed) - 0.5) * 2; p.setXYZ(i, x * k, y * k, z * k); }
  geo.computeVertexNormals(); return geo;
}
// membro (braço/perna/rabo) como tubo afinando por uma lista de pontos [ [x,y,z], ... ]. r0 = raiz, r1 = ponta.
export function membro(pontos, { r0 = 0.5, r1 = 0.3, mat, seg = 24, radial = 12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pontos.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / (radial + 1)), u = ring / seg, rr = r0 + (r1 - r0) * u;
    const c = curve.getPointAt(Math.min(1, u));
    p.setXYZ(i, c.x + n.getX(i) * rr, c.y + n.getY(i) * rr, c.z + n.getZ(i) * rr);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
  return m;
}
