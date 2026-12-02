import * as THREE from 'three';
import { desenharMotivo, CEL } from './desenhos.js';
import { criarEstado, criarMateriais, COR } from './material.js';
import { POSES, VOO } from './dragao.js';

// ============================================================================
// 02 · Flash: a parede de desenhos. Os dragões das folhas são o PRÓPRIO dragão 3D
// renderizado (3 poses x 3 estilos); os outros motivos são desenhos a pincel.
// Tudo vai para um atlas (que também serve ao manequim do "monte a sua").
// ============================================================================

const POR_HORA = 380;
const preco = (h) => Math.max(600, Math.round((h * POR_HORA) / 50) * 50);
const reais = (v) => 'R$ ' + v.toLocaleString('pt-BR');
const NOMES_POSE = ['Dragão enrolado', 'Dragão subindo', 'Dragão em círculo'];
const NOMES_ESTILO = ['tradicional', 'neo-oriental', 'blackwork'];
const HORAS_ESTILO = [[8, 12], [9, 13], [7, 10]];

export const CATALOGO = [];
for (let e = 0; e < 3; e++) for (let p = 0; p < 3; p++) {
  const [a, b] = HORAS_ESTILO[e];
  CATALOGO.push({ tipo: 'dragao', pose: p, estilo: e, motivo: 'dragao', nome: `${NOMES_POSE[p]}, ${NOMES_ESTILO[e]}`, tam: '30 x 40 cm', horas: [a + p, b + p] });
}
const OUTROS = [
  ['koi', 0, 'Carpa subindo', '20 x 30 cm', [5, 7]], ['koi', 1, 'Carpa contra a corrente', '20 x 30 cm', [5, 7]], ['koi', 2, 'Carpa de manchas', '18 x 26 cm', [4, 6]],
  ['onda', 0, 'Onda que tomba', '18 x 24 cm', [4, 6]], ['onda', 1, 'Onda com seigaiha', '20 x 26 cm', [5, 7]],
  ['peonia', 0, 'Peônia aberta', '15 x 15 cm', [3, 5]], ['peonia', 1, 'Peônia ao vento', '15 x 18 cm', [3, 5]], ['peonia', 2, 'Peônia de lado', '12 x 14 cm', [2, 4]],
  ['hannya', 0, 'Hannya vermelha', '18 x 22 cm', [5, 8]], ['hannya', 1, 'Hannya de sombra', '18 x 22 cm', [6, 8]],
  ['tigre', 0, 'Tigre rugindo', '20 x 20 cm', [6, 9]], ['tigre', 1, 'Tigre na noite', '20 x 20 cm', [6, 9]],
];
for (const [motivo, v, nome, tam, horas] of OUTROS) CATALOGO.push({ tipo: 'motivo', motivo, variante: v, nome, tam, horas });
CATALOGO.forEach((d, i) => { d.id = i; d.preco = preco(d.horas[0]); d.precoTxt = 'a partir de ' + reais(d.preco); });
export { reais };

export const COLS = 6;
const ROWS = Math.ceil(CATALOGO.length / COLS);
export const celulaUV = (i) => {
  const c = i % COLS, r = Math.floor(i / COLS);
  return new THREE.Vector4(c / COLS, 1 - (r + 1) / ROWS, 1 / COLS, 1 / ROWS);
};

