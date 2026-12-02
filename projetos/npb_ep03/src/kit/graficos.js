// KIT — gráficos em HTML por cima do 3D (régua, termômetro, calendário, dias, barras, número grande, contador).
// Todos devolvem uma STRING de HTML posicionada na tela 720x1280. Coloque no retorno do update: { html: ... }.
// `t` = segundos desde que o gráfico começou (use t = tA - inicio). Tudo depende só de t (render quadro a quadro).
// Cores do DNA: amarelo #F5B81C, creme #FFF3DC, escuro #24150E, argila #C2562A. Classe .ink = texto com contorno.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - (1 - clamp(t)) ** 3;
const easeInOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
const range = (t, a, b) => clamp((t - a) / (b - a));
const pulo = (t, t0, k = 0.12) => t < t0 ? 1 : 1 + k * Math.sin(Math.min(1, (t - t0) / 0.3) * Math.PI);
export const fmtNum = (n, casas = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

// RÉGUA vertical (profundidade, altura, distância). marcas = valores com tracinho; valor = onde o marcador para.
// degrade = cores de cima pra baixo (ex.: céu -> escuro). Marcador desce de 0 até `valor` entre t=0,3 e t=3,4.
export function regua(t, { valor, max, unidade = 'm', marcas = null, x = 628, topo = 250, base = 900, degrade = ['#9fd8e6', '#3c8aa0', '#0d2b33', '#000'], invertido = false, linha = null } = {}) {
  marcas = marcas ?? [0, Math.round(max / 2), max];
  const ap = sm(range(t, 0.1, 0.5));
  const vToY = v => invertido ? base - (base - topo) * v / max : topo + (base - topo) * v / max;
  const mk = easeInOut(range(t, 0.3, 3.4)), v = valor * mk;
  const grad = degrade.map((c, i) => `${c} ${Math.round(100 * i / (degrade.length - 1))}%`).join(',');
  let h = `<div style="position:absolute;left:${x - 16}px;top:${topo}px;width:32px;height:${base - topo}px;border-radius:16px;opacity:${ap};background:linear-gradient(${invertido ? 'to top,' : ''}${grad});box-shadow:0 0 0 3px #FFF3DC,0 0 0 6px #24150E"></div>`;
  for (const m of marcas) h += `<div class="ink" style="left:${x - 142}px;top:${vToY(m) - 16}px;font-size:26px;width:110px;text-align:right;opacity:${ap}">${fmtNum(m)} ${unidade}</div><div style="position:absolute;left:${x - 26}px;top:${vToY(m) - 2}px;width:14px;height:4px;background:#FFF3DC;opacity:${ap}"></div>`;
  if (linha) { const k = sm(range(t, linha.t ?? 4.6, (linha.t ?? 4.6) + 0.6)); if (k > 0) h += `<div style="position:absolute;left:${x - 250}px;top:${vToY(linha.valor) - 2}px;width:${240 * k}px;height:0;border-top:4px dashed #F5B81C"></div>`; }
  const y = vToY(v);
  h += `<div style="position:absolute;left:${x - 15}px;top:${y - 15}px;width:30px;height:30px;border-radius:50%;background:#F5B81C;box-shadow:0 0 0 4px #24150E,0 0 22px #F5B81C;opacity:${ap}"></div>`;
  h += `<div class="ink" style="left:${x - 230}px;top:${y - 26}px;font-size:40px;color:#F5B81C;width:200px;text-align:right;opacity:${ap}">${fmtNum(Math.round(v))} ${unidade}</div>`;
  return h;
}

// TERMÔMETRO: sobe até `valor` (graus). escala = [min, max].
export function termometro(t, { valor, escala = [0, 40], x = 120, topo = 300, base = 760, cor = '#7fd0ec', marcas = null } = {}) {
  marcas = marcas ?? [escala[0], (escala[0] + escala[1]) / 2, escala[1]];
  const ap = sm(range(t, 0.05, 0.3));
  const cToY = cv => base - (base - topo) * (cv - escala[0]) / (escala[1] - escala[0]);
  const lvl = escala[0] + (valor - escala[0]) * easeOut(range(t, 0.25, 1.2));
  let h = `<div style="position:absolute;left:${x - 22}px;top:${topo - 20}px;width:44px;height:${base - topo + 40}px;border-radius:22px;background:#FFF3DC;box-shadow:0 0 0 5px #24150E;opacity:${ap}"></div>`;
  h += `<div style="position:absolute;left:${x - 42}px;top:${base - 8}px;width:84px;height:84px;border-radius:50%;background:${cor};box-shadow:0 0 0 5px #24150E,inset 0 0 0 7px #FFF3DC;opacity:${ap}"></div>`;
  h += `<div style="position:absolute;left:${x - 11}px;top:${cToY(lvl)}px;width:22px;height:${base - cToY(lvl) + 20}px;border-radius:11px;background:${cor};opacity:${ap}"></div>`;
  for (const cv of marcas) h += `<div class="ink" style="left:${x + 34}px;top:${cToY(cv) - 16}px;font-size:26px;opacity:${ap}">${fmtNum(cv)} °C</div>`;
  if (t > 1.0) h += `<div class="ink" style="left:${x + 60}px;top:${cToY(valor) - 44}px;font-size:76px;color:#F5B81C;transform:scale(${pulo(t, 1.0, 0.15)});transform-origin:0 50%">${fmtNum(valor, valor % 1 ? 1 : 0)} °C</div>`;
  return h;
}

// CALENDÁRIO de meses: linhas = anos, colunas = meses. Acende `meses` casas a partir de [ano, mes(1-12)]
// entre t=acende[0] e acende[1]. Número grande opcional por cima (numero: true).
export function calendario(t, { inicio = [2020, 1], meses = 12, acende = [0.3, 2.0], numero = true, rotulo = 'MESES', topoNum = 250, y0 = 560 } = {}) {
  const [a0, m0] = inicio, anos = Math.ceil((m0 - 1 + meses) / 12);
  const CS = anos > 5 ? 30 : 38, GAP = 6, CX = 360 - (12 * (CS + GAP)) / 2 + 40;
  const ga = sm(range(t, 0.05, 0.4));
  const lit = easeOut(range(t, acende[0], acende[1])) * meses;
  let h = '';
  if (numero && t >= acende[0]) h += `<div class="ink" style="left:0;right:0;top:${topoNum}px;text-align:center;font-size:200px;line-height:.8;color:#F5B81C;-webkit-text-stroke:12px #24150E;transform:scale(${pulo(t, acende[0])})">${Math.round(lit)}</div><div class="ink" style="left:0;right:0;top:${topoNum + 175}px;text-align:center;font-size:44px">${rotulo}</div>`;
  ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].forEach((L, m) => { h += `<div class="ink" style="left:${CX + m * (CS + GAP)}px;width:${CS}px;text-align:center;top:${y0 - 40}px;font-size:22px;-webkit-text-stroke:5px #24150E;opacity:${ga}">${L}</div>`; });
  for (let y = 0; y < anos; y++) h += `<div class="ink" style="left:${CX - 100}px;top:${y0 + y * (CS + GAP) + 4}px;font-size:24px;-webkit-text-stroke:6px #24150E;opacity:${ga}">${a0 + y}</div>`;
  for (let i = 0; i < meses; i++) {
    const k = m0 - 1 + i, y = Math.floor(k / 12), m = k % 12, on = lit > i + 0.5;
    const p = on ? 1 + 0.25 * Math.sin(Math.min(1, (lit - i - 0.5) / 1.5) * Math.PI) : 1;
    h += `<div style="position:absolute;left:${CX + m * (CS + GAP)}px;top:${y0 + y * (CS + GAP)}px;width:${CS}px;height:${CS}px;border-radius:8px;opacity:${ga};transform:scale(${p});background:${on ? '#F5B81C' : 'rgba(255,243,220,.08)'};box-shadow:0 0 0 2px ${on ? '#24150E' : 'rgba(255,243,220,.35)'}${on ? ',0 0 14px rgba(245,184,28,.6)' : ''}"></div>`;
  }
  return h;
}

