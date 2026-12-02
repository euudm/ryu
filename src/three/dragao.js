import * as THREE from 'three';
import { malhaSDF, elipsoide, cone, caixa, smin, smax } from './sdf.js';

// ============================================================================
// O dragão do RYŪ: corpo = tubo ao longo de uma curva (escamas e crista no shader
// e no raio), cabeça esculpida por SDF, e as peças (chifres, crina, bigodes, patas
// com três garras, tufo da cauda) presas a pontos do corpo. Tudo vira UMA malha
// dinâmica: a CPU recalcula as posições a cada quadro (o dragão pode nadar pela curva).
// Tipos (aTipo): 0 corpo, 1 cabeça, 2 chifre, 3 bigode, 4 crina, 5 pata, 6 garra/dente
// ============================================================================

const TAU = Math.PI * 2;
const CABECA_GRANDE = 1.6;

// ---------- tubo afinado genérico (peças) ----------
// pts: Vector3[] no espaço local da âncora; raio(t); ref: vetor que define a normal inicial;
// fino: achata a seção na direção da normal (chama da crina = fita)
function tubo(pts, raio, segs, radial, { ref = new THREE.Vector3(0, 0, 1), fino = 1, tampa = true } = {}) {
  const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const P = curva.getSpacedPoints(segs);
  const T = P.map((_, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(segs, i + 1)];
    return b.clone().sub(a).normalize();
  });
  // transporte paralelo
  let N = ref.clone().sub(T[0].clone().multiplyScalar(ref.dot(T[0])));
  if (N.lengthSq() < 1e-6) N = new THREE.Vector3(0, 1, 0).sub(T[0].clone().multiplyScalar(T[0].y));
  N.normalize();
  const Ns = [], Bs = [];
  for (let i = 0; i <= segs; i++) {
    if (i > 0) {
      const eixo = new THREE.Vector3().crossVectors(T[i - 1], T[i]);
      const s = eixo.length();
      if (s > 1e-6) N.applyAxisAngle(eixo.divideScalar(s), Math.asin(Math.min(1, s)));
      N.sub(T[i].clone().multiplyScalar(N.dot(T[i]))).normalize();
    }
    Ns.push(N.clone());
    Bs.push(new THREE.Vector3().crossVectors(T[i], N));
  }
  const pos = [], nor = [], uv = [], at = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = raio(t);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU, c = Math.cos(th), s = Math.sin(th);
      const p = P[i].clone().addScaledVector(Ns[i], c * r * fino).addScaledVector(Bs[i], s * r);
      const n = Ns[i].clone().multiplyScalar(c).addScaledVector(Bs[i], s * fino).normalize();
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t, j / radial); at.push(t);
    }
  }
  const L = radial + 1;
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * L + j, b = a + L;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  if (tampa) {
    // tampa na base (as pontas já afinam para zero)
    const base = pos.length / 3;
    pos.push(P[0].x, P[0].y, P[0].z); nor.push(-T[0].x, -T[0].y, -T[0].z); uv.push(0, 0); at.push(0);
    for (let j = 0; j < radial; j++) idx.push(base, j, j + 1);
  }
  return { pos, nor, uv, at, idx };
}