// renderiza o dragão numa pose e num estilo, com câmera ortográfica de frente; devolve o
// fator px/mundo usado (para a folha do herói casar com o dragão de verdade)
function renderDragao(renderer, dragao, pose, estilo, g, x, y) {
  dragao.definirCaminho([], POSES[pose]);
  Object.assign(dragao.estado, { s0: 0, ondula: 0, nado: 0, boca: 0.3, tempo: 0 });
  dragao.atualizar();
  const caixa = new THREE.Box3().setFromBufferAttribute(dragao.geo.attributes.position);
  const c = caixa.getCenter(new THREE.Vector3()), t = caixa.getSize(new THREE.Vector3());
  const RW = CEL.w * 2, RH = CEL.h * 2;
  const k = Math.min((0.84 * RW) / t.x, (0.78 * RH) / t.y); // px por unidade
  const cy = c.y - (0.03 * RH) / k; // sobe um pouco (o rótulo mora embaixo)
  const cam = new THREE.OrthographicCamera(c.x - RW / 2 / k, c.x + RW / 2 / k, cy + RH / 2 / k, cy - RH / 2 / k, -50, 50);
  cam.position.set(0, 0, 20);
  const est = criarEstado();
  est.uRascunho.value = est.uContorno.value = est.uSombra.value = est.uCor.value = 1;
  est.uEstilo.value = estilo; est.uDpr.value = 2; est.uRes.value.set(RW, RH);
  const m = criarMateriais(est);
  const cena = new THREE.Scene();
  [m.sumi, m.fill].forEach((mat, i) => { const me = new THREE.Mesh(dragao.geo, mat); me.frustumCulled = false; me.renderOrder = i; cena.add(me); });
  const rt = new THREE.WebGLRenderTarget(RW, RH, { samples: 4 });
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(cena, cam);
  const px = new Uint8Array(RW * RH * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, RW, RH, px);
  renderer.setRenderTarget(null);
  // pré-multiplicado -> alfa reto, e de cabeça para baixo -> para cima
  const img = new ImageData(RW, RH);
  for (let yy = 0; yy < RH; yy++) for (let xx = 0; xx < RW; xx++) {
    const s = ((RH - 1 - yy) * RW + xx) * 4, d = (yy * RW + xx) * 4, a = px[s + 3];
    img.data[d + 3] = a;
    if (a) { const f = 255 / a; img.data[d] = Math.min(255, px[s] * f); img.data[d + 1] = Math.min(255, px[s + 1] * f); img.data[d + 2] = Math.min(255, px[s + 2] * f); }
  }
  const tmp = document.createElement('canvas'); tmp.width = RW; tmp.height = RH;
  tmp.getContext('2d').putImageData(img, 0, 0);
  g.drawImage(tmp, x, y, CEL.w, CEL.h);
  // rótulo
  g.save(); g.fillStyle = '#1C1614'; g.font = '800 30px "Shippori Mincho B1", serif'; g.textAlign = 'right';
  g.fillText('龍', x + CEL.w - 34, y + CEL.h - 30); g.fillStyle = '#B3261E'; g.fillRect(x + CEL.w - 34 - 30 - 22, y + CEL.h - 52, 12, 12); g.restore();
  rt.dispose(); Object.values(m).forEach((mm) => mm.dispose());
  return { k: k / 2, centro: new THREE.Vector3(c.x, cy, 0) }; // px da célula (512) por unidade
}

export async function criarAtlas(renderer, dragao) {
  await document.fonts.load('800 30px "Shippori Mincho B1"', '龍鯉波牡丹般若虎');
  const canvas = document.createElement('canvas');
  canvas.width = CEL.w * COLS; canvas.height = CEL.h * ROWS;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  let heroi = null;
  CATALOGO.forEach((d, i) => {
    const x = (i % COLS) * CEL.w, y = Math.floor(i / COLS) * CEL.h;
    if (d.tipo === 'dragao') {
      const r = renderDragao(renderer, dragao, d.pose, d.estilo, g, x, y);
      if (d.pose === 0 && d.estilo === 0) heroi = r;
    } else desenharMotivo(g, x, y, d.motivo, d.variante);
  });
  // volta o dragão para a história (voo + pose do papel)
  dragao.definirCaminho(VOO);
  Object.assign(dragao.estado, { ondula: 0, nado: 0 });
  dragao.atualizar();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex, canvas, heroi };
}

// ---------------- as folhas na parede ----------------
const FOLHA_VERT = /* glsl */ `
attribute vec4 aCel; attribute float aAtraso; attribute float aSorte;
uniform float uRevela, uHeroiDes;
varying vec2 vUv; varying vec4 vCel; varying float vSorte; varying float vHeroi;
void main(){
  vUv = uv; vCel = aCel; vSorte = aSorte; vHeroi = aAtraso < 0.001 ? 1.0 : 0.0;
  // cada folha aparece no seu tempo (das vizinhas do herói para as mais longe)
  float s = aAtraso < 0.001 ? 1.0 : smoothstep(aAtraso, aAtraso + 0.25, uRevela);
  vec3 p = position;
  p.z += (p.x * p.x) * 0.06 * (0.5 + aSorte) - abs(p.y - 0.5) * 0.02; // papel levemente curvo
  p.xy *= mix(0.6, 1.0, s);
  p.z -= (1.0 - s) * 0.4;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0);
  gl_Position.w *= 1.0;
  if (s < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // escondida
}`;
const FOLHA_FRAG = /* glsl */ `
uniform sampler2D uAtlas; uniform vec3 cPapel, cSombra, cSumi; uniform float uHeroiDes, uHeroiPapel;
varying vec2 vUv; varying vec4 vCel; varying float vSorte; varying float vHeroi;
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 uv = vUv;
  // papel: fibra, borda um pouco mais escura, canto amassado
  float fib = ruido(uv * vec2(18.0, 140.0) + vSorte * 9.0) * 0.5 + ruido(uv * vec2(160.0, 14.0)) * 0.5;
  vec3 c = cPapel * (1.0 - 0.05 * fib);
  float borda = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  c = mix(cSombra, c, smoothstep(0.0, 0.035, borda));
  vec4 d = texture2D(uAtlas, vCel.xy + uv * vCel.zw);
  float aDes = d.a * (vHeroi > 0.5 ? uHeroiDes : 1.0);
  c = mix(c, d.rgb, aDes);
  // fita no alto
  vec2 f = (uv - vec2(0.5 + (vSorte - 0.5) * 0.1, 0.985)) * vec2(1.0, 3.0);
  float fita = step(abs(f.x), 0.11) * step(abs(f.y), 0.05);
  c = mix(c, mix(cSombra, cPapel, 0.4), fita * 0.85);
  float a = vHeroi > 0.5 ? uHeroiPapel : 1.0;
  gl_FragColor = vec4(c * a, a);
}`;

