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
  troca: 10,            // custo (px) de trocar de sentido na leitura do traço inteiro
  rdp: 14,              // px de folga da simplificação em Ângulo livre
  degrau: 24,           // px: parede do meio menor que isso não existe...
  toco: 30,             // px: ...e a do começo/fim (ganchinho, toco) também não
  minimo: 24,           // px: arrasto menor que isso não é parede
  passo: 3,             // px entre os pontos do traço reamostrado (menor com zoom afastado: um dente de 10 cm tem poucos pixels)
  jan: 6,               // amostras (de 3 px) de cada lado do degrau que valem como "trecho reto"; com zoom afastado diminui (ver levTracoParedes)
  firme: 4.5,           // px: tremor máximo aceito em cada lado do degrau (idem)
  volta: 9,             // amostras antes/depois do recuo para medir o tamanho dele (idem)
  nitido: 11,           // px: dente/recuo com QUINAS nítidas (feito de propósito) fica, mesmo menor que `degrau`; é medida de mão na tela, não proporção da forma
  rabisco: 34,          // px: raio do laço/rabisco que a mão faz no começo ou no fim do traço
  diagonal: 80,         // px: em Ortogonal, só um trecho reto desse tamanho para cima...
  diagonalGraus: 12,    // ...e a no máximo isso de 45° vale como diagonal de propósito
  alinhar: 14,          // px: alinha com os outros cantos
  sairGraus: 30,        // encaixe reto: só sai do eixo com desvio de ângulo...
  sairPx: 24,           // ...E afastamento do eixo (parede curta quase não muda de ângulo por tremor)
  travarPx: 40,         // comprimento a partir do qual o eixo fica preso
  ponta: 30,            // px: começar o arrasto perto de uma ponta livre continua o contorno dela
  emendar: 44,          // px: o traço só se liga ao contorno se começar (ou terminar) a esta distância de uma ponta livre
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

// Ortogonal: SEMPRE num eixo (paredes: 0/90; divisória: 0/45/90), com histerese. `estado.trava` guarda o eixo do traço; dx/dy em px de tela.
function levTracoEixo(estado, dx, dy, passo) {
  const l = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI, p = passo || 45, perto = Math.round(ang / p) * p;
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

// Parede em planta (só visual): distância da face até o miolo, em px. ~25% da espessura de cada lado, mas o miolo escuro nunca fica com menos de ~45% (zoom afastado); 0 = fina demais, traço cheio.
function levPocheFaixa(esp) { return esp < 8 ? 0 : Math.min(Math.max(esp * 0.25, 3.9), esp * 0.27); }

// índice da ponta livre ("ini" | "fim") perto do toque; empate fica com a ponta ativa
function levTracoPonta(cantos, w, esc, ativa) {
  const n = cantos.length; if (!n) return null;
  const d = (c) => Math.hypot(c[0] - w[0], c[1] - w[1]) * esc, di = d(cantos[0]), df = d(cantos[n - 1]);
  if (Math.min(di, df) > LEV_TRACO.ponta) return null;
  if (n < 2) return "fim";
  if (Math.abs(di - df) < 1) return ativa === "ini" ? "ini" : "fim";
  return di < df ? "ini" : "fim";
}

// O traço só se liga ao contorno quando COMEÇA ou TERMINA junto de uma ponta livre (07/12/2026: um quadrado riscado à parte ganhava paredes até a ponta antiga, onde não havia tinta).
// pontas = [{ lado: "ini"|"fim", p: [x,y] }]; devolve { lado, rastro (virado se chegou na ponta) } ou null = desenho solto, não ligar nada.
function levTracoEmenda(rastro, pontas, ativa) {
  const perto = (q) => pontas.map((o) => ({ o, d: Math.hypot(o.p[0] - q[0], o.p[1] - q[1]) })).filter((x) => x.d <= LEV_TRACO.emendar).sort((a, b) => a.d - b.d || (a.o.lado === ativa ? -1 : 1))[0];
  const ini = perto(rastro[0]); if (ini) return { lado: ini.o.lado, rastro };
  const fim = perto(rastro[rastro.length - 1]); if (fim) return { lado: fim.o.lado, rastro: rastro.slice().reverse() };
  return null;
}
// Confere o resultado contra a tinta, em px: `inventada` = alguma parede passa onde não houve traço; `sobrou` = pedaço grande de tinta que não virou parede.
function levTracoConfere(paredes, rastro) {
  const dist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
  const tinta = rastro.length > 1 ? levTracoReamostrar(rastro, 6) : rastro;
  const inventada = paredes.some(([a, b]) => {
    const folga = Math.max(40, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.22); let longe = 0;
    for (let k = 1; k <= 9; k++) { const p = [a[0] + (b[0] - a[0]) * k / 10, a[1] + (b[1] - a[1]) * k / 10]; if (!tinta.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= folga)) longe++; }
    return longe >= 3;
  });
  const sobrou = tinta.filter((p) => !paredes.some(([a, b]) => dist(p, a, b) <= 70)).length * 6 > 90;
  return { inventada, sobrou };
}

