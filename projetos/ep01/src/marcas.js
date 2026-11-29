// Desenhos 2D (canvas, branco no preto) que viram relevo: a mão-pegada do logo e as silhuetas dos bichos.
const cap = (c, x0, y0, x1, y1, w) => { c.lineCap = 'round'; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
const oval = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill(); };
const dirOf = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0); return [(x1 - x0) / L, (y1 - y0) / L, L]; };

// MÃO-PEGADA (v2): uma palma só, larga como almofada de pata, com 5 dedos curtos em leque.
// Da esquerda pra direita a mão vira pata: polegar e indicador são dedos de gente, o médio engorda
// na ponta, anelar e mindinho já são dedinhos redondos de bicho presos por um pescocinho; a base
// da palma, do lado direito, vira almofada plantar de três lóbulos. Tudo numa peça só.
export function maoPegada(c, S) {
  const k = S / 1024;
  c.save(); c.scale(k, k); c.translate(512, 512); c.scale(1.2, 1.2); c.translate(-532, -560);
  const C = [520, 640];
  // palma: lado esquerdo de mão (calcanhar liso); base direita em almofada plantar com 3 lóbulos rasos
  c.beginPath();
  c.moveTo(356, 600);
  c.bezierCurveTo(366, 505, 600, 480, 680, 560);    // topo
  c.bezierCurveTo(716, 610, 712, 680, 692, 716);    // lado direito
  c.quadraticCurveTo(684, 752, 646, 750);           // lóbulo de fora
  c.quadraticCurveTo(620, 784, 576, 774);           // lóbulo do meio
  c.quadraticCurveTo(540, 784, 516, 760);           // lóbulo de dentro
  c.bezierCurveTo(430, 790, 364, 740, 358, 680);    // calcanhar da mão
  c.closePath(); c.fill();
  const P = (ang, R) => { const a = ang * Math.PI / 180; return [C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R]; };
  // dedos de gente (curtos e juntos)
  cap(c, ...P(-160, 110), ...P(-150, 246), 80);    // polegar
  cap(c, ...P(-120, 110), ...P(-117, 284), 74);    // indicador
  cap(c, ...P(-90, 110), ...P(-89, 284), 76);      // médio
  { const [x, y] = P(-89, 286); oval(c, x, y, 45, 45); } // ponta do médio já engordando
  c.save(); c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; c.lineWidth = 14;
  for (const ang of [-104, -76]) { const [x0, y0] = P(ang, 160), [x1, y1] = P(ang, 330); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  c.restore();
  // dedinhos de bicho: ovais gordos presos à palma por uma cintura curta e fina (sem pedaço solto)
  const waist = (ang, r0, r1, w0, w1) => { const a = P(ang, r0), b = P(ang, r1), m = P(ang, (r0 + r1) / 2); taper(c, a, m, m, b, w0, w1, 40); };
  waist(-64, 110, 196, 78, 40);  { const [x, y] = P(-63, 238); oval(c, x, y, 58, 64, 0.47); }
  waist(-36, 110, 186, 70, 36);  { const [x, y] = P(-34, 226); oval(c, x, y, 52, 58, 0.95); }
  c.restore();
}

// ---------- silhuetas dos bichos das primeiras pautas (pra dentro das gotas da capa) ----------
const bz = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
// traço afinando ao longo de uma curva cúbica (membro, tentáculo, cauda)
function taper(c, p0, p1, p2, p3, w0, w1, n = 60) {
  for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = bz(p0, p1, p2, p3, t); const r = (w0 + (w1 - w0) * t) / 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
}
const cut = (c, fn) => { c.save(); c.globalCompositeOperation = 'destination-out'; fn(); c.restore(); };
const K = (c, S) => { c.save(); c.scale(S / 1024, S / 1024); };

export function tamandua(c, S) {
  K(c, S);
  oval(c, 545, 540, 215, 118, -0.06);                       // corpo
  taper(c, [380, 500], [300, 520], [200, 560], [96, 598], 120, 26);  // cabeça e focinho comprido
  oval(c, 392, 470, 24, 30, -0.3);                          // orelhinha
  for (const [x0, x1] of [[425, 405], [490, 480], [640, 655], [705, 722]]) taper(c, [x0, 600], [x0, 660], [x1, 720], [x1, 770], 72, 64, 30);
  for (const x of [400, 476, 660, 728]) oval(c, x, 772, 44, 22);                 // pés
  // cauda de bandeira, peluda
  c.beginPath(); c.moveTo(720, 470);
  c.bezierCurveTo(820, 360, 960, 330, 980, 420); c.bezierCurveTo(985, 500, 930, 560, 880, 600);
  for (let i = 0; i < 6; i++) c.lineTo(860 - i * 22, 590 + (i % 2 ? 26 : 0));
  c.bezierCurveTo(760, 600, 740, 560, 720, 470); c.fill();
  // faixa diagonal do ombro (a marca do tamanduá-bandeira)
  cut(c, () => { c.lineWidth = 22; c.lineCap = 'round'; c.beginPath(); c.moveTo(395, 505); c.quadraticCurveTo(500, 520, 580, 455); c.stroke(); });
  c.restore();
}

export function tartaruga(c, S) {
  K(c, S);
  c.translate(512, 540); c.rotate(-0.35); c.translate(-512, -540);
  taper(c, [430, 420], [330, 370], [210, 390], [130, 470], 84, 26);   // nadadeiras da frente
  taper(c, [594, 420], [694, 370], [814, 390], [894, 470], 84, 26);
  oval(c, 400, 720, 70, 38, 0.7); oval(c, 624, 720, 70, 38, -0.7);    // nadadeiras de trás
  taper(c, [512, 760], [512, 790], [512, 810], [512, 830], 30, 6, 12); // rabinho
  taper(c, [512, 360], [512, 330], [512, 310], [512, 300], 90, 96, 12); // pescoço
  oval(c, 512, 268, 68, 72);                                         // cabeça
  oval(c, 512, 545, 185, 225);                                       // casco
  cut(c, () => { // placas do casco
    c.lineWidth = 14; c.lineJoin = 'round';
    const hex = (x, y, r) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; c.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r); } c.closePath(); c.stroke(); };
    hex(512, 450, 62); hex(512, 590, 66); hex(412, 520, 52); hex(612, 520, 52);
    oval(c, 486, 252, 12, 14); oval(c, 538, 252, 12, 14);
  });
  c.restore();
}

