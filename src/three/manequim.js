import * as THREE from 'three';
import { malhaSDF, elipsoide, cone, smin } from './sdf.js';
import { criarEstado, criarMateriais, COR } from './material.js';

// ============================================================================
// O manequim do "monte a sua" e dos "cuidados": silhueta neutra em bege, sem realismo,
// esculpida por SDF. O desenho escolhido é PROJETADO na pele (plano ou cilindro) e a
// cicatrização acontece no shader (vermelhidão, brilho de pomada, casquinha, leitoso, nítido).
// Coordenadas em metros, de frente para +z. O braço "da tatuagem" é o do lado +x.
// ============================================================================

function sdfCorpo(x, y, z) {
  const ax = Math.abs(x);
  let d = elipsoide(x, y - 1.63, z - 0.005, 0.095, 0.118, 0.105); // cabeça
  d = smin(d, cone(x, y, z, [0, 1.44, -0.01], [0, 1.56, 0], 0.052, 0.048), 0.03); // pescoço
  d = smin(d, elipsoide(x, y - 1.3, z, 0.175, 0.16, 0.105), 0.07); // peito
  d = smin(d, elipsoide(ax - 0.15, y - 1.4, z + 0.005, 0.085, 0.055, 0.07), 0.05); // ombros
  d = smin(d, elipsoide(x, y - 1.07, z, 0.14, 0.16, 0.095), 0.07); // abdômen
  d = smin(d, elipsoide(x, y - 0.9, z - 0.005, 0.165, 0.1, 0.105), 0.06); // quadril
  // braços abertos (pose A): ombro -> cotovelo -> pulso -> mão
  d = smin(d, cone(ax, y, z, [0.2, 1.38, 0], [0.33, 1.1, -0.01], 0.05, 0.042), 0.035);
  d = smin(d, cone(ax, y, z, [0.33, 1.1, -0.01], [0.385, 0.84, 0.02], 0.041, 0.032), 0.02);
  d = smin(d, elipsoide(ax - 0.395, y - 0.76, z - 0.025, 0.028, 0.065, 0.045), 0.025);
  // pernas, com panturrilha
  d = smin(d, cone(ax, y, z, [0.095, 0.86, 0], [0.105, 0.48, 0], 0.078, 0.055), 0.04);
  d = smin(d, cone(ax, y, z, [0.105, 0.48, 0], [0.11, 0.09, -0.01], 0.05, 0.035), 0.02);
  d = smin(d, elipsoide(ax - 0.107, y - 0.34, z + 0.025, 0.048, 0.1, 0.045), 0.04);
  d = smin(d, elipsoide(ax - 0.11, y - 0.035, z - 0.045, 0.042, 0.03, 0.1), 0.03); // pé
  return d;
}

// lugares do corpo: projetor (onde e como o desenho cai) + vista (como a câmera mostra)
const v = (x, y, z) => new THREE.Vector3(x, y, z);
function cilindro(a, b, frente, cobre, alt) {
  const U = b.clone().sub(a).normalize().negate(); // "para cima" do desenho = rumo ao ombro/joelho
  const N = frente.clone().sub(U.clone().multiplyScalar(frente.dot(U))).normalize();
  const R = new THREE.Vector3().crossVectors(U, N);
  return { tipo: 1, C: a.clone().lerp(b, 0.5), U, N, R, tam: new THREE.Vector2(cobre, alt) };
}
function plano(C, N, U, larg, alt) {
  N = N.clone().normalize();
  const R = new THREE.Vector3().crossVectors(U, N).normalize();
  U = new THREE.Vector3().crossVectors(N, R).normalize();
  return { tipo: 0, C, U, N, R, tam: new THREE.Vector2(larg, alt) };
}
export const LOCAIS = {
  // (o quadro mostra o lugar E um bom pedaço do corpo em volta, para ler como silhueta)
  antebraco: { nome: 'Antebraço', onde: 'no antebraço', fator: 1, proj: cilindro(v(0.33, 1.1, -0.01), v(0.385, 0.84, 0.02), v(0.3, 0, 1), 0.62, 0.21), vista: { rot: -0.5, foco: v(0.24, 1.08, 0), alt: 1.0 } },
  braco: { nome: 'Braço fechado', onde: 'fechando o braço', fator: 1.9, proj: cilindro(v(0.2, 1.38, 0), v(0.385, 0.84, 0.02), v(0.25, 0, 1), 0.96, 0.56), vista: { rot: -0.45, foco: v(0.2, 1.12, 0), alt: 1.15 } },
  costas: { nome: 'Costas', onde: 'nas costas', fator: 2.4, proj: plano(v(0, 1.17, -0.1), v(0, 0, -1), v(0, 1, 0), 0.3, 0.42), vista: { rot: Math.PI, foco: v(0, 1.15, 0), alt: 1.15 } },
  panturrilha: { nome: 'Panturrilha', onde: 'na panturrilha', fator: 1.2, proj: cilindro(v(0.105, 0.5, 0), v(0.11, 0.12, -0.01), v(0.35, 0, -1), 0.6, 0.24), vista: { rot: Math.PI - 0.5, foco: v(0.08, 0.45, 0), alt: 1.05 } },
  costela: { nome: 'Costela', onde: 'na costela', fator: 1.3, proj: plano(v(0.15, 1.12, 0.0), v(1, 0, 0.12), v(0, 1, 0), 0.17, 0.27), vista: { rot: -1.05, foco: v(0.08, 1.12, 0), alt: 1.0 } },
};
export const TAMANHOS = { P: { nome: 'P', esc: 0.55, horas: 0.45 }, M: { nome: 'M', esc: 0.78, horas: 0.75 }, G: { nome: 'G', esc: 1, horas: 1 }, F: { nome: 'Fechamento', esc: 1.3, horas: 1.6 } };

