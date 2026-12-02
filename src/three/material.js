import * as THREE from 'three';

// Paleta (valores sRGB passados direto: o shader escreve a cor exata, sem conversão)
const v3 = (hex) => new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
export const COR = {
  papel: v3(0xede3d1), sombra: v3(0xd6c7aa), laca: v3(0xb3261e), profundo: v3(0x6e0f12), sumi: v3(0x1c1614),
  laranja: v3(0xe0782e), // só no miolo do fogo, por menos de um segundo
};

// Os uniforms são UM objeto compartilhado por todas as passadas: um só controle das etapas.
export function criarEstado() {
  return {
    uRascunho: { value: 0 }, // traço a lápis tremido
    uContorno: { value: 0 }, // linha sumi limpa
    uSombra: { value: 0 }, // tons chapados de aguada
    uCor: { value: 0 }, // vermelho entrando escama por escama, da cauda à cabeça
    uPapel: { value: 1 }, // 1 = desenho na folha (grão de papel na tinta)
    uIntenso: { value: 0 }, // 1 = depois do fogo, sobre o vermelho profundo (sombra mais funda)
    uEstilo: { value: 0 }, // 0 tradicional, 1 neo-oriental, 2 blackwork
    uSombraPapel: { value: 0 }, // sombra projetada na folha quando ele descola
    uDirSombra: { value: new THREE.Vector3(0.34, -0.5, -1).normalize() },
    uTempo: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uDpr: { value: 1 },
    uLuz: { value: new THREE.Vector3(-0.35, 0.85, 0.42).normalize() },
    cPapel: { value: COR.papel }, cSombra: { value: COR.sombra }, cLaca: { value: COR.laca },
    cProfundo: { value: COR.profundo }, cSumi: { value: COR.sumi },
  };
}

const RUIDO = /* glsl */ `
float hash1(float n){ return fract(sin(n)*43758.5453123); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
float ruido1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(hash1(i), hash1(i+1.), f); }
float ruido2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
// revela da posição 0 até p (com uma frente de largura l)
float revela(float p, float u, float l){
  if (p <= 0.0) return 0.0;
  if (p >= 1.0) return 1.0;
  return clamp((p*(1.+l) - u)/l, 0., 1.);
}
`;

const VERT_PREAMBULO = /* glsl */ `
attribute float aU; attribute float aTipo; attribute vec3 aZona;
varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vU; varying float vTipo; varying vec3 vZona;
`;

// ---------------- preenchimento ----------------
const FILL_VERT = /* glsl */ `
${VERT_PREAMBULO}
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vUv = uv; vU = aU; vTipo = aTipo; vZona = aZona;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FILL_FRAG = /* glsl */ `
uniform float uRascunho, uContorno, uSombra, uCor, uPapel, uTempo, uDpr, uIntenso, uEstilo;
uniform vec3 uLuz, cPapel, cSombra, cLaca, cProfundo, cSumi;
varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vU; varying float vTipo; varying vec3 vZona;
${RUIDO}

// escamas sobrepostas (cada fileira cobre a de trás). Devolve: x = distância até a borda (em células),
// y = fileira (para revelar da cauda à cabeça), z = sorteio da escama, w = 0..1 da base à borda
vec4 escamas(vec2 q){
  // a fileira mais perto da cabeça fica por cima (a borda livre aponta para a cauda)
  vec2 raio = vec2(1.3, 0.62);
  for (int dr = -1; dr <= 0; dr++) {
    float r = floor(q.x) + float(dr);
    float off = mod(r, 2.) * 0.5;
    float melhor = 1e3; float cm = 0.;
    for (int dc = -1; dc <= 1; dc++) {
      float c = floor(q.y - off) + float(dc);
      vec2 d = q - vec2(r, c + 0.5 + off);
      float e = d.x < 0.0 ? 1e3 : length(d / raio);
      if (e < melhor) { melhor = e; cm = c; }
    }
    if (melhor < 1.0) return vec4((1.0 - melhor) * raio.y, r, hash2(vec2(r, cm)), melhor);
  }
  return vec4(1.0, floor(q.x), 0.0, 0.0);
}

float linhaAA(float d, float px){ // linha de px pixels sobre o campo d (0 na linha)
  float fw = max(fwidth(d), 1e-5);
  return 1.0 - smoothstep(px * 0.5 * fw, (px * 0.5 + 1.0) * fw, abs(d));
}

