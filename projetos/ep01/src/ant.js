// Formiga-saúva rainha procedural. Frente = +X, cima = +Y, raiz no chão.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function shell(color, rough = 0.3) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: rough, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12,
    sheen: 0.25, sheenColor: new THREE.Color(0xb0603a), sheenRoughness: 0.5,
  });
}
function ell(rx, ry, rz, mat, seg = 48) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66)), mat);
  m.scale.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cone(r, h, mat) {
  const g = new THREE.ConeGeometry(r, h, 10); g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}
function seg(r0, r1, mat) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 12, 1); g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}
const _d = new THREE.Vector3();
function setSeg(m, a, b) {
  _d.copy(b).sub(a); const L = _d.length();
  m.position.copy(a); m.quaternion.setFromUnitVectors(UP, _d.divideScalar(L)); m.scale.set(1, L, 1);
}
function ball(r, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.castShadow = true; return m; }

// textura das asas: membrana + nervuras
function wingTexture() {
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(240,226,206,0.46)'; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(60,32,16,1)'; c.lineCap = 'round';
  const line = (pts, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]); c.stroke(); };
  // nervura costal (borda de ataque ~ y alto), em UV: x = comprimento, y = largura
  line([[0, 128], [140, 200], [300, 218], [340, 214]], 7);
  c.fillStyle = 'rgba(60,32,18,0.95)'; c.beginPath(); c.ellipse(330, 206, 26, 9, -0.1, 0, 7); c.fill(); // pterostigma
  line([[0, 128], [150, 165], [260, 160], [420, 130]], 3.5);
  line([[0, 128], [140, 120], [250, 110], [380, 80]], 3);
  line([[150, 165], [180, 120], [250, 110]], 2.5);
  line([[260, 160], [300, 130], [380, 80]], 2.5);
  line([[140, 120], [200, 85], [300, 60]], 2.5);
  line([[300, 218], [360, 170], [420, 130]], 2.2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function wingGeo(len, wid) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(len * 0.25, wid * 0.75, len * 0.75, wid * 0.85, len, wid * 0.2);
  s.bezierCurveTo(len * 1.02, -wid * 0.2, len * 0.6, -wid * 0.35, 0, 0);
  const g = new THREE.ShapeGeometry(s, 32);
  g.computeBoundingBox();
  const bb = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  g.rotateX(-Math.PI / 2); // largura vai para -Z
  return g;
}

