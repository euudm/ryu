// Desenhos de flash feitos a pincel (canvas 2D): carpa, onda, peônia, hannya e tigre.
// Tudo com traço de largura variável, ponta afinando e grão de tinta, nunca vetor liso.
// Os dragões da parede não saem daqui: são o próprio dragão 3D renderizado (ver parede.js).

export const C = { sumi: '#1C1614', laca: '#B3261E', prof: '#6E0F12', papel: '#EDE3D1', sombra: '#D6C7AA' };
export const CEL = { w: 512, h: 680 };

let semente = 7;
const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
const r2 = (a, b) => a + (b - a) * rnd();

// Catmull-Rom uniforme: amostra uma curva suave pelos pontos
function suavizar(pts, n = 10, fechado = false) {
  const out = [];
  const N = pts.length;
  const p = (i) => (fechado ? pts[(i + N) % N] : pts[Math.max(0, Math.min(N - 1, i))]);
  const lim = fechado ? N : N - 1;
  for (let i = 0; i < lim; i++) {
    const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!fechado) out.push(pts[N - 1]);
  return out;
}

// pincelada: largura que entra, engorda e sai afinando, com leve irregularidade
export function pincel(g, pts, w, { ini = 0.2, fim = 0.35, cor = C.sumi, rugo = 0.18, n = 10 } = {}) {
  const P = suavizar(pts, n);
  if (P.length < 2) return;
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const tot = L[L.length - 1] || 1;
  const esq = [], dir = [];
  const fase = rnd() * 10;
  for (let i = 0; i < P.length; i++) {
    const t = L[i] / tot;
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const entra = ini > 0 ? Math.pow(Math.min(1, t / ini), 0.6) : 1;
    const sai = fim > 0 ? Math.pow(Math.min(1, (1 - t) / fim), 0.8) : 1;
    const ww = (w / 2) * Math.max(0.04, entra * sai) * (1 + rugo * Math.sin(t * 17 + fase) * Math.sin(t * 5.3 + fase * 2));
    esq.push([P[i][0] - ty * ww, P[i][1] + tx * ww]);
    dir.push([P[i][0] + ty * ww, P[i][1] - tx * ww]);
  }
  g.fillStyle = cor;
  g.beginPath();
  g.moveTo(esq[0][0], esq[0][1]);
  for (const q of esq) g.lineTo(q[0], q[1]);
  for (let i = dir.length - 1; i >= 0; i--) g.lineTo(dir[i][0], dir[i][1]);
  g.closePath();
  g.fill();
}

// forma fechada e suave (preenchimento); devolve o Path2D para recorte
export function forma(g, pts, cor, { n = 8 } = {}) {
  const P = suavizar(pts, n, true);
  const p = new Path2D();
  p.moveTo(P[0][0], P[0][1]);
  for (const q of P) p.lineTo(q[0], q[1]);
  p.closePath();
  if (cor) { g.fillStyle = cor; g.fill(p); }
  return p;
}
// contorno a pincel de uma forma fechada (em 2 pinceladas, como se faz à mão)
function contorno(g, pts, w, cor = C.sumi) {
  const P = suavizar(pts, 8, true);
  const m = Math.floor(P.length / 2);
  pincel(g, [...P.slice(0, m + 2)], w, { ini: 0.08, fim: 0.1, cor, n: 1 });
  pincel(g, [...P.slice(m), P[0], P[1]], w, { ini: 0.08, fim: 0.1, cor, n: 1 });
}
const espelho = (pts) => pts.map(([x, y]) => [-x, y]);