// ---------- cabeça (SDF, coordenadas locais: x para a frente, y para cima, z para o lado) ----------
// Desenho próprio: focinho curto e quadrado, nariz em bulbo erguido, testa alta com sobrancelha
// em aba, bochecha cheia. Pensado para ler bem de perfil (no papel) e de frente (no voo).
function sdfCabeca(x, y, z) {
  const az = Math.abs(z);
  // pescoço: afina para trás até encontrar o corpo sem degrau
  let d = cone(x, y, z, [-0.3, 0, 0], [0.06, 0.02, 0], 0.155 / CABECA_GRANDE * 0.8, 0.14);
  d = smin(d, elipsoide(x - 0.15, y - 0.05, z, 0.25, 0.19, 0.175), 0.08); // crânio
  d = smin(d, cone(x, y, z, [0.2, 0.03, 0], [0.58, 0.0, 0], 0.13, 0.09), 0.07); // focinho
  d = smin(d, elipsoide(x - 0.63, y - 0.06, az - 0.03, 0.095, 0.09, 0.1), 0.05); // nariz em bulbo, erguido
  d = smin(d, elipsoide(x - 0.51, y + 0.01, az - 0.085, 0.1, 0.045, 0.045), 0.04); // beiço que abre para os lados
  d = smin(d, elipsoide(x - 0.34, y - 0.16, az - 0.09, 0.15, 0.05, 0.065), 0.035); // sobrancelha
  d = smin(d, elipsoide(x - 0.08, y + 0.03, az - 0.1, 0.16, 0.1, 0.07), 0.06); // bochecha
  d = smin(d, elipsoide(x - 0.49, y - 0.075, az - 0.05, 0.08, 0.035, 0.05), 0.04); // lábio superior em aba
  // céu da boca: corta a parte de baixo do focinho
  d = smax(d, -caixa(x - 0.62, y + 0.26, z, 0.46, 0.2, 0.4), 0.02);
  // narina (cavidade)
  d = smax(d, -elipsoide(x - 0.68, y - 0.085, az - 0.085, 0.034, 0.028, 0.03), 0.012);
  return d;
}
// Zonas como CAMPOS contínuos (não números inteiros): a linha sumi passa no 0,5 de cada campo,
// limpa, sem serrilhado. [bege, vermelho fundo, sumi]
const RAMPA = 0.012;
const campo = (sd) => Math.min(1, Math.max(0, 0.5 - sd / RAMPA));
function zonaCabeca(x, y, z) {
  const az = Math.abs(z);
  const bege = Math.min(Math.max(y + 0.03, 0.2 - x), Math.max(y + 0.085, -0.08 - x, x - 0.3));
  const sobrancelha = Math.max(elipsoide(x - 0.35, y - 0.16, az - 0.09, 0.165, 0.055, 0.075), 0.128 - y);
  const crista = Math.max(0.06 - y, 0.4 - x, x - 0.57, az - 0.03);
  const narina = elipsoide(x - 0.69, y - 0.085, az - 0.085, 0.03, 0.024, 0.03);
  return [campo(bege), campo(Math.min(sobrancelha, crista)), campo(narina)];
}
function sdfMandibula(x, y, z) {
  const az = Math.abs(z);
  let d = cone(x, y, z, [0.04, -0.07, 0], [0.5, -0.115, 0], 0.088, 0.054);
  d = smin(d, elipsoide(x - 0.52, y + 0.12, z, 0.06, 0.048, 0.07), 0.04); // queixo
  d = smin(d, elipsoide(x - 0.12, y + 0.06, az - 0.06, 0.12, 0.06, 0.05), 0.05);
  d = smax(d, -caixa(x - 0.62, y + 0.03, z, 0.48, 0.05, 0.4), 0.015); // topo plano (a boca)
  return d;
}
function zonaMandibula(x, y) {
  return [campo(y + 0.12), campo(Math.max(-0.085 - y, 0.12 - x)), 0]; // ventre bege; boca por dentro
}

// ---------- pose do papel: o dragão enrolado na folha ----------
// cabeça em cima à esquerda (olhando para dentro da página); o corpo dá a volta, cruza por trás
// e a cauda enrola embaixo
export const POSE_PAPEL = [
  [1.75, 2.45, 0.25], [1.05, 2.05, 0.25], [0.05, 2.15, 0.15], [-1.15, 1.85, 0.05], [-1.85, 0.95, 0.0],
  [-1.6, -0.1, 0.05], [-0.55, -0.55, 0.35], [0.75, -0.35, 0.35], [1.55, 0.35, 0.2], [1.45, 1.2, -0.15],
  [0.55, 1.25, -0.35], [-0.45, 0.65, -0.4], [-0.75, -0.45, -0.4], [-0.35, -1.45, -0.2], [0.75, -1.85, 0.0],
  [1.7, -1.5, 0.12], [2.0, -0.85, 0.15], [1.65, -0.55, 0.15],
].map(([x, y, z]) => new THREE.Vector3(-x, y, z)); // espelhada: a cabeça olha para dentro da página

// ---------- outras poses de papel (para as folhas de flash da parede) ----------
const SUBINDO = [
  [0.2, 3.3, 0.2], [-0.7, 2.8, 0.2], [-1.3, 1.8, 0.1], [-0.6, 0.9, 0], [0.9, 0.7, 0.25], [1.6, -0.3, 0.15], [0.8, -1.2, 0],
  [-0.9, -1.1, 0.35], [-1.7, -2.0, 0.1], [-1.1, -3.0, 0], [0.3, -3.2, 0], [1.4, -2.7, 0.1], [1.7, -2.0, 0.1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));
const CIRCULO = Array.from({ length: 17 }, (_, k) => {
  const a = 1.15 - k * 0.42, r = 2.5 - k * 0.055;
  const z = k < 3 ? 0.35 : k > 12 ? -0.4 : 0.0;
  return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 1.12, z);
});
export const POSES = [null, SUBINDO, CIRCULO]; // 0 = POSE_PAPEL (preenchida abaixo)