void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vP);
  float ndl = dot(N, uLuz);
  float luz = smoothstep(-0.06, 0.06, ndl);          // tom chapado: luz ou sombra
  float fundo = 1.0 - smoothstep(-0.62, -0.5, ndl);  // sombra funda (só na aguada)
  float brilho = smoothstep(0.9, 0.93, dot(reflect(-uLuz, N), V));
  int tipo = int(vTipo + 0.5);
  float px = uDpr;

  // ---- padrões de linha (sumi) e de cor por parte ----
  float linha = 0.0;        // traço interno
  float lapisLinha = 0.0;   // o mesmo traço no rascunho
  float barriga = 0.0;      // 1 = ventre / bege
  float escuro = 0.0;       // 1 = sumi (narina, bigode)
  float fundoCor = 0.0;     // 1 = vermelho profundo (crina, boca)
  float osso = 0.0;         // 1 = chifre / garra / dente
  float ordem = vU;         // por onde a cor entra (fileira da escama)
  float aro = 0.0;          // borda da escama (sombra fina)

  if (tipo == 0 || tipo == 5) {
    // corpo e patas: escamas nas costas, placas no ventre
    vec2 N2 = tipo == 0 ? vec2(150.0, 16.0) : vec2(9.0, 8.0);
    float v = vUv.y;                       // 0 = ventre
    float dv = min(v, 1.0 - v);
    float faixaV = tipo == 0 ? 0.15 : 0.0;
    barriga = tipo == 0 ? 1.0 - step(faixaV, dv) : 0.0;
    vec4 e = escamas(vec2(vUv.x * N2.x, v * N2.y));
    float densa = 1.0 - smoothstep(0.3, 0.55, fwidth(vUv.x * N2.x));
    float le = linhaAA(e.x, px * 1.05) * densa * (1.0 - barriga);
    float placa = fract(vUv.x * (tipo == 0 ? 95.0 : 6.0));
    float lp = linhaAA(min(placa, 1.0 - placa), px * 1.0) * barriga * densa;
    float borda = tipo == 0 ? linhaAA(dv - faixaV, px * 1.3) : 0.0;
    linha = max(max(le, lp), borda);
    lapisLinha = max(le * step(0.45, ruido2(vec2(vUv.x * 40.0, v * 6.0))), borda);
    aro = smoothstep(0.62, 0.95, e.w) * (1.0 - barriga);
    ordem = tipo == 0 ? e.y / N2.x + e.z * 0.012 : vU;
  } else if (tipo == 1) {
    // cabeça: zonas (0 pele, 1 bege, 2 narina, 3 boca) com linha nas fronteiras
    // cabeça: três campos contínuos (bege, vermelho fundo, sumi); a linha passa no 0,5 de cada um
    vec3 z = vZona;
    barriga = step(0.5, z.x);
    fundoCor = step(0.5, z.y) * (1.0 - barriga);
    escuro = step(0.5, z.z);
    vec3 ativo = step(vec3(1e-4), fwidth(z));
    linha = max(linhaAA(z.x - 0.5, px * 1.3) * ativo.x, max(linhaAA(z.y - 0.5, px * 1.1) * ativo.y, linhaAA(z.z - 0.5, px) * ativo.z));
    lapisLinha = linha;
  } else if (tipo == 2 || tipo == 6) {
    osso = 1.0;
    if (tipo == 2) { float a = fract(vUv.x * 9.0); linha = linhaAA(min(a, 1.0 - a), px) * (1.0 - smoothstep(0.75, 0.95, vUv.x)); }
    lapisLinha = linha;
  } else if (tipo == 3) {
    escuro = 1.0;
  } else if (tipo == 4) {
    // crina em chama: fios ao longo do comprimento
    fundoCor = 1.0;
    float s = fract(vUv.y * 4.0 + vUv.x * 0.6);
    linha = linhaAA(min(s, 1.0 - s), px * 0.9) * smoothstep(0.08, 0.3, vUv.x) * (1.0 - smoothstep(0.7, 0.92, vUv.x));
    lapisLinha = linha * step(0.4, ruido1(vUv.x * 20.0 + vUv.y * 7.0));
  }

  // ---- etapas ----
  float frente = vU;
  float mR = revela(uRascunho, frente, 0.06);
  float mC = revela(uContorno, frente, 0.04);
  // a aguada chega molhada: a frente tem um contorno irregular
  float mS = revela(uSombra, frente + (ruido2(vP.xy * 3.0) - 0.5) * 0.05, 0.05);
  // a cor entra escama por escama, da cauda para a cabeça
  float mK = step(0.5, revela(uCor, 1.0 - ordem, 0.015));

  vec4 cor = vec4(0.0); // pré-multiplicada; alfa 0 = papel aparece

  // aguada (sombra): tinta sumi diluída só onde não bate luz
  // base clara no corpo todo, tom chapado escuro no lado da sombra, e o miolo do ventre fica papel
  vec3 aguada = mix(cSombra, cSumi, 0.22);
  float aAg = 0.2 + (1.0 - luz) * 0.5 + fundo * 0.12 + fundoCor * 0.3 + escuro * 0.7 + aro * 0.12 * (1.0 - fundoCor);
  aAg *= 1.0 - (barriga + osso) * 0.55 * luz;
  aAg = clamp(aAg, 0.0, 0.92) * mS;
  cor = vec4(mix(aguada, cSumi, escuro * 0.6) * aAg, aAg);

  // cor chapada (cel): luz / sombra / brilho
  vec3 cLuz = cLaca, cSom = cProfundo;
  if (barriga > 0.5) { cLuz = cPapel; cSom = cSombra; }
  if (osso > 0.5) { cLuz = cPapel; cSom = cSombra; }
  if (fundoCor > 0.5) { cLuz = cProfundo; cSom = mix(cProfundo, cSumi, 0.55); }
  if (escuro > 0.5) { cLuz = cSumi; cSom = cSumi; }
  cSom = mix(cSom, cSumi, 0.4 * uIntenso); // no fundo vermelho a sombra desce para não sumir nele
  bool claro = barriga > 0.5 || osso > 0.5;
  if (uEstilo > 1.5) {
    // blackwork: tudo em sumi chapado; só ventre, chifres e garras ficam papel
    if (!claro) { cLuz = cSumi; cSom = cSumi; }
  } else if (uEstilo > 0.5 && !claro && escuro < 0.5) {
    // neo-oriental: o vermelho escurece da cabeça para a cauda e a sombra é mais dura
    cLuz = mix(cLaca, cProfundo, smoothstep(0.1, 1.0, vU) * 0.85);
    cSom = mix(cProfundo, cSumi, 0.55);
  }
  vec3 cel = mix(cSom, cLuz, luz);
  cel = mix(cel, cSom, aro * 0.55 * luz);              // borda da escama assenta na sombra
  float forcaBrilho = tipo == 1 ? 0.22 : 0.42;
  cel = mix(cel, cPapel, brilho * forcaBrilho * (1.0 - escuro) * (1.0 - aro)); // brilho bege, chapado, só no miolo da escama
  // tinta na folha: o grão do papel atravessa a cor
  float fibra = ruido2(vP.xy * vec2(9.0, 60.0)) * 0.6 + ruido2(vP.yx * vec2(70.0, 7.0)) * 0.4;
  cel *= 1.0 - uPapel * 0.07 * fibra;
  cor = mix(cor, vec4(cel, 1.0), mK);

  // rascunho: hachura a lápis no lado da sombra + escamas soltas
  vec3 lapis = mix(cSumi, cPapel, 0.5);
  float hach = fract((gl_FragCoord.x - gl_FragCoord.y) / (5.0 * px));
  float aH = smoothstep(0.82, 0.92, hach) * (1.0 - luz) * step(0.35, ruido2(gl_FragCoord.xy / (14.0 * px)));
  float aL = max(lapisLinha * 0.5, aH * 0.32) * mR * (1.0 - mC);
  cor = cor * (1.0 - aL) + vec4(lapis, 1.0) * aL;

  // nanquim: o traço interno entra junto com o contorno
  float aI = linha * mC;
  // no blackwork as linhas sobre o preto viram papel (como pele aparecendo entre a tinta)
  vec3 tinta = (uEstilo > 1.5 && barriga < 0.5 && osso < 0.5 && mK > 0.5) ? cPapel : cSumi;
  cor = cor * (1.0 - aI) + vec4(tinta, 1.0) * aI;

  gl_FragColor = cor;
}`;

// ---------------- casca invertida (contorno sumi e lápis) ----------------
const CASCA_VERT = /* glsl */ `
${VERT_PREAMBULO}
uniform vec2 uRes; uniform float uDpr, uTempo, uLarg, uSemente, uLapis;
varying float vRuido;
${RUIDO}
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 nW = normalize(mat3(modelMatrix) * normal);
  vec4 c = projectionMatrix * viewMatrix * w;
  vec2 nc = (projectionMatrix * viewMatrix * vec4(nW, 0.0)).xy;
  float l = length(nc);
  nc = l > 1e-5 ? nc / l : vec2(0.0);
  float pos = aU * 60.0 + uv.y * 3.0 + aTipo * 7.0;
  // pressão do pincel: a linha engrossa e afina ao longo do corpo
  float larg = uLarg * mix(1.0, 0.7 + 0.6 * ruido1(pos * 0.35 + uSemente), 1.0 - uLapis);
  if (aTipo > 2.5 && aTipo < 3.5) larg *= 0.55; // bigodes: traço fino
  if (uLapis > 0.5) {
    // lápis tremido: o traço treme e "ferve" (troca a cada 1/7 s)
    float passo = floor(uTempo * 7.0);
    float j = (ruido1(pos * 0.8 + uSemente * 13.0 + passo * 5.3) - 0.5);
    larg += j * 3.2;
    vec2 tang = vec2(-nc.y, nc.x);
    c.xy += tang * (ruido1(pos * 0.5 + passo * 2.1 + uSemente) - 0.5) * 3.0 * uDpr * 2.0 / uRes * c.w;
  }
  c.xy += nc * larg * uDpr * 2.0 / uRes * c.w;
  vU = aU; vTipo = aTipo; vUv = uv;
  vRuido = pos;
  gl_Position = c;
}`;

const CASCA_FRAG = /* glsl */ `
uniform float uRascunho, uContorno, uLapis, uSemente, uTempo;
uniform vec3 cSumi, cPapel;
varying vec2 vUv; varying float vU; varying float vTipo; varying float vRuido;
${RUIDO}
void main(){
  if (uLapis > 0.5) {
    float m = revela(uRascunho, vU, 0.06) * (1.0 - revela(uContorno, vU, 0.04));
    float falha = step(0.22, ruido1(vRuido * 0.9 + uSemente * 31.0)); // o grafite falha aqui e ali
    float a = m * falha * (0.5 + 0.2 * uSemente);
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(cSumi, cPapel, 0.48), a);
  } else {
    if (revela(uContorno, vU, 0.025) < 0.5) discard;
    gl_FragColor = vec4(cSumi, 1.0);
  }
}`;

// ---------------- sombra chapada na folha (o dragão descolando do papel) ----------------
const SOMBRA_VERT = /* glsl */ `
${VERT_PREAMBULO}
uniform vec3 uDirSombra;
varying float vFade;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float h = max(w.z, 0.0);
  vec3 p = w.xyz - uDirSombra * (h / uDirSombra.z);
  vFade = smoothstep(0.15, 0.6, h) * (1.0 - smoothstep(2.0, 5.0, h));
  gl_Position = projectionMatrix * viewMatrix * vec4(p.xy, -0.02, 1.0);
}`;
const SOMBRA_FRAG = /* glsl */ `
uniform float uSombraPapel; uniform vec3 cSombra, cSumi;
varying float vFade;
void main(){
  float a = 0.4 * uSombraPapel * vFade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(cSombra, cSumi, 0.28) * a, a);
}`;

export function criarMateriais(estado) {
  const fill = new THREE.ShaderMaterial({
    uniforms: estado, vertexShader: FILL_VERT, fragmentShader: FILL_FRAG,
    blending: THREE.NoBlending, side: THREE.FrontSide,
  });
  const casca = (lapis, semente, larg) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...estado, uLarg: { value: larg }, uSemente: { value: semente }, uLapis: { value: lapis } },
      vertexShader: CASCA_VERT, fragmentShader: CASCA_FRAG, side: THREE.BackSide,
      transparent: lapis > 0.5, depthWrite: lapis < 0.5,
      polygonOffset: lapis > 0.5, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
    });
    return m;
  };
  const sombraPapel = new THREE.ShaderMaterial({
    uniforms: estado, vertexShader: SOMBRA_VERT, fragmentShader: SOMBRA_FRAG,
    blending: THREE.NoBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  return {
    fill, sombraPapel,
    sumi: casca(0, 0.3, 2.3),
    lapisA: casca(1, 1, 1.6),
    lapisB: casca(1, 2, 2.6),
  };
}
