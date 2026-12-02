// Primitivas de SDF e um "surface nets" simples: transforma uma função de distância
// numa malha fechada e orgânica (a cabeça e a mandíbula do dragão nascem daqui).

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function smin(a, b, k) {
  const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
}
export const smax = (a, b, k) => -smin(-a, -b, k);

export function elipsoide(x, y, z, rx, ry, rz) {
  // aproximação boa de distância para elipsoide
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

export function cone(px, py, pz, a, b, ra, rb) {
  // cone arredondado entre os pontos a e b, raios ra e rb
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const L2 = bax * bax + bay * bay + baz * baz;
  const h = clamp((pax * bax + pay * bay + paz * baz) / L2, 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.hypot(dx, dy, dz) - (ra + (rb - ra) * h);
}

export function caixa(x, y, z, hx, hy, hz) {
  const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
}

// sdf(x,y,z) -> distância; zona(x,y,z) -> número por vértice (região de cor/linha)
export function malhaSDF(sdf, zona, min, max, passo) {
  const nx = Math.ceil((max[0] - min[0]) / passo) + 1;
  const ny = Math.ceil((max[1] - min[1]) / passo) + 1;
  const nz = Math.ceil((max[2] - min[2]) / passo) + 1;
  const campo = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    campo[id(i, j, k)] = sdf(min[0] + i * passo, min[1] + j * passo, min[2] + k * passo);
  }
  const vert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const cantos = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const arestas = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = campo[id(i + cantos[c][0], j + cantos[c][1], k + cantos[c][2])];
      if (v[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of arestas) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += cantos[a][0] + (cantos[b][0] - cantos[a][0]) * t;
      sy += cantos[a][1] + (cantos[b][1] - cantos[a][1]) * t;
      sz += cantos[a][2] + (cantos[b][2] - cantos[a][2]) * t;
      n++;
    }
    vert[cid(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * passo, min[1] + (j + sy / n) * passo, min[2] + (k + sz / n) * passo);
  }
  const idx = [];
  const quad = (a, b, c, d, inv) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (inv) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = campo[id(i, j, k)] < 0, b = campo[id(i + 1, j, k)] < 0;
    if (a === b) continue;
    quad(vert[cid(i, j - 1, k - 1)], vert[cid(i, j, k - 1)], vert[cid(i, j, k)], vert[cid(i, j - 1, k)], !a);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = campo[id(i, j, k)] < 0, b = campo[id(i, j + 1, k)] < 0;
    if (a === b) continue;
    quad(vert[cid(i - 1, j, k - 1)], vert[cid(i - 1, j, k)], vert[cid(i, j, k)], vert[cid(i, j, k - 1)], !a);
  }
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = campo[id(i, j, k)] < 0, b = campo[id(i, j, k + 1)] < 0;
    if (a === b) continue;
    quad(vert[cid(i - 1, j - 1, k)], vert[cid(i, j - 1, k)], vert[cid(i, j, k)], vert[cid(i - 1, j, k)], !a);
  }
  // normais pelo gradiente do campo; zona avaliada no vértice
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), zon = new Float32Array(n * 3);
  const e = passo * 0.5;
  for (let q = 0; q < n; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z);
    let gy = sdf(x, y + e, z) - sdf(x, y - e, z);
    let gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    nor[q * 3] = gx / l; nor[q * 3 + 1] = gy / l; nor[q * 3 + 2] = gz / l;
    if (zona) { const zz = zona(x, y, z); zon[q * 3] = zz[0]; zon[q * 3 + 1] = zz[1]; zon[q * 3 + 2] = zz[2]; }
  }
  return { pos: new Float32Array(pos), nor, zon, idx };
}
