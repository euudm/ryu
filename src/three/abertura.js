import * as THREE from 'three';
import { COR } from './material.js';

// Camada de tela (2D) por cima da cena: a pincelada da entrada, o olho em sumi (enquanto o dragão
// está no papel) e o sopro de fogo. Tudo em px CSS, origem embaixo à esquerda (como gl_FragCoord).

// ---------- o olho: o mesmo desenho na tela e nos olhos 3D da cabeça ----------
// q: coordenadas do olho (x de -1 a 1 entre os cantos; +x = para trás, rumo à orelha)
export const OLHO_GLSL = /* glsl */ `
float tracoOlho(vec2 q, float y, float esp, float x0, float x1, float prog){
  float rev = step(q.x, mix(x0, x1, prog));
  float ponta = smoothstep(x0, x0 + 0.25, q.x) * (1. - smoothstep(x1 - 0.35, x1, q.x)) * 0.75 + 0.25;
  float e = esp * ponta;
  float fw = fwidth(q.y) * 1.2;
  return (1. - smoothstep(e - fw, e + fw, abs(q.y - y))) * step(x0, q.x) * step(q.x, x1) * rev;
}
vec4 desenhaOlho(vec2 q, float ab, float traco){
  vec4 cor = vec4(0.);
  float x2 = clamp(q.x, -1.0, 1.0);
  float sobe = 0.12 * q.x;
  float yCima = sobe + mix(0.02, 0.46, ab) * pow(1.0 - x2 * x2, 0.75);
  float yBaixo = sobe - mix(0.0, 0.3, ab) * pow(1.0 - x2 * x2, 0.9);
  float dentro = step(yBaixo, q.y) * step(q.y, yCima) * step(abs(q.x), 1.0);
  // íris vermelha com pupila em fenda
  vec2 ci = q - vec2(0.08, 0.06);
  float ri = length(ci * vec2(1.0, 0.95));
  float iris = 1.0 - smoothstep(0.36, 0.37, ri);
  float pupila = 1.0 - smoothstep(0.065, 0.08, abs(ci.x) / max(0.0001, 1.0 - pow(ci.y / 0.34, 2.0) * 0.8));
  pupila *= step(abs(ci.y), 0.33);
  vec3 c = cPapel;
  c = mix(c, mix(cLaca, cProfundo, smoothstep(-0.1, 0.3, ci.y)), iris);
  c = mix(c, cSumi, smoothstep(0.3, 0.33, ri) - smoothstep(0.34, 0.37, ri));
  c = mix(c, cSumi, pupila * iris);
  float bri = 1.0 - smoothstep(0.05, 0.065, length(ci - vec2(-0.12, 0.13)));
  c = mix(c, cPapel, bri * iris);
  c = mix(c, cProfundo, (1.0 - smoothstep(0.0, 0.12, yCima - q.y)) * 0.5 * iris);
  cor = mix(cor, vec4(c, 1.0), dentro * smoothstep(0.02, 0.15, ab));
  // traço sumi: pálpebra de cima grossa (com o rabo no canto), a de baixo fina, sobrancelha em pincel
  float tC = tracoOlho(q, yCima, 0.075, -1.0, 1.0, traco);
  float rabo = q.x > 1.0 ? tracoOlho(q, 0.12 + (q.x - 1.0) * 0.55, 0.06, 1.0, 1.5, clamp(traco * 1.4 - 0.4, 0.0, 1.0)) : 0.0;
  float tB = tracoOlho(q, yBaixo, 0.035, -0.85, 0.95, traco) * smoothstep(0.05, 0.3, ab);
  float sob = tracoOlho(q, 0.62 + 0.18 * q.x - 0.12 * q.x * q.x, 0.06, -0.9, 1.25, clamp(traco * 1.3 - 0.3, 0.0, 1.0));
  float canto = (1.0 - smoothstep(0.06, 0.09, length(q - vec2(-1.0, -0.12)))) * step(0.5, traco);
  float tinta = max(max(tC, rabo), max(tB, max(sob, canto)));
  return mix(cor, vec4(cSumi, 1.0), tinta);
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec2 uA, uC, uB;        // pincelada: curva quadrática
uniform float uLarg, uProg, uIdade, uSome, uDpr, uSemente;
uniform vec2 uOlho; uniform float uOlhoTam, uOlhoAng, uOlhoFlip, uTraco, uAbre, uOlhoVis;
uniform vec2 uFogoC; uniform float uFogoR, uFogoBuraco, uFogoT, uFogoLaranja, uFogoVis;
uniform vec3 cPapel, cSombra, cLaca, cProfundo, cSumi, cLaranja;
uniform float uVarre; uniform vec3 uVarreCor; uniform vec2 uTela;
varying vec2 vUv;

float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.; for(int i=0;i<4;i++){ s+=a*ruido(p); p*=2.03; a*=0.5; } return s; }
${OLHO_GLSL}

vec2 bez(float t){ float m=1.-t; return m*m*uA + 2.*m*t*uC + t*t*uB; }

// distância (px CSS) e parâmetro ao longo da pincelada (polilinha)
vec3 naPincelada(vec2 p){
  float melhor = 1e9, sMel = 0., lado = 1.;
  vec2 a = bez(0.);
  const int N = 40;
  for (int i = 1; i <= N; i++) {
    float t1 = float(i)/float(N);
    vec2 b = bez(t1);
    vec2 ab = b - a, ap = p - a;
    float h = clamp(dot(ap, ab)/dot(ab, ab), 0., 1.);
    float d = length(ap - ab*h);
    if (d < melhor) { melhor = d; sMel = (float(i-1) + h)/float(N); lado = sign(ab.x*ap.y - ab.y*ap.x); }
    a = b;
  }
  return vec3(melhor, sMel, lado);
}

// borda das línguas de fogo (em px), para um ângulo e um raio de frente
// (o ruído usa a direção, não o ângulo cru: assim não há emenda onde o ângulo salta de -π para π)
float lingua(vec2 dir, float ang, float R, float semente, float t){
  float n = fbm(dir * 1.4 + vec2(semente, t * 1.6 - semente));
  float l = pow(abs(sin(ang * 6.0 + n * 3.5 + t * 0.8 + semente)), 2.5);
  return R * (0.72 + 0.34 * n + 0.22 * l);
}

void main(){
  vec2 frag = gl_FragCoord.xy / uDpr;
  vec4 cor = vec4(0.);

  // ---------------- pincelada ----------------
  if (uProg > 0.0 && uSome < 1.0) {
    vec3 r = naPincelada(frag);
    float s = r.y;
    float pres = mix(0.8, 1.0, smoothstep(0.0, 0.12, s)) * mix(1.0, 0.45, smoothstep(0.65, 1.0, s));
    pres *= 0.9 + 0.2 * ruido(vec2(s * 5.0, uSemente));
    float t = r.x / (uLarg * pres);
    float idade = clamp(uIdade - s * 0.6, 0.0, 1.0);
    float borda = 1.0 + (fbm(frag * 0.055) - 0.45) * 0.28 + idade * 0.07 * fbm(frag * 0.21);
    float fio = ruido(vec2(frag.x * 0.9 + frag.y * 0.15, frag.y * 0.05 - frag.x * 0.3));
    float vaza = smoothstep(0.72, 0.95, fio) * idade * 0.22;
    float dentro = 1.0 - smoothstep(borda - 0.04, borda + 0.02 + vaza, t);
    float cerda = ruido(vec2(s * 7.0, (t * r.z) * 9.0 + uSemente));
    float seco = smoothstep(0.55, 1.0, s) * 0.9 + smoothstep(0.55, 1.0, t) * 0.5;
    float falha = smoothstep(seco - 0.15, seco + 0.05, cerda + 0.35);
    float frente = 1.0 - smoothstep(uProg - 0.01, uProg + 0.005, s);
    float a = dentro * mix(1.0, falha, 0.85) * frente;
    float poca = smoothstep(0.62, 0.95, t) * (1.0 - smoothstep(0.98, 1.1, t));
    vec3 c = mix(cLaca, cProfundo, poca * 0.55 + (fbm(frag * 0.02) - 0.5) * 0.25);
    c = mix(c, cLaca * 1.08, smoothstep(0.4, 0.0, t) * 0.15);
    a *= smoothstep(uSome - 0.08, uSome + 0.08, fbm(frag * 0.012) * 0.8 + 0.2 * ruido(frag * 0.2));
    cor = vec4(c, a);
  }

  // ---------------- olho (no papel) ----------------
  if (uOlhoVis > 0.0) {
    vec2 d = frag - uOlho;
    float ca = cos(-uOlhoAng), sa = sin(-uOlhoAng);
    vec2 q = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y) / uOlhoTam;
    q.x *= uOlhoFlip;
    if (abs(q.x) < 2.2 && abs(q.y) < 1.6) {
      vec4 o = desenhaOlho(q, uAbre, uTraco);
      cor = mix(cor, vec4(o.rgb, 1.0), o.a * uOlhoVis);
    }
  }

  // ---------------- sopro de fogo (anime: formas chapadas, contorno sumi) ----------------
  if (uFogoVis > 0.0) {
    vec2 d = frag - uFogoC;
    float r = length(d), ang = atan(d.y, d.x);
    float t = uFogoT;
    float R = uFogoR;
    vec2 dir = d / max(r, 1e-3);
    float b1 = lingua(dir, ang, R, 0.0, t);                 // fora: vermelho laca
    float b2 = lingua(dir, ang, R * 0.3, 3.1, t * 1.3);     // meio: laranja (só no começo, só no miolo)
    float b3 = lingua(dir, ang, R * 0.13, 6.7, t * 1.7);    // miolo: bege, pequeno
    float px = 1.0;
    float fora = 1.0 - smoothstep(b1 - px, b1 + px, r);
    float meio = (1.0 - smoothstep(b2 - px, b2 + px, r)) * uFogoLaranja;
    float miolo = (1.0 - smoothstep(b3 - px, b3 + px, r)) * uFogoLaranja;
    // o fogo se apaga do centro para fora (revela o mundo vermelho por trás)
    float h = uFogoBuraco * (0.8 + 0.4 * fbm(dir * 1.5 + vec2(9.0, t)));
    float vivo = smoothstep(h - px, h + px, r);
    // faixas de sombra chapada (vermelho fundo) que correm para fora
    float faixa = step(0.82, fract(r / max(R, 1.0) * 3.2 - t * 1.4 + fbm(dir * 2.0 + vec2(t)) * 0.8));
    faixa *= smoothstep(2.0, 8.0, r); // no centro exato a direção é instável
    vec3 c = mix(cLaca, cProfundo, faixa * 0.85);
    c = mix(c, cLaranja, meio);
    c = mix(c, cPapel, miolo);
    float a = fora * vivo;
    // contorno sumi nas bordas de fora e na do buraco
    float linha = (smoothstep(b1 - 5.0, b1 - 2.0, r) * fora + (1.0 - smoothstep(h + 2.0, h + 5.0, r)) * vivo * step(1.0, uFogoBuraco)) * a;
    c = mix(c, cSumi, clamp(linha, 0.0, 1.0));
    cor = mix(cor, vec4(c, 1.0), a * uFogoVis);
  }

  // ---------------- troca de seção: uma pincelada gigante varre a tela ----------------
  if (uVarre > 0.0) {
    vec2 p = frag / uTela;
    float s = (dot(p, vec2(1.0, -0.45)) + 0.45) / 1.45;  // 0 no canto de cima à esquerda, 1 no de baixo à direita
    float perp = dot(frag, vec2(0.45, 1.0));
    float cerda = ruido(vec2(perp * 0.05, 1.0)) * 0.55 + ruido(vec2(perp * 0.4, 7.0)) * 0.45;
    float frente = uVarre * 1.4 - 0.18 + (cerda - 0.5) * 0.14;
    float a = 1.0 - smoothstep(frente - 0.003, frente + 0.003, s);
    // a tinta fica mais escura onde a cerda arrasta (borda molhada) e falha em fios logo atrás
    float borda = smoothstep(frente - 0.06, frente, s) * a;
    float fio = step(0.78, ruido(vec2(perp * 0.9, s * 3.0))) * smoothstep(frente - 0.1, frente - 0.02, s);
    vec3 c = mix(uVarreCor, uVarreCor * 0.8, borda * 0.7);
    cor = mix(cor, vec4(c, 1.0), a * (1.0 - fio * 0.35));
  }
  gl_FragColor = cor;
}`;