export function joaoDeBarro(c, S) {
  K(c, S);
  // o forno de barro (a casa dele) com a portinha
  c.beginPath(); c.moveTo(230, 860); c.bezierCurveTo(230, 560, 794, 560, 794, 860); c.closePath(); c.fill();
  cut(c, () => { c.beginPath(); c.moveTo(380, 860); c.bezierCurveTo(380, 735, 500, 735, 500, 860); c.closePath(); c.fill(); });
  // o passarinho em cima, de perfil, olhando pra esquerda
  c.save(); c.translate(548, 488); c.scale(1.3, 1.3);
  oval(c, 0, 0, 120, 92, -0.25);                       // corpo
  oval(c, -105, -78, 62, 58);                          // cabeça
  c.beginPath(); c.moveTo(-160, -92); c.lineTo(-236, -70); c.lineTo(-158, -60); c.closePath(); c.fill(); // bico
  taper(c, [80, 0], [125, 15], [160, 30], [190, 50], 70, 46, 30); // cauda
  c.lineWidth = 12; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-10, 80); c.lineTo(-20, 116); c.moveTo(30, 78); c.lineTo(30, 116); c.stroke(); // pernas
  cut(c, () => oval(c, -118, -88, 11, 11));            // olho
  c.restore();
  c.restore();
}

export function polvo(c, S) {
  K(c, S);
  oval(c, 512, 360, 190, 215);                         // manto
  oval(c, 512, 520, 150, 70);                          // base da cabeça
  const T = [[-140, -1], [-95, -1], [-50, -1], [-12, -1], [12, 1], [50, 1], [95, 1], [140, 1]];
  T.forEach(([dx, s], i) => {
    const x = 512 + dx, sp = dx * 1.9, len = 300 + (i % 3) * 40;
    taper(c, [x, 540], [x + sp * 0.4, 620], [x + sp, 540 + len * 0.7], [x + sp + s * 70, 540 + len], 62, 16, 70);
    taper(c, [x + sp + s * 70, 540 + len], [x + sp + s * 100, 545 + len], [x + sp + s * 95, 510 + len], [x + sp + s * 68, 505 + len], 16, 10, 20); // pontinha enrolada
  });
  cut(c, () => { oval(c, 440, 430, 30, 36); oval(c, 584, 430, 30, 36); });
  c.fillStyle = c.strokeStyle; oval(c, 446, 440, 13, 15); oval(c, 590, 440, 13, 15); // pupilas
  c.restore();
}

export function preguica(c, S) {
  K(c, S);
  c.lineCap = 'round';
  // galho
  taper(c, [40, 250], [300, 220], [700, 270], [990, 230], 46, 34, 80);
  // braços e pernas subindo até o galho
  taper(c, [430, 500], [410, 420], [390, 330], [380, 262], 64, 48, 30);
  taper(c, [520, 470], [530, 390], [540, 320], [545, 262], 64, 48, 30);
  taper(c, [650, 520], [690, 430], [720, 330], [735, 262], 66, 50, 30);
  taper(c, [700, 560], [760, 470], [800, 340], [820, 255], 66, 50, 30);
  // garras em gancho por cima do galho
  c.lineWidth = 14;
  for (const x of [380, 545, 735, 820]) { c.beginPath(); c.arc(x + 14, 238, 26, Math.PI * 0.9, Math.PI * 2.05); c.stroke(); }
  oval(c, 570, 560, 190, 135, 0.15);                   // corpo
  oval(c, 400, 640, 92, 86);                           // cabeça pendurada
  cut(c, () => { // máscara do rosto (a "faixa" dos olhos) e boquinha
    c.lineWidth = 20; c.beginPath(); c.moveTo(340, 625); c.quadraticCurveTo(400, 600, 462, 625); c.stroke();
    oval(c, 400, 678, 26, 12);
  });
  c.restore();
}