// O traço INTEIRO vira paredes só quando a caneta levanta (07/12/2026, Eduardo: cantos "ao vivo" criavam degraus e diagonais). Tudo em px de tela.
const levTracoComp = (pts) => pts.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
function levTracoReamostrar(pts, passo) {                             // pontos igualmente espaçados: velocidade e pausas deixam de pesar
  const out = [pts[0].slice()]; let sobra = passo;
  for (let i = 1; i < pts.length; i++) {
    let [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; let l = Math.hypot(x1 - x0, y1 - y0);
    while (l >= sobra) { const f = sobra / l; x0 += (x1 - x0) * f; y0 += (y1 - y0) * f; l -= sobra; sobra = passo; out.push([x0, y0]); }
    sobra -= l;
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
function levTracoDesvio(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / l; }
// Ortogonal: cada pedacinho do traço recebe um dos 4 sentidos; trocar de sentido custa, então tremor e canto arredondado não viram degrau.
function levTracoTrechosOrto(r) {
  const n = r.length, s = r.map((_, i) => { let x = 0, y = 0, t = 0; for (let k = -4; k <= 4; k++) { const j = Math.max(0, Math.min(n - 1, i + k)), p = 5 - Math.abs(k); x += r[j][0] * p; y += r[j][1] * p; t += p; } return [x / t, y / t]; });
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], volta = [];
  let custo = [0, 0, 0, 0];
  for (let i = 0; i < n - 1; i++) {
    const a = s[Math.max(0, i - 2)], b = s[Math.min(n - 1, i + 3)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const passo = Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]), melhor = custo.indexOf(Math.min(...custo)), de = [];
    custo = D.map(([ux, uy], d) => { const troca = custo[melhor] + LEV_TRACO.troca < custo[d]; de[d] = troca ? melhor : d; return (troca ? custo[melhor] + LEV_TRACO.troca : custo[d]) + passo * (1 - (dx * ux + dy * uy) / l); });
    volta.push(de);
  }
  let d = custo.indexOf(Math.min(...custo)); const rot = [];
  for (let i = n - 2; i >= 0; i--) { rot[i] = d; d = volta[i][d]; }
  const t = [];
  rot.forEach((v, i) => { const u = t[t.length - 1]; if (u && u.d === v) u.i1 = i + 1; else t.push({ d: v, i0: i, i1: i + 1 }); });
  return t;
}
function levTracoRdp(r, i0, i1, tol, out) {                           // Ramer-Douglas-Peucker (Ângulo livre)
  let pior = tol, k = -1;
  for (let i = i0 + 1; i < i1; i++) { const d = levTracoDesvio(r[i], r[i0], r[i1]); if (d > pior) { pior = d; k = i; } }
  if (k < 0) { out.push({ i0, i1 }); return out; }
  levTracoRdp(r, i0, k, tol, out); levTracoRdp(r, k, i1, tol, out);
  return out;
}
// reta de um trecho: usa o miolo (as pontas são a curva do canto). Em Ortogonal o eixo é exato; livre, só encaixa quando está quase em 0/90/45.
function levTracoReta(r, t, livre) {
  const m = Math.floor((t.i1 - t.i0) * 0.2), pts = r.slice(t.i0 + m, t.i1 - m + 1), med = (k) => levTracoMediana(pts.map((p) => p[k])), comp = levTracoComp(r.slice(t.i0, t.i1 + 1));
  let ang;
  if (!livre) ang = t.diag != null ? t.diag : t.d * 90;
  else {
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let xx = 0, yy = 0, xy = 0; pts.forEach(([x, y]) => { xx += (x - cx) ** 2; yy += (y - cy) ** 2; xy += (x - cx) * (y - cy); });
    ang = Math.atan2(2 * xy, xx - yy) * 90 / Math.PI;
    const a = r[t.i0], b = r[t.i1]; if ((b[0] - a[0]) * Math.cos(ang * Math.PI / 180) + (b[1] - a[1]) * Math.sin(ang * Math.PI / 180) < 0) ang += 180;
    const q = Math.round(ang / 90) * 90, o = Math.round(ang / 45) * 45; if (Math.abs(ang - q) <= 7) ang = q; else if (Math.abs(ang - o) <= 5) ang = o;
  }
  const g = ang * Math.PI / 180, ux = Math.round(Math.cos(g) * 1e9) / 1e9, uy = Math.round(Math.sin(g) * 1e9) / 1e9;
  return { ux, uy, p: [med(0), med(1)], peso: Math.max(comp, 1) };
}
const levTracoProj = (l, q) => { const t = (q[0] - l.p[0]) * l.ux + (q[1] - l.p[1]) * l.uy; return [l.p[0] + l.ux * t, l.p[1] + l.uy * t]; };
function levTracoCruza(a, b) { const den = a.ux * b.uy - a.uy * b.ux; if (Math.abs(den) < 0.2) return null; const t = ((b.p[0] - a.p[0]) * b.uy - (b.p[1] - a.p[1]) * b.ux) / den; return [a.p[0] + a.ux * t, a.p[1] + a.uy * t]; }
function levTracoJuntar(a, b) {                                       // duas retas na mesma direção viram uma: nunca sobra degrau
  const m = a.peso >= b.peso ? a : b, peso = a.peso + b.peso, nx = -m.uy, ny = m.ux;
  const off = a.presa ? a.p[0] * nx + a.p[1] * ny : ((a.p[0] * nx + a.p[1] * ny) * a.peso + (b.p[0] * nx + b.p[1] * ny) * b.peso) / peso, t = m.p[0] * m.ux + m.p[1] * m.uy;
  return { ux: m.ux, uy: m.uy, p: [m.ux * t + nx * off, m.uy * t + ny * off], peso, presa: a.presa };
}
// Em Ortogonal o tremor e a curva do canto nunca viram diagonal; só um trecho comprido, reto e claramente a 45° (chanfro desenhado de propósito) é mantido.
const levTracoDiag = (a, b) => {
  const g = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  return Math.hypot(b[0] - a[0], b[1] - a[1]) >= LEV_TRACO.diagonal && Math.abs(((g % 90) + 90) % 90 - 45) <= LEV_TRACO.diagonalGraus ? Math.round((g - 45) / 90) * 90 + 45 : null;
};
function levTracoTrechosComDiagonal(r) {
  const diagonais = levTracoRdp(r, 0, r.length - 1, LEV_TRACO.rdp, []).map((t) => {
    const a = r[t.i0], b = r[t.i1], diag = levTracoDiag(a, b); if (diag == null) return null;
    const folga = Math.max(8, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.05);
    for (let i = t.i0; i <= t.i1; i++) if (levTracoDesvio(r[i], a, b) > folga) return null;
    return { i0: t.i0, i1: t.i1, diag };
  }).filter(Boolean);
  if (!diagonais.length) return levTracoTrechosOrto(r);
  const out = [];
  const orto = (i0, i1) => { if (i1 - i0 >= 6) levTracoTrechosOrto(r.slice(i0, i1 + 1)).forEach((t) => out.push({ d: t.d, i0: t.i0 + i0, i1: t.i1 + i0 })); };
  let ini = 0;
  diagonais.forEach((d) => { orto(ini, d.i0); out.push(d); ini = d.i1; });
  orto(ini, r.length - 1);
  return out;
}
// Dentes e recuos pequenos (07/12/2026, Eduardo: "não conseguiu detectar o dente"): a leitura geral alisa tremor e canto redondo e junto apagava o degrau curto. Aqui eles são procurados à parte,
// pelo que distingue um degrau de propósito do tremor: antes e depois o traço corre reto em DOIS níveis diferentes e a passagem entre eles é em pé (quina), não uma onda.
function levTracoDegraus(r) {
  const n = r.length, J = LEV_TRACO.jan, D = [[1, 0], [0, 1], [-1, 0], [0, -1]], achados = [];
  for (let d = 0; d < 4; d++) {
    const [ux, uy] = D[d], s = r.map((p) => p[0] * ux + p[1] * uy), h = r.map((p) => -p[0] * uy + p[1] * ux), vistos = [];
    const janela = (a, b) => {                                         // nível e firmeza de um pedaço que anda no sentido d
      if (a < 0 || b >= n || s[b] - s[a] < (b - a) * LEV_TRACO.passo * 0.65) return null;
      const m = levTracoMediana(h.slice(a, b + 1)), desvios = h.slice(a, b + 1).map((v) => Math.abs(v - m)).sort((x, y) => y - x);
      return { m, sobe: desvios[1] };                                  // um ponto fora não conta
    };
    for (let i = J + 2; i < n - J - 2; i++) {
      for (const meio of [2, 3, 4, 5]) {                               // a passagem pode ser um pouco arredondada
        const a = janela(i - meio - J, i - meio), b = janela(i + meio, i + meio + J);
        if (!a || !b) continue;
        const salto = b.m - a.m, alt = Math.abs(salto), firme = Math.max(LEV_TRACO.firme, alt * 0.28);
        if (alt < LEV_TRACO.nitido || alt > LEV_TRACO.degrau * 3 || a.sobe > firme || b.sobe > firme) continue;
        const frac = (k) => (h[k] - a.m) / salto;
        let p = i + meio; while (p > i - meio - J && frac(p) > 0.25) p--;
        let q = p; while (q < i + meio + J && frac(q) < 0.75) q++;
        if (Math.abs(s[q] - s[p]) > Math.max(Math.min(5, LEV_TRACO.firme + 0.5), alt * 0.4)) continue;       // inclinado demais: é onda de mão tremida ou chanfro
        vistos.push({ i0: Math.max(0, p - 2), i1: Math.min(n - 1, q + 2), alt, de: d, d: (d + (salto > 0 ? 1 : 3)) % 4 });
      }
    }
    vistos.sort((x, y) => y.alt - x.alt).forEach((v) => { if (!achados.some((o) => v.i0 <= o.i1 + 3 && v.i1 >= o.i0 - 3)) achados.push(v); });
  }
  return achados.sort((a, b) => a.i0 - b.i0);
}
// põe os degraus achados dentro da leitura geral: o trecho que os "engoliu" é repartido; o que a leitura já tinha visto ganha a marca de nítido
function levTracoComDegraus(trechos, degraus) {
  let out = trechos.map((t) => Object.assign({}, t));
  degraus.forEach((g) => {
    const meio = (g.i0 + g.i1) / 2, ja = out.find((t) => t.d === g.d && t.i0 <= meio + 3 && t.i1 >= meio - 3 && t.i1 - t.i0 <= (g.i1 - g.i0) + 14);
    if (ja) { ja.nitido = true; return; }
    const k = out.findIndex((t) => t.d === g.de && t.i0 <= g.i0 - 4 && t.i1 >= g.i1 + 4);
    if (k < 0) return;
    const t = out[k];
    out.splice(k, 1, { d: t.d, i0: t.i0, i1: g.i0 }, { d: g.d, i0: g.i0, i1: g.i1, nitido: true }, { d: t.d, i0: g.i1, i1: t.i1 });
  });
  return out;
}
// laço ou rabisco na PONTA do traço (a mão acertando o fechamento): perto da ponta o traço CRUZA a si mesmo sem sair do lugar. Gancho de levantar a caneta não cruza; no meio nada é tirado.
function levTracoSemRabisco(r) {
  const R = LEV_TRACO.rabisco;
  const cruzam = (a, b, c, d) => { const lado = (p, q, s) => (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]); return lado(a, b, c) * lado(a, b, d) <= 0 && lado(c, d, a) * lado(c, d, b) < 0; };
  const corte = (seq) => {                                              // quantos pontos do começo de `seq` são rabisco
    const lim = Math.min(seq.length - 1, 120); let ate = 0;
    for (let i = 0; i < lim; i++) {
      for (let j = i + 10; j < lim; j++) {
        if (!cruzam(seq[i], seq[i + 1], seq[j], seq[j + 1])) continue;
        const x = seq[j]; if (seq.slice(0, j + 1).every((p) => Math.hypot(p[0] - x[0], p[1] - x[1]) <= R * 1.6)) ate = Math.max(ate, j);
      }
    }
    return ate;
  };
  const fim = corte(r.slice().reverse()), ini = corte(r);
  const out = r.slice(ini, r.length - fim);
  return out.length > 8 ? out : r;
}
// Recuo/dente em parede riscada INCLINADA (08/12/2026, Eduardo: o recuo da parede esquerda sumia): a reta de cada trecho passa no MEIO dele, e a inclinação da mão entre um meio e outro anulava o recuo.
// O tamanho do recuo é medido ali na quina (logo antes e logo depois) e os trechos paralelos são reposicionados por ele, ficando na média de onde foram riscados.
function levTracoQuinas(r, trechos, retas) {
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], comp = (t) => levTracoComp(r.slice(t.i0, t.i1 + 1));
  const salto = (k) => {                                               // deslocamento (na coordenada fixa das paredes) do recuo k, ou null se não é um recuo
    const a = trechos[k - 1], t = trechos[k], b = trechos[k + 1];
    if (!a || !b || a.diag != null || t.diag != null || b.diag != null || a.d !== b.d || (t.d + a.d) % 2 === 0 || comp(t) > LEV_TRACO.degrau * 3) return null;
    const e = a.d % 2 ? 0 : 1, V = LEV_TRACO.volta, antes = r.slice(Math.max(a.i0, t.i0 - V), t.i0 - 1), depois = r.slice(t.i1 + 2, Math.min(b.i1, t.i1 + V) + 1);
    if (antes.length < Math.min(4, V - 2) || depois.length < Math.min(4, V - 2)) return null;
    const v = levTracoMediana(depois.map((p) => p[e])) - levTracoMediana(antes.map((p) => p[e]));
    return Math.abs(v) >= LEV_TRACO.nitido && v * D[t.d][e] > 0 ? v : null;
  };
  for (let k = 0; k + 2 < trechos.length; k++) {
    const e = trechos[k].d % 2 ? 0 : 1, cadeia = [k], rel = [0];
    for (let j = k + 1, v = salto(j); v != null; j += 2, v = salto(j)) { retas[j].nitido = true; cadeia.push(j + 1); rel.push(rel[rel.length - 1] + v); }
    if (cadeia.length < 2) continue;
    const presa = cadeia.findIndex((i) => retas[i].presa);
    let soma = 0, peso = 0;
    cadeia.forEach((i, n) => { if (presa >= 0 && n !== presa) return; soma += (retas[i].p[e] - rel[n]) * retas[i].peso; peso += retas[i].peso; });
    cadeia.forEach((i, n) => { retas[i].p[e] = soma / peso + rel[n]; });
    k = cadeia[cadeia.length - 1] - 1;
  }
}
/* pts = rastro em px [[x,y]]; op = { livre, ancora: ponta de onde o traço parte (ou null), alvo: a outra ponta (ou null), cantos: [[x,y]] para alinhar }.
   Devolve null (traço curto) ou { v: vértices (o 1º é a âncora), ang: graus de cada parede, fecha }. Fechado sem âncora: v não repete o 1º vértice. */
