/* Dudoo Web — LEVANTAMENTO: regras do TRAÇO com a caneta (07/12/2026). Só contas, sem tela (testado por tests/test_levantamento_traco.py); quem usa é o levantamentodesenho.js.
   Amostra = { x, y, t, p } em px de tela, ms e pressão. Distâncias sempre em px: valem em qualquer zoom. */
"use strict";

const LEV_TRACO = {
  janela: 700,          // ms de amostras guardadas
  parado: 90,           // ms no mesmo lugar para valer como "ponta mirada"
  raioParado: 6,        // px
  levantada: 150,       // ms: o que acontece depois da mira, dentro disso, é o tranco de levantar a caneta
  tranco: 45,           // px: até onde o tranco pode ir
  pressaoBaixa: 0.5,    // fração da pressão normal do traço (corte do fim, ao soltar)
  saindo: 0.25,         // durante o traço: só ignora a amostra quando a pressão despenca assim (na quina a mão alivia, e a linha tem de continuar)
  virar: 28,            // px desviando da direção do trecho para nascer um canto
  trecho: 30,           // px mínimos de um trecho antes de poder virar
  sairGraus: 30,        // encaixe reto: só sai do eixo com desvio de ângulo...
  sairPx: 24,           // ...E afastamento do eixo (parede curta quase não muda de ângulo por tremor)
  travarPx: 40,         // comprimento a partir do qual o eixo fica preso
  ponta: 30,            // px: começar o arrasto perto de uma ponta livre continua o contorno dela
  palma: 400,           // ms depois de levantar a caneta em que o toque da mão é ignorado
};

const levTracoMediana = (v) => { const o = v.slice().sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : 0; };
const levTracoDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function levTracoAmostra(lista, s) {
  lista.push(s);
  while (lista.length > 2 && s.t - lista[1].t > LEV_TRACO.janela) lista.shift();
  return lista;
}

// a caneta está saindo do vidro: a pressão despencou em relação ao próprio traço (a coordenada destas amostras não é confiável)
function levTracoSaindo(lista, p) {
  if (!(p >= 0) || lista.length < 4) return false;
  const ref = levTracoMediana(lista.map((s) => s.p).filter((v) => v > 0));
  return ref > 0 && p < ref * LEV_TRACO.saindo;
}

// Onde o traço termina de verdade. `fim` = o pointerup, que só vale se não destoar.
function levTracoFinal(lista, fim) {
  if (!lista.length) return { x: fim.x, y: fim.y };
  // 1) mirou (ficou parado) e logo levantou: vale onde estava parado, não o tranco
  for (let j = lista.length - 1; j >= 0; j--) {
    const saiu = j === lista.length - 1 ? fim.t : lista[j + 1].t;
    if (fim.t - saiu > LEV_TRACO.levantada) break;
    let i = j; while (i > 0 && levTracoDist(lista[i - 1], lista[j]) <= LEV_TRACO.raioParado) i--;
    if (saiu - lista[i].t < LEV_TRACO.parado) continue;
    if (lista.slice(j + 1).some((s) => levTracoDist(s, lista[j]) > LEV_TRACO.tranco)) break;
    if (i === 0 && j < lista.length - 1) break;                     // parado só no começo do traço: não é mira de chegada
    const grupo = lista.slice(i, j + 1);
    return { x: levTracoMediana(grupo.map((s) => s.x)), y: levTracoMediana(grupo.map((s) => s.y)) };
  }
  // 2) levantou em movimento: descarta o fim sem pressão e o salto isolado das últimas amostras
  const v = lista.slice(), ref = levTracoMediana(v.map((s) => s.p).filter((p) => p > 0));
  while (v.length > 1 && ref > 0 && v[v.length - 1].p < ref * LEV_TRACO.pressaoBaixa) v.pop();
  for (let k = 0; k < 2 && v.length >= 3; k++) {
    const passo = levTracoDist(v[v.length - 1], v[v.length - 2]), antes = levTracoDist(v[v.length - 2], v[v.length - 3]);
    if (passo <= Math.max(12, antes * 3)) break;
    v.pop();
  }
  const u = v[v.length - 1];
  return levTracoDist(u, fim) <= 4 ? { x: fim.x, y: fim.y } : { x: u.x, y: u.y };
}

// Ortogonal: SEMPRE num eixo de 0/45/90, com histerese. `estado.trava` guarda o eixo do traço; dx/dy em px de tela.
function levTracoEixo(estado, dx, dy) {
  const l = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI, perto = Math.round(ang / 45) * 45;
  const atual = estado.trava;
  if (atual != null) {
    const dif = Math.abs(((ang - atual) % 360 + 540) % 360 - 180), afast = dif >= 90 ? l : l * Math.sin(dif * Math.PI / 180);
    if (dif <= LEV_TRACO.sairGraus || afast <= LEV_TRACO.sairPx) return atual;
  }
  if (l >= LEV_TRACO.travarPx || atual != null) estado.trava = perto;
  return perto;
}

