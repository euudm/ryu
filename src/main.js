import * as THREE from 'three';
import { criarEstado, criarMateriais } from './three/material.js';
import { criarDragao } from './three/dragao.js';
import { criarAbertura } from './three/abertura.js';
import { criarOlhos } from './three/olhos.js';
import { gerarFibra } from './papel.js';

const REDUZ = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOVEL = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 760;
const FOTO = new URLSearchParams(location.search).has('foto');
const raiz = document.documentElement;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const faixa = (x, a, b) => suave((x - a) / (b - a));
const saida = (x) => 1 - Math.pow(1 - clamp(x), 3);
const lerp = THREE.MathUtils.lerp;

// ---------- papel washi: fibra gerada uma vez (quase invisível) ----------
gerarFibra().then((url) => raiz.style.setProperty('--fibra', `url(${url})`));

// ---------- renderer: canvas transparente, o papel é do CSS ----------
const canvas = $('.cena');
canvas.style.opacity = '0';
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: FOTO });
const DPR = Math.min(devicePixelRatio, MOVEL ? 1.75 : 2);
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x000000, 0);

const cena = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(18, innerWidth / innerHeight, 0.3, 200);

// ---------- o dragão: um estado (uniforms), várias passadas sobre a mesma malha ----------
const est = criarEstado();
est.uDpr.value = DPR;
const mats = criarMateriais(est);
const dragao = criarDragao({ movel: MOVEL });
dragao.atualizar();
const malhas = [mats.lapisB, mats.lapisA, mats.sumi, mats.fill].map((m, i) => {
  const me = new THREE.Mesh(dragao.geo, m);
  me.frustumCulled = false;
  me.renderOrder = i;
  return me;
});
const sombraPapel = new THREE.Mesh(dragao.geo, mats.sombraPapel);
sombraPapel.frustumCulled = false;
sombraPapel.renderOrder = -5;
const corpo = new THREE.Group();
corpo.add(sombraPapel, ...malhas);
cena.add(corpo);
const olhos = criarOlhos(est, dragao);
cena.add(olhos.malha);

// linha de construção do rascunho: o gesto da espinha, riscado antes do corpo
const gesto = (() => {
  const N = 260, pts = [];
  const s = { P: new THREE.Vector3(), T: new THREE.Vector3(), S: new THREE.Vector3(), U: new THREE.Vector3() };
  for (let i = 0; i <= N; i++) {
    dragao.amostra(i / N, s);
    const tremor = Math.sin(i * 0.9) * 0.012 + Math.sin(i * 0.37) * 0.02;
    pts.push(s.P.clone().addScaledVector(s.S, tremor));
  }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.LineBasicMaterial({ color: new THREE.Color().setRGB(0.47, 0.44, 0.42, THREE.SRGBColorSpace), transparent: true, opacity: 0, depthTest: false });
  const l = new THREE.Line(g, m);
  l.frustumCulled = false;
  l.renderOrder = 10;
  return l;
})();
cena.add(gesto);

const abertura = criarAbertura();
abertura.u.uDpr.value = DPR;