// DIAS: fileira(s) de casinhas de dias (ex.: 7 dias da semana, 1 marcada). marcados = índices (0..n-1) que acendem
// em sequência a partir de t=acende. rotulos = textos embaixo de cada casa (opcional, ex.: ['S','T','Q','Q','S','S','D']).
export function dias(t, { n = 7, marcados = [6], rotulos = null, acende = 0.6, y = 560, icone = '', titulo = '' } = {}) {
  const por = Math.min(n, 7), CS = 78, GAP = 12, CX = 360 - (por * (CS + GAP) - GAP) / 2;
  const ga = sm(range(t, 0.05, 0.4));
  let h = titulo ? `<div class="ink" style="left:0;right:0;top:${y - 110}px;text-align:center;font-size:44px;opacity:${ga}">${titulo}</div>` : '';
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / por), c = i % por, ord = marcados.indexOf(i);
    const tOn = acende + ord * 0.35, on = ord >= 0 && t >= tOn;
    const p = on ? pulo(t, tOn, 0.25) : 1;
    h += `<div style="position:absolute;left:${CX + c * (CS + GAP)}px;top:${y + r * (CS + GAP + 30)}px;width:${CS}px;height:${CS}px;border-radius:14px;opacity:${ga};transform:scale(${p});background:${on ? '#F5B81C' : 'rgba(255,243,220,.10)'};box-shadow:0 0 0 3px ${on ? '#24150E' : 'rgba(255,243,220,.45)'}${on ? ',0 0 18px rgba(245,184,28,.6)' : ''};display:flex;align-items:center;justify-content:center;font-size:40px">${on ? icone : ''}</div>`;
    if (rotulos) h += `<div class="ink" style="left:${CX + c * (CS + GAP)}px;width:${CS}px;text-align:center;top:${y + r * (CS + GAP + 30) + CS + 6}px;font-size:24px;-webkit-text-stroke:5px #24150E;opacity:${ga}">${rotulos[i] ?? ''}</div>`;
  }
  return h;
}