// Tolerâncias em CM REAIS (16/12/2026, Eduardo: o dente de 10-15 cm virava reta): com `op.esc` (px de tela por cm) o menor degrau que vale (8 cm), o tremor aceito (3,5 cm) e as janelas de leitura
// acompanham o zoom, sem passar do que já valia em zoom aproximado. Sem `esc`, nada muda.
function levTracoParedes(pts, op) {
  const esc = op && op.esc > 0 ? op.esc : 0; if (!esc) return levTracoParedesBase(pts, op);
  const salvo = Object.assign({}, LEV_TRACO), cm = (v, min, max) => Math.max(min, Math.min(max, v));
  LEV_TRACO.nitido = cm(8 * esc, 3, salvo.nitido); LEV_TRACO.firme = cm(3.5 * esc, 1.2, salvo.firme); LEV_TRACO.passo = cm(4 * esc, 1.2, salvo.passo); LEV_TRACO.jan = cm(Math.round(12 * esc / LEV_TRACO.passo), 3, salvo.jan); LEV_TRACO.volta = cm(Math.round(24 * esc / LEV_TRACO.passo), 5, salvo.volta);
  try { return levTracoParedesBase(pts, op); } finally { Object.assign(LEV_TRACO, salvo); }
}
function levTracoParedesBase(pts, op) {
  const { livre = false, ancora = null, alvo = null, cantos = [] } = op || {};
  if (pts.length < 2) return null;
  const cru = levTracoReamostrar(pts, LEV_TRACO.passo), r = levTracoSemRabisco(cru), n = r.length, ini = r[0], fim = r[n - 1], total = levTracoComp(r), corda = Math.hypot(fim[0] - ini[0], fim[1] - ini[1]), solto = cru[cru.length - 1];
  if (total < LEV_TRACO.minimo) return null;
  const degraus = livre ? [] : levTracoDegraus(r);
  let trechos;
  if (!degraus.length && corda >= LEV_TRACO.minimo && total <= corda * 1.15 && r.every((p) => levTracoDesvio(p, ini, fim) <= Math.max(14, corda * 0.05))) {          // reta (mesmo inclinada ou tremida): uma parede só
    const a = Math.atan2(fim[1] - ini[1], fim[0] - ini[0]) * 180 / Math.PI;
    trechos = [{ i0: 0, i1: n - 1, d: ((Math.round(a / 90) % 4) + 4) % 4, diag: levTracoDiag(ini, fim) }];
  } else trechos = livre ? levTracoRdp(r, 0, n - 1, LEV_TRACO.rdp, []) : levTracoComDegraus(levTracoTrechosComDiagonal(r), degraus);
  const retas = trechos.map((t) => Object.assign(levTracoReta(r, t, livre), { nitido: !!t.nitido }));
  const prender = () => { if (ancora && retas.length) { retas[0].p = ancora.slice(); retas[0].presa = true; } };
  prender();
  if (!livre) levTracoQuinas(r, trechos, retas);
  let v;
  for (let guarda = 0; guarda < 400; guarda++) {
    prender();
    v = [ancora ? ancora.slice() : levTracoProj(retas[0], ini)];
    let par = -1;
    for (let k = 1; k < retas.length; k++) { const c = levTracoCruza(retas[k - 1], retas[k]); if (!c) { par = k; break; } v.push(c); }
    if (par >= 0) { retas.splice(par - 1, 2, levTracoJuntar(retas[par - 1], retas[par])); continue; }
    v.push(levTracoProj(retas[retas.length - 1], fim));
    if (retas.length === 1) break;
    let pior = -1, falta = 0;
    retas.forEach((l, k) => { const comp = (v[k + 1][0] - v[k][0]) * l.ux + (v[k + 1][1] - v[k][1]) * l.uy, entre = k > 0 && k < retas.length - 1 && retas[k - 1].nitido && retas[k + 1].nitido, min = k === 0 || k === retas.length - 1 ? LEV_TRACO.toco : l.nitido || entre ? LEV_TRACO.nitido : LEV_TRACO.degrau; if (min - comp > falta) { falta = min - comp; pior = k; } });
    if (pior < 0) break;
    retas.splice(pior, 1);
    if (pior === 0 && !ancora) retas[0].presa = false;
  }
  // fechar: terminou perto da outra ponta (ou do próprio começo, num contorno novo)
  const meta = alvo || (!ancora && retas.length >= 3 && total > 120 ? v[0] : null);
  let fecha = !!meta && [fim, solto].some((p) => Math.hypot(p[0] - meta[0], p[1] - meta[1]) <= LEV_TRACO.ponta);
  if (fecha && !alvo) {                                               // contorno novo: o canto que fecha é o cruzamento da última com a primeira parede
    let c = levTracoCruza(retas[retas.length - 1], retas[0]);
    if (!c && retas.length >= 4) { retas.pop(); v.pop(); c = levTracoCruza(retas[retas.length - 1], retas[0]); }
    if (c && retas.length >= 3) { v[0] = c; v.pop(); } else fecha = false;
  }
  if (!livre) {                                                       // alinhar com cantos que já existem (e com os do próprio traço)
    const ref = cantos.slice();
    const inclinada = (l) => Math.abs(l.ux) > 0.1 && Math.abs(l.uy) > 0.1;
    for (let k = ancora ? 1 : 0; k < retas.length; k++) {
      if (inclinada(retas[k])) continue;
      const e = Math.abs(retas[k].ux) > 0.5 ? 1 : 0;                   // coordenada que a reta mantém fixa
      const achata = (c) => [-1, 1].some((s) => retas[k + s] && retas[k + s].nitido && retas[k + 2 * s] && Math.abs(c[e] - retas[k + 2 * s].p[e]) < LEV_TRACO.nitido);     // alinhar nunca apaga o dente
      const alvoK = ref.concat(v.slice(0, Math.max(0, k - 1))).find((c) => Math.abs(c[e] - retas[k].p[e]) < LEV_TRACO.alinhar && !achata(c));
      if (alvoK) retas[k].p[e] = alvoK[e];
    }
    for (let k = 1; k < retas.length; k++) v[k] = levTracoCruza(retas[k - 1], retas[k]) || v[k];
    if (!ancora && !fecha) v[0] = levTracoProj(retas[0], v[0]);
    if (!ancora && fecha) v[0] = levTracoCruza(retas[retas.length - 1], retas[0]) || v[0];
    if (!fecha && !inclinada(retas[retas.length - 1])) {
      const l = retas[retas.length - 1], e = Math.abs(l.ux) > 0.5 ? 0 : 1, u = levTracoProj(l, v[v.length - 1]);
      const c = ref.concat(v.slice(0, -2)).find((q) => Math.abs(q[e] - u[e]) < LEV_TRACO.alinhar); if (c) u[e] = c[e];
      v[v.length - 1] = u;
    }
  }
  if (fecha && alvo) {
    const k = retas.length - 1;
    if (k > 0) { retas[k].p = alvo.slice(); const c = levTracoCruza(retas[k - 1], retas[k]); if (c) v[k] = c; }
    v[v.length - 1] = alvo.slice();
  }
  return { v, ang: retas.map((l) => ((Math.atan2(l.uy, l.ux) * 180 / Math.PI) % 360 + 360) % 360), fecha };
}