// ---------- enquadramentos (a câmera mistura um com o outro) ----------
const caixa = new THREE.Box3().setFromBufferAttribute(dragao.geo.attributes.position);
const centro = caixa.getCenter(new THREE.Vector3()), tam = caixa.getSize(new THREE.Vector3());
let W = innerWidth, H = innerHeight, retrato = W / H < 0.9, layoutOlho = null;
const Q = { papel: null, vida: null, voo: null, fogo: null };
const quadro0 = (pos, alvo, fov, xF = 0.5, yF = 0.5) => ({ pos, alvo, fov, xF, yF });
function enquadrar() {
  const fov = 18, tv = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  // retrato: dragão no meio de cima, texto embaixo. desktop: dragão à direita, texto à esquerda.
  const fH = retrato ? 0.54 : 0.8, fW = retrato ? 0.86 : 0.52;
  const D = Math.max(tam.y / (2 * tv * fH), tam.x / (2 * tv * camera.aspect * fW)) + tam.z / 2;
  const alvo = centro.clone().setZ(0);
  Q.papel = quadro0(alvo.clone().setZ(D), alvo, fov, retrato ? 0.5 : 0.655, retrato ? 0.44 : 0.5);
  // vida: a câmera gira um pouco e se aproxima, para o volume aparecer
  const az = -0.32, el = 0.16, Dv = D * 0.78;
  Q.vida = quadro0(new THREE.Vector3(alvo.x + Math.sin(az) * Math.cos(el) * Dv, alvo.y + Math.sin(el) * Dv, Math.cos(az) * Math.cos(el) * Dv),
    alvo.clone().add(new THREE.Vector3(0, 0, 0.6)), fov, retrato ? 0.5 : 0.62, retrato ? 0.44 : 0.5);
  // voo: dentro do anel que ele faz em volta do eixo da visão
  // no desktop o anel fica um pouco à direita, longe da coluna de texto; no retrato, um pouco acima
  Q.voo = quadro0(new THREE.Vector3(0, 0.8, retrato ? 16.5 : 15.5), new THREE.Vector3(0, 0.8, 4.5), retrato ? 62 : 42, retrato ? 0.5 : 0.6, retrato ? 0.42 : 0.5);
  // fogo: perto da cabeça, de frente
  Q.fogo = quadro0(new THREE.Vector3(0, 0.9, retrato ? 13.4 : 12.6), new THREE.Vector3(0, 0.75, 7.2), retrato ? 58 : 40, retrato ? 0.5 : 0.6, retrato ? 0.4 : 0.5);
}
const misturar = (A, B, t) => ({
  pos: A.pos.clone().lerp(B.pos, t), alvo: A.alvo.clone().lerp(B.alvo, t),
  fov: lerp(A.fov, B.fov, t), xF: lerp(A.xF, B.xF, t), yF: lerp(A.yF, B.yF, t),
});
const tremor = new THREE.Vector2();
function aplicarCamera(F) {
  camera.fov = F.fov;
  camera.position.copy(F.pos);
  camera.lookAt(F.alvo);
  camera.setViewOffset(W, H, (0.5 - F.xF) * W + tremor.x, (0.5 - F.yF) * H + tremor.y, W, H);
  camera.updateProjectionMatrix();
}
function tamanho() {
  W = innerWidth; H = innerHeight; retrato = W / H < 0.9;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  est.uRes.value.set(W * DPR, H * DPR);
  enquadrar();
  aplicarCamera(Q.papel);
  layoutOlho = abertura.layout(W, H);
}
tamanho();
addEventListener('resize', tamanho);

// aquece os shaders com tudo visível (sem engasgo no primeiro quadro)
await document.fonts.ready;
const tudo = (v) => { est.uRascunho.value = est.uContorno.value = est.uSombra.value = est.uCor.value = v; est.uSombraPapel.value = v; olhos.u.uVis.value = v; };
tudo(1);
await renderer.compileAsync(cena, camera);
await renderer.compileAsync(abertura.cena, abertura.camera);
tudo(0);

// ---------- rolagem: Lenis no desktop, nativa no celular; a cena persegue com lerp ----------
let lenis = null;
if (!MOVEL && !REDUZ && !FOTO) {
  const { default: Lenis } = await import('lenis');
  lenis = new Lenis({ lerp: 0.09, autoRaf: false });
}
const s01 = $('.js-s01');
let ys = scrollY;

// ---------- o roteiro da seção 01, em telas de rolagem desde o início dela ----------
const R = {
  rascunho: [0, 1.0], contorno: [1.3, 2.3], sombra: [2.55, 3.45], cor: [3.7, 4.8],
  descola: [5.0, 5.9], nada: [5.15, 9.2], fogo: 9.45,
};
// horas de sessão: o desenho até a 9, a vida na 10, o voo na 11, o fogo na 12
const HORAS = [[0, 1], [0.9, 2], [1.3, 3], [2.2, 4], [2.55, 5], [3.4, 6], [3.7, 7], [4.7, 9], [5.0, 10], [6.2, 10], [6.6, 11], [9.4, 11], [9.45, 12]];
function horaEm(t) {
  for (let i = 1; i < HORAS.length; i++) {
    const [p0, h0] = HORAS[i - 1], [p1, h1] = HORAS[i];
    if (t <= p1) return Math.round(lerp(h0, h1, clamp((t - p0) / (p1 - p0))));
  }
  return 12;
}

// ---------- interface ----------
const abreEl = $('.js-abre'), roleEl = $('.js-role'), kanjiEl = $('.js-kanji');
const hankoEl = $('.js-hanko'), agendarEl = $('.js-agendar');
const bloco01 = $('.js-bloco01'), horaEl = $('.js-hora'), hEl = $('.js-h');
const etapas = $$('.js-etapa').map((el) => ({ el, de: +el.dataset.de, ate: +el.dataset.ate }));
$$('.abre .js-linha-a').forEach((el, i) => el.style.setProperty('--i', i));
agendarEl.addEventListener('click', (e) => e.preventDefault());