// BARRAS de comparação: itens = [{ rotulo, valor, cor, t0 }] (t0 = quando a barra começa a subir, em t local).
export function barras(t, { itens, base = 830, escala = null, largura = 170, sufixo = '', legenda = '' } = {}) {
  const maxV = Math.max(...itens.map(i => i.valor));
  const K = escala ?? 460 / maxV, n = itens.length, gap = 60, total = n * largura + (n - 1) * gap, x0 = 360 - total / 2;
  let h = '';
  itens.forEach((it, i) => {
    const t0 = it.t0 ?? 0.2 + i * 0.8, k = easeOut(range(t, t0, t0 + 1.2)), a = sm(range(t, t0 - 0.2, t0 + 0.1));
    if (a <= 0) return;
    const v = it.valor * k, hg = v * K, x = x0 + i * (largura + gap), cor = it.cor ?? (i === n - 1 ? '#F5B81C' : '#C2562A');
    h += `<div style="position:absolute;left:${x}px;top:${base - hg}px;width:${largura}px;height:${hg}px;border-radius:18px 18px 6px 6px;background:${cor};box-shadow:0 0 0 4px #24150E,0 0 24px ${cor}55;opacity:${a}"></div>`;
    h += `<div class="ink" style="left:${x - 40}px;width:${largura + 80}px;text-align:center;top:${base + 14}px;font-size:28px;opacity:${a}">${it.rotulo}</div>`;
    if (v > 0.001 * maxV) h += `<div class="ink" style="left:${x - 40}px;width:${largura + 80}px;text-align:center;top:${base - hg - 92}px;font-size:70px;color:${cor}">${fmtNum(it.casas ? v : Math.round(v), it.casas || 0)}${sufixo}</div>`;
  });
  if (legenda) h += `<div class="ink" style="left:0;right:0;text-align:center;top:${base + 56}px;font-size:24px;-webkit-text-stroke:6px #24150E;opacity:.9">${legenda}</div>`;
  return h;
}

// NÚMERO GRANDE que conta de 0 até `valor` entre t=conta[0] e conta[1] ("Guarda esse número").
export function numeroGrande(t, { valor, conta = [0.1, 1.4], rotulo = '', sub = '', casas = 0, y = 300, tamanho = 230, prefixo = '', sufixo = '' } = {}) {
  if (t < conta[0]) return '';
  const v = valor * easeOut(range(t, conta[0], conta[1]));
  let h = `<div class="ink" style="left:0;right:0;top:${y}px;text-align:center;font-size:${tamanho}px;line-height:.8;color:#F5B81C;-webkit-text-stroke:12px #24150E;transform:scale(${pulo(t, conta[0])})">${prefixo}${fmtNum(casas ? v : Math.round(v), casas)}${sufixo}</div>`;
  if (rotulo) h += `<div class="ink" style="left:0;right:0;top:${y + tamanho * 0.85}px;text-align:center;font-size:48px">${rotulo}</div>`;
  if (sub && t > conta[1] + 0.2) h += `<div class="ink" style="left:30px;right:30px;top:${y + tamanho * 0.85 + 70}px;text-align:center;font-size:40px;transform:scale(${pulo(t, conta[1] + 0.2, 0.1)})">${sub}</div>`;
  return h;
}

// CONTADOR pequeno de canto (ex.: dias passando "DIA 3", data "MAI 2007"). texto = string já pronta.
export function selo(t, texto, { x = 0, y = 215, tamanho = 46, cor = '#F5B81C', centro = true } = {}) {
  const a = sm(range(t, 0, 0.2));
  return `<div class="ink" style="${centro ? 'left:0;right:0;text-align:center' : `left:${x}px`};top:${y}px;font-size:${tamanho}px;color:${cor};opacity:${a}">${texto}</div>`;
}

// SETA/LINHA tracejada animada entre dois pontos de tela (ex.: caminho da árvore até o chão).
export function seta(t, [x0, y0], [x1, y1], { dur = 1.2, cor = '#F5B81C' } = {}) {
  const k = easeInOut(range(t, 0, dur)), x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k;
  return `<svg style="position:absolute;inset:0" width="720" height="1280"><line x1="${x0}" y1="${y0}" x2="${x}" y2="${y}" stroke="${cor}" stroke-width="6" stroke-dasharray="14 12" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="12" fill="${cor}" stroke="#24150E" stroke-width="4"/></svg>`;
}