export function makeAnt() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const mBody = shell(0x3a170b, 0.28), mHead = shell(0x45190b, 0.3), mLeg = shell(0x4e2412, 0.38), mDark = shell(0x120604, 0.15);

  // gáster (abdômen)
  const gaster = ell(0.3, 0.19, 0.2, mBody, 64); gaster.position.set(-0.47, 0.25, 0); gaster.rotation.z = -0.08; body.add(gaster);
  // anéis sutis do gáster
  for (const [x, s] of [[-0.3, 0.92], [-0.42, 1.0], [-0.55, 0.96]]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 48), mBody);
    r.rotation.y = Math.PI / 2; r.position.set(x, 0.25 - (x + 0.47) * 0.08, 0);
    const k = Math.sqrt(Math.max(0, 1 - ((x + 0.47) / 0.33) ** 2));
    r.scale.set(0.2 * k * s, 0.2 * k * s, 1); body.add(r);
  }
  // cintura (pecíolo + pós-pecíolo)
  const pet = ell(0.04, 0.045, 0.04, mBody, 24); pet.position.set(-0.1, 0.22, 0); body.add(pet);
  const ppet = ell(0.05, 0.05, 0.055, mBody, 24); ppet.position.set(-0.165, 0.225, 0); body.add(ppet);
  const stalk = seg(0.022, 0.022, mBody); setSeg(stalk, V(-0.04, 0.21, 0), V(-0.2, 0.23, 0)); body.add(stalk);
  // tórax (mesossoma) robusto de rainha
  const tor = ell(0.15, 0.1, 0.085, mBody); tor.position.set(0.09, 0.23, 0); body.add(tor);
  const pron = ell(0.07, 0.075, 0.08, mBody); pron.position.set(0.19, 0.245, 0); body.add(pron);
  const scut = ell(0.09, 0.065, 0.07, mBody); scut.position.set(0.06, 0.29, 0); body.add(scut);
  const prop = ell(0.06, 0.06, 0.06, mBody); prop.position.set(-0.03, 0.235, 0); body.add(prop);
  for (const s of [1, -1]) {
    const sp = cone(0.014, 0.06, mBody); sp.position.set(0.22, 0.29, 0.05 * s); sp.rotation.set(0.6 * s, 0, 0.3); body.add(sp);
    const sp2 = cone(0.012, 0.07, mBody); sp2.position.set(-0.05, 0.27, 0.03 * s); sp2.rotation.set(0.35 * s, 0, 0.9); body.add(sp2);
  }

  // cabeça (formato de coração)
  const neck = new THREE.Group(); neck.position.set(0.25, 0.235, 0); body.add(neck);
  const nk = seg(0.03, 0.03, mBody); setSeg(nk, V(-0.03, 0, 0), V(0.05, 0, 0)); neck.add(nk);
  const head = new THREE.Group(); head.position.set(0.05, 0.01, 0); head.scale.setScalar(1.38); neck.add(head);
  for (const s of [1, -1]) {
    const lobe = ell(0.085, 0.08, 0.075, mHead); lobe.position.set(0.065, 0.02, 0.045 * s); head.add(lobe);
    const occ = cone(0.016, 0.06, mHead); occ.position.set(0.03, 0.07, 0.07 * s); occ.rotation.set(0.5 * s, 0, 1.1); head.add(occ);
    const eye = ell(0.022, 0.026, 0.02, mDark, 16); eye.position.set(0.14, 0.035, 0.088 * s); head.add(eye);
  }
  const face = ell(0.09, 0.08, 0.1, mHead); face.position.set(0.12, 0.0, 0); head.add(face);
  // mandíbulas
  const mands = [];
  for (const s of [1, -1]) {
    const piv = new THREE.Group(); piv.position.set(0.19, -0.035, 0.045 * s); head.add(piv);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16, 1.7), mHead);
    arc.rotation.x = Math.PI / 2; arc.position.set(0, 0, -0.06 * s); arc.rotation.z = s > 0 ? 0.25 : -0.25 - 1.7 + Math.PI * 0;
    // usar arco orientado: começa na lateral e curva para dentro
    arc.rotation.set(Math.PI / 2, 0, s > 0 ? 0.2 : -1.9);
    piv.add(arc); mands.push({ piv, s });
  }
  // antenas (segmentos atualizados por quadro)
  const ants = [1, -1].map(s => {
    const scape = seg(0.012, 0.01, mLeg), fun1 = seg(0.011, 0.009, mLeg), fun2 = seg(0.009, 0.012, mLeg);
    const elbow = ball(0.013, mLeg), club = ell(0.03, 0.015, 0.015, mLeg, 12);
    head.add(scape, fun1, fun2, elbow, club);
    return { s, scape, fun1, fun2, elbow, club };
  });

  // pernas
  const legDef = [
    { hip: [0.16, 0.18, 0.05], a: 0.18, b: 0.2, grp: 0 },
    { hip: [0.09, 0.17, 0.06], a: 0.19, b: 0.22, grp: 1 },
    { hip: [0.02, 0.17, 0.06], a: 0.22, b: 0.26, grp: 0 },
  ];
  const legs = [];
  for (const s of [1, -1]) legDef.forEach((d, i) => {
    const fem = seg(0.04, 0.03, mLeg), tib = seg(0.029, 0.019, mLeg), tar = seg(0.017, 0.011, mLeg), tar2 = seg(0.011, 0.007, mLeg);
    const knee = ball(0.032, mLeg), ankle = ball(0.02, mLeg), coxa = ell(0.035, 0.03, 0.025, mLeg, 16);
    body.add(fem, tib, tar, tar2, knee, ankle, coxa);
    legs.push({ ...d, s, i, fem, tib, tar, tar2, knee, ankle, coxa, grp: (d.grp + (s < 0 ? 1 : 0)) % 2 });
  });

  // asas (4): anterior maior, posterior menor
  const wtex = wingTexture();
  const wmat = new THREE.MeshPhysicalMaterial({
    map: wtex, transparent: true, side: THREE.DoubleSide, roughness: 0.15, metalness: 0,
    iridescence: 0.9, iridescenceIOR: 1.35, depthWrite: false, clearcoat: 0.6,
  });
  const wings = [];
  for (const s of [1, -1]) for (const fore of [true, false]) {
    const hinge = new THREE.Group(); hinge.rotation.order = 'YZX';
    hinge.position.set(fore ? 0.08 : 0.01, fore ? 0.335 : 0.315, 0.04 * s);
    const mesh = new THREE.Mesh(wingGeo(fore ? 0.95 : 0.66, fore ? 0.26 : 0.18), wmat);
    mesh.scale.z = s; mesh.renderOrder = 5; mesh.castShadow = true;
    hinge.add(mesh); body.add(hinge);
    wings.push({ hinge, mesh, s, fore, attached: true });
  }

  const inv = new THREE.Matrix4(), tmp = new THREE.Vector3();
  // estado
  const st = { dist: 0, walk: 0, dangle: 0, spread: 0, flap: 0, t: 0, nod: 0, mand: 0, sway: 1, bob: 0, pitch: 0, scrape: 0 };

  function update(o = {}) {
    Object.assign(st, o);
    const { t } = st;
    // corpo: balanço do passo
    const stride = 0.16, cyc = st.dist / (2 * stride);
    body.position.y = st.bob + st.walk * Math.abs(Math.sin(cyc * Math.PI * 2)) * 0.012;
    body.rotation.z = st.pitch;
    body.rotation.x = st.walk * Math.sin(cyc * Math.PI * 2) * 0.03;
    body.updateMatrix(); inv.copy(body.matrix).invert();
    // cabeça
    neck.rotation.z = st.nod + Math.sin(t * 1.3) * 0.03;
    neck.rotation.y = Math.sin(t * 0.9) * 0.08 * st.sway;
    for (const m of mands) m.piv.rotation.y = m.s * (0.15 - st.mand * 0.55);
    // antenas
    for (const A of ants) {
      const s = A.s, sw = st.sway;
      const ph = t * 2.1 + (s > 0 ? 0 : 1.7);
      const base = V(0.16, 0.045, 0.045 * s);
      const el = base.clone().add(V(0.075 + Math.sin(ph) * 0.02 * sw, 0.09, (0.1 + Math.sin(ph * 0.7) * 0.03 * sw) * s));
      const dir = V(0.9 + Math.sin(ph * 1.3) * 0.15 * sw, 0.12 + Math.sin(ph * 0.8 + 1) * 0.2 * sw, (0.5 + Math.cos(ph) * 0.15 * sw) * s).normalize();
      const mid = el.clone().addScaledVector(dir, 0.15);
      const dir2 = dir.clone().add(V(0, -0.45, 0.15 * s)).normalize();
      const tip = mid.clone().addScaledVector(dir2, 0.11);
      setSeg(A.scape, base, el); A.elbow.position.copy(el);
      setSeg(A.fun1, el, mid); setSeg(A.fun2, mid, tip);
      A.club.position.copy(tip); A.club.quaternion.setFromUnitVectors(V(1, 0, 0), dir2);
    }
    // pernas
    for (const L of legs) {
      const s = L.s;
      const H = V(L.hip[0], L.hip[1], L.hip[2] * s);
      const nx = L.i === 0 ? 0.36 : L.i === 1 ? 0.09 : -0.27, nz = (L.i === 0 ? 0.23 : L.i === 1 ? 0.31 : 0.31) * s;
      let p = (cyc + L.grp * 0.5) % 1; if (p < 0) p += 1;
      let ox, lift;
      if (p < 0.5) { ox = stride / 2 - stride * (p / 0.5); lift = 0; }
      else { const q = (p - 0.5) / 0.5; ox = -stride / 2 + stride * sm(q); lift = Math.sin(Math.PI * q) * 0.08; }
      // raspagem (cavar): pernas da frente puxam terra
      let sx = 0, sl = 0;
      if (L.i === 0 && st.scrape > 0) { const q = (t * 4.5 + (s > 0 ? 0 : 0.5)) % 1; sx = (q < 0.5 ? 0.12 - 0.3 * q : -0.03 + 0.3 * (q - 0.5)) * st.scrape; sl = (q < 0.5 ? 0 : Math.sin((q - 0.5) * 2 * Math.PI) * 0.08) * st.scrape; }
      const W = st.walk;
      const ground = V(nx + ox * W + sx, 0.03 + lift * W + sl, nz);
      // pendurada (voo)
      const hang = V(L.hip[0] + (L.i - 1) * -0.16, -0.12 - L.i * 0.02, (L.hip[2] + 0.22) * s);
      const F = ground.lerp(hang, st.dangle).applyMatrix4(inv); // pé no referencial do corpo
      // IK de 2 ossos, joelho para cima/fora
      const D = F.clone().sub(H); const d = Math.min(D.length(), L.a + L.b - 1e-3); const dir = D.normalize();
      const cosA = Math.min(1, Math.max(-1, (L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d)));
      const sinA = Math.sqrt(1 - cosA * cosA);
      const pole = V(0, 1, 0.35 * s); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const K = H.clone().addScaledVector(dir, L.a * cosA).addScaledVector(pole, L.a * sinA);
      const Fp = H.clone().addScaledVector(dir, d);
      setSeg(L.fem, H, K); setSeg(L.tib, K, Fp);
      L.knee.position.copy(K); L.ankle.position.copy(Fp);
      L.coxa.position.copy(H).add(V(0, -0.01, -0.005 * s));
      tmp.set(Fp.x - H.x, 0, Fp.z - H.z).normalize();
      const T1 = Fp.clone().addScaledVector(tmp, 0.055).add(V(0, -0.028 + st.dangle * -0.02, 0));
      const T2 = T1.clone().addScaledVector(tmp, 0.04).add(V(0, -0.004, 0));
      setSeg(L.tar, Fp, T1); setSeg(L.tar2, T1, T2);
    }
    // asas
    for (const w of wings) {
      if (!w.attached) continue;
      const s = w.s, sp = st.spread;
      const fold = Math.PI + (w.fore ? 0.05 : 0.11) * s;
      const open = Math.PI + (w.fore ? 1.25 : 1.45) * s;
      w.hinge.rotation.y = fold + (open - fold) * sp;
      const flap = st.flap * Math.sin(t * 2 * Math.PI * (st.hz || 6.5) + (w.fore ? 0 : 0.5));
      w.hinge.rotation.z = (w.fore ? 0.2 : 0.17) * (1 - sp) + sp * (0.15 + flap * 0.9);
      w.hinge.rotation.x = sp * 0.25 * s * (w.fore ? 1 : 0.7) + (1 - sp) * (w.fore ? 0.02 : -0.04) * s;
    }
  }
  update({});
  return { root, body, head, neck, wings, update, st, wmat };
}