// ---------- entrada (relógio próprio, começa quando tudo carregou) ----------
const timer = new THREE.Timer();
timer.connect(document);
let tt = REDUZ ? 10 : 0, tempo = 0;
const marcos = {};
const marco = (nome, quando, fn) => { if (!marcos[nome] && tt >= quando) { marcos[nome] = true; fn(); } };
const T_PINC = [0.35, 1.2], T_TRACO = [1.15, 1.75], T_ABRE = [1.8, 2.7], T_CARIMBO = 2.05;
addEventListener('scroll', () => { if (scrollY > 8 && tt < 3.3) tt = 3.3; }, { passive: true });
const tremer = (els) => {
  if (REDUZ) return;
  for (const el of els) { el.classList.remove('treme'); void el.offsetWidth; el.classList.add('treme'); }
};

// ---------- o olho no papel: da pincelada até a cabeça do dragão ----------
const vO = new THREE.Vector3(), vX = new THREE.Vector3(), vY = new THREE.Vector3();
const tela = (v) => { v.project(camera); return new THREE.Vector2((v.x + 1) / 2 * W, (v.y + 1) / 2 * H); };
function olhoNaCabeca() {
  const cab = dragao.cabeca, e = dragao.escalaCabeca;
  const lado = cab.z.dot(vO.copy(camera.position).sub(cab.o)) >= 0 ? 1 : -1;
  dragao.olho(lado, vO);
  vX.copy(vO).addScaledVector(cab.x, -0.088 * e); // +x do olho = para trás (rumo à orelha)
  vY.copy(vO).addScaledVector(cab.y, 0.088 * e);
  const o = tela(vO), x = tela(vX), y = tela(vY);
  const dx = x.clone().sub(o), dy = y.clone().sub(o);
  // refletir em y e girar θ = refletir em x e girar θ+π: assim o olho só gira, nunca "vira" no caminho
  const flip = dx.x * dy.y - dx.y * dy.x >= 0 ? 1 : -1;
  return { pos: o, tam: dx.length(), ang: Math.atan2(dx.y, dx.x) + (flip < 0 ? Math.PI : 0), flip };
}
const angMix = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
let piscaEm = 6;

// ---------- o fogo: um momento cronometrado (~3 s), igual em toda gravação ----------
const fogo = { ativo: false, t: 0, coberto: false };
const T_F = { boca: [0, 0.45], sopro: [0.38, 1.25], laranja: 1.1, cobre: 1.22, apaga: [1.4, 2.6], fim: 2.75 };
function intenso(sim) {
  raiz.classList.toggle('intenso', sim);
  est.uIntenso.value = sim ? 1 : 0;
}