const FILL_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vL; varying vec3 vNL; varying vec3 vW;
void main(){
  vL = position; vNL = normal;
  vN = normalize(mat3(modelMatrix) * normal);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FILL_FRAG = /* glsl */ `
uniform sampler2D uAtlas; uniform vec4 uCel;
uniform float uTipo, uSoSumi, uCic, uDesVis, uEsc, uTempo;
uniform vec3 uC, uU, uN, uR, uLuz; uniform vec2 uTam;
uniform vec3 cPapel, cSombra, cLaca, cProfundo, cSumi;
varying vec3 vN; varying vec3 vL; varying vec3 vNL; varying vec3 vW;
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
// coordenada do desenho (0..1) neste ponto; z = 1 se estiver dentro
vec3 projeta(vec3 p, vec3 n){
  vec3 d = p - uC;
  vec2 tam = uTam * uEsc;
  if (uTipo < 0.5) {
    vec2 q = vec2(dot(d, uR) / tam.x, dot(d, uU) / tam.y) + 0.5;
    float ok = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0) * step(0.15, dot(n, uN)) * step(-0.08, dot(d, uN));
    return vec3(q, ok);
  }
  float h = dot(d, uU);
  vec3 rad = d - uU * h;
  float ang = atan(dot(rad, uR), dot(rad, uN));
  vec2 q = vec2(ang / (6.2831853 * min(0.98, tam.x)) + 0.5, h / tam.y + 0.5);
  float ok = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0) * step(length(rad), 0.16);
  return vec3(q, ok);
}
vec4 amostra(vec2 q){
  vec4 d = texture2D(uAtlas, uCel.xy + clamp(q, 0.0, 1.0) * uCel.zw);
  d.a *= 1.0 - step(q.y, 0.11) * step(0.6, q.x); // o rótulo da folha (kanji) não vai para a pele
  return d;
}
void main(){
  vec3 N = normalize(vN);
  float ndl = dot(N, uLuz);
  float luz = smoothstep(-0.08, 0.08, ndl);
  vec3 V = normalize(cameraPosition - vW);
  float brilho = smoothstep(0.93, 0.96, dot(reflect(-uLuz, N), V));
  vec3 pele = mix(cSombra, cPapel, luz);
  // faixa de sombra chapada na borda da silhueta: dá volume sem sair do desenho
  float borda = 1.0 - smoothstep(0.32, 0.36, dot(N, V));
  pele = mix(pele, mix(cSombra, cSumi, 0.12), borda * 0.85);
  vec3 c = pele;
  vec3 pr = projeta(vL, normalize(vNL));
  if (pr.z > 0.5 && uDesVis > 0.0) {
    vec4 d = amostra(pr.xy);
    // a pele por baixo do desenho: a tinta aparece em tom de pele (mais escura na sombra)
    if (uSoSumi > 0.5) {
      float l = dot(d.rgb, vec3(0.3, 0.59, 0.11));
      d.rgb = mix(cSumi, cPapel, smoothstep(0.12, 0.95, l) * 0.9);
    }
    d.rgb *= mix(0.8, 1.0, luz);
    // ----- cicatrização: uCic 0 = dia 1 ... 1 = dia 30 -----
    float inflama = 1.0 - smoothstep(0.05, 0.4, uCic);
    // halo vermelho: o desenho "dilatado" menos ele mesmo
    float halo = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785;
      halo = max(halo, amostra(pr.xy + vec2(cos(a), sin(a)) * vec2(0.03, 0.022)).a);
    }
    c = mix(c, mix(cLaca, cPapel, 0.35), clamp(halo - d.a, 0.0, 1.0) * inflama * 0.75);
    // casquinha (dia 7): a tinta descasca em lascas claras
    float casca = smoothstep(0.3, 0.45, uCic) * (1.0 - smoothstep(0.55, 0.68, uCic));
    float lasca = step(0.62, ruido(pr.xy * vec2(34.0, 26.0)));
    d.rgb = mix(d.rgb, mix(cPapel, cSombra, 0.4), lasca * casca * 0.75);
    // leitoso (dia 14): a pele nova vela o desenho
    float leite = smoothstep(0.55, 0.68, uCic) * (1.0 - smoothstep(0.8, 0.95, uCic));
    d.rgb = mix(d.rgb, cPapel, leite * 0.38);
    // brilho de pomada nos primeiros dias
    d.rgb = mix(d.rgb, cPapel, brilho * inflama * 0.7);
    c = mix(c, d.rgb, d.a * uDesVis);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export function criarManequim(atlasTex, { movel = false } = {}) {
  const m = malhaSDF(sdfCorpo, null, [-0.46, -0.02, -0.2], [0.46, 1.8, 0.2], movel ? 0.015 : 0.0105);
  const n = m.pos.length / 3;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  geo.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aTipo', new THREE.BufferAttribute(new Float32Array(n).fill(9), 1));
  geo.setAttribute('aZona', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setIndex(m.idx);

  // contorno sumi: a mesma casca do dragão
  const est = criarEstado();
  est.uContorno.value = 1;
  const mats = criarMateriais(est);
  mats.sumi.uniforms.uLarg.value = 2.0;
  const u = {
    uAtlas: { value: atlasTex }, uCel: { value: new THREE.Vector4() }, uTipo: { value: 0 }, uSoSumi: { value: 0 }, uCic: { value: 1 },
    uDesVis: { value: 1 }, uEsc: { value: 1 }, uTempo: { value: 0 },
    uC: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() },
    uTam: { value: new THREE.Vector2() }, uLuz: { value: new THREE.Vector3(-0.4, 0.75, 0.55).normalize() },
    cPapel: { value: COR.papel }, cSombra: { value: COR.sombra }, cLaca: { value: COR.laca }, cProfundo: { value: COR.profundo }, cSumi: { value: COR.sumi },
  };
  const fill = new THREE.ShaderMaterial({ uniforms: u, vertexShader: FILL_VERT, fragmentShader: FILL_FRAG });
  const corpo = new THREE.Mesh(geo, fill);
  const casca = new THREE.Mesh(geo, mats.sumi);
  const giro = new THREE.Group();
  giro.add(casca, corpo);
  const cena = new THREE.Scene();
  cena.add(giro);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);

  function usarLocal(local) {
    const p = LOCAIS[local].proj;
    u.uTipo.value = p.tipo; u.uC.value.copy(p.C); u.uU.value.copy(p.U); u.uN.value.copy(p.N); u.uR.value.copy(p.R); u.uTam.value.copy(p.tam);
  }
  // vista atual (suavizada): rotação do corpo, ponto de foco e altura do quadro
  const vista = { rot: 0.4, foco: v(0, 0.92, 0), alt: 2.0 };
  const GERAL = { rot: 0.4, foco: v(0, 0.92, 0), alt: 1.95 };
  function enquadrar(alvo, dt, aspecto, girando = 0) {
    const k = 1 - Math.exp(-dt * 4);
    vista.rot += (alvo.rot + girando - vista.rot) * k;
    vista.foco.lerp(alvo.foco, k);
    vista.alt += (alvo.alt - vista.alt) * k;
    giro.rotation.y = vista.rot;
    // o foco gira junto com o corpo
    const f = vista.foco.clone().applyAxisAngle(v(0, 1, 0), vista.rot);
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const altMin = aspecto < 1 ? vista.alt : vista.alt; // o quadro é medido na altura
    const D = altMin / 2 / tv / Math.min(1, aspecto * 1.1);
    camera.aspect = aspecto;
    camera.position.set(f.x, f.y + D * 0.06, f.z + D);
    camera.lookAt(f);
    camera.updateProjectionMatrix();
  }
  return { cena, camera, u, est, usarLocal, enquadrar, GERAL, vista };
}
