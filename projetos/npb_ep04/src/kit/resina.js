// Shader da resina do fechamento (copiado de identidade/src/cenas/fechamento.js).
export const RESIN_FRAG = `
uniform sampler2D tDiffuse, uImg; uniform float uT, uAsp, uAlpha, uTime; uniform vec2 uImgAsp; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*noise(p); p *= 2.1; a *= 0.5; } return s; }
// distância "de resina" até a borda: escorre de cima (com dedos que pingam), entra pelos lados, sobe pouco de baixo
float field(vec2 uv){
  float x = uv.x * uAsp, w = uAsp;
  float side = min(x, w - x);
  float fingers = pow(0.5 + 0.5*sin(uv.x*23.0 + 1.3) * sin(uv.x*9.0 + 0.4), 3.0) * 0.55 + fbm(vec2(uv.x*7.0, 0.0)) * 0.12;
  float top = (1.0 - uv.y) * 0.62 - fingers * uT * 0.9;
  float bot = uv.y * 1.25;
  float d = min(min(side, top), bot);
  d += (fbm(uv*vec2(5.0, 3.0) + vec2(0.0, uTime*0.4)) - 0.5) * 0.06;
  return d;
}
float thick(vec2 uv){ return clamp((uT * 0.38 - field(uv) - 0.035) / 0.09, 0.0, 1.0); }
void main(){
  vec4 base = texture2D(tDiffuse, vUv);
  // imagem preenchendo a tela (corte central)
  vec2 iuv = vUv; float ra = uAsp / (uImgAsp.x / uImgAsp.y);
  if (ra < 1.0) iuv.x = 0.5 + (iuv.x - 0.5) * ra; else iuv.y = 0.5 + (iuv.y - 0.5) / ra;
  float h = thick(vUv);
  float e = 1.0 / 900.0;
  float hx = thick(vUv + vec2(e, 0.0)) - thick(vUv - vec2(e, 0.0));
  float hy = thick(vUv + vec2(0.0, e)) - thick(vUv - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx * 9.0, -hy * 9.0, 1.0));
  float cov = smoothstep(0.0, 0.06, h);
  vec2 refr = n.xy * 0.035 * cov;
  vec3 img = texture2D(uImg, clamp(iuv + refr, 0.001, 0.999)).rgb;
  vec3 amberA = vec3(0.961, 0.722, 0.110), amberB = vec3(0.851, 0.510, 0.169), deep = vec3(0.478, 0.204, 0.125);
  vec3 amber = mix(amberB, amberA, vUv.y);
  // imagem vista através da resina: tingida, um pouco mais escura onde é mais grosso
  float lum = dot(img, vec3(0.3, 0.59, 0.11));
  vec3 under = mix(img, vec3(lum) * amber * 1.55 + img * 0.2 + amber * 0.08, 0.5 + 0.35 * h);
  under = mix(under, under * mix(vec3(1.0), deep * 1.6, 0.35), h * h);
  vec3 col = mix(img, under, cov);
  // verniz: brilho especular do relevo + faixa larga de brilho no alto à esquerda
  vec3 L = normalize(vec3(-0.45, 0.55, 1.0));
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
  float rim = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.08, 0.35, h));      // menisco na frente da onda
  float sheen = smoothstep(0.55, 0.0, length((vUv - vec2(0.22, 0.86)) * vec2(1.0, 1.6))) * 0.22;
  col += (spec * 1.1 + rim * 0.22) * cov * vec3(1.0, 0.95, 0.8) + sheen * cov * vec3(1.0, 0.9, 0.7);
  col += amberA * 0.25 * rim * cov;
  gl_FragColor = vec4(mix(base.rgb, col, uAlpha), 1.0);
}`;