// ------------------------------------------------------------------ encontros das divisórias como em planta de CAD (07/12/2026, Eduardo): só desenho, nenhum dado muda.
// Cada divisória vira três camadas pintadas juntas (todos os contornos, depois todos os brancos, depois todos os miolos): a união das áreas fica com um contorno só.
// Ponta numa parede é aparada na face dela (o branco abre a linha da face e o miolo entra até o miolo da parede); pontas que se encontram viram esquadria; ponta solta fica fechada.
// divs = [{ a:[x,y], b:[x,y], w }]; paredes = [{ p0, p1, meia (face = linha ± meia), m (normal para dentro; null = contorno aberto, o lado é o da divisória), branco, miolo (quanto entrar na parede) }]. Tudo em px.
function levJuncoes(divs, paredes) {
  const LINHA = 1.4, mais = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k], ponto = (v, u) => v[0] * u[0] + v[1] * u[1];
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const cruza = (p, u, q, v) => { const den = u[0] * v[1] - u[1] * v[0]; if (Math.abs(den) < 1e-6) return null; return mais(p, u, ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / den); };
  const noSeg = (p, s0, s1) => { const d = [s1[0] - s0[0], s1[1] - s0[1]], t = Math.max(0, Math.min(1, ponto([p[0] - s0[0], p[1] - s0[1]], d) / (ponto(d, d) || 1))); return { t, d: Math.hypot(p[0] - s0[0] - d[0] * t, p[1] - s0[1] - d[1] * t) }; };
  const lista = divs.map((d) => { const u = unit([d.b[0] - d.a[0], d.b[1] - d.a[1]]); return { w: d.w, gp: levPocheFaixa(d.w), u, l: Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), pontas: [{ e: d.a, v: u }, { e: d.b, v: [-u[0], -u[1]] }] }; });
  const todas = lista.flatMap((d) => d.pontas.map((p) => Object.assign(p, { d })));
  todas.forEach((p) => {
    // paredes do contorno encostadas na ponta
    const faces = [];
    (paredes || []).forEach((s) => {
      if (noSeg(p.e, s.p0, s.p1).d > 1.5) return;
      const u = unit([s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]]); let m = s.m;
      if (!m) { m = [-u[1], u[0]]; if (ponto(m, p.v) < 0) m = [-m[0], -m[1]]; }
      if (Math.abs(ponto(p.v, m)) < 0.05) return;                      // corre junto da parede: não há o que aparar
      const outro = Math.hypot(p.e[0] - s.p0[0], p.e[1] - s.p0[1]) < Math.hypot(p.e[0] - s.p1[0], p.e[1] - s.p1[1]) ? u : [-u[0], -u[1]];
      faces.push({ p: mais(s.p0, m, s.meia), u, m, outro, branco: s.branco, miolo: s.miolo });
    });
    if (faces.length) { p.tipo = "face"; p.faces = faces.slice(0, 2); return; }
    const no = todas.filter((q) => q.d !== p.d && Math.hypot(q.e[0] - p.e[0], q.e[1] - p.e[1]) < 1.5);
    if (no.length) { p.tipo = "no"; p.no = no.concat([p]); return; }
    const t = lista.find((o) => { if (o === p.d) return false; const r = noSeg(p.e, o.pontas[0].e, o.pontas[1].e); return r.d <= o.w / 2 + 1.5 && r.t * o.l > 1.5 && (1 - r.t) * o.l > 1.5; });
    if (t) {                                                           // T em outra divisória: apara na face dela
      let m = [-t.u[1], t.u[0]]; if (ponto(m, p.v) < 0) m = [-m[0], -m[1]];
      if (Math.abs(ponto(p.v, m)) >= 0.05) { p.tipo = "face"; p.faces = [{ p: mais(t.pontas[0].e, m, t.w / 2), u: t.u, m, outro: null, branco: LINHA + 0.3, miolo: (t.gp || 0) + 0.6 }]; return; }
    }
    p.tipo = "solta";
  });
  // contorno da ponta, do lado -nl para o lado +nl; h = meia largura; camada = "linha" (para na face) | "branco" | "miolo"
  const tampa = (p, h, camada) => {
    const v = p.v, nl = [-v[1], v[0]], lado = (s) => mais(p.e, nl, s * h);
    if (p.tipo === "face") {
      const linhas = p.faces.map((f) => ({ p: mais(f.p, f.m, -(f[camada] || 0)), u: f.u, f }));
      const convexo = p.faces.length < 2 || ponto(p.faces[0].outro, p.faces[1].m) > 0;
      const corta = (s) => { const base = lado(s), ts = linhas.map((l) => { const c = cruza(base, v, l.p, l.u); return c ? { t: ponto([c[0] - base[0], c[1] - base[1]], v), c, l } : null; }).filter(Boolean).filter((x) => Math.abs(x.t) <= p.d.w * 4); if (!ts.length) return { c: base }; return ts.reduce((a, b) => ((convexo ? b.t > a.t : b.t < a.t) ? b : a)); };
      const i = corta(-1), f = corta(1), meio = i.l && f.l && i.l !== f.l ? cruza(i.l.p, i.l.u, f.l.p, f.l.u) : null;
      return meio ? [i.c, meio, f.c] : [i.c, f.c];
    }
    if (p.tipo === "no") {
      const ang = (q) => Math.atan2(q.v[1], q.v[0]), giro = (q) => ((ang(q) - ang(p)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), outros = p.no.filter((q) => q !== p).sort((a, b) => giro(a) - giro(b));
      const canto = (q, s) => {                                        // esquadria com o vizinho do lado s
        const nq = [-q.v[1], q.v[0]], hq = h + (q.d.w - p.d.w) / 2, c = cruza(lado(s), v, mais(q.e, nq, -s * hq), q.v);
        return c && Math.hypot(c[0] - p.e[0], c[1] - p.e[1]) <= Math.max(h, hq) * 4 ? c : lado(s);
      };
      return [canto(outros[outros.length - 1], -1), p.e, canto(outros[0], 1)];
    }
    const dentro = camada === "miolo" ? (p.d.gp || 0) : p.d.gp ? LINHA : 0;
    return [mais(lado(-1), v, dentro), mais(lado(1), v, dentro)];
  };
  return lista.map((d) => {
    const [a, b] = d.pontas;
    if (!d.gp) return { solido: true, borda: [], branco: null, miolo: tampa(a, d.w / 2, "miolo").concat(tampa(b, d.w / 2, "miolo")), quinas: [] };
    const A = tampa(a, d.w / 2 - LINHA, "branco"), B = tampa(b, d.w / 2 - LINHA, "branco");
    const LA = tampa(a, d.w / 2 - LINHA, "linha"), LB = tampa(b, d.w / 2 - LINHA, "linha"), borda = [[LA[LA.length - 1], LB[0]], [LB[LB.length - 1], LA[0]]];
    if (a.tipo === "solta") borda.push([A[0], A[A.length - 1]]);
    if (b.tipo === "solta") borda.push([B[0], B[B.length - 1]]);
    const quinas = [[a, A], [b, B]].flatMap(([p, t]) => (p.tipo === "no" || p.tipo === "solta" ? [t[0], t[t.length - 1]] : []));
    return { solido: false, borda, branco: A.concat(B), miolo: tampa(a, d.w / 2 - d.gp, "miolo").concat(tampa(b, d.w / 2 - d.gp, "miolo")), quinas };
  });
}
function levJuncoesPintar(ctx, formas) {
  const poli = (pts, cor) => { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = cor; ctx.fill(); };
  ctx.save(); ctx.setLineDash([]); ctx.lineCap = "butt"; ctx.lineWidth = 2.8; ctx.strokeStyle = ctx.fillStyle = "#1F1E1B";
  formas.forEach((f) => { f.borda.forEach(([p, q]) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }); f.quinas.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fillStyle = "#1F1E1B"; ctx.fill(); }); });
  formas.forEach((f) => { if (f.branco) poli(f.branco, "#EFEEEA"); });
  formas.forEach((f) => poli(f.miolo, "#555"));
  ctx.restore();
}