// ---------- o voo: continua o trilho à frente da cabeça ----------
// sobe da folha em direção à câmera, dá duas voltas em anel em volta do eixo da visão (cada vez
// mais perto da lente) e termina vindo de frente para a câmera, para o fogo
export const VOO = [
  [-2.55, 2.95, 0.9], [-3.1, 2.8, 2.2], [-3.3, 1.4, 3.6], [-2.2, -0.7, 4.6], [0.3, -1.7, 5.3],
  [2.8, -0.7, 5.8], [3.4, 1.7, 6.2], [1.6, 3.3, 6.6], [-1.3, 3.2, 7.0], [-3.0, 1.1, 7.2],
  // o fim vem DESCENDO em direção à câmera: o focinho aponta um pouco para baixo e os olhos
  // aparecem por cima dele (de frente e reto, o nariz esconderia os olhos)
  [-2.2, -1.2, 7.3], [0.4, -1.7, 7.0], [2.1, -0.4, 6.4], [1.5, 0.9, 5.2], [0.3, 1.35, 5.4],
  [0.0, 1.15, 6.7], [0.0, 0.35, 8.4],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));
POSES[0] = POSE_PAPEL;

export function criarDragao({ movel = false } = {}) {
  const SEG = movel ? 260 : 420, RAD = movel ? 20 : 28;
  const R_MAX = 0.22;
  const raioCorpo = (u) => {
    const cresce = 0.72 + 0.28 * THREE.MathUtils.smoothstep(u, -0.05, 0.2);
    const afina = 1 - 0.86 * THREE.MathUtils.smoothstep(u, 0.42, 1.0);
    return R_MAX * cresce * afina;
  };
  // a cabeça é desenhada para um pescoço de 0,155; no irezumi ela é grande (o ponto focal)
  const ESC_CAB = (raioCorpo(0) / 0.155) * CABECA_GRANDE;

  // ---------- partes ----------
  const partes = []; // { pos, nor, uv, at, idx, ancora, tipo, aU, zona(array|num), onda }
  function add(geo, o) { partes.push({ ...geo, ...o }); }

  // cabeça e mandíbula (SDF)
  const passo = movel ? 0.016 : 0.011;
  const cab = malhaSDF(sdfCabeca, zonaCabeca, [-0.42, -0.2, -0.3], [0.86, 0.36, 0.3], passo);
  add({ pos: cab.pos, nor: cab.nor, uv: new Float32Array(cab.pos.length / 3 * 2), at: new Float32Array(cab.pos.length / 3), idx: cab.idx },
    { ancora: 'cabeca', tipo: 1, aU: 0, zona: cab.zon });
  const man = malhaSDF(sdfMandibula, zonaMandibula, [-0.08, -0.24, -0.2], [0.7, 0.0, 0.2], passo);
  add({ pos: man.pos, nor: man.nor, uv: new Float32Array(man.pos.length / 3 * 2), at: new Float32Array(man.pos.length / 3), idx: man.idx },
    { ancora: 'mandibula', tipo: 1, aU: 0.004, zona: man.zon });

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const lado of [1, -1]) {
    const L = lado; // +1 = lado da câmera (no papel)
    const atras = L < 0 ? 1 : 0; // o chifre do lado de lá fica um pouco deslocado, para ler os dois
    // chifres: galhada para trás, com uma ponta secundária
    add(tubo([V(0.2, 0.15, 0.08 * L), V(0.1, 0.29, 0.11 * L), V(-0.06, 0.38 + atras * 0.05, 0.13 * L), V(-0.26, 0.42 + atras * 0.06, 0.12 * L), V(-0.42, 0.36 + atras * 0.07, 0.1 * L)],
      (t) => 0.045 * Math.pow(1 - t, 0.9) + 0.005, movel ? 16 : 22, 9), { ancora: 'cabeca', tipo: 2, aU: 0.01 });
    add(tubo([V(-0.08, 0.39 + atras * 0.05, 0.13 * L), V(-0.06, 0.5, 0.14 * L), V(-0.13, 0.58 + atras * 0.04, 0.14 * L)],
      (t) => 0.026 * (1 - t) + 0.004, 10, 7), { ancora: 'cabeca', tipo: 2, aU: 0.012 });
    // sobrancelha em chamas: duas línguas que saem da aba e correm para trás
    for (let k = 0; k < 2; k++) {
      const x0 = 0.44 - k * 0.1, y0 = 0.19 - k * 0.005;
      add(tubo([V(x0, y0, 0.11 * L), V(x0 - 0.12, y0 + 0.09, 0.12 * L), V(x0 - 0.28, y0 + 0.1 - k * 0.02, 0.12 * L), V(x0 - 0.36, y0 + 0.17, 0.12 * L), V(x0 - 0.3, y0 + 0.22, 0.11 * L)],
        (t) => (0.045 - k * 0.008) * Math.sin(Math.PI * Math.pow(t, 0.55)) + 0.002, 20, 7, { fino: 0.32 }),
      { ancora: 'cabeca', tipo: 4, aU: 0.008, onda: { amp: 0.03, freq: 1.9, k: 4, fase: k + L * 2, eixo: [0, 1, 0] } });
    }
    // bigodes: saem do nariz, vão para a frente e caem para trás ondulando
    add(tubo([V(0.62, 0.0, 0.1 * L), V(0.78, -0.06, 0.16 * L), V(0.8, -0.28, 0.2 * L), V(0.6, -0.5, 0.2 * L), V(0.26, -0.6, 0.16 * L), V(-0.05, -0.52, 0.12 * L), V(-0.3, -0.6, 0.1 * L)],
      (t) => 0.014 * (1 - t) + 0.003, movel ? 30 : 48, 5, { tampa: false }),
    { ancora: 'cabeca', tipo: 3, aU: 0.006, onda: { amp: 0.09, freq: 2.1, k: 7, fase: L, eixo: [0, 1, 0.4] } });
    // bigode curto da sobrancelha
    add(tubo([V(0.4, 0.19, 0.1 * L), V(0.25, 0.3, 0.13 * L), V(0.0, 0.3, 0.14 * L), V(-0.3, 0.22, 0.13 * L)],
      (t) => 0.01 * (1 - t) + 0.002, 20, 5, { tampa: false }),
    { ancora: 'cabeca', tipo: 3, aU: 0.008, onda: { amp: 0.04, freq: 2.6, k: 5, fase: 2 + L, eixo: [0, 1, 0] } });
    // presas
    add(tubo([V(0.53, -0.05, 0.065 * L), V(0.54, -0.1, 0.065 * L), V(0.56, -0.135, 0.06 * L)], (t) => 0.02 * (1 - t), 6, 6), { ancora: 'cabeca', tipo: 6, aU: 0.003 });
    add(tubo([V(0.43, -0.065, 0.07 * L), V(0.43, -0.1, 0.07 * L)], (t) => 0.013 * (1 - t), 4, 5), { ancora: 'cabeca', tipo: 6, aU: 0.003 });
    add(tubo([V(0.44, -0.085, 0.05 * L), V(0.44, -0.045, 0.05 * L), V(0.43, -0.02, 0.05 * L)], (t) => 0.016 * (1 - t), 5, 5), { ancora: 'mandibula', tipo: 6, aU: 0.004 });
    // crina da bochecha: chamas que correm para trás
    for (let k = 0; k < 3; k++) {
      const y0 = -0.02 - k * 0.07, x0 = 0.06 - k * 0.04;
      // corre para trás e a ponta enrola para cima, como chama
      add(tubo([V(x0, y0, 0.14 * L), V(x0 - 0.18, y0 - 0.06, 0.16 * L), V(x0 - 0.36, y0 - 0.05 - k * 0.02, 0.15 * L), V(x0 - 0.47, y0 + 0.04, 0.14 * L), V(x0 - 0.42, y0 + 0.13, 0.13 * L), V(x0 - 0.34, y0 + 0.12, 0.13 * L)],
        (t) => (0.06 - k * 0.012) * Math.sin(Math.PI * Math.pow(t, 0.55)) + 0.002, 26, 8, { fino: 0.32 }),
      { ancora: 'cabeca', tipo: 4, aU: 0.01, onda: { amp: 0.05, freq: 1.6, k: 4, fase: k + L, eixo: [0, 1, 0] } });
    }
  }
  // crina da nuca: chamas maiores sobre a cabeça e o pescoço
  for (let k = 0; k < 4; k++) {
    const x0 = 0.12 - k * 0.12, y0 = 0.17 - k * 0.015, h = 0.1 - k * 0.012;
    add(tubo([V(x0, y0, 0), V(x0 - 0.18, y0 + 0.14, 0.02), V(x0 - 0.45, y0 + 0.12, 0.02), V(x0 - 0.6, y0 + 0.24, 0.0), V(x0 - 0.52, y0 + 0.34, 0)],
      (t) => h * Math.sin(Math.PI * Math.pow(t, 0.55)) + 0.002, 24, 8, { fino: 0.3 }),
    { ancora: 'cabeca', tipo: 4, aU: 0.012, onda: { amp: 0.06, freq: 1.4, k: 4, fase: k * 0.9, eixo: [0, 1, 0] } });
  }
  // crina ao longo do dorso do pescoço (presas ao corpo: x = rumo da cauda, y = ventre, z = lado)
  for (let k = 0; k < 7; k++) {
    const u = 0.02 + k * 0.022, r = raioCorpo(u), h = 0.085 - k * 0.008;
    add(tubo([V(0, -r * 0.85, 0), V(0.15, -r - 0.12, 0.02), V(0.38, -r - 0.1, 0.02), V(0.48, -r - 0.22, 0), V(0.42, -r - 0.3, 0)],
      (t) => h * Math.sin(Math.PI * Math.pow(t, 0.55)) + 0.002, 20, 7, { fino: 0.3 }),
    { ancora: { u }, tipo: 4, aU: u + 0.005, onda: { amp: 0.05, freq: 1.5, k: 4, fase: k * 0.7, eixo: [0, 1, 0] } });
  }
  // patas: duas na frente, duas atrás; três garras cada; tufo em chama no cotovelo
  const PATAS = [{ u: 0.15, lado: 1 }, { u: 0.175, lado: -1 }, { u: 0.56, lado: 1 }, { u: 0.585, lado: -1 }];
  // no voo as patas remam (a pata e as garras andam juntas: as garras usam o deslocamento da ponta)
  const rema = (u, lado) => ({ amp: 0.09, freq: 2.4, k: 1.2, fase: u * 14 + (lado > 0 ? 0 : Math.PI), eixo: [1, 0.3, 0] });
  for (const { u, lado } of PATAS) {
    const r = raioCorpo(u), z = lado * r * 0.62, rp = r * 0.42;
    const ombro = V(-0.02, r * 0.35, z), cotovelo = V(-0.2, r + 0.2, z * 1.15), pulso = V(0.06, r + 0.44, z * 1.2), mao = V(0.16, r + 0.5, z * 1.2);
    add(tubo([ombro, V(-0.1, r * 0.8, z * 1.1), cotovelo, V(-0.08, r + 0.34, z * 1.18), pulso, mao],
      (t) => rp * (1 - 0.35 * t) * (t > 0.93 ? 0.7 + (1 - t) * 4 : 1), movel ? 20 : 30, 10), { ancora: { u }, tipo: 5, aU: u + 0.01, onda: { ...rema(u, lado) } });
    // três garras abertas em leque
    for (let g = -1; g <= 1; g++) {
      const a = g * 0.55, cx = Math.cos(a), cy = Math.sin(a);
      const b = mao.clone().add(V(0.0, 0.0, 0));
      const dir = V(cx, cy * 0.9 + 0.35, 0).normalize();
      const meio = b.clone().addScaledVector(dir, 0.08);
      const ponta = meio.clone().addScaledVector(V(dir.x * 0.5, dir.y * 0.5 + 0.6, 0).normalize(), 0.06);
      add(tubo([b, meio, ponta], (t) => 0.026 * (1 - t) + 0.002, 8, 6), { ancora: { u }, tipo: 6, aU: u + 0.012, onda: { ...rema(u, lado), tFixo: 1 } });
    }
    // tufo do cotovelo
    add(tubo([cotovelo.clone().add(V(0.02, 0, 0)), cotovelo.clone().add(V(-0.12, 0.06, 0.01 * lado)), cotovelo.clone().add(V(-0.25, 0.0, 0.01 * lado)), cotovelo.clone().add(V(-0.3, -0.08, 0))],
      (t) => 0.05 * Math.sin(Math.PI * Math.pow(t, 0.6)) + 0.002, 14, 7, { fino: 0.3 }),
    { ancora: { u }, tipo: 4, aU: u + 0.011, onda: { amp: 0.03, freq: 1.8, k: 3, fase: u * 9, eixo: [0, 1, 0] } });
  }
  // tufo da cauda: leque de chamas
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.42;
    const d1 = V(Math.cos(a), Math.sin(a), 0);
    const p1 = d1.clone().multiplyScalar(0.18), p2 = d1.clone().multiplyScalar(0.36).add(V(0, 0.06 * Math.sign(k || 1), 0));
    const p3 = d1.clone().multiplyScalar(0.46).add(V(-0.04, 0.15 * Math.sign(k || 1), 0));
    add(tubo([V(-0.05, 0, 0), p1, p2, p3], (t) => (0.07 - Math.abs(k) * 0.012) * Math.sin(Math.PI * Math.pow(t, 0.6)) + 0.002, 18, 7, { fino: 0.3 }),
      { ancora: { u: 0.985 }, tipo: 4, aU: 0.99, onda: { amp: 0.05, freq: 1.7, k: 3, fase: k, eixo: [0, 1, 0] } });
  }

  // ---------- geometria única ----------
  const nCorpo = (SEG + 1) * (RAD + 1);
  let nTotal = nCorpo, iTotal = SEG * RAD * 6;
  for (const p of partes) { p.n = p.pos.length / 3; p.inicio = nTotal; nTotal += p.n; iTotal += p.idx.length; }
  const posicao = new Float32Array(nTotal * 3), normal = new Float32Array(nTotal * 3);
  const uv = new Float32Array(nTotal * 2), aU = new Float32Array(nTotal), aTipo = new Float32Array(nTotal), aZona = new Float32Array(nTotal * 3);
  const indice = new Uint32Array(iTotal);
  // corpo
  const L = RAD + 1;
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) {
    const k = i * L + j;
    uv[k * 2] = i / SEG; uv[k * 2 + 1] = j / RAD; aU[k] = i / SEG; aTipo[k] = 0;
  }
  let q = 0;
  for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) {
    const a = i * L + j, b = a + L;
    indice[q++] = a; indice[q++] = a + 1; indice[q++] = b; indice[q++] = b; indice[q++] = a + 1; indice[q++] = b + 1;
  }
  for (const p of partes) {
    for (let v = 0; v < p.n; v++) {
      const k = p.inicio + v;
      uv[k * 2] = p.uv[v * 2]; uv[k * 2 + 1] = p.uv[v * 2 + 1];
      aU[k] = p.aU; aTipo[k] = p.tipo;
      if (p.zona) { aZona[k * 3] = p.zona[v * 3]; aZona[k * 3 + 1] = p.zona[v * 3 + 1]; aZona[k * 3 + 2] = p.zona[v * 3 + 2]; }
    }
    for (const i of p.idx) indice[q++] = p.inicio + i;
  }
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(posicao, 3).setUsage(THREE.DynamicDrawUsage);
  const aNor = new THREE.BufferAttribute(normal, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('normal', aNor);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
  geo.setAttribute('aTipo', new THREE.BufferAttribute(aTipo, 1));
  geo.setAttribute('aZona', new THREE.BufferAttribute(aZona, 3));
  geo.setIndex(new THREE.BufferAttribute(indice, 1));

  // ---------- espinha: caminho amostrado por comprimento de arco, com referenciais ----------
  // ---------- espinha ----------
  // O caminho é UM trilho: [voo, de trás para a frente] + [pose do papel, da cabeça à cauda].
  // estado.s0 = onde a cabeça está no trilho (comprimento de arco). Diminuir s0 = a cabeça avança
  // pelo voo e o corpo segue exatamente o mesmo trilho: a cobra se desenrola do papel sozinha.
  const M = 6000;
  const trilho = { P: new Float32Array(M * 3), comp: 1 };
  let sPapel = 0, compCorpo = 1, sFim = 0;
  const estado = { s0: 0, tempo: 0, boca: 0.3, ondula: 0, nado: 0 };
  function definirCaminho(voo, papel = POSE_PAPEL) {
    const curva = new THREE.CatmullRomCurve3([...voo.slice().reverse(), ...papel], false, 'centripetal');
    trilho.comp = curva.getLength();
    const P = curva.getSpacedPoints(M - 1);
    P.forEach((p, i) => p.toArray(trilho.P, i * 3));
    // a cabeça no papel = o ponto do trilho que passa por papel[0]
    let melhor = 1e9, mi = 0;
    for (let i = 0; i < M; i++) { const d = P[i].distanceToSquared(papel[0]); if (d < melhor) { melhor = d; mi = i; } }
    sPapel = (mi / (M - 1)) * trilho.comp;
    compCorpo = trilho.comp - sPapel;
    estado.s0 = sPapel;
    temS0 = false; // a pose nova recomeça o ventre da cabeça
    // onde a cabeça para no fim do voo: um pouco além do penúltimo ponto (de frente para a câmera)
    if (voo.length > 1) {
      const alvo = voo[voo.length - 2];
      melhor = 1e9; mi = 0;
      for (let i = 0; i < M; i++) { const d = P[i].distanceToSquared(alvo); if (d < melhor) { melhor = d; mi = i; } }
      sFim = Math.max(0.05, (mi / (M - 1)) * trilho.comp - 0.7);
    } else sFim = sPapel;
  }
  function noTrilho(s, o) {
    const f = THREE.MathUtils.clamp(s / trilho.comp, 0, 1) * (M - 1), i = Math.min(M - 2, Math.floor(f)), t = f - i, A = trilho.P;
    return o.set(A[i * 3] + (A[i * 3 + 3] - A[i * 3]) * t, A[i * 3 + 1] + (A[i * 3 + 4] - A[i * 3 + 1]) * t, A[i * 3 + 2] + (A[i * 3 + 5] - A[i * 3 + 2]) * t);
  }

  // amostras do corpo (uma por anel), refeitas a cada quadro
  const NB = SEG + 1;
  const B = { P: new Float32Array(NB * 3), T: new Float32Array(NB * 3), S: new Float32Array(NB * 3), U: new Float32Array(NB * 3) };
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vT = new THREE.Vector3(), vS = new THREE.Vector3(), vU = new THREE.Vector3();
  const BAIXO = new THREE.Vector3(0, -1, 0), S0 = new THREE.Vector3();
  let temS0 = false;
  const projetar = (v, T) => v.addScaledVector(T, -v.dot(T));
  function calcularEspinha() {
    for (let i = 0; i < NB; i++) noTrilho(estado.s0 + (i / SEG) * compCorpo, vA).toArray(B.P, i * 3);
    for (let i = 0; i < NB; i++) {
      vA.fromArray(B.P, Math.max(0, i - 1) * 3); vB.fromArray(B.P, Math.min(NB - 1, i + 1) * 3);
      vB.sub(vA).normalize().toArray(B.T, i * 3);
    }
    // ventre na cabeça: continua o do quadro anterior e é puxado devagar para baixo (a cabeça fica de pé)
    vT.fromArray(B.T, 0);
    const alvo = projetar(BAIXO.clone(), vT);
    if (!temS0 || alvo.lengthSq() < 1e-4) { if (alvo.lengthSq() > 1e-4) S0.copy(alvo).normalize(); }
    else S0.copy(projetar(S0, vT)).normalize().addScaledVector(alvo.normalize(), 0.12);
    if (S0.lengthSq() < 1e-6) S0.set(0, 0, 1);
    S0.normalize();
    temS0 = true;
    vS.copy(S0);
    for (let i = 0; i < NB; i++) {
      vT.fromArray(B.T, i * 3);
      projetar(vS, vT).normalize();
      vU.crossVectors(vT, vS);
      vS.toArray(B.S, i * 3); vU.toArray(B.U, i * 3);
    }
    // nado: uma onda que corre da cabeça para a cauda
    if (estado.nado > 0) {
      for (let i = 0; i < NB; i++) {
        const u = i / SEG, env = THREE.MathUtils.smoothstep(u, 0.0, 0.2) * (1 - 0.4 * u);
        const w = estado.nado * 0.18 * env * Math.sin(u * 15 - estado.tempo * 3.0);
        for (let c = 0; c < 3; c++) B.P[i * 3 + c] += B.U[i * 3 + c] * w + B.S[i * 3 + c] * w * 0.35;
      }
    }
  }
  const tmp = { P: new THREE.Vector3(), T: new THREE.Vector3(), S: new THREE.Vector3(), U: new THREE.Vector3() };
  // u em [0,1] ao longo do corpo (0 = cabeça)
  function amostra(u, o = tmp) {
    const f = THREE.MathUtils.clamp(u, 0, 1) * SEG, i = Math.min(SEG - 1, Math.floor(f)), t = f - i;
    for (const k of ['P', 'T', 'S', 'U']) {
      const A = B[k];
      o[k].set(A[i * 3] + (A[i * 3 + 3] - A[i * 3]) * t, A[i * 3 + 1] + (A[i * 3 + 4] - A[i * 3 + 1]) * t, A[i * 3 + 2] + (A[i * 3 + 5] - A[i * 3 + 2]) * t);
    }
    o.T.normalize(); o.S.normalize(); o.U.normalize();
    return o;
  }

  // ---------- atualização por quadro ----------
  const base = { o: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), esc: 1 };
  const cabecaB = { o: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), esc: ESC_CAB };
  const mandB = { o: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), esc: ESC_CAB };

  function atualizarCorpo() {
    const s = {}; for (const k of ['P', 'T', 'S', 'U']) s[k] = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      s.P.fromArray(B.P, i * 3); s.S.fromArray(B.S, i * 3); s.U.fromArray(B.U, i * 3);
      const r0 = raioCorpo(u);
      const cristaH = 0.075 * (1 - 0.7 * u) * THREE.MathUtils.smoothstep(u, 0.0, 0.05);
      const dente = Math.pow(1 - ((u * 72) % 1), 1.6); // crista em serra, inclinada para a cauda
      for (let j = 0; j <= RAD; j++) {
        const th = (j / RAD) * TAU, c = Math.cos(th), sn = Math.sin(th);
        const costas = Math.pow(Math.max(0, -c), 14);
        const r = r0 * (1 + 0.04 * Math.pow(Math.max(0, c), 2)) + cristaH * costas * dente;
        const k = (i * L + j) * 3;
        posicao[k] = s.P.x + (c * s.S.x + sn * s.U.x) * r;
        posicao[k + 1] = s.P.y + (c * s.S.y + sn * s.U.y) * r;
        posicao[k + 2] = s.P.z + (c * s.S.z + sn * s.U.z) * r;
      }
    }
    // normais pela grade (cruz das derivadas)
    const p = (i, j) => (i * L + j) * 3;
    const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(SEG, i + 1);
      const j0 = j === 0 ? RAD - 1 : j - 1, j1 = j === RAD ? 1 : j + 1;
      const a = p(i0, j), b = p(i1, j), c = p(i, j0), d = p(i, j1);
      du.set(posicao[b] - posicao[a], posicao[b + 1] - posicao[a + 1], posicao[b + 2] - posicao[a + 2]);
      dv.set(posicao[d] - posicao[c], posicao[d + 1] - posicao[c + 1], posicao[d + 2] - posicao[c + 2]);
      n.crossVectors(dv, du).normalize();
      const k = p(i, j);
      normal[k] = n.x; normal[k + 1] = n.y; normal[k + 2] = n.z;
    }
  }

  function baseEm(u, b) {
    const s = amostra(u);
    b.o.copy(s.P); b.x.copy(s.T); b.y.copy(s.S); b.z.copy(s.U); b.esc = 1;
    return b;
  }
  function atualizarBases() {
    const s = amostra(0);
    // cabeça: frente = contra a tangente, cima = contra o ventre
    cabecaB.o.copy(s.P);
    cabecaB.x.copy(s.T).negate();
    cabecaB.y.copy(s.S).negate();
    cabecaB.z.crossVectors(cabecaB.x, cabecaB.y);
    // mandíbula: gira em volta da dobradiça (x=0.06, y=-0.06) no eixo z da cabeça
    const a = -estado.boca;
    const ca = Math.cos(a), sa = Math.sin(a);
    mandB.x.copy(cabecaB.x).multiplyScalar(ca).addScaledVector(cabecaB.y, sa);
    mandB.y.copy(cabecaB.y).multiplyScalar(ca).addScaledVector(cabecaB.x, -sa);
    mandB.z.copy(cabecaB.z);
    const hx = 0.06 * ESC_CAB, hy = -0.06 * ESC_CAB;
    // o = o_cab + R_cab*h - R_mand*h
    mandB.o.copy(cabecaB.o).addScaledVector(cabecaB.x, hx).addScaledVector(cabecaB.y, hy)
      .addScaledVector(mandB.x, -hx).addScaledVector(mandB.y, -hy);
  }

  function transformar(p, b) {
    const { pos, nor, at, onda } = p;
    const e = b.esc, t = estado.tempo * estado.ondula;
    for (let v = 0; v < p.n; v++) {
      let lx = pos[v * 3], ly = pos[v * 3 + 1], lz = pos[v * 3 + 2];
      if (onda && estado.ondula > 0) {
        const tt = onda.tFixo ?? at[v];
        const d = onda.amp * Math.pow(tt, 1.4) * Math.sin(t * onda.freq - tt * onda.k + onda.fase) * estado.ondula;
        lx += onda.eixo[0] * d; ly += onda.eixo[1] * d; lz += onda.eixo[2] * d;
      }
      lx *= e; ly *= e; lz *= e;
      const k = (p.inicio + v) * 3;
      posicao[k] = b.o.x + b.x.x * lx + b.y.x * ly + b.z.x * lz;
      posicao[k + 1] = b.o.y + b.x.y * lx + b.y.y * ly + b.z.y * lz;
      posicao[k + 2] = b.o.z + b.x.z * lx + b.y.z * ly + b.z.z * lz;
      const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
      normal[k] = b.x.x * nx + b.y.x * ny + b.z.x * nz;
      normal[k + 1] = b.x.y * nx + b.y.y * ny + b.z.y * nz;
      normal[k + 2] = b.x.z * nx + b.y.z * ny + b.z.z * nz;
    }
  }

  function atualizar() {
    calcularEspinha();
    atualizarCorpo();
    atualizarBases();
    for (const p of partes) {
      const b = p.ancora === 'cabeca' ? cabecaB : p.ancora === 'mandibula' ? mandB : baseEm(p.ancora.u, base);
      transformar(p, b);
    }
    aPos.needsUpdate = true;
    aNor.needsUpdate = true;
  }

  // ponto do olho (lado +z da cabeça), em coordenadas do mundo
  const OLHO = new THREE.Vector3(0.345, 0.085, 0.125);
  const pontoCabeca = (x, y, z, alvo) => {
    const e = ESC_CAB;
    return alvo.copy(cabecaB.o).addScaledVector(cabecaB.x, x * e).addScaledVector(cabecaB.y, y * e).addScaledVector(cabecaB.z, z * e);
  };
  const olho = (lado = 1, alvo = new THREE.Vector3()) => pontoCabeca(OLHO.x, OLHO.y, OLHO.z * lado, alvo);
  // a boca (de onde sai o fogo)
  const boca = (alvo = new THREE.Vector3()) => pontoCabeca(0.62, -0.08, 0, alvo);

  definirCaminho(VOO);
  return {
    geo, estado, definirCaminho, atualizar, olho, boca, amostra,
    cabeca: cabecaB, escalaCabeca: ESC_CAB, OLHO,
    get sPapel() { return sPapel; },
    get sFim() { return sFim; },
  };
}
