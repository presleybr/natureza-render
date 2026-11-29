// Renderiza um intervalo de quadros [n0, n1) de um projeto (mesma lógica do render.mjs original).
// Uso: node render_parte.mjs <pasta_projeto> <saida.mp4> <fps> <n0> <n1>
// t de cada quadro = n / fps (igual ao render.mjs). n1 é limitado a floor(DURATION*fps).
// GL=swiftshader -> WebGL por software (Linux sem GPU).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const [dir, out, fpsArg, n0Arg, n1Arg] = process.argv.slice(2);
const ROOT = path.resolve(dir);
const fps = Number(fpsArg || 30);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
}).listen(0);
const port = server.address().port;

const GL = process.env.GL === 'swiftshader' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu'];
const browser = await chromium.launch({ args: [...GL, '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
// SwiftShader: o 1º quadro de um plano pesado (montagem + compilação de shaders) pode passar de 30 s
page.setDefaultTimeout(300000);
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:${port}/index.html?render=1`);
await page.waitForFunction(() => window.renderAt && window.ready);
await page.evaluate(() => window.ready);
const info = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'n/d'; });
console.log('WebGL renderer:', info);
const shot = () => page.screenshot({ clip: { x: 0, y: 0, width: 720, height: 1280 }, type: 'png' });

const dur = await page.evaluate(() => window.DURATION);
const total = Math.floor(dur * fps);
const n0 = Number(n0Arg || 0), n1 = Math.min(Number(n1Arg ?? total), total);
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const T0 = Date.now();
let tPrimeiro = 0;
for (let n = n0; n < n1; n++) {
  const a = Date.now();
  await page.evaluate(t => window.renderAt(t), n / fps);
  const buf = await shot();
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (n === n0) tPrimeiro = Date.now() - a;
  if ((n - n0) % 10 === 0) console.log(`quadro ${n} [${n0}-${n1}) ${((Date.now() - T0) / (n - n0 + 1)).toFixed(0)} ms/quadro`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
const ms = Date.now() - T0, q = n1 - n0;
const stats = { n0, n1, quadros: q, fps, ms_total: ms, ms_por_quadro: q ? Math.round(ms / q) : 0, ms_por_quadro_sem_1o: q > 1 ? Math.round((ms - tPrimeiro) / (q - 1)) : 0, ms_primeiro: tPrimeiro, renderer: info };
console.log('STATS', JSON.stringify(stats));
fs.writeFileSync(out.replace(/\.mp4$/, '.json'), JSON.stringify(stats, null, 2));
await browser.close();
server.close();
