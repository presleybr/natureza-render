// KIT — câmera viva (nunca parada: deriva de mão + movimento suave). Tudo depende só de t.
// Todas recebem a câmera (de cam(fov) do anim.js) e um alvo [x, y, z] ou Vector3, e devolvem a distância até o alvo
// (use no dof: { focus: dist, aperture: 0.02..0.05, maxblur: 0.012..0.016 }).
import * as THREE from 'three';
import { lerp, easeInOut, range, shake } from './anim.js';
const arr = v => Array.isArray(v) ? v : [v.x, v.y, v.z];

function mira(c, pos, alvo, t, amp, roll = 0) {
  const s = shake(t, amp, 1.7);
  c.position.set(pos[0] + s[0] * 60, pos[1] + s[1] * 60, pos[2] + s[2] * 60);
  c.up.set(Math.sin(roll), Math.cos(roll), 0);
  c.lookAt(alvo[0], alvo[1], alvo[2]);
  return c.position.distanceTo(new THREE.Vector3(...alvo));
}
// ÓRBITA em volta do alvo: ângulo (rad) de a0 a a1 durante dur segundos. raio e altura em unidades.
export function orbita(c, t, alvo, { raio = 12, altura = 4, a0 = 0, a1 = 0.6, dur = 4, tremor = 1 } = {}) {
  alvo = arr(alvo); const k = easeInOut(range(t, 0, dur)), a = lerp(a0, a1, k);
  return mira(c, [alvo[0] + Math.sin(a) * raio, alvo[1] + altura, alvo[2] + Math.cos(a) * raio], alvo, t, tremor);
}
// APROXIMA / AFASTA: vai de `de` até `ate` (posições [x,y,z]) olhando pro alvo.
export function viagem(c, t, alvo, de, ate, { dur = 4, tremor = 1, alvoFim = null } = {}) {
  alvo = arr(alvo); const k = easeInOut(range(t, 0, dur));
  const p = de.map((x, i) => lerp(x, ate[i], k));
  const a = alvoFim ? alvo.map((x, i) => lerp(x, arr(alvoFim)[i], k)) : alvo;
  return mira(c, p, a, t, tremor);
}
// SEGUE o alvo de um lado (offset fixo [dx, dy, dz]), com atraso suave — para bicho andando/descendo.
export function segue(c, t, alvo, { offset = [6, 2, 8], tremor = 1, olhar = [0, 0, 0] } = {}) {
  alvo = arr(alvo);
  return mira(c, [alvo[0] + offset[0], alvo[1] + offset[1], alvo[2] + offset[2]], [alvo[0] + olhar[0], alvo[1] + olhar[1], alvo[2] + olhar[2]], t, tremor);
}
// PARADA VIVA: câmera fixa com respiração leve (close, detalhe).
export function fixa(c, t, pos, alvo, { tremor = 0.6, zoom = 0 } = {}) {
  alvo = arr(alvo); const k = range(t, 0, 6) * zoom;
  const p = pos.map((x, i) => lerp(x, alvo[i], k));
  return mira(c, p, alvo, t, tremor);
}
