# RYŪ · ateliê de tatuagem oriental (fictício)

Site imersivo de um ateliê de tatuagem inventado na Liberdade, em São Paulo, feito como peça de portfólio. A ideia em uma frase: **toda tatuagem começa como um traço no papel; a rolagem mostra um dragão nascer na folha (rascunho, contorno, sombra, cor), ganhar vida, sair do papel e tomar a tela. No fim, o visitante monta a dele.**

| Seção | O que acontece |
|---|---|
| Entrada | Uma pincelada vermelha cruza a folha e a tinta corre pelas fibras. Dela nasce um olho em sumi, que se abre. O carimbo 龍 bate no canto e o título entra. |
| 01 · Do papel à pele | O olho vai até a cabeça do dragão. Rascunho a lápis tremido, linha sumi, sombra em aguada e vermelho entrando escama por escama. Ele descola da folha (com sombra projetada), se desenrola como cobra, nada em anel ao redor da câmera e solta um sopro de fogo em estilo anime: o fundo vira vermelho profundo. Contador "hora X de 12". |
| 02 · Flash | O dragão se enrola de volta e vira uma folha numa parede de 24 desenhos. A câmera corre pela parede; o mouse (ou o toque) mostra tamanho, horas e valor. |
| 03 · Artistas | Três tatuadores, cada um com um retrato a pincel e o mesmo dragão no seu estilo (tradicional, neo-oriental e blackwork), girando em 3D. |
| 04 · Monte a sua | Desenho, lugar do corpo, tamanho e cor. Um manequim 3D mostra o desenho projetado na pele, o site estima horas e valor, e o botão abre o WhatsApp com o pedido escrito. |
| 05 · Cuidados | Dia 1, 3, 7, 14 e 30: o dragão no antebraço vai cicatrizando com a rolagem (vermelhidão, pomada, casquinha, leitoso, nítido). |
| 06 · Visita | Endereço inventado, horário, perguntas frequentes e o carimbo fechando a página. |

## Técnica

- **Um dragão, uma malha.** O corpo é um tubo ao longo de um trilho (transporte paralelo para o ventre não girar) com a crista em serra no raio. A cabeça e a mandíbula são esculpidas por SDF e viram malha por *surface nets*. Chifres, crina, bigodes, patas e tufos são peças presas a pontos do corpo. Tudo é uma geometria dinâmica recalculada na CPU.
- **Um shader, quatro etapas.** `uRascunho`, `uContorno`, `uSombra` e `uCor` (de 0 a 1) controlam o mesmo material. O contorno é uma casca invertida expandida em pixels de tela; o lápis são duas cascas tremidas que "fervem". As escamas, as placas do ventre e as zonas da cabeça (campos contínuos, para a linha sair limpa) são desenhadas no shader.
- **A cobra se desenrola sozinha.** O voo é um trilho emendado na frente da cabeça; o corpo segue exatamente o mesmo caminho, então sai da folha a partir da cabeça, com a cauda por último.
- **Fogo e trocas de seção em 2D.** O sopro (línguas de chama chapadas com ruído pela direção, sem emenda), a pincelada da entrada e a pincelada que troca bege e vermelho são uma camada de tela por cima da cena.
- **Parede de flash.** Os dragões das folhas são o próprio dragão 3D renderizado em 3 poses e 3 estilos para um atlas; carpa, onda, peônia, hannya e tigre são desenhados a pincel em canvas (largura variável e grão de tinta). As folhas são um `InstancedMesh` com papel, fita e curvatura no shader.
- **Manequim.** Esculpido por SDF; o desenho escolhido é projetado (plano ou cilindro) no shader, e a cicatrização é feita lá também.
- **Janelas 3D nas seções.** Os dragões dos artistas e o manequim são desenhados no mesmo canvas, cada um com a sua câmera, no retângulo do elemento HTML (viewport + scissor).

Stack: Vite, Three.js e Lenis (rolagem própria com lerp, sem GSAP). Fontes: Shippori Mincho B1, Spectral e Zen Kaku Gothic New.

## Rodar

```bash
npm install
npm run dev      # http://localhost:5229
npm run build    # gera dist/
```

`?foto` congela o tempo e expõe `window.__foto({ tt, fogo })` para capturas.

Projeto conceitual · cliente fictício. Nomes, endereço e valores são inventados.