// ---------- quadro a quadro ----------
let fotoAlvo = null, s0Suave = dragao.sPapel, ultimoS0 = -1;
const au = abertura.u;
const vBoca = new THREE.Vector3();
function quadro(agora) {
  timer.update(agora);
  let dt = Math.min(timer.getDelta(), 0.05);
  if (fotoAlvo) { tt = fotoAlvo.tt; tempo = fotoAlvo.tempo ?? 20; dt = 1; } else { tt += dt; tempo += dt; }
  if (lenis) lenis.raf(agora);
  est.uTempo.value = tempo;

  // ----- entrada -----
  au.uProg.value = (REDUZ ? 1 : saida((tt - T_PINC[0]) / (T_PINC[1] - T_PINC[0]))) * 1.02;
  au.uIdade.value = REDUZ ? 1 : clamp((tt - T_PINC[0]) / 1.8);
  au.uTraco.value = REDUZ ? 1 : suave((tt - T_TRACO[0]) / (T_TRACO[1] - T_TRACO[0]));
  let abreOlho = REDUZ ? 1 : saida((tt - T_ABRE[0]) / (T_ABRE[1] - T_ABRE[0]));
  if (!REDUZ && !fotoAlvo && tt > 4) { // pisca de vez em quando
    if (tempo > piscaEm + 0.22) piscaEm = tempo + 4 + Math.random() * 4;
    const b = tempo - piscaEm;
    if (b > 0 && b < 0.22) abreOlho *= Math.abs(b - 0.11) / 0.11;
  }
  au.uAbre.value = abreOlho;
  olhos.u.uAbre.value = abreOlho;
  marco('carimbo', T_CARIMBO, () => {
    hankoEl.classList.add('carimba');
    setTimeout(() => { hankoEl.classList.replace('carimba', 'carimbado'); tremer([canvas, $('.papel'), abreEl, kanjiEl]); }, REDUZ ? 0 : 300);
  });
  marco('titulo', 2.3, () => abreEl.classList.add('entra'));
  marco('kanji', 2.6, () => kanjiEl.classList.add('ve'));
  marco('agendar', 2.75, () => agendarEl.classList.add('ve'));
  marco('role', 3.2, () => roleEl.classList.add('ve'));

  // ----- rolagem suavizada (lerp, nunca tranco) -----
  ys += (scrollY - ys) * (fotoAlvo ? 1 : 1 - Math.exp(-dt * (lenis ? 12 : 7)));
  const abre = clamp(ys / H);
  const tl = Math.max(0, (ys - s01.offsetTop) / H); // telas dentro da seção 01

  abreEl.style.transform = `translateY(${(-abre * 14).toFixed(2)}vh)`;
  abreEl.style.opacity = (1 - faixa(abre, 0.05, 0.5)).toFixed(3);
  kanjiEl.style.opacity = kanjiEl.classList.contains('ve') ? (1 - faixa(abre, 0.1, 0.6)).toFixed(3) : '';
  roleEl.style.opacity = abre > 0.02 ? '0' : '';
  au.uSome.value = faixa(abre, 0.08, 0.85) * 1.15;

  // ----- 01 · rascunho -> linha -> sombra -> cor (no papel) -----
  est.uRascunho.value = faixa(tl, ...R.rascunho);
  est.uContorno.value = faixa(tl, ...R.contorno);
  est.uSombra.value = faixa(tl, ...R.sombra);
  est.uCor.value = faixa(tl, ...R.cor);
  gesto.geometry.setDrawRange(0, Math.floor(261 * clamp(est.uRascunho.value * 1.3)));
  gesto.material.opacity = 0.55 * (1 - faixa(tl, 1.25, 1.9));
  gesto.visible = gesto.material.opacity > 0.01 && est.uRascunho.value > 0;

  // ----- vida: descola do papel e ganha volume; depois nada pelo ar -----
  const descola = faixa(tl, ...R.descola);
  est.uPapel.value = 1 - descola;
  est.uSombraPapel.value = faixa(tl, 5.0, 5.4) * (1 - faixa(tl, 6.6, 7.6)) * (raiz.classList.contains('intenso') ? 0 : 1);
  const ondula = REDUZ ? 0.3 : faixa(tl, 5.0, 6.0);
  const nado = REDUZ ? 0 : faixa(tl, 5.3, 6.3) * (1 - 0.6 * faixa(tl, 8.8, 9.4));
  const anda = suave((tl - R.nada[0]) / (R.nada[1] - R.nada[0]));
  const alvoS0 = lerp(dragao.sPapel, dragao.sFim, anda);
  s0Suave += (alvoS0 - s0Suave) * (fotoAlvo ? 1 : 1 - Math.exp(-dt * 5));
  // no meio do voo ele não para: mesmo com a rolagem parada, segue nadando um pouco
  const vivo = REDUZ ? 0 : Math.sin(Math.PI * anda) * 0.35;
  const s0 = s0Suave - vivo * (0.5 + 0.5 * Math.sin(tempo * 0.45));
  const st = dragao.estado;
  st.tempo = tempo; st.ondula = ondula; st.nado = nado; st.s0 = s0;

  // ----- fogo -----
  if (tl >= R.fogo && !fogo.ativo && est.uCor.value >= 1) { fogo.ativo = true; fogo.t = REDUZ ? T_F.fim : 0; }
  if (tl < R.fogo - 0.3 && fogo.ativo) { fogo.ativo = false; fogo.t = 0; intenso(false); }
  if (fogo.ativo) fogo.t += fotoAlvo ? 0 : dt;
  if (fotoAlvo && fotoAlvo.fogo !== undefined) { fogo.ativo = tl >= R.fogo; fogo.t = fotoAlvo.fogo; }
  const ft = fogo.ativo ? fogo.t : -1;
  const abreBoca = ft < 0 ? 0 : saida((ft - T_F.boca[0]) / (T_F.boca[1] - T_F.boca[0])) * (1 - faixa(ft, 2.3, 2.9));
  st.boca = 0.3 + 0.5 * abreBoca;
  if (ft >= T_F.cobre !== raiz.classList.contains('intenso')) intenso(ft >= T_F.cobre);

  const mexeu = st.ondula > 0 || Math.abs(s0 - ultimoS0) > 1e-5 || fogo.ativo;
  if (mexeu) { dragao.atualizar(); ultimoS0 = s0; }

  // ----- câmera: o plano-sequência -----
  const k1 = faixa(tl, 4.9, 5.8), k2 = faixa(tl, 5.6, 7.0), k3 = faixa(tl, 8.7, 9.45);
  let F = misturar(Q.papel, Q.vida, k1);
  F = misturar(F, Q.voo, k2);
  // no voo a câmera persegue um pouco a cabeça (sem perder o anel)
  const cab = dragao.cabeca.o;
  F.alvo.lerp(cab, 0.22 * k2 * (1 - k3));
  F = misturar(F, Q.fogo, k3);
  tremor.set(0, 0);
  if (ft > T_F.sopro[0] && ft < T_F.apaga[0] && !REDUZ) {
    const f = 1 - faixa(ft, T_F.sopro[0], T_F.apaga[0]);
    tremor.set((Math.random() - 0.5) * 9 * f, (Math.random() - 0.5) * 9 * f);
  }
  aplicarCamera(F);
  camera.updateMatrixWorld();

  // ----- os olhos: o da tela (no papel) vira os dois olhos 3D quando ele descola -----
  const olho3D = tl >= 4.95;
  olhos.u.uVis.value = olho3D ? 1 : 0;
  if (olho3D) olhos.atualizar(0.75 * faixa(tl, 5.0, 6.5));
  au.uOlhoVis.value = !olho3D && tt > T_TRACO[0] ? 1 : 0;
  if (!olho3D) {
    const k = suave(faixa(abre, 0.12, 0.92));
    const alvo = olhoNaCabeca(), L = layoutOlho;
    au.uOlho.value.set(lerp(L.pos.x, alvo.pos.x, k), lerp(L.pos.y, alvo.pos.y, k));
    au.uOlhoTam.value = lerp(L.tam, alvo.tam, k);
    au.uOlhoAng.value = angMix(L.ang, alvo.ang, k);
    au.uOlhoFlip.value = alvo.flip;
  }

  // ----- o sopro (camada 2D, sai da boca em direção à câmera) -----
  // o sopro começa pequeno na boca e acelera até cobrir a tela
  const sopro = ft < 0 ? 0 : Math.pow(clamp((ft - T_F.sopro[0]) / (T_F.sopro[1] - T_F.sopro[0])), 1.6);
  au.uFogoVis.value = ft > T_F.sopro[0] && ft < T_F.fim ? 1 : 0;
  if (au.uFogoVis.value) {
    const b = tela(dragao.boca(vBoca));
    au.uFogoC.value.copy(b);
    au.uFogoR.value = sopro * Math.hypot(W, H) * 1.75;
    au.uFogoBuraco.value = faixa(ft, ...T_F.apaga) * Math.hypot(W, H) * 1.6;
    au.uFogoT.value = tempo;
    au.uFogoLaranja.value = ft < T_F.laranja ? 1 : 0;
  }

  // ----- interface da seção -----
  const naSecao = abre > 0.85;
  // durante o sopro o texto sai de cena (o fogo é o momento); volta com "Agora ele é seu."
  const oculta = ft < 0 ? 0 : faixa(ft, 0.3, 0.55) * (1 - faixa(ft, 2.1, 2.5));
  bloco01.style.opacity = (faixa(abre, 0.7, 1) * (1 - oculta)).toFixed(3);
  // o véu atrás do texto só existe depois que o dragão sai do papel e voa pela tela toda
  bloco01.style.setProperty('--veu', faixa(tl, 5.6, 6.2).toFixed(3));
  horaEl.classList.toggle('ve', naSecao);
  hEl.textContent = horaEm(tl);
  for (const e of etapas) {
    // o "Agora ele é seu." só entra depois que o fogo se apaga
    const ok = e.el.dataset.etapa === 'fogo' ? ft >= 2.2 || (REDUZ && fogo.ativo) : true;
    e.el.classList.toggle('ativa', naSecao && ok && tl >= e.de && tl < e.ate);
    e.el.classList.toggle('feita', naSecao && tl >= e.ate);
  }

  renderer.render(cena, camera);
  renderer.autoClear = false;
  renderer.render(abertura.cena, abertura.camera);
  renderer.autoClear = true;
}

// revela o 3D só agora (a tela já é bege; a pincelada disfarça a carga)
canvas.style.transition = 'opacity 0.3s';
canvas.style.opacity = '1';
if (REDUZ) for (const el of $$('.abre .js-linha-a')) { el.style.opacity = 1; el.style.transform = 'none'; }
if (FOTO) {
  const css = document.createElement('style');
  css.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; } .js-linha-a { opacity: 1 !important; transform: none !important; } .hanko { opacity: 1 !important; transform: rotate(-3deg) !important; }';
  document.head.appendChild(css);
  window.__foto = (estado) => { fotoAlvo = { tt: 10, ...estado }; ys = scrollY; quadro(performance.now()); return true; };
} else {
  renderer.setAnimationLoop(quadro);
}
window.__ryu = { est, dragao, camera, cena, abertura };
window.__pronto = true;