// grão: a tinta falha em pontinhos (o papel aparece)
function grao(g) {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(0,0,0,${r2(0.08, 0.35)})`;
    const s = r2(0.6, 1.8);
    g.fillRect(r2(0, CEL.w), r2(0, CEL.h), s, s);
  }
  g.restore();
}
function rotulo(g, kanji) {
  g.save();
  g.fillStyle = C.sumi;
  g.font = '800 30px "Shippori Mincho B1", serif';
  g.textAlign = 'right';
  g.fillText(kanji, CEL.w - 34, CEL.h - 30);
  g.fillStyle = C.laca;
  g.fillRect(CEL.w - 34 - 30 * kanji.length - 22, CEL.h - 52, 12, 12);
  g.restore();
}

// ---------------- carpa koi (vista de cima, subindo) ----------------
function koi(g, v) {
  const sx = v % 2 ? -1 : 1;
  g.save();
  g.translate(256, 330);
  g.scale(sx, 1);
  // água: redemoinhos atrás
  for (let k = 0; k < 5; k++) {
    const y = -230 + k * 110, x0 = k % 2 ? 60 : -180;
    pincel(g, [[x0, y], [x0 + 60, y - 18], [x0 + 120, y], [x0 + 110, y + 26], [x0 + 80, y + 14]], 6, { ini: 0.3, fim: 0.5 });
  }
  // espinha e largura do corpo
  const esp = suavizar([[0, -230], [26, -150], [22, -50], [-26, 50], [-20, 130], [20, 180]], 12);
  const perfil = (t) => (t < 0.08 ? 40 + t * 300 : 64 * (1 - Math.pow(Math.max(0, t - 0.25) / 0.75, 1.4)) + 12);
  const L = esp.length;
  const lado = (s) => esp.map((p, i) => {
    const a = esp[Math.max(0, i - 1)], b = esp[Math.min(L - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = perfil(i / (L - 1));
    return [p[0] - ty * w * s, p[1] + tx * w * s];
  });
  const esq = lado(1), dir = lado(-1);
  const corpoPts = [...esq, ...dir.reverse()];
  // nadadeiras peitorais
  const ex = esp[Math.floor(L * 0.26)];
  for (const s of [1, -1]) {
    const fin = [[ex[0] + 40 * s, ex[1] - 6], [ex[0] + 110 * s, ex[1] + 16], [ex[0] + 128 * s, ex[1] + 66], [ex[0] + 84 * s, ex[1] + 50], [ex[0] + 46 * s, ex[1] + 26]];
    forma(g, fin, C.papel);
    for (let r = 0; r < 4; r++) pincel(g, [[ex[0] + 46 * s, ex[1] + 4], [ex[0] + (80 + r * 12) * s, ex[1] + 18 + r * 9], [ex[0] + (100 + r * 9) * s, ex[1] + 34 + r * 9]], 2.4, { ini: 0.1, fim: 0.6 });
    contorno(g, fin, 4.5);
  }
  // cauda em véu
  const fim = esp[L - 1];
  for (const s of [1, -1]) {
    const cauda = [[fim[0], fim[1] - 10], [fim[0] + 40 * s, fim[1] + 30], [fim[0] + 110 * s, fim[1] + 40 + (v % 3) * 10], [fim[0] + 140 * s, fim[1] + 110], [fim[0] + 60 * s, fim[1] + 90], [fim[0] + 10 * s, fim[1] + 50]];
    forma(g, cauda, C.papel);
    g.save(); g.clip(forma(g, cauda)); pincel(g, [[fim[0] + 140 * s, fim[1] + 110], [fim[0] + 70 * s, fim[1] + 70]], 46, { cor: C.laca, ini: 0, fim: 0.6 }); g.restore();
    for (let r = 0; r < 5; r++) pincel(g, [[fim[0] + 8 * s, fim[1] + 20], [fim[0] + (50 + r * 14) * s, fim[1] + 46 + r * 6], [fim[0] + (90 + r * 10) * s, fim[1] + 70 + r * 8]], 2.2, { ini: 0.1, fim: 0.6 });
    contorno(g, cauda, 4.5);
  }
  // corpo: papel, manchas vermelhas, escamas
  const corpo = forma(g, corpoPts, C.papel, { n: 2 });
  g.save();
  g.clip(corpo);
  const manchas = v === 2 ? [0.12, 0.5] : [0.05, 0.36, 0.66];
  for (const m of manchas) {
    const c = esp[Math.floor(m * (L - 1))];
    forma(g, [[c[0] - 70, c[1] - 20], [c[0] - 10, c[1] - 50 - rnd() * 20], [c[0] + 60, c[1] - 10], [c[0] + 30, c[1] + 50 + rnd() * 30], [c[0] - 40, c[1] + 40]], C.laca);
  }
  // escamas: arcos em fileiras ao longo da espinha
  g.strokeStyle = 'rgba(28,22,20,0.75)';
  g.lineWidth = 1.7;
  for (let i = Math.floor(L * 0.14); i < L - 4; i += 3) {
    const p = esp[i], a = esp[i - 1], b = esp[i + 1];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const w = perfil(i / (L - 1));
    for (let j = -3; j <= 3; j++) {
      const off = (j + ((i / 3) % 2) * 0.5) * 17;
      if (Math.abs(off) > w - 6) continue;
      g.beginPath();
      g.arc(p[0] + nx * off, p[1] + ny * off, 9, ang - Math.PI / 2, ang + Math.PI / 2);
      g.stroke();
    }
  }
  g.restore();
  contorno(g, corpoPts, 5.5);
  // cabeça: guelras, olhos, barbilhões
  const h = esp[Math.floor(L * 0.15)];
  pincel(g, [[h[0] - 44, h[1] - 6], [h[0], h[1] + 10], [h[0] + 44, h[1] - 6]], 3.5);
  const ol = esp[4];
  for (const s of [1, -1]) {
    g.fillStyle = C.sumi; g.beginPath(); g.arc(ol[0] + 30 * s, ol[1], 7, 0, 7); g.fill();
    pincel(g, [[esp[0][0] + 12 * s, esp[0][1] + 8], [esp[0][0] + 40 * s, esp[0][1] - 20], [esp[0][0] + 50 * s, esp[0][1] - 52]], 3, { ini: 0.1, fim: 0.8 });
  }
  // pétalas caindo na água
  for (let k = 0; k < 3; k++) {
    const x = r2(-200, 200), y = r2(-260, 260);
    if (Math.abs(x) < 110) continue;
    forma(g, [[x, y - 12], [x + 12, y], [x, y + 14], [x - 12, y]], C.laca);
  }
  g.restore();
  rotulo(g, '鯉');
}

// ---------------- onda (crista que enrola, com sol vermelho e seigaiha) ----------------
function onda(g, v) {
  const sx = v % 2 ? -1 : 1;
  g.save();
  g.translate(256, 340);
  g.scale(sx, 1);
  // sol
  g.fillStyle = C.sumi;
  g.beginPath(); g.arc(130, -230, 70, 0, 7); g.fill();
  // a massa da onda: sobe pela direita e a crista tomba para a esquerda, como um capuz
  const costas = [[230, 330], [210, 120], [150, -60], [50, -180], [-60, -214], [-150, -186], [-206, -120], [-200, -60], [-160, -40]];
  const frente = [[-160, -40], [-120, -80], [-80, -100], [-40, -60], [-20, 40], [-60, 180], [-150, 330]];
  const massaPts = [...suavizar(costas, 10), ...suavizar(frente, 10)];
  const massa = new Path2D();
  massa.moveTo(...massaPts[0]);
  for (const q of massaPts) massa.lineTo(q[0], q[1]);
  massa.closePath();
  g.fillStyle = C.laca; g.fill(massa);
  // veios da água: curvas entre as costas e a frente, em papel
  g.save(); g.clip(massa);
  const A = suavizar(costas.slice(0, 6), 12), B = suavizar([[-150, 330], [-60, 180], [-20, 40], [-40, -60], [-80, -100], [-120, -80]], 12);
  for (let f = 0.14; f < 0.95; f += 0.12) {
    const linha = A.map((a, i) => { const b = B[Math.min(B.length - 1, i)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; });
    pincel(g, linha.filter((_, i) => i % 3 === 0), 3.4 + (1 - f) * 3, { cor: C.papel, ini: 0.1, fim: 0.3 });
  }
  g.restore();
  // o lábio da crista: faixa clara contornada, com garras de espuma caindo
  const labio = [[60, -170], [-40, -204], [-130, -184], [-186, -126], [-182, -70]];
  pincel(g, labio, 30, { cor: C.papel, ini: 0.25, fim: 0.15 });
  pincel(g, labio.map(([x, y]) => [x, y - 14]), 4, { ini: 0.2, fim: 0.1 });
  const Lb = suavizar(labio, 10);
  for (let k = 2; k < Lb.length - 2; k += 5) {
    const [x, y] = Lb[k];
    const dx = Lb[k + 1][0] - Lb[k - 1][0], dy = Lb[k + 1][1] - Lb[k - 1][1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l; // aponta para dentro do capuz
    const garra = [[x + nx * 8, y + ny * 8], [x + nx * 30 - dx / l * 6, y + ny * 30 - dy / l * 6], [x + nx * 42 + dx / l * 8, y + ny * 42 + dy / l * 8], [x + nx * 32 + dx / l * 18, y + ny * 32 + dy / l * 18]];
    pincel(g, garra, 6, { ini: 0.05, fim: 0.7 });
  }
  // contorno da massa
  pincel(g, costas, 6.5, { ini: 0.03, fim: 0.1 });
  pincel(g, frente, 5, { ini: 0.1, fim: 0.05 });
  // borrifo
  for (let k = 0; k < 16; k++) {
    g.fillStyle = C.sumi;
    g.beginPath(); g.arc(r2(-230, -60), r2(-120, 60), r2(2, 5), 0, 7); g.fill();
  }
  // seigaiha (ondas em leque) embaixo
  g.save();
  g.beginPath(); g.rect(-256, 200, 512, 160); g.clip();
  for (let row = 0; row < 4; row++) for (let col = -5; col <= 5; col++) {
    const cx = col * 64 + (row % 2) * 32, cy = 230 + row * 30;
    for (let r = 4; r >= 1; r--) {
      g.fillStyle = r === 4 ? C.papel : r % 2 ? C.papel : (v === 1 ? C.laca : C.papel);
      g.beginPath(); g.arc(cx, cy, r * 8, Math.PI, 0); g.fill();
      g.strokeStyle = C.sumi; g.lineWidth = 2; g.stroke();
    }
  }
  g.restore();
  g.restore();
  rotulo(g, '波');
}

// ---------------- peônia ----------------
function peonia(g, v) {
  g.save();
  g.translate(256, 300);
  g.rotate((v - 1) * 0.25);
  // folhas em blackwork
  for (const [ang, comp] of [[2.2, 200], [0.9, 180], [3.6, 170], [5.0, 150]]) {
    const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, py = ca;
    const base = [ca * 90, sa * 90];
    const folha = [base, [base[0] + ca * comp * 0.4 + px * 46, base[1] + sa * comp * 0.4 + py * 46], [base[0] + ca * comp * 0.7 + px * 20, base[1] + sa * comp * 0.7 + py * 20], [base[0] + ca * comp, base[1] + sa * comp], [base[0] + ca * comp * 0.7 - px * 26, base[1] + sa * comp * 0.7 - py * 26], [base[0] + ca * comp * 0.4 - px * 50, base[1] + sa * comp * 0.4 - py * 50]];
    forma(g, folha, C.sumi);
    pincel(g, [base, [base[0] + ca * comp * 0.9, base[1] + sa * comp * 0.9]], 3, { cor: C.papel, ini: 0.1, fim: 0.5 });
  }
  // anéis de pétalas: de fora para dentro
  const aneis = [[150, 9, 0.62], [116, 8, 0.7], [82, 7, 0.78], [50, 6, 0.9]];
  aneis.forEach(([R, n, larg], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.4 + v;
      const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
      const w = (R * larg * Math.PI) / n;
      const r0 = R * 0.35;
      const p = [[ca * r0, sa * r0], [ca * R * 0.7 + px * w, sa * R * 0.7 + py * w], [ca * R + px * w * 0.55, sa * R + py * w * 0.55],
        [ca * (R + 10) + px * w * 0.18, sa * (R + 10) + py * w * 0.18], [ca * (R - 2), sa * (R - 2)], [ca * (R + 10) - px * w * 0.18, sa * (R + 10) - py * w * 0.18],
        [ca * R - px * w * 0.55, sa * R - py * w * 0.55], [ca * R * 0.7 - px * w, sa * R * 0.7 - py * w]];
      const ptl = forma(g, p, k % 2 ? C.laca : C.laca);
      g.save(); g.clip(ptl);
      // base funda da pétala e veios
      g.fillStyle = C.prof; g.beginPath(); g.arc(0, 0, R * 0.62, 0, 7); g.fill();
      for (let r = -1; r <= 1; r++) pincel(g, [[ca * R * 0.5 + px * r * w * 0.3, sa * R * 0.5 + py * r * w * 0.3], [ca * R * 0.85 + px * r * w * 0.4, sa * R * 0.85 + py * r * w * 0.4]], 2, { cor: C.prof, ini: 0.1, fim: 0.5 });
      g.restore();
      contorno(g, p, 3.4);
    }
  });
  // miolo
  g.fillStyle = C.papel; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
  for (let i = 0; i < 14; i++) { const a = i * 0.45; g.fillStyle = C.sumi; g.beginPath(); g.arc(Math.cos(a) * 14, Math.sin(a) * 14, 3, 0, 7); g.fill(); }
  // vento
  for (let k = 0; k < 3; k++) pincel(g, [[-220, 220 + k * 28], [-80, 200 + k * 30], [60, 226 + k * 26], [200, 210 + k * 30]], 3, { ini: 0.3, fim: 0.4 });
  g.restore();
  rotulo(g, '牡丹');
}

// ---------------- hannya (máscara) ----------------
function hannya(g, v) {
  g.save();
  g.translate(256, 330);
  // cabelo atrás
  for (let k = 0; k < 16; k++) {
    const s = k % 2 ? 1 : -1, j = Math.floor(k / 2);
    pincel(g, [[s * (60 + j * 8), -160], [s * (140 + j * 10), -60 + j * 6], [s * (150 + j * 12), 100 + j * 14], [s * (110 + j * 16), 250 + j * 6]], 7, { ini: 0.2, fim: 0.5 });
  }
  // chifres grossos, abrindo para fora e para cima
  for (const s of [1, -1]) {
    const ch = [[s * 40, -150], [s * 110, -190], [s * 172, -250], [s * 186, -306], [s * 150, -262], [s * 90, -210], [s * 30, -170]];
    forma(g, ch, C.papel);
    for (let r = 0; r < 4; r++) pincel(g, [[s * (64 + r * 14), -176 - r * 22], [s * (84 + r * 14), -170 - r * 24]], 2.6, { ini: 0.2, fim: 0.3 });
    contorno(g, ch, 4.5);
  }
  // rosto (vermelho; a variante 1 é vermelho fundo)
  const rosto = [[0, -176], [90, -160], [150, -80], [156, 20], [120, 120], [60, 196], [0, 214], [-60, 196], [-120, 120], [-156, 20], [-150, -80], [-90, -160]];
  forma(g, rosto, v ? C.prof : C.laca);
  g.save(); g.clip(forma(g, rosto));
  // sombra chapada nas laterais e na testa
  for (const s of [1, -1]) forma(g, [[s * 160, -100], [s * 110, -40], [s * 104, 80], [s * 140, 160], [s * 200, 60]], v ? C.sumi : C.prof);
  g.restore();
  contorno(g, rosto, 6);
  // vincos de fúria entre as sobrancelhas (não rugas de velho)
  for (const s of [1, -1]) pincel(g, [[s * 6, -150], [s * 14, -110], [s * 6, -74]], 5, { ini: 0.2, fim: 0.4 });
  for (const s of [1, -1]) {
    // sobrancelha em chama, subindo
    forma(g, [[s * 14, -58], [s * 60, -96], [s * 122, -128], [s * 140, -150], [s * 132, -104], [s * 70, -72]], C.sumi);
    // olho grande, puxado, com íris clara e pupila pequena (olhar fixo)
    const olho = [[s * 22, -36], [s * 70, -70], [s * 132, -80], [s * 116, -38], [s * 62, -18]];
    forma(g, olho, C.papel);
    g.fillStyle = C.sumi; g.beginPath(); g.arc(s * 74, -50, 9, 0, 7); g.fill();
    pincel(g, [[s * 92, -66], [s * 120, -76]], 3, { cor: C.laca, ini: 0.3, fim: 0.3 });
    contorno(g, olho, 4.5);
    // narina em voluta
    pincel(g, [[s * 8, 0], [s * 30, 24], [s * 46, 16], [s * 36, 4], [s * 26, 12]], 4.5, { ini: 0.1, fim: 0.4 });
    // vincos da bochecha
    pincel(g, [[s * 56, 10], [s * 100, 50], [s * 122, 96]], 4, { ini: 0.2, fim: 0.5 });
  }
  // boca aberta de orelha a orelha, com presas
  const boca = [[-118, 64], [-60, 82], [0, 86], [60, 82], [118, 64], [96, 120], [50, 150], [0, 158], [-50, 150], [-96, 120]];
  forma(g, boca, C.sumi);
  g.save(); g.clip(forma(g, boca));
  forma(g, [[-70, 118], [0, 104], [70, 118], [40, 150], [-40, 150]], C.prof);
  g.fillStyle = C.papel;
  for (let i = -3; i <= 3; i++) g.fillRect(i * 24 - 10, 80, 20, 16);
  g.restore();
  for (const s of [1, -1]) {
    for (const [x, y, d] of [[62, 82, 1], [36, 152, -1]]) {
      const pr = [[s * (x - 10), y], [s * (x + 10), y], [s * x, y + d * 54]];
      g.fillStyle = C.papel; g.beginPath(); g.moveTo(...pr[0]); g.lineTo(...pr[1]); g.lineTo(...pr[2]); g.closePath(); g.fill();
      g.strokeStyle = C.sumi; g.lineWidth = 2.6; g.stroke();
    }
  }
  contorno(g, boca, 4.5);
  g.restore();
  rotulo(g, '般若');
}

// ---------------- tigre (cabeça de frente, rugindo, sobre disco) ----------------
// regra: nada de cara redonda e olhos de desenho infantil. Orelhas deitadas, olhos estreitos e
// inclinados, vincos de fúria no focinho, boca escancarada com presas longas.
function tigre(g, v) {
  g.save();
  g.translate(256, 330);
  g.fillStyle = v ? C.sumi : C.laca;
  g.beginPath(); g.arc(0, -10, 214, 0, 7); g.fill();
  // vento em voluta sobre o disco
  for (const s of [1, -1]) pincel(g, [[s * 236, 176], [s * 150, 196], [s * 118, 156], [s * 160, 134], [s * 178, 158]], 9, { ini: 0.1, fim: 0.3, cor: C.papel });
  // orelhas deitadas para trás
  for (const s of [1, -1]) {
    const o = [[s * 96, -118], [s * 160, -150], [s * 204, -128], [s * 170, -84]];
    forma(g, o, C.papel); forma(g, [[s * 120, -118], [s * 162, -136], [s * 186, -122], [s * 160, -100]], C.sumi);
    contorno(g, o, 4.5);
  }
  // cabeça larga, juba em pontas nas bochechas, queixo aberto pelo rugido
  const cab = [[0, -138], [80, -134], [140, -100], [180, -40], [222, -8], [188, 22], [226, 62], [180, 82], [204, 128], [140, 130], [130, 182], [70, 214], [0, 226], [-70, 214], [-130, 182], [-140, 130], [-204, 128], [-180, 82], [-226, 62], [-188, 22], [-222, -8], [-180, -40], [-140, -100], [-80, -134]];
  forma(g, cab, C.papel, { n: 4 });
  g.save(); g.clip(forma(g, cab, null, { n: 4 }));
  // máscara clara do focinho e listras grossas, em ponta
  const listras = [[[-10, -136], [-4, -100], [-14, -70]], [[-44, -134], [-30, -96], [-44, -66]], [[-88, -122], [-64, -94], [-72, -64]], [[-128, -100], [-104, -70], [-112, -40]],
    [[-224, -10], [-160, 0], [-120, 14]], [[-226, 50], [-168, 56], [-130, 62]], [[-200, 120], [-150, 110], [-120, 112]], [[-150, 176], [-116, 150], [-96, 140]]];
  for (const l of listras) { pincel(g, l, 22, { ini: 0.03, fim: 0.75 }); pincel(g, espelho(l), 22, { ini: 0.03, fim: 0.75 }); }
  g.restore();
  contorno(g, cab, 5.5, C.sumi);
  for (const s of [1, -1]) {
    // sobrancelha franzida e olho estreito, bem inclinado
    forma(g, [[s * 10, -62], [s * 64, -92], [s * 128, -84], [s * 120, -70], [s * 62, -74]], C.sumi);
    const o = [[s * 26, -40], [s * 70, -66], [s * 118, -62], [s * 94, -42], [s * 50, -32]];
    forma(g, o, C.laca);
    g.fillStyle = C.sumi; g.beginPath(); g.ellipse(s * 72, -50, 4, 11, 0, 0, 7); g.fill();
    contorno(g, o, 4.5);
    // vincos de fúria no focinho
    for (let k = 0; k < 3; k++) pincel(g, [[s * (14 + k * 10), -20 + k * 4], [s * (34 + k * 12), -6 + k * 6], [s * (42 + k * 14), 6 + k * 8]], 3.4, { ini: 0.2, fim: 0.5 });
    // bigodes
    for (let k = 0; k < 3; k++) pincel(g, [[s * 70, 40 + k * 9], [s * 140, 26 + k * 18], [s * 210, 18 + k * 30]], 2.2, { ini: 0.05, fim: 0.8 });
  }
  // nariz
  forma(g, [[-30, -6], [30, -6], [12, 18], [0, 24], [-12, 18]], C.sumi);
  // boca escancarada: lábio superior em M, presas longas
  const boca = [[-92, 40], [-40, 30], [0, 44], [40, 30], [92, 40], [80, 120], [40, 186], [0, 196], [-40, 186], [-80, 120]];
  forma(g, boca, C.prof);
  g.save(); g.clip(forma(g, boca)); forma(g, [[-50, 150], [0, 126], [50, 150], [30, 196], [-30, 196]], C.laca); g.restore();
  for (const s of [1, -1]) {
    for (const [x, y, d, l] of [[70, 40, 1, 64], [44, 186, -1, 46]]) {
      g.fillStyle = C.papel; g.beginPath(); g.moveTo(s * (x - 12), y); g.lineTo(s * (x + 10), y); g.lineTo(s * (x - 4), y + d * l); g.closePath(); g.fill();
      g.strokeStyle = C.sumi; g.lineWidth = 2.6; g.stroke();
    }
  }
  contorno(g, boca, 5);
  g.restore();
  rotulo(g, '虎');
}

export const MOTIVOS = { koi, onda, peonia, hannya, tigre };

// desenha um motivo numa célula (fundo transparente; o papel é posto pela folha)
export function desenharMotivo(g, x, y, nome, variante) {
  semente = 11 + variante * 97 + nome.length * 13;
  g.save();
  g.translate(x, y);
  g.beginPath(); g.rect(0, 0, CEL.w, CEL.h); g.clip();
  MOTIVOS[nome](g, variante);
  // grão só nesta célula
  const tmp = document.createElement('canvas');
  tmp.width = CEL.w; tmp.height = CEL.h;
  const t = tmp.getContext('2d');
  t.drawImage(g.canvas, x, y, CEL.w, CEL.h, 0, 0, CEL.w, CEL.h);
  grao(t);
  g.clearRect(0, 0, CEL.w, CEL.h);
  g.drawImage(tmp, 0, 0);
  g.restore();
}
