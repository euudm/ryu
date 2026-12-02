// Textura de papel washi: fibras longas e finas, quase invisíveis, num ladrilho sem emenda.
export function gerarFibra(tam = 640) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  let semente = 11;
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  // grão fino
  const img = g.createImageData(tam, tam);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd();
    img.data[i] = 150; img.data[i + 1] = 128; img.data[i + 2] = 96;
    img.data[i + 3] = v > 0.5 ? (v - 0.5) * 22 : 0;
  }
  g.putImageData(img, 0, 0);
  // fibras: traços curvos, desenhados 9 vezes deslocados para o ladrilho fechar
  const fibras = [];
  for (let i = 0; i < 520; i++) {
    const x = rnd() * tam, y = rnd() * tam, a = rnd() * Math.PI * 2, L = 12 + rnd() * rnd() * 90;
    const curva = (rnd() - 0.5) * L * 0.6;
    const claro = rnd() < 0.35;
    fibras.push({ x, y, a, L, curva, w: 0.4 + rnd() * 0.9, cor: claro ? `rgba(250,245,234,${0.35 + rnd() * 0.35})` : `rgba(176,152,112,${0.08 + rnd() * 0.16})` });
  }
  for (const f of fibras) {
    g.strokeStyle = f.cor; g.lineWidth = f.w; g.lineCap = 'round';
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const x0 = f.x + ox * tam, y0 = f.y + oy * tam;
      const x1 = x0 + Math.cos(f.a) * f.L, y1 = y0 + Math.sin(f.a) * f.L;
      const mx = (x0 + x1) / 2 - Math.sin(f.a) * f.curva, my = (y0 + y1) / 2 + Math.cos(f.a) * f.curva;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    }
  }
  return new Promise((ok) => c.toBlob((b) => ok(URL.createObjectURL(b)), 'image/png'));
}
