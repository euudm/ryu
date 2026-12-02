import * as THREE from 'three';
import { OLHO_GLSL } from './abertura.js';

// Os dois olhos presos à cabeça (quando o dragão sai do papel e vira de frente).
// Mesmo desenho do olho da tela: q.x = para trás (rumo à orelha), q.y = para cima.
const CANTOS = [[-1.25, -0.8], [1.6, -0.8], [1.6, 1.0], [-1.25, 1.0]];

export function criarOlhos(estado, dragao) {
  const pos = new Float32Array(8 * 3), q = new Float32Array(8 * 2);
  for (let l = 0; l < 2; l++) CANTOS.forEach(([x, y], i) => { q[(l * 4 + i) * 2] = x; q[(l * 4 + i) * 2 + 1] = y; });
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aQ', new THREE.BufferAttribute(q, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const u = { uAbre: { value: 1 }, uVis: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...estado, ...u },
    vertexShader: 'attribute vec2 aQ; varying vec2 vQ; void main(){ vQ = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 cPapel, cLaca, cProfundo, cSumi; uniform float uAbre, uVis; varying vec2 vQ;
      ${OLHO_GLSL}
      void main(){ vec4 o = desenhaOlho(vQ, uAbre, 1.0); float a = o.a * uVis; if (a < 0.02) discard; gl_FragColor = vec4(o.rgb, a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const malha = new THREE.Mesh(geo, mat);
  malha.frustumCulled = false;
  malha.renderOrder = 6;

  const c = new THREE.Vector3(), tras = new THREE.Vector3(), cima = new THREE.Vector3(), n = new THREE.Vector3();
  // giro: 0 = olho de perfil (como no papel); ~0,6 rad = vira para a frente, para encarar a câmera
  function atualizar(giro = 0) {
    const cab = dragao.cabeca, tam = 0.088 * dragao.escalaCabeca * (1 + 0.15 * giro / 0.6);
    for (let l = 0; l < 2; l++) {
      const lado = l === 0 ? 1 : -1;
      // normal do olho: do lado da cabeça, inclinada para a frente
      n.copy(cab.z).multiplyScalar(lado * Math.cos(giro)).addScaledVector(cab.x, Math.sin(giro));
      tras.copy(cab.x).negate().addScaledVector(n, Math.sin(giro)).normalize().multiplyScalar(tam);
      cima.copy(cab.y).multiplyScalar(tam);
      dragao.olho(lado, c).addScaledVector(n, 0.02 * dragao.escalaCabeca * giro / 0.6);
      CANTOS.forEach(([x, y], i) => {
        const k = (l * 4 + i) * 3;
        pos[k] = c.x + tras.x * x + cima.x * y;
        pos[k + 1] = c.y + tras.y * x + cima.y * y;
        pos[k + 2] = c.z + tras.z * x + cima.z * y;
      });
    }
    aPos.needsUpdate = true;
  }
  return { malha, u, atualizar };
}