export function criarParede(atlas, heroiCentro, opcoes = {}) {
  // duas fileiras, a do herói em cima: assim nada passa por baixo do título da seção
  const { colunas = 12, linhas = 2, colHeroi = 1, linHeroi = 0 } = opcoes;
  const k = atlas.heroi.k; // px da célula por unidade de mundo
  const SW = CEL.w / k, SH = CEL.h / k;
  const DX = SW * 1.22, DY = SH * 1.14;
  const n = colunas * linhas;
  const geo = new THREE.PlaneGeometry(1, 1, 10, 10);
  geo.translate(0, 0, 0);
  const aCel = new Float32Array(n * 4), aAtraso = new Float32Array(n), aSorte = new Float32Array(n);
  const u = {
    uAtlas: { value: atlas.tex }, uRevela: { value: 0 }, uHeroiDes: { value: 0 }, uHeroiPapel: { value: 0 },
    cPapel: { value: COR.papel }, cSombra: { value: COR.sombra }, cSumi: { value: COR.sumi },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: FOLHA_VERT, fragmentShader: FOLHA_FRAG, transparent: true, depthWrite: true });
  const folhas = new THREE.InstancedMesh(geo, mat, n);
  folhas.frustumCulled = false;
  const sombraMat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute float aAtraso; uniform float uRevela, uHeroiPapel; varying float vA;
      void main(){ float s = aAtraso < 0.001 ? 1.0 : smoothstep(aAtraso, aAtraso + 0.25, uRevela); vA = 0.32 * s * (aAtraso < 0.001 ? uHeroiPapel : 1.0);
      gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position * mix(0.6, 1.0, s), 1.0); }`,
    fragmentShader: 'varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(0.11, 0.086, 0.078, vA); }',
    transparent: true, depthWrite: false,
  });
  const sombras = new THREE.InstancedMesh(geo, sombraMat, n);
  sombras.frustumCulled = false;
  sombras.renderOrder = -2;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(SW, SH, 1), p = new THREE.Vector3();
  const designs = [];
  let semente = 5;
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  // ordem dos desenhos: o herói é o dragão enrolado tradicional (índice 0); os outros se misturam
  const resto = CATALOGO.map((d) => d.id).filter((i) => i !== 0);
  let ir = 0;
  const posicoes = [];
  for (let r = 0; r < linhas; r++) for (let c = 0; c < colunas; c++) {
    const i = r * colunas + c;
    const heroi = c === colHeroi && r === linHeroi;
    const id = heroi ? 0 : resto[(ir++ * 7) % resto.length];
    designs.push(id);
    const jx = heroi ? 0 : (rnd() - 0.5) * SW * 0.12, jy = heroi ? 0 : (rnd() - 0.5) * SH * 0.1;
    // a folha do herói fica um pouco atrás do dragão (o corpo dele tem volume e não pode atravessá-la)
    p.set(heroiCentro.x + (c - colHeroi) * DX + jx, heroiCentro.y + (linHeroi - r) * DY + jy, heroi ? -0.9 : -1.0 - rnd() * 0.25);
    posicoes.push(p.clone());
    e.set(0, 0, heroi ? 0 : (rnd() - 0.5) * 0.09);
    q.setFromEuler(e);
    m.compose(p, q, s);
    folhas.setMatrixAt(i, m);
    m.compose(p.clone().add(new THREE.Vector3(SW * 0.04, -SH * 0.035, -0.05)), q, s);
    sombras.setMatrixAt(i, m);
    celulaUV(id).toArray(aCel, i * 4);
    aAtraso[i] = heroi ? 0 : 0.05 + 0.55 * Math.min(1, Math.hypot(c - colHeroi, (r - linHeroi) * 1.3) / 6) + rnd() * 0.08;
    aSorte[i] = rnd();
  }
  for (const im of [folhas, sombras]) {
    im.geometry.setAttribute('aCel', new THREE.InstancedBufferAttribute(aCel, 4));
    im.geometry.setAttribute('aAtraso', new THREE.InstancedBufferAttribute(aAtraso, 1));
    im.geometry.setAttribute('aSorte', new THREE.InstancedBufferAttribute(aSorte, 1));
  }
  const grupo = new THREE.Group();
  grupo.add(sombras, folhas);
  return {
    grupo, folhas, u, designs, posicoes, tamFolha: new THREE.Vector2(SW, SH), passo: new THREE.Vector2(DX, DY),
    xMin: heroiCentro.x - colHeroi * DX, xMax: heroiCentro.x + (colunas - 1 - colHeroi) * DX,
  };
}