// Etiqueta da medida: longe da ponta da caneta, fora da mão (abaixo e à direita da ponta) e sem cobrir a linha. Devolve o CENTRO.
function levTracoRotulo(a, b, w, h, esp, tela) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  let nx = -dy / l, ny = dx / l; if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }       // normal para cima (parede em pé: para a esquerda)
  const afast = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + esp / 2 + 14, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const opcoes = [[mx + nx * afast, my + ny * afast], [mx, Math.min(a.y, b.y) - esp / 2 - 56], [b.x - w / 2 - 70, b.y - 60], [b.x, b.y - 96], [b.x + w / 2 + 70, b.y - 70]];
  const caixa = ([x, y]) => [Math.max(w / 2 + 4, Math.min(tela.w - w / 2 - 4, x)), Math.max(h / 2 + 4, Math.min(tela.h - h / 2 - 4, y))];
  const serve = ([x, y]) => {
    if (Math.hypot(Math.max(0, Math.abs(b.x - x) - w / 2), Math.max(0, Math.abs(b.y - y) - h / 2)) < 36) return false;
    if (x > b.x && y > b.y) return false;
    for (let k = 0; k <= 40; k++) { const px = a.x + dx * k / 40, py = a.y + dy * k / 40; if (Math.abs(px - x) < w / 2 + esp / 2 && Math.abs(py - y) < h / 2 + esp / 2) return false; }
    return true;
  };
  const achada = opcoes.map(caixa).find(serve) || caixa([tela.w / 2, h]);
  return { x: achada[0], y: achada[1] };
}

// Parede em planta (só visual): distância da face até o miolo, em px. ~25% da espessura de cada lado (miolo ~50%), com pelo menos ~2,5 px de branco; 0 = fina demais, traço cheio.
function levPocheFaixa(esp) { return esp < 7 ? 0 : Math.min(Math.max(esp * 0.25, 3.9), (esp - 2) / 2); }

// índice da ponta livre ("ini" | "fim") perto do toque; empate fica com a ponta ativa
function levTracoPonta(cantos, w, esc, ativa) {
  const n = cantos.length; if (!n) return null;
  const d = (c) => Math.hypot(c[0] - w[0], c[1] - w[1]) * esc, di = d(cantos[0]), df = d(cantos[n - 1]);
  if (Math.min(di, df) > LEV_TRACO.ponta) return null;
  if (n < 2) return "fim";
  if (Math.abs(di - df) < 1) return ativa === "ini" ? "ini" : "fim";
  return di < df ? "ini" : "fim";
}

// Quinas sem levantar a caneta (várias no mesmo traço). Olha só o rastro da caneta (px de tela): a direção do trecho atual e o ponto mais avançado nela.
// Enquanto o passo desde esse ponto segue a direção (até 45 graus), ele avança junto (reta inclinada ou tremida não vira quina). Quando o passo desvia de 45 a 135 graus por mais de `LEV_TRACO.virar` px,
// nasce o canto onde o trecho chegou mais longe (canto arredondado da mão vale) e o trecho seguinte começa livre, sem o eixo anterior. Voltar para trás só encurta.
// `g.q` guarda o estado; ax/ay = onde a caneta encostou. Devolve null ou { x, y (canto, em px), ang (graus do trecho que terminou), comp }.
function levTracoVirada(g, x, y, ax, ay, livre) {
  const q = g.q || (g.q = { ax, ay, tx: ax, ty: ay, d: null, max: 0, e: {} });
  const direcao = () => { const dx = q.tx - q.ax, dy = q.ty - q.ay; return livre ? Math.atan2(dy, dx) * 180 / Math.PI : levTracoEixo(q.e, dx, dy); };
  const proj = (px, py) => { const r = q.d * Math.PI / 180; return (px - q.ax) * Math.cos(r) + (py - q.ay) * Math.sin(r); };
  const avancar = () => { q.tx = x; q.ty = y; q.d = direcao(); q.max = Math.max(q.max, proj(x, y)); return null; };
  if (q.d == null) return Math.hypot(x - q.ax, y - q.ay) < LEV_TRACO.trecho ? null : avancar();
  const ux = x - q.tx, uy = y - q.ty, dist = Math.hypot(ux, uy), r = q.d * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  if (!dist) return null;
  const segue = (ux * c + uy * s) / dist;
  if (segue > 0.707) return avancar();
  if (segue < -0.707) { if (dist > 6) { q.tx = x; q.ty = y; q.max = proj(x, y); } return null; }
  q.max = Math.max(q.max, proj(x, y));
  if (dist < LEV_TRACO.virar || q.max < LEV_TRACO.trecho) return null;
  const falta = q.max - proj(q.tx, q.ty), canto = { x: q.tx + c * falta, y: q.ty + s * falta, ang: q.d, comp: q.max };
  g.q = { ax: canto.x, ay: canto.y, tx: canto.x, ty: canto.y, d: null, max: 0, e: {} };
  return canto;
}