export function criarAbertura() {
  const u = {
    uA: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() },
    uLarg: { value: 60 }, uProg: { value: 0 }, uIdade: { value: 0 }, uSome: { value: 0 }, uDpr: { value: 1 }, uSemente: { value: 3.7 },
    uOlho: { value: new THREE.Vector2() }, uOlhoTam: { value: 60 }, uOlhoAng: { value: 0 }, uOlhoFlip: { value: 1 },
    uTraco: { value: 0 }, uAbre: { value: 0 }, uOlhoVis: { value: 0 },
    uFogoC: { value: new THREE.Vector2() }, uFogoR: { value: 0 }, uFogoBuraco: { value: 0 }, uFogoT: { value: 0 }, uFogoLaranja: { value: 0 }, uFogoVis: { value: 0 },
    cPapel: { value: COR.papel }, cSombra: { value: COR.sombra }, cLaca: { value: COR.laca }, cProfundo: { value: COR.profundo }, cSumi: { value: COR.sumi },
    cLaranja: { value: COR.laranja },
    uVarre: { value: 0 }, uVarreCor: { value: COR.papel.clone() }, uTela: { value: new THREE.Vector2(1, 1) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: FRAG,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const cena = new THREE.Scene();
  cena.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // posição da pincelada em px CSS (y para cima), conforme o formato da tela
  function layout(W, H) {
    const retrato = W / H < 0.9;
    const P = (x, y) => new THREE.Vector2(x * W, (1 - y) * H);
    if (retrato) {
      u.uA.value.copy(P(-0.08, 0.99)); u.uC.value.copy(P(0.42, 0.72)); u.uB.value.copy(P(1.08, 0.5));
      u.uLarg.value = W * 0.12;
    } else {
      u.uA.value.copy(P(0.34, 1.08)); u.uC.value.copy(P(0.6, 0.6)); u.uB.value.copy(P(1.06, 0.06));
      u.uLarg.value = Math.min(W, H) * 0.085;
    }
    const t = retrato ? 0.5 : 0.52, m = 1 - t;
    const A = u.uA.value, C = u.uC.value, B = u.uB.value;
    const pos = new THREE.Vector2(m * m * A.x + 2 * m * t * C.x + t * t * B.x, m * m * A.y + 2 * m * t * C.y + t * t * B.y);
    const tg = new THREE.Vector2(2 * m * (C.x - A.x) + 2 * t * (B.x - C.x), 2 * m * (C.y - A.y) + 2 * t * (B.y - C.y));
    return { pos, ang: Math.atan2(tg.y, tg.x) * 0.35, tam: retrato ? W * 0.13 : Math.min(W, H) * 0.075 };
  }

  return { cena, camera, u, layout };
}
