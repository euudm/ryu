import { pincel, forma, C } from './three/desenhos.js';
import { CATALOGO, reais } from './three/parede.js';
import { LOCAIS, TAMANHOS } from './three/manequim.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const zap = (texto) => 'https://wa.me/?text=' + encodeURIComponent(texto);

// ---------- retratos a pincel (perfil em sumi, ensō vermelho atrás) ----------
function retrato(cv, tipo) {
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  // ensō: o círculo de um gesto só, aberto
  const ens = [];
  for (let i = 0; i <= 22; i++) { const a = -1.2 + i * 0.27; ens.push([186 + Math.cos(a) * 132, 196 + Math.sin(a) * 132]); }
  pincel(g, ens, 20, { cor: C.laca, ini: 0.05, fim: 0.35, rugo: 0.3 });
  // perfil (olhando para a direita)
  const perfil = [[56, 440], [80, 372], [138, 318], [144, 250], [130, 176], [166, 104], [236, 98], [262, 148], [270, 170], [286, 196], [268, 204], [276, 218], [264, 228], [266, 252], [234, 266], [224, 304], [236, 336], [306, 384], [330, 440]];
  forma(g, perfil, C.sumi, { n: 6 });
  if (tipo === 0) {
    // coque alto preso com um grampo vermelho
    forma(g, [[150, 128], [134, 86], [160, 58], [200, 66], [206, 104], [176, 120]], C.sumi);
    pincel(g, [[120, 70], [168, 92], [222, 108]], 6, { cor: C.laca, ini: 0.1, fim: 0.2 });
  } else if (tipo === 1) {
    // cabelo curto com topete e barba rente
    forma(g, [[150, 120], [160, 84], [214, 72], [252, 92], [246, 118], [196, 106]], C.sumi);
    forma(g, [[232, 236], [262, 246], [270, 262], [248, 284], [222, 292], [214, 262]], C.sumi);
    pincel(g, [[150, 210], [166, 206], [172, 222]], 3, { cor: C.papel, ini: 0.2, fim: 0.3 }); // orelha
  } else {
    // cabelo longo caindo nas costas, franja reta
    forma(g, [[140, 120], [176, 86], [240, 96], [250, 128], [226, 124], [180, 150], [150, 260], [120, 380], [70, 420], [96, 300]], C.sumi);
  }
  // o olho: um traço só, em papel
  pincel(g, [[234, 150], [246, 146], [254, 150]], 3, { cor: C.papel, ini: 0.3, fim: 0.3 });
}

// ---------- 04 · monte a sua ----------
const BASE = { dragao: [8, 12], koi: [5, 7], onda: [4, 6], peonia: [3, 5], tigre: [6, 9] };
const NOME = { dragao: 'Dragão', koi: 'Carpa', onda: 'Onda', peonia: 'Peônia', tigre: 'Tigre' };
const CELULA = {
  dragao: 0,
  koi: CATALOGO.find((d) => d.motivo === 'koi').id,
  onda: CATALOGO.find((d) => d.motivo === 'onda').id,
  peonia: CATALOGO.find((d) => d.motivo === 'peonia').id,
  tigre: CATALOGO.find((d) => d.motivo === 'tigre').id,
};
const POR_HORA = 380;
const arred = (v) => Math.max(600, Math.round(v / 50) * 50);

export function iniciarSecoes() {
  $$('.js-retrato').forEach((cv) => retrato(cv, +cv.dataset.tipo));

  // lista acessível da parede
  const lista = $('.js-lista-flash');
  lista.innerHTML = CATALOGO.map((d) => `<li>${d.nome}: ${d.tam}, ${d.horas[0]} a ${d.horas[1]} horas, ${d.precoTxt}</li>`).join('');

  // WhatsApp geral (sem número: cliente fictício)
  const geral = zap('Olá, RYŪ! Quero marcar a primeira conversa no ateliê.');
  $$('.js-zap, .js-zap-flutua').forEach((a) => { a.href = geral; });

  // configurador
  const form = $('.js-monte');
  const monte = { desenho: 'dragao', local: 'antebraco', tamanho: 'M', cor: 'vermelho', celula: 0, desde: 0, mudou: true };
  function calcular() {
    const f = new FormData(form);
    monte.desenho = f.get('desenho'); monte.local = f.get('local'); monte.tamanho = f.get('tamanho'); monte.cor = f.get('cor');
    monte.celula = CELULA[monte.desenho];
    monte.mudou = true;
    const [b0, b1] = BASE[monte.desenho];
    const k = LOCAIS[monte.local].fator * TAMANHOS[monte.tamanho].horas * (monte.cor === 'vermelho' ? 1.15 : 1);
    const a = Math.max(2, Math.round(b0 * k)), b = Math.max(a + 1, Math.round(b1 * k));
    const sess = Math.ceil(b / 5);
    $('.js-est-horas').textContent = `${a} a ${b} horas`;
    $('.js-est-preco').textContent = `${reais(arred(a * POR_HORA))} a ${reais(arred(b * POR_HORA))}`;
    $('.js-est-obs').textContent = `${sess === 1 ? 'Em 1 sessão' : `Em ${sess} sessões`}. O valor final sai depois da conversa e do desenho pronto.`;
    const corTxt = monte.cor === 'vermelho' ? 'sumi e vermelho' : 'só sumi';
    const tamTxt = TAMANHOS[monte.tamanho].nome;
    $('.js-zap-monte').href = zap(`Olá, RYŪ! Montei no site: ${NOME[monte.desenho]} ${LOCAIS[monte.local].onde}, tamanho ${tamTxt}, ${corTxt}. A estimativa deu ${a} a ${b} horas. Quero agendar uma conversa.`);
  }
  form.addEventListener('change', calcular);
  calcular();

  // ficha da parede
  const ficha = $('.js-ficha');
  function mostrarFicha(id, x, y) {
    const d = CATALOGO[id];
    ficha.innerHTML = `<b>${d.nome}</b><dl><dt>Tamanho</dt><dd>${d.tam}</dd><dt>Horas</dt><dd>${d.horas[0]} a ${d.horas[1]} h</dd><dt>Valor</dt><dd class="preco">${d.precoTxt}</dd></dl>`;
    const w = ficha.offsetWidth, h = ficha.offsetHeight;
    const px = Math.min(innerWidth - w - 12, Math.max(12, x + 18));
    const py = Math.min(innerHeight - h - 12, Math.max(70, y - h - 14));
    ficha.style.transform = `translate(${px}px, ${py}px)`;
    ficha.classList.add('ve');
  }
  const esconderFicha = () => ficha.classList.remove('ve');
  if (matchMedia('(hover: none)').matches) $('.js-dica-flash').textContent = 'Desenhos do ateliê, prontos para virar pele. Toque numa folha para ver tamanho, horas e valor.';

  // o carimbo fecha a página quando a visita aparece
  const selo = $('.js-selo');
  new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) selo.classList.add('carimba'); }), { threshold: 0.6 }).observe($('.rodape'));

  return { monte, mostrarFicha, esconderFicha };
}
