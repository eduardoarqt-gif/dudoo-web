/* Dudoo Web — LEVANTAMENTO DE OBRA (03/12/2026): Projetos → o projeto → Resumo → "Levantamento de obra". Para o iPad (tela larga) e o iPhone.
   Estrutura: Pavimento → Ambiente (os do projeto no Dudoo + os que a pessoa cria aqui, que viram pavimento/ambiente REAIS no Arq). Cada ambiente tem DOIS modos:
   desenhar o contorno no iPad (levantamentodesenho.js) ou marcar as cotas sobre a FOTO do croqui (levantamentofoto.js). A página do pavimento junta os ambientes e deixa arrastar/encaixar.
   O modelo e a geometria repetem os de `app/core/nucleo_arq/levantamentoobra.py` (mudou lá, mude aqui). Envia pelo canal de comandos (`levantamento_obra`). */
"use strict";

const LEV_ESPESSURA = 15, LEV_PE_DIREITO = 260, LEV_TOLERANCIA = 2;
const LEV_VAOS = { porta: "Porta", janela: "Janela", porta_janela: "Porta-janela", vao_livre: "Vão livre" };
// Sigla da parede (04/12/2026, Eduardo: "P" na arquitetura é porta): PAR1, PAR2... em tela, lista, avisos e formulários.
const LEV_PAR = "W";
const LEV_PORTA_PADRAO = { folha_esp: 3.5, marco: 3, guarnicao: 7, guarnicao_esp: 1.5, folga: 1, folga_alt: 2 };          // Porta (04/12/2026, Eduardo): o que se mede e se digita é a LARGURA DA FOLHA (a "porta 80"); o Dudoo ajusta o resto. `largura`/`altura` guardadas continuam sendo o VÃO NA PAREDE (o que o servidor e o DXF usam):
//   vão = folha + folga (1 cm por lado, 2 em cima/baixo) + batente (3 cm por lado, 3 em cima). Ex.: folha 80 x 210 -> luz entre batentes 82 x 212 -> vão 88 x 215.
// A distância do canto (05/12/2026, Eduardo) vai do canto da parede até a BORDA DO VÃO, onde começa a guarnição: porta encostada = a largura da guarnição (7).
const levVaoMarco = (v) => (v.tipo === "porta" || v.tipo === "porta_janela" ? (v.marco ?? LEV_PORTA_PADRAO.marco) : 0);
// Vista (guarnição) de 7 cm CONTANDO o marco (Eduardo, 16/12/2026): 4 cm para fora da borda do vão + 3 sobre o marco. O dado guardado segue `guarnicao` = 7. Mesma conta de `guarnicao_fora_do_vao` (levantamentomedidaporta.py).
const levGuarnicaoFora = (v) => Math.max(0, (v.guarnicao || LEV_PORTA_PADRAO.guarnicao) - (v.marco || LEV_PORTA_PADRAO.marco));
const levVaoFolga = (v) => (levVaoMarco(v) > 0 ? [LEV_PORTA_PADRAO.folga, LEV_PORTA_PADRAO.folga_alt] : [0, 0]);
const levVaoLuz = (v) => ({ l: Math.round((v.largura - 2 * levVaoMarco(v)) * 10) / 10, h: Math.round((v.altura - levVaoMarco(v)) * 10) / 10 });
const levVaoFolha = (v) => { const lz = levVaoLuz(v), f = levVaoFolga(v); return { l: Math.round((lz.l - 2 * f[0]) * 10) / 10, h: Math.round((lz.h - f[1]) * 10) / 10 }; };
const levVaoDeFolha = (v, l, h) => { const m = levVaoMarco(v), f = levVaoFolga(v); return { largura: l + 2 * f[0] + 2 * m, altura: h + f[1] + m }; };
// a mesma regra de levantamentoobra.py (FOLHA_ESP_PADRAO, MARCO_ESP_PADRAO, GUARNICAO_LARG_PADRAO, GUARNICAO_ESP)
const LEV_PADROES = { porta: [80, 210, 0], janela: [120, 120, 110], porta_janela: [200, 210, 0], vao_livre: [90, 210, 0] };
const LEV_SIGLAS = { TB: "Tomada baixa", TM: "Tomada média", TL: "Tomada alta", IS: "Interruptor", TV: "TV / internet", TI: "Tomada + interruptor", RG: "Registro", AF: "Água fria", AQ: "Água quente", EG: "Esgoto", GS: "Gás", EVH: "Ar-condicionado", QD: "Quadro", OUT: "Outro", CB: "Cuba / lavatório", CH: "Chuveiro", VS: "Vaso sanitário", DH: "Ducha higiênica", TN: "Torneira", RL: "Ralo", TQ: "Tanque" };
const LEV_FOLHAS = { abrir: "Abrir", correr: "Correr", maxim_ar: "Maxim-ar", fixa: "Fixa", pivotante: "Pivotante", sanfonada: "Sanfonada", guilhotina: "Guilhotina", basculante: "Basculante", embutida: "Embutida (correr na parede)", externa: "Correr externa", fixa_correr: "Correr: 1 fixa + 1 de correr", fixa_correr_fixa: "Correr: fixa + porta + fixa", sincronizada: "Correr sincronizada (4 folhas)", telescopica: "Correr telescópica", movel: "Parede móvel", moldura: "Só moldura", correr_sanfonada: "Correr + camarão" };
const LEV_FOLHAS_DO_TIPO = { porta: ["abrir", "pivotante", "correr", "embutida", "externa", "sanfonada", "telescopica", "moldura"], janela: ["correr", "fixa", "maxim_ar", "basculante", "guilhotina", "pivotante", "abrir", "sanfonada", "correr_sanfonada", "moldura"], porta_janela: ["correr", "fixa_correr", "fixa_correr_fixa", "sincronizada", "telescopica", "movel", "abrir"] };
const lev = { proj: null, doc: null, local: null, tela: "inicio", pav: "", amb: "", sel: "", vista: null };

const levId = () => Math.random().toString(36).slice(2, 10);
const levNum = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };
const levFmt = (v) => (v == null ? "" : String(Math.round(v * 10) / 10).replace(".", ","));
const levClone = (o) => JSON.parse(JSON.stringify(o));
const levAgora = () => new Date().toISOString();
const levInst = (s) => (s ? Date.parse(s) || 0 : 0);                 // o computador manda hora local sem fuso e o app UTC: compara o instante, não o texto

function levNovoDoc() { return { versao: 1, atualizado_em: "", espessura_parede: LEV_ESPESSURA, pavimentos: [], removidos: [] }; }
function levNovoAmb(nome) {
  return { id: "a" + levId(), nome, modo: "desenho", foto: { cotas: [] }, cantos: [], paredes: [], geral_x: null, geral_y: null, pe_direito: null, vaos: [], pinos: [], escadas: [], zonas_pd: [], ficha: {}, estimadas: {},
    diagonais: { ativo: false, d1: null, d2: null }, pos: { x: 0, y: 0, giro: 0 } };
}
const levAlturaDaParede = (a, i) => ((a.paredes[i] || {}).altura) || a.pe_direito || LEV_PE_DIREITO;      // altura DESTA parede (17/12/2026): a própria, senão o pé-direito do ambiente
function levNovaParede() { return { medida: null, obs: "", pontos: [], angulo: null, angular: null }; }
function levNovoPav(nome, tipo) { return { id: "p" + levId(), nome, tipo: tipo === "externo" ? "externo" : "interno", pe_direito: LEV_PE_DIREITO, ambientes: [] }; }

// ------------------------------------------------------------------ geometria (igual à do Arq)
function levOrientCroqui(c) { let d = 0; for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; d += a[0] * b[1] - b[0] * a[1]; } return d >= 0 ? 1 : -1; }
function levGiroVet(u, g) { const r = (g * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [u[0] * c - u[1] * s, u[0] * s + u[1] * c]; }
// Parede em ângulo (igual a `trecho_angular` do Arq): catetos | triangulo | angulo. Devolve {ux, uy, c, angulo} ou null.
function levTrecho(amb, i, uPrev, uNext, cPrev, orient, cCroqui) {
  const p = amb.paredes[i], ang = p && p.angular;
  if (ang && ang.metodo === "catetos") {
    if (!(ang.a && ang.b)) return null;
    const vx = ang.a * uPrev[0] + ang.b * uNext[0], vy = ang.a * uPrev[1] + ang.b * uNext[1], c = Math.hypot(vx, vy);
    if (c < 1e-9) return null;
    return { ux: vx / c, uy: vy / c, c, angulo: Math.round((180 - (Math.atan2(Math.abs(uPrev[0] * vy - uPrev[1] * vx), uPrev[0] * vx + uPrev[1] * vy) * 180) / Math.PI) * 100) / 100 };
  }
  let interno = null;
  if (ang && ang.metodo === "triangulo") {
    const c = p.medida, d = ang.d, a = cPrev;
    if (!(c && d && a)) return null;
    const k = (a * a + c * c - d * d) / (2 * a * c);
    if (k < -1 || k > 1) return null;
    interno = (Math.acos(k) * 180) / Math.PI;
  } else if (p.angulo) interno = p.angulo;
  else if (ang && ang.metodo === "angulo") interno = ang.angulo;
  const comp = p.medida || (p.angulo && !ang ? cCroqui : null);          // sem medida mas com ângulo: comprimento do croqui até levAjustarLivres fechar o contorno (17/12/2026)
  if (!interno || !comp) return null;
  const u = levGiroVet(uPrev, (180 - interno) * orient);
  return { ux: u[0], uy: u[1], c: comp, angulo: Math.round(interno * 100) / 100 };
}
function levVetores(amb, semAjuste) {
  const c = amb.cantos, n = c.length, base = c.map((p, i) => {
    const q = c[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], croqui = Math.hypot(dx, dy), medida = amb.paredes[i] && amb.paredes[i].medida;
    return { ux: croqui > 1e-9 ? dx / croqui : 1, uy: croqui > 1e-9 ? dy / croqui : 0, c: medida || croqui };
  });
  const orient = n >= 3 ? levOrientCroqui(c) : 1, saida = [];
  for (let i = 0; i < n; i++) {
    let v = base[i];
    const pa = amb.paredes[i];
    if (pa && (pa.angulo || pa.angular)) {
      const ant = i ? saida[i - 1] : base[n - 1], seg = base[(i + 1) % n], t = levTrecho(amb, i, [ant.ux, ant.uy], [seg.ux, seg.uy], ant.c, orient, v.c);
      if (t) v = { ux: t.ux, uy: t.uy, c: t.c };
    }
    saida.push(v);
  }
  return semAjuste ? saida : levAjustarLivres(amb, saida);
}
// Paredes AINDA SEM MEDIDA (a "?") valem só o croqui: se o croqui deixou de fechar porque outra parede ganhou medida (ex.: a de cima passou a 400), elas se ajustam,
// mantendo a direção de cada uma, para o contorno continuar fechado e sem parede torta (04/12/2026). Mínima mudança de comprimento (mínimos quadrados); precisa de duas
// paredes livres não paralelas, senão não há como fechar (aparece a lacuna) e nada muda. Parede medida, em ângulo ou com ângulo informado nunca é mexida.
function levAjustarLivres(amb, saida) {
  const n = saida.length; if (n < 3) return saida;
  const livres = []; for (let i = 0; i < n; i++) { const pa = amb.paredes[i]; if (!(pa && (pa.medida || pa.angular))) livres.push(i); }
  if (!livres.length) return saida;
  let ex = 0, ey = 0; saida.forEach((v) => { ex += v.ux * v.c; ey += v.uy * v.c; });
  if (Math.hypot(ex, ey) <= LEV_TOLERANCIA) return saida;
  let a = 0, b = 0, c = 0; livres.forEach((i) => { const v = saida[i]; a += v.ux * v.ux; b += v.ux * v.uy; c += v.uy * v.uy; });
  const det = a * c - b * b, novo = saida.map((v) => ({ ...v })); let muda;
  if (livres.length >= 2 && a * c > 0 && det / (a * c) >= 0.05) {
    const lx = (c * -ex - b * -ey) / det, ly = (a * -ey - b * -ex) / det;
    muda = (v) => v.ux * lx + v.uy * ly;
  } else {                                                             // uma só (ou só paralelas): fecha o que der na direção delas
    const u0 = saida[livres[0]], sobra = ex * u0.ux + ey * u0.uy;
    muda = (v) => -sobra * (v.ux * u0.ux + v.uy * u0.uy >= 0 ? 1 : -1) / livres.length;
  }
  for (const i of livres) { const v = novo[i]; v.c = v.c + muda(v); if (!(v.c >= 5)) return saida; }   // parede sumiria ou inverteria: não mexe
  return novo;
}
// "Ajustar pelas medidas da trena" (17/12/2026, Eduardo): as medidas digitadas estão certas e não fecham porque um lado inteiro (ex.: a lateral que segue o ângulo do terreno) é inclinado.
// `ks` = paredes marcadas como inclinadas (todas na mesma direção). Essa direção sai do que sobra para fechar o contorno com as outras paredes (medidas); o ângulo entra no campo
// "ângulo interno no início" de cada parede marcada (mesmo campo de "parede torta"; as sem medida ficam com o comprimento calculado pelo fechamento).
function levAjustarInclinada(amb, ks, e) {
  const n = amb.cantos.length; ks = [...new Set(ks)].sort((a, b) => a - b);
  if (n < 3 || !ks.length) return { ok: false, msg: "Marque ao menos uma parede." };
  if ((amb.paredes || []).some((p) => p.angulo || p.angular)) return { ok: false, msg: "O ambiente já tem parede em ângulo: confira em 'Paredes em ângulo'." };
  const vs = levVetores(amb, true), fora = [];
  for (let i = 0; i < n; i++) if (!ks.includes(i)) { if (!(amb.paredes[i] && amb.paredes[i].medida)) return { ok: false, msg: `A parede ${LEV_PAR}${i + 1} não está marcada e está sem medida: meça-a ou marque-a como inclinada.` }; fora.push(i); }
  let sx = 0, sy = 0; fora.forEach((i) => { sx += vs[i].c * vs[i].ux; sy += vs[i].c * vs[i].uy; });
  const S = Math.hypot(sx, sy); if (S < 5) return { ok: false, msg: "Não deu para achar a direção: confira as medidas." };
  const w = [-sx / S, -sy / S];
  if (ks.some((k) => vs[k].ux * w[0] + vs[k].uy * w[1] < 0.94)) return { ok: false, msg: "A diferença é grande demais para ser parede inclinada: confira as medidas." };
  const orient = levOrientCroqui(amb.cantos), antes = ks.map((k) => amb.paredes[k].angulo);
  ks.forEach((k) => {
    const pk = (k - 1 + n) % n, prev = ks.includes(pk) ? { ux: w[0], uy: w[1] } : vs[pk];
    const giro = (Math.atan2(prev.ux * w[1] - prev.uy * w[0], prev.ux * w[0] + prev.uy * w[1]) * 180) / Math.PI;
    amb.paredes[k].angulo = Math.round((180 - giro * orient) * 100) / 100;
  });
  const g = levGeo(amb);
  if (g.erro > 3) { ks.forEach((k, j) => { amb.paredes[k].angulo = antes[j] || null; }); return { ok: false, msg: "Não consegui fechar só inclinando estas paredes: marque também as outras do mesmo lado." }; }
  const u0 = vs[ks[0]], graus = Math.abs(Math.atan2(w[0] * u0.uy - w[1] * u0.ux, w[0] * u0.ux + w[1] * u0.uy) * 180 / Math.PI);
  return { ok: true, graus: Math.round(graus * 10) / 10 };
}
function levGeo(amb) {
  const n = amb.cantos.length;
  if (n < 3) return { pontos: [], fecha: false, erro: 0, lacuna: [0, 0], area: 0, orient: 1 };
  const v = levVetores(amb), pontos = [[0, 0]];
  for (let i = 0; i < n - 1; i++) pontos.push([pontos[i][0] + v[i].ux * v[i].c, pontos[i][1] + v[i].uy * v[i].c]);
  const fim = [pontos[n - 1][0] + v[n - 1].ux * v[n - 1].c, pontos[n - 1][1] + v[n - 1].uy * v[n - 1].c];
  const erro = Math.hypot(fim[0], fim[1]);
  let dobro = 0;
  for (let i = 0; i < n; i++) { const a = pontos[i], b = pontos[(i + 1) % n]; dobro += a[0] * b[1] - b[0] * a[1]; }
  return { pontos, fecha: erro <= LEV_TOLERANCIA, erro: Math.round(erro * 10) / 10, lacuna: fim, area: Math.round(Math.abs(dobro) / 2 / 100) / 100, orient: dobro >= 0 ? 1 : -1 };
}
const levNormal = (ux, uy, o) => (o > 0 ? [uy, -ux] : [-uy, ux]);
function levIntervalo(vao, comp) {
  const l = vao.largura;
  const ini = /^(true|s)/i.test(String(vao.centralizado)) || vao.distancia == null ? (comp - l) / 2 : vao.ref === "fim" ? comp - vao.distancia - l : vao.distancia;
  return [ini, ini + l];
}
// Cota só mostra o que é REAL (07/12/2026): comprimento digitado/confirmado da parede; sem ele, o que sobra da parede é escala do desenho e não vira número.
// "distancia_aprox": a distância saiu de onde a abertura foi largada no desenho, sem a parede medida. Não conta como medida conferida até o usuário digitar ou confirmar.
function levVaoAprox(v, sim) { if (sim) v.distancia_aprox = true; else delete v.distancia_aprox; }
function levParedeMedida(amb, i) {
  const p = (amb.paredes || [])[i]; if (!p) return null;
  if (p.angular && p.angular.metodo === "catetos") return p.angular.a && p.angular.b ? levVetores(amb)[i].c : null;
  return p.medida || null;
}
// distâncias canto inicial -> vão (antes) e vão -> canto final (depois); null = não se sabe
function levCotasDoVao(vao, medida) {
  if (vao.distancia_aprox) return { antes: null, depois: null };
  if (medida) { const [ini, fim] = levIntervalo(vao, medida); return { antes: ini, depois: medida - fim }; }
  if (/^(true|s)/i.test(String(vao.centralizado)) || vao.distancia == null) return { antes: null, depois: null };
  return vao.ref === "fim" ? { antes: null, depois: vao.distancia } : { antes: vao.distancia, depois: null };
}
// Situação do desenho do ambiente na lista (04/12/2026): sem desenho · em andamento (cantos marcados ou rascunho aberto, contorno ainda aberto) · fechado (paredes fechadas, faltam medidas) · cotado (fechado e sem nada pendente).
function levEstadoAmb(a) {
  if (a.modo === "foto") return levPendentes(a).length ? { k: "and", rotulo: "foto: cotando" } : { k: "cot", rotulo: "foto cotada" };
  const d = levDesenhoDoAmbiente(a), rasc = lev.local && lev.local.rasc && lev.local.rasc[a.id], fonte = d.fonte || rasc || a, n = (fonte.cantos || []).length;
  if (!n) return { k: "sem", rotulo: "sem desenho" };
  if (rasc && (rasc.cantos || []).length) return { k: "and", rotulo: "iniciado" };            // há rascunho em edição: nunca "fechado"
  if (!d.fechado || d.origem !== "gravado") return { k: "and", rotulo: "iniciado" };
  // "fechado" SÓ depois de tocar em Finalizar (a.finalizado === true, gravado no ambiente; limpo ao editar/Reiniciar). DADO ANTIGO sem o marcador (finalizado indefinido):
  // vale a regra anterior de contorno fechado + cotas completas = "cotado ✓"; contorno fechado com cotas faltando = "iniciado".
  const pend = levPendentes(fonte).length;
  if (fonte.finalizado === false) return { k: "and", rotulo: "iniciado" };
  if (fonte.finalizado === true) return pend ? { k: "fec", rotulo: "fechado" } : { k: "cot", rotulo: "cotado ✓" };
  return pend ? { k: "and", rotulo: "iniciado" } : { k: "cot", rotulo: "cotado ✓" };
}
function levDesenhoDoAmbiente(a) {
  const rasc = lev.local && lev.local.rasc && lev.local.rasc[a.id], nc = (f) => (f && f.cantos && f.cantos.length) || 0;
  let fonte = null, origem = "";
  // O rascunho em edição vale mais que o gravado (04/12/2026, Eduardo: a prévia do pavimento tem que ser a MESMA do editor, que abre `rasc || a`): senão o pavimento mostrava o desenho antigo, "torto".
  if (a.modo !== "foto") { if (nc(rasc) >= 2) { fonte = rasc; origem = "rascunho"; } else if (nc(a) >= 3) { fonte = a; origem = "gravado"; } else if (nc(a) >= 2) { fonte = a; origem = "gravado"; } }
  if (!fonte) return { fonte: null, cantos: [], fechado: false, geo: null, pontos: [], origem: "" };
  const cantos = fonte.cantos, fechado = cantos.length >= 3 && fonte.fechado !== false, geo = cantos.length >= 3 ? levGeo(fonte) : null;
  return { fonte, cantos, fechado, geo, pontos: fechado && geo ? geo.pontos : cantos.map((p) => [p[0], p[1]]), origem };
}
function levPendentes(amb) {
  if (amb.conjunto) return [];                                           // desenho conjunto já separado em ambientes: não conta
  const f = [];
  if (amb.modo === "foto") {
    (amb.foto.cotas || []).forEach((c) => { if (!c.medida) f.push({ id: "foto:" + c.id, rotulo: c.rotulo }); });
    if (!amb.pe_direito) f.push({ id: "pe_direito", rotulo: "Pé-direito" });
    return f;
  }
  const n = amb.cantos.length;
  amb.paredes.forEach((p, i) => {
    const a = p.angular, nome = `Parede ${LEV_PAR}${i + 1}`;
    if (a && a.metodo === "catetos") {
      if (!a.a) f.push({ id: `parede:${i}:a`, rotulo: `${nome} em ângulo: avanço na parede anterior` });
      if (!a.b) f.push({ id: `parede:${i}:b`, rotulo: `${nome} em ângulo: avanço na parede seguinte` });
      return;
    }
    if (!p.medida) f.push({ id: "parede:" + i, rotulo: nome });
    if (p.corte && !p.altura) f.push({ id: `parede:${i}:altura`, rotulo: `${nome}: altura do trecho` });
    if (a && a.metodo === "triangulo" && !a.d) f.push({ id: `parede:${i}:diagonal`, rotulo: `${nome} em ângulo: diagonal entre as pontas` });
    if (a && a.metodo === "angulo" && !a.angulo && !p.angulo) f.push({ id: `parede:${i}:angulo`, rotulo: `${nome} em ângulo: ângulo no canto` });
  });
  // Geral (ponta a ponta) não é mais cobrada (04/12/2026): em parede reta a medida da parede já é a geral.
  if (n === 4 && amb.diagonais && amb.diagonais.ativo) [1, 2].forEach((k) => { if (!amb.diagonais["d" + k]) f.push({ id: "diagonal:" + k, rotulo: `Diagonal de conferência ${k}` }); });
  if (!amb.pe_direito) f.push({ id: "pe_direito", rotulo: "Pé-direito" });
  amb.vaos.forEach((v) => {
    if (!v.confirmado) f.push({ id: `vao:${v.id}:medidas`, rotulo: `${LEV_VAOS[v.tipo]} da parede ${LEV_PAR}${v.parede + 1}: medidas` });
    if ((v.distancia == null || v.distancia_aprox) && !/^(true|s)/i.test(String(v.centralizado))) f.push({ id: `vao:${v.id}:distancia`, rotulo: `${LEV_VAOS[v.tipo]} da parede ${LEV_PAR}${v.parede + 1}: distância${v.distancia_aprox ? " (aproximada pelo desenho)" : ""}` });
  });
  (amb.escadas || []).forEach((e) => {
    if (!e.largura) f.push({ id: `escada:${e.id}:largura`, rotulo: "Escada: largura do lance" });
    if (!e.altura_total) f.push({ id: `escada:${e.id}:altura`, rotulo: "Escada: altura entre pisos" });
    if (e.individual) (e.degraus_ind || []).forEach((d, k) => { if (!d.espelho) f.push({ id: `escada:${e.id}:degrau:${k + 1}:espelho`, rotulo: `Escada, degrau ${k + 1}: espelho` }); if (!d.piso) f.push({ id: `escada:${e.id}:degrau:${k + 1}:piso`, rotulo: `Escada, degrau ${k + 1}: pisada` }); });
  });
  (amb.divisorias || []).forEach((d, k) => { if (!d.medida) f.push({ id: "div:" + d.id, rotulo: `Divisória DV${k + 1}` }); });
  (amb.zonas_pd || []).forEach((z) => { if (!z.altura) f.push({ id: "zona:" + z.id, rotulo: `Pé-direito da zona ${z.rotulo || "sem nome"}` }); });
  amb.paredes.forEach((p, i) => (p.pontos || []).forEach((t) => {
    if (t.x == null) f.push({ id: `ponto:${t.id}:x`, rotulo: `${LEV_SIGLAS[t.sigla] || "Ponto"} da parede ${LEV_PAR}${i + 1}: distância do canto` });
    if (t.altura == null) f.push({ id: `ponto:${t.id}:altura`, rotulo: `${LEV_SIGLAS[t.sigla] || "Ponto"} da parede ${LEV_PAR}${i + 1}: altura do piso` });
    if ((t.sigla === "VS" || t.sigla === "RL") && t.afast == null) f.push({ id: `ponto:${t.id}:afast`, rotulo: `${LEV_SIGLAS[t.sigla]} da parede ${LEV_PAR}${i + 1}: afastamento da parede` });
  }));
  return f;
}
// ------------------------------------------------------------------ sugestão de cotas pelo fechamento do contorno (04/12/2026)
// Com o contorno fechado e só 1 parede sem medida (ou 2 não paralelas), o valor que falta sai do fechamento do polígono (soma dos vetores = 0), com a direção de cada parede vinda do croqui.
// Só sugere quando é seguro: nenhuma parede em ângulo; com 1 parede livre o desvio lateral do fechamento tem de ser pequeno (croqui ortogonal); valor >= 5 cm. NUNCA preenche sozinho: aparece
// esmaecido ("4 · 312?") até a pessoa aceitar (tocar nele ou "Aceitar sugestões"); aceito vira medida normal marcada em `amb.calculadas`. Devolve { [indiceDaParede]: { valor, croqui, destoa } }.
function levSugestoes(amb) {
  const r = {}, n = (amb.cantos || []).length;
  if (amb.modo === "foto" || n < 3) return r;
  const aberto = amb.fechado === false, nw = aberto ? n - 1 : n, u = [];
  for (let i = 0; i < nw; i++) {
    const p = amb.paredes[i] || {}; if (p.angulo || p.angular) return r;
    const a = amb.cantos[i], b = amb.cantos[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-9) return r;
    u.push([dx / L, dy / L, L]);
  }
  // O croqui não tem escala real: compara com o comprimento DESENHADO na escala das paredes já medidas (soma das medidas / soma do desenho delas), senão qualquer croqui à mão "destoa" (04/12/2026: aviso falso de 41%).
  const digitada = (i) => (amb.paredes[i] || {}).medida || null, conhecida = (i) => digitada(i) || (r[i] && r[i].valor) || null;
  let sm = 0, sc = 0; for (let i = 0; i < nw; i++) { const m = digitada(i); if (m) { sm += m; sc += u[i][2]; } }
  const esc = sm > 0 && sc > 0 ? sm / sc : 1;
  const por = (i, v) => { const val = Math.round(v), esp = u[i][2] * esc; if (conhecida(i) || !(val >= 5)) return; r[i] = { valor: val, croqui: Math.round(esp), destoa: Math.abs(val - esp) / esp > 0.25 }; };
  Object.entries(levSugVizinhos(amb, nw)).forEach(([i, v]) => por(+i, v));       // parede em comum, ponta com ponta: a medida de um vale no outro
  for (let volta = 0; volta < 6; volta++) {                                       // em cascata: uma sugestão alimenta a próxima
    const antes = Object.keys(r).length;
    if (!aberto) levSugFechamento(u, conhecida, por);
    levSugTrechos(amb, u, conhecida, por);
    if (Object.keys(r).length === antes) break;
  }
  return r;
}
// o que falta para o polígono fechar, quando só há 1 parede livre (desvio lateral pequeno) ou 2 não paralelas
function levSugFechamento(u, conhecida, por) {
  const liv = []; let rx = 0, ry = 0;
  u.forEach((v, i) => { const m = conhecida(i); if (m) { rx -= m * v[0]; ry -= m * v[1]; } else liv.push(i); });
  if (liv.length === 1) { const j = liv[0], s = rx * u[j][0] + ry * u[j][1], perp = Math.abs(rx * u[j][1] - ry * u[j][0]); if (perp <= Math.max(8, 0.08 * Math.abs(s))) por(j, s); }
  else if (liv.length === 2) {
    const [j, k] = liv, det = u[j][0] * u[k][1] - u[k][0] * u[j][1];
    const cj = (rx * u[k][1] - u[k][0] * ry) / det, ck = (u[j][0] * ry - u[j][1] * rx) / det;
    if (Math.abs(det) >= 0.2 && cj >= 5 && ck >= 5) { por(j, cj); por(k, ck); }
  }
}
// Sugestão TRECHO A TRECHO (08/12/2026, Eduardo): com a medida inteira de um lado e os outros pedaços do lado oposto, o pedaço que falta sai por diferença, mesmo faltando paredes em outro canto.
// Em cada eixo, cantos na mesma linha do croqui valem como a mesma posição; as paredes conhecidas ligam as posições; parede sem medida entre duas posições já ligadas é calculada. Medidas que se contradizem não sugerem nada
// (`ruins` recebe a diferença, para o aviso).
// Os dois caminhos que se contradizem (17/12/2026): da raiz do grupo até o canto `b` (já medido) e da raiz até `a` mais a parede `w` que fecha o ciclo; o começo em comum sai.
function levSugCaminhos(pai, a, b, w, v) {
  const cadeia = (n) => { const r = []; while (pai[n]) { r.unshift({ w: pai[n][1], v: pai[n][2] }); n = pai[n][0]; } return r; };
  const A = cadeia(a).concat([{ w, v }]), B = cadeia(b);
  while (A.length && B.length && A[0].w === B[0].w && A[0].v === B[0].v) { A.shift(); B.shift(); }
  return { a: A, b: B };
}
function levSugTrechos(amb, u, conhecida, por, ruins) {
  const c = amb.cantos, n = c.length, nw = u.length;
  [0, 1].forEach((e) => {
    const vals = c.map((p) => p[e]), tol = Math.max(3, (Math.max(...vals) - Math.min(...vals)) * 0.015), no = []; let g = -1, ant = null;
    c.map((p, i) => i).sort((a, b) => c[a][e] - c[b][e]).forEach((i) => { if (ant == null || c[i][e] - ant > tol) g++; ant = c[i][e]; no[i] = g; });
    const eixo = (i) => Math.abs(u[i][e]) >= 0.99, lig = [];
    for (let i = 0; i < nw; i++) { const m = conhecida(i); if (m && eixo(i)) { const j = (i + 1) % n, v = m * Math.sign(u[i][e]); (lig[no[i]] = lig[no[i]] || []).push([no[j], v, i]); (lig[no[j]] = lig[no[j]] || []).push([no[i], -v, i]); } }
    const pos = [], grupo = [], ruim = new Set(), pai = [];
    lig.forEach((_, ini) => { if (pos[ini] != null) return; pos[ini] = 0; grupo[ini] = ini; const fila = [ini]; while (fila.length) { const a = fila.pop(); lig[a].forEach(([b, v, w]) => { if (pos[b] == null) { pos[b] = pos[a] + v; grupo[b] = ini; pai[b] = [a, w, v]; fila.push(b); } else if (Math.abs(pos[b] - pos[a] - v) > 3) { ruim.add(ini); const dif = Math.abs(pos[b] - pos[a] - v); if (ruins && !(ruins[e] && ruins[e].diff >= dif)) ruins[e] = Object.assign({ diff: dif }, levSugCaminhos(pai, a, b, w, v)); } }); } });
    for (let i = 0; i < nw; i++) {
      const a = no[i], b = no[(i + 1) % n];
      if (conhecida(i) || !eixo(i) || a === b || pos[a] == null || pos[b] == null || grupo[a] !== grupo[b] || ruim.has(grupo[a])) continue;
      por(i, (pos[b] - pos[a]) * Math.sign(u[i][e]));
    }
  });
}
// Paredes sem medida de frente, PONTA COM PONTA, para uma parede medida de um ambiente vizinho (parede em comum inteira): { indice: medida do vizinho }.
function levSugVizinhos(amb, nw) {
  const saida = {};
  if (typeof levFolhaGirar !== "function" || !lev.doc) return saida;
  const pav = lev.doc.pavimentos.find((p) => p.ambientes.some((x) => x.id === amb.id)), meu = pav && pav.ambientes.find((x) => x.id === amb.id);
  if (!meu || !meu.pos) return saida;
  const mundo = (a, pts) => pts.map((p) => { const q = levFolhaGirar((a.pos && a.pos.giro) || 0, p); return [q[0] + a.pos.x, q[1] + a.pos.y]; });
  const eu = mundo(meu, amb.fechado === false ? amb.cantos : levGeo(amb).pontos), esp = amb.espessura_parede || lev.doc.espessura_parede, recusadas = {};
  pav.ambientes.forEach((o) => {
    if (o.id === amb.id || o.conjunto || !o.pos) return;
    const d = levDesenhoDoAmbiente(o); if (!d.fonte || d.pontos.length < 2) return;
    const outro = mundo(o, d.pontos);
    for (let i = 0; i < nw; i++) {
      if ((amb.paredes[i] || {}).medida) continue;
      const a = eu[i], b = eu[(i + 1) % eu.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 1)) continue;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      for (let j = 0; j < outro.length; j++) {
        const m = ((d.fonte.paredes || [])[j] || {}).medida; if (!m) continue;
        const c = outro[j], e = outro[(j + 1) % outro.length], dist = Math.abs((c[0] - a[0]) * -uy + (c[1] - a[1]) * ux), dist2 = Math.abs((e[0] - a[0]) * -uy + (e[1] - a[1]) * ux);
        if (dist < 0.5 || dist >= 2 * esp || Math.abs(dist - dist2) > 3) continue;
        const t0 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t1 = (e[0] - a[0]) * ux + (e[1] - a[1]) * uy;
        if (Math.abs(Math.min(t0, t1)) > 5 || Math.abs(Math.max(t0, t1) - L) > 5) continue;
        if (saida[i] != null && Math.abs(saida[i] - m) > 1) recusadas[i] = true;
        saida[i] = m;
      }
    }
  });
  Object.keys(recusadas).forEach((i) => delete saida[i]);
  return saida;
}
function levSugAceitar(ids) {
  const a = levAmb(); if (!a) return;
  const sg = levSugestoes(a), lista = ids || Object.keys(sg).map((i) => "parede:" + i), emDes = typeof ed !== "undefined" && ed.amb && document.getElementById("levd"), antes = emDes ? levDesSnap() : null; let n = 0;
  lista.forEach((id) => { const i = +id.split(":")[1], s = sg[i]; if (!s) return; levAplicarCota(a, id, s.valor); (a.calculadas = a.calculadas || {})[id] = true; n++; });
  if (!n) return;
  levMarcarSujo(); if (emDes) levDesMudou(antes); else levTocar();
  avisar(`${n} medida(s) aceita(s): calculadas pelas outras medidas.`);
}
// medidas digitadas que não fecham entre si (por eixo), mesmo com paredes ainda sem medida
function levSugContradicoes(amb) { return levSugContradicoesDet(amb).map((x) => x.texto); }
function levSugTexto(det, e) {                                           // "Horizontais: W2 1208 de um lado; W16 971 + W5 225 = 1196 do outro, diferença 12,5 cm (lado de W2 maior)."
  const soma = (p) => p.reduce((t, x) => t + x.v, 0), sinal = soma(det.b) < 0 || (soma(det.b) === 0 && soma(det.a) < 0) ? -1 : 1;
  const lado = (p) => { const tot = soma(p) * sinal, tx = p.map((x, k) => `${k ? (Math.sign(x.v) * sinal > 0 ? " + " : " − ") : (Math.sign(x.v) * sinal < 0 ? "−" : "")}${LEV_PAR}${x.w + 1} ${levFmt(Math.abs(x.v))}`).join(""); return { tx: p.length > 1 ? `${tx} = ${levFmt(Math.round(tot * 10) / 10)}` : tx, tot }; };
  const A = lado(det.a), B = lado(det.b), maior = A.tot >= B.tot ? det.a : det.b;
  return `${+e ? "Verticais" : "Horizontais"}: ${A.tx} de um lado; ${B.tx} do outro, diferença ${levFmt(Math.round(det.diff * 10) / 10)} cm (lado de ${LEV_PAR}${maior[0].w + 1} maior). Confira estas medidas antes de aceitar sugestões.`;
}
function levSugContradicoesDet(amb) {                                    // [{ texto, paredes: [índices], eixo }]
  const n = (amb.cantos || []).length, ruins = {};
  if (amb.modo === "foto" || n < 3 || (amb.paredes || []).some((p) => p.angulo || p.angular) || !(amb.paredes || []).some((p) => !p.medida)) return [];
  const u = []; for (let i = 0; i < (amb.fechado === false ? n - 1 : n); i++) { const a = amb.cantos[i], b = amb.cantos[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; u.push([(b[0] - a[0]) / L, (b[1] - a[1]) / L, L]); }
  levSugTrechos(amb, u, (i) => (amb.paredes[i] || {}).medida || null, () => {}, ruins);
  return Object.keys(ruins).map((e) => ({ texto: levSugTexto(ruins[e], e), eixo: +e, paredes: [...new Set(ruins[e].a.concat(ruins[e].b).map((x) => x.w))].sort((p, q) => p - q) }));
}
function levSugAvisos(amb) {
  const sg = levSugestoes(amb);
  return levSugContradicoes(amb).concat(Object.keys(sg).filter((i) => sg[i].destoa).map((i) => `Sugestão da parede ${LEV_PAR}${+i + 1} (${levFmt(sg[i].valor)} cm) difere ${Math.round(Math.abs(sg[i].valor - sg[i].croqui) / sg[i].croqui * 100)}% do desenho: confira as outras medidas antes de aceitar.`));
}
function levAvisos(amb) {
  const s = [], g = levGeo(amb);
  if (amb.modo === "foto") return s;
  levSugAvisos(amb).forEach((t) => s.push(t));
  if (g.pontos.length && !g.fecha && !amb.paredes.some((p) => !p.medida)) s.push(`O contorno não fecha: sobram ${levFmt(g.erro)} cm entre a última parede e o 1º canto. Confira as medidas.`);
  const dg = amb.diagonais, p = g.pontos;
  if (dg && dg.ativo && dg.d1 && dg.d2 && p.length === 4) {
    const c1 = Math.hypot(p[2][0] - p[0][0], p[2][1] - p[0][1]), c2 = Math.hypot(p[3][0] - p[1][0], p[3][1] - p[1][1]);
    if (Math.abs(dg.d1 - dg.d2) > 3) s.push(`Fora de esquadro: as diagonais medem ${levFmt(dg.d1)} e ${levFmt(dg.d2)} cm (diferença de ${levFmt(Math.abs(dg.d1 - dg.d2))} cm).`);
    else if (Math.abs(dg.d1 - c1) > 3 || Math.abs(dg.d2 - c2) > 3) s.push("As diagonais medidas diferem das calculadas pelas paredes: confira as medidas.");
  }
  const v = g.pontos.length ? levVetores(amb) : [];
  amb.vaos.forEach((x) => { if (v[x.parede]) { const [a, b] = levIntervalo(x, v[x.parede].c); if (a < -0.5 || b > v[x.parede].c + 0.5) s.push(`${LEV_VAOS[x.tipo]} da parede ${LEV_PAR}${x.parede + 1} passa do comprimento da parede.`); } });
  return s;
}
const levFaltaAmb = (a) => (levEstadoAmb(a).k === "sem" ? 0 : levPendentes(a).length);          // ambiente sem desenho não conta "faltam" (o pé-direito pendente sozinho não vale)
// Pavimento e topo contam AMBIENTES ainda por levantar (04/12/2026, Eduardo: "pendente 13/14 ... quantos ambientes ainda faltam levantar"): levantado = desenho finalizado e todas as cotas preenchidas ("cotado").
const levAmbPendente = (a) => levEstadoAmb(a).k !== "cot";
const levFaltaDoPav = (p) => p.ambientes.filter(levAmbPendente).length;
const levTotalFalta = () => (lev.doc ? lev.doc.pavimentos.reduce((t, p) => t + levFaltaDoPav(p), 0) : 0);
const levTotalAmbientes = () => (lev.doc ? lev.doc.pavimentos.reduce((t, p) => t + p.ambientes.length, 0) : 0);
const levChipPav = (p) => (!p.ambientes.length ? "" : `<span class="lev-chip ${levCor(levFaltaDoPav(p))}">${levFaltaDoPav(p) ? "pendente " + levFaltaDoPav(p) + "/" + p.ambientes.length : "ok"}</span>`);

// ------------------------------------------------------------------ guardar no aparelho e enviar ao Arq
const levChave = () => "dudoo_lev_" + lev.proj.id;
// Rascunhos que acompanham o aparelho (05/12/2026): cada um leva `_em` (última mudança), `_h` (impressão do conteúdo), `_env`/`_sent` (o que já foi enviado). Sobem junto com o levantamento e voltam nos outros aparelhos; o mais novo vale.
const levHash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return t.length + ":" + h; };
function levCarimbarRasc() {
  Object.values(lev.local.rasc || {}).forEach((r) => { if (!r || typeof r !== "object") return; const { _em, _h, _env, _sent, ...conteudo } = r, h = levHash(JSON.stringify(conteudo)); if (h !== _h) { r._h = h; r._em = levAgora(); } });
}
function levRascEstado(r) {                                              // situação do rascunho deste aparelho (para saber se já subiu ao Dudoo)
  const hora = (t) => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };
  const versao = typeof VERSAO_WEB_TEXTO !== "undefined" ? ` · app v${VERSAO_WEB_TEXTO}` : "";
  if (r._env && r._env === r._em) return `Rascunho neste aparelho · já enviado ao Dudoo${r._sent ? " em " + hora(r._sent) : ""}${versao}`;
  return `Rascunho neste aparelho · ainda não enviado (sobe sozinho em até 20 s, ou toque em Enviar)${versao}`;
}
function levRascApagar(id) { if (lev.local.rasc[id] === undefined) return; delete lev.local.rasc[id]; (lev.local.rascApagados = lev.local.rascApagados || []).push(id); }
// A foto do Dudoo pode estar ATRASADA (o computador ainda não leu o que este aparelho enviou): ela nunca desfaz o que foi enviado daqui (08/12/2026: ambiente finalizado voltava ao desenho antigo).
function levRascDoServidor(servidor, enviadoEm) {
  const atrasada = !!enviadoEm && (!servidor || levInst(servidor.atualizado_em) < levInst(enviadoEm));
  const sr = (servidor && servidor.rascunhos) || {}, apagados = lev.local.rascApagados || [];
  Object.keys(sr).forEach((id) => {
    const r = sr[id], loc = lev.local.rasc[id]; if (!r || apagados.includes(id) || (!loc && atrasada && levInst(r._em) <= levInst(enviadoEm))) return;
    const adotar = () => { lev.local.rasc[id] = Object.assign(levClone(r), { _env: r._em, _sent: r._em }); };
    if (!loc) adotar();
    else if (levInst(r._em) > levInst(loc._em)) { if (levInst(loc._em) > levInst(loc._env) && !confirm("Este ambiente tem um rascunho de desenho mais novo em outro aparelho, mas você também mexeu aqui sem enviar.\n\nOK = usar o do outro aparelho.\nCancelar = manter o daqui.")) return; adotar(); }
  });
  Object.keys(lev.local.rasc).forEach((id) => {                                              // finalizado/descartado em outro aparelho: some daqui também (só se este já tinha sido enviado e o computador já processou)
    const loc = lev.local.rasc[id]; if (sr[id] || !loc || !loc._env || loc._env !== loc._em || !loc._sent || !servidor || !servidor.atualizado_em) return;
    if (levInst(servidor.atualizado_em) >= levInst(loc._em)) delete lev.local.rasc[id];
  });
}
// ------------------------------------------------------------------ junção entre aparelhos (08/12/2026), o par de levantamentojuncao.py
// Cada ambiente leva `mudado_em` (quando o CONTEÚDO mudou): o Dudoo fica com o mais novo de cada um, e uma cópia velha deste aparelho não desfaz o que foi feito em outro.
const LEV_FORA_DO_CONTEUDO = ["id", "amb_id", "nome", "nome_aplicado", "pos", "pos_em", "nome_em", "campos_em", "mudado_em", "desenho_apagado", "veio_de", "fechado", "_em", "_h", "_env", "_sent"];
const levVazio = (v) => v === null || v === undefined || v === "" || v === false || (typeof v === "object" && (Array.isArray(v) ? !v.length : Object.values(v).every(levVazio)));
const levEstavel = (v) => (Array.isArray(v) ? "[" + v.map(levEstavel).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().filter((k) => !levVazio(v[k])).map((k) => k + ":" + levEstavel(v[k])).join(",") + "}" : JSON.stringify(v));
function levMarcaAmb(a) { const c = {}; Object.keys(a).forEach((k) => { if (!LEV_FORA_DO_CONTEUDO.includes(k) && !(k === "modo" && a[k] === "desenho")) c[k] = a[k]; }); return levHash(levEstavel(c)); }
const levAmbientesDe = (doc) => ((doc && doc.pavimentos) || []).flatMap((p) => p.ambientes.map((a) => ({ pav: p, amb: a })));
const levMarcaPos = (a) => JSON.stringify(a.pos || null);      // posição na folha: carimbo próprio (`pos_em`), para cópia velha de um aparelho não desgrudar o vizinho (16/12/2026)
// Carimbo POR CAMPO (16/12/2026; mesma regra de `levantamentojuncao.py`): cada campo abaixo tem em `campos_em` a hora em que ELE mudou, e o mais novo vale mesmo que o ambiente inteiro do outro lado seja mais novo.
const LEV_CAMPOS = ["pe_direito", "espessura_parede", "vaos", "divisorias", "pinos", "objetos", "escadas", "ficha", "anotacoes", "estrutura", "instalacoes", "espessuras", "alturas"], LEV_CAMPOS_DO_CONTORNO = ["vaos", "divisorias", "instalacoes", "espessuras", "alturas"];
const levValorCampo = (a, c) => (c === "instalacoes" ? (a.paredes || []).map((p) => p.pontos || []) : c === "espessuras" ? (a.paredes || []).map((p) => p.espessura || null) : c === "alturas" ? (a.paredes || []).map((p) => (p.altura || p.corte ? [p.altura || null, !!p.corte] : null)) : a[c]);
function levGravarCampo(a, c, v) {
  v = levClone(v);
  if (c === "instalacoes") (a.paredes || []).forEach((p, i) => { if (v && v[i] && v[i].length) p.pontos = v[i]; else delete p.pontos; });
  else if (c === "espessuras") (a.paredes || []).forEach((p, i) => { if (v && v[i]) p.espessura = v[i]; else delete p.espessura; });
  else if (c === "alturas") (a.paredes || []).forEach((p, i) => { delete p.altura; delete p.corte; if (v && v[i] && v[i][0]) p.altura = v[i][0]; if (v && v[i] && v[i][1]) p.corte = true; });
  else if (levVazio(v)) delete a[c]; else a[c] = v;
}
const levHashCampo = (a, c) => { const v = levValorCampo(a, c); return levHash(levEstavel(v === undefined ? null : v)); };
const levMarcaCampos = (a) => { const m = {}; LEV_CAMPOS.forEach((c) => { m[c] = levHashCampo(a, c); }); return m; };
function levJuntarCampos(junto, vencedor, perdedor) {            // traz do perdedor o que tem carimbo PRÓPRIO mais novo que o do vencedor (sem carimbo no vencedor vale o `mudado_em` dele)
  const carimbos = Object.assign({}, vencedor.campos_em || {}); let trouxe = false;
  LEV_CAMPOS.forEach((c) => {
    const tp = (perdedor.campos_em || {})[c]; if (!tp) return;
    if (levInst(tp) <= levInst(carimbos[c] || vencedor.mudado_em)) return;
    if (LEV_CAMPOS_DO_CONTORNO.includes(c) && (perdedor.paredes || []).length !== (vencedor.paredes || []).length) return;
    if (levHashCampo(perdedor, c) !== levHashCampo(vencedor, c)) { levGravarCampo(junto, c, levValorCampo(perdedor, c)); trouxe = true; }
    carimbos[c] = tp;
  });
  Object.keys(perdedor.campos_em || {}).forEach((c) => { if (LEV_CAMPOS.includes(c) && !carimbos[c]) carimbos[c] = perdedor.campos_em[c]; });
  if (Object.keys(carimbos).length) junto.campos_em = carimbos;
  return trouxe;
}
function levMarcarBase() { lev.marcas = {}; lev.marcasPos = {}; lev.marcasCampos = {}; levAmbientesDe(lev.doc).forEach(({ amb }) => { lev.marcas[amb.id] = levMarcaAmb(amb); lev.marcasPos[amb.id] = levMarcaPos(amb); lev.marcasCampos[amb.id] = levMarcaCampos(amb); }); }
function levCarimbarAmbientes() {
  if (!lev.marcas) return;
  const vazio = levHash("{}");
  levAmbientesDe(lev.doc).forEach(({ amb }) => { const p = levMarcaPos(amb); if (lev.marcasPos && lev.marcasPos[amb.id] !== undefined && lev.marcasPos[amb.id] !== p) amb.pos_em = levAgora(); if (lev.marcasPos) lev.marcasPos[amb.id] = p; });
  levAmbientesDe(lev.doc).forEach(({ amb }) => {
    const m = levMarcaCampos(amb), antes = lev.marcasCampos && lev.marcasCampos[amb.id];
    if (antes) LEV_CAMPOS.forEach((c) => { if (antes[c] !== m[c]) { amb.campos_em = amb.campos_em || {}; amb.campos_em[c] = levAgora(); } });
    if (lev.marcasCampos) lev.marcasCampos[amb.id] = m;
  });
  levAmbientesDe(lev.doc).forEach(({ amb }) => { const h = levMarcaAmb(amb); if (lev.marcas[amb.id] === h) return; if (lev.marcas[amb.id] !== undefined || h !== vazio) amb.mudado_em = levAgora(); lev.marcas[amb.id] = h; });
}
const levMesmoAmb = (r, a) => !!((r.id && r.id === a.id) || (r.amb_id && r.amb_id === a.amb_id));
// Excluir ambiente (17/12/2026): confirmação clara, reforçada quando há desenho/fotos; DESFAZER por 20 s (o ambiente volta com a hora de agora, mais nova que a exclusão, e o Dudoo o traz de volta).
// O envio leva `removidos`: o Dudoo apaga o ambiente do levantamento (com cópia do desenho em versões) e, no projeto, ARQUIVA se tiver imagens/itens ou apaga se estiver vazio.
function levAmbExcluir(id) {
  const f = levAchar(id); if (!f) return; const a = f.amb;
  const fotos = (lev.local.fotosPend || []).filter((m) => m.ambiente === a.id).length, tem = levAmbTemAlgo(a) || fotos > 0;
  const texto = tem ? `Excluir ${a.nome}?

O desenho, as medidas e as fotos deste ambiente também saem. No projeto, se ele tiver imagens ou itens, só é arquivado (nada se perde lá).

Depois de excluir, você tem alguns segundos para desfazer.`
    : `Excluir ${a.nome}?

Depois de excluir, você tem alguns segundos para desfazer.`;
  if (!confirm(texto)) return;
  lev.lixeira = { pavId: f.pav.id, idx: f.pav.ambientes.indexOf(a), amb: levClone(a), rasc: lev.local.rasc[a.id] ? levClone(lev.local.rasc[a.id]) : null, em: Date.now(), nome: a.nome };
  levAnotarRemovido(f.pav, a); f.pav.ambientes = f.pav.ambientes.filter((x) => x.id !== a.id); levRascApagar(a.id);
  lev.tela = "pav"; lev.pav = f.pav.id; levMarcarSujo(); levDesenhar();
  clearTimeout(lev.lixeiraT); lev.lixeiraT = setTimeout(() => { lev.lixeira = null; const el = document.getElementById("lev-desfazer"); if (el) el.remove(); }, 20000);
}
function levAmbDesfazerExclusao() {
  const x = lev.lixeira; if (!x || Date.now() - x.em > 20000) { lev.lixeira = null; return; }
  const pav = lev.doc.pavimentos.find((p) => p.id === x.pavId); if (!pav) { avisar("O pavimento não existe mais: não deu para desfazer."); return; }
  const a = x.amb, igual = (r) => levMesmoAmb(r, a);
  a.mudado_em = levAgora();                                                // mais nova que a exclusão: nenhuma cópia velha o mantém apagado
  lev.doc.removidos = (lev.doc.removidos || []).filter((r) => !igual(r)); lev.local.apagados = (lev.local.apagados || []).filter((r) => !igual(r));
  pav.ambientes.splice(Math.min(Math.max(x.idx, 0), pav.ambientes.length), 0, a);
  if (x.rasc) lev.local.rasc[a.id] = x.rasc;
  lev.lixeira = null; clearTimeout(lev.lixeiraT); levMarcarSujo(); levDesenhar(); avisar(`${a.nome} voltou.`);
}
const levLixeiraHtml = () => (lev.lixeira && Date.now() - lev.lixeira.em < 20000 ? `<div class="mini" id="lev-desfazer" style="display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--borda);border-radius:8px"><span>${esc(lev.lixeira.nome)} excluído.</span><button class="btn peq" data-lev="amb-desfaz">Desfazer</button></div>` : "");
function levAnotarRemovido(pav, a) { lev.doc.removidos.push({ id: a.id, amb_id: a.amb_id || "", nome: a.nome, pavimento: (pav && pav.nome) || "", em: levAgora() }); }
// Apagado aqui e ainda na foto do Dudoo (o computador não leu o envio): não volta. Mexido DEPOIS em outro aparelho volta.
const levApagadoAqui = (a) => (lev.local.apagados || []).concat(lev.doc.removidos || []).some((r) => levMesmoAmb(r, a) && levInst(a.mudado_em) <= levInst(r.em));
function levLimparApagados(servidor) {
  const doDudoo = levAmbientesDe(servidor).map((x) => x.amb), velho = Date.now() - 60 * 86400000;
  lev.local.apagados = (lev.local.apagados || []).filter((r) => levInst(r.em) > velho && (!servidor || levInst(servidor.atualizado_em) < levInst(r.em) || doDudoo.some((a) => levMesmoAmb(r, a) && levInst(a.mudado_em) <= levInst(r.em))));
}
function levTrazerDoDudoo(servidor) {                        // o que o Dudoo tem de mais novo (ou que falta aqui), sem mexer no que tem rascunho neste aparelho
  levAmbientesDe(servidor).forEach(({ pav: sp, amb: sa }) => {
    if (levApagadoAqui(sa)) return;
    const f = levAmbientesDe(lev.doc).find((x) => levMesmoAmb(sa, x.amb));
    if (f) {
      const a = f.amb;
      if (!a.amb_id && sa.amb_id) { a.amb_id = sa.amb_id; a.nome_aplicado = sa.nome_aplicado || sa.nome; }
      if (sa.nome && sa.nome_em && levInst(sa.nome_em) > levInst(a.nome_em)) { a.nome = sa.nome; a.nome_em = sa.nome_em; a.nome_aplicado = sa.nome_aplicado || sa.nome; }      // renomeado no Dudoo depois do renomear daqui: vale o mais novo
      if (sa.pos && levInst(sa.pos_em) > levInst(a.pos_em)) { a.pos = levClone(sa.pos); a.pos_em = sa.pos_em; }      // a posição mais recente vale, venha de onde vier (cópia velha daqui não desgruda o vizinho)
      if (levInst(sa.mudado_em) > levInst(a.mudado_em) && !lev.local.rasc[a.id]) {
        const novo = Object.assign(levClone(sa), { id: a.id, nome: a.nome, nome_em: a.nome_em || sa.nome_em, pos: a.pos || sa.pos, pos_em: a.pos_em || sa.pos_em });
        levJuntarCampos(novo, sa, a);                                    // o que mexi aqui DEPOIS de o Dudoo mexer naquele campo não se perde
        f.pav.ambientes[f.pav.ambientes.indexOf(a)] = novo;
      } else if (!lev.local.rasc[a.id]) levJuntarCampos(a, a, sa);      // o daqui é mais novo, mas um campo que o Dudoo mexeu depois vale
      return;
    }
    let pav = lev.doc.pavimentos.find((p) => p.nome.toLowerCase() === sp.nome.toLowerCase());
    if (!pav) { pav = levNovoPav(sp.nome, sp.tipo); lev.doc.pavimentos.push(pav); }
    if (!pav.ambientes.some((a) => a.nome.toLowerCase() === sa.nome.toLowerCase())) pav.ambientes.push(levClone(sa));
  });
}
let levAvisouEspaco = 0;
function levSemEspaco() {
  if (Date.now() - levAvisouEspaco < 60000) return;
  levAvisouEspaco = Date.now();
  avisar("ATENÇÃO: o aparelho está sem espaço e o levantamento NÃO está sendo salvo. Com internet, toque em Enviar agora e não feche o app.");
}
function levGravar() {
  levCarimbarRasc(); levCarimbarAmbientes();
  const ok = gravar(levChave(), { doc: lev.doc, sujo: !!lev.local.sujo, rasc: lev.local.rasc || {}, rascApagados: lev.local.rascApagados || [], apagados: lev.local.apagados || [], cron: lev.local.cron || null, fotosPend: lev.local.fotosPend || [], fundosPend: lev.local.fundosPend || [] });
  if (!ok) levSemEspaco();
  return ok;
}
function levMarcarSujo() { lev.local.sujo = true; levGravar(); }
function levAchar(ambId) { for (const p of lev.doc.pavimentos) { const a = p.ambientes.find((x) => x.id === ambId); if (a) return { pav: p, amb: a }; } return null; }

// Cópia antiga neste aparelho com o ambiente VAZIO e o Dudoo com o desenho: vale o desenho (08/12/2026). Não mexe no que foi apagado de propósito nem no que tem rascunho aqui.
function levPuxarDesenhos(servidor) {
  const vazio = (a) => ((a.cantos || []).length < 2) && !((a.foto && a.foto.cotas) || []).length;
  const doDudoo = []; (servidor.pavimentos || []).forEach((p) => p.ambientes.forEach((a) => { if (!vazio(a)) doDudoo.push(a); }));
  lev.doc.pavimentos.forEach((p) => p.ambientes.forEach((a, i) => {
    if (!vazio(a) || a.desenho_apagado || lev.local.rasc[a.id]) return;
    const s = doDudoo.find((x) => x.id === a.id || (a.amb_id && x.amb_id === a.amb_id)); if (!s) return;
    p.ambientes[i] = Object.assign(levClone(s), { id: a.id, nome: a.nome, pos: a.pos || s.pos });
  }));
}

function levCarregar(proj) {
  const local = ler("dudoo_lev_" + proj.id, null), servidor = proj.levantamento || null;
  lev.proj = proj; lev.lixeira = null;
  lev.local = { sujo: !!(local && local.sujo), rasc: (local && local.rasc) || {}, cron: (local && local.cron) || null, fotosPend: (local && local.fotosPend) || [], fundosPend: (local && local.fundosPend) || [], apagados: (local && local.apagados) || [] };
  lev.marcas = null;
  const enviadoEm = (local && local.doc && local.doc.atualizado_em) || "";
  if (!local || !local.doc) lev.doc = servidor ? levClone(servidor) : levNovoDoc();
  else if (!local.sujo && servidor && levInst(servidor.atualizado_em) >= levInst(enviadoEm)) lev.doc = levClone(servidor);   // nada por enviar e o Arq já leu o daqui: vale o do Arq
  else {
    lev.doc = local.doc;
    lev.doc.removidos = lev.doc.removidos || [];
    if (servidor) levTrazerDoDudoo(servidor);
  }
  lev.doc.removidos = lev.doc.removidos || [];
  lev.doc.pavimentos.forEach((p) => { p.ambientes = p.ambientes.filter((a) => !levApagadoAqui(a)); });
  levLimparApagados(servidor);
  if (servidor && local && local.doc) levPuxarDesenhos(servidor);
  lev.local.rascApagados = (local && local.rascApagados) || [];
  levRascDoServidor(servidor, enviadoEm);
  levMarcarBase();
  if (!lev.doc.pavimentos.length && !lev.doc.removidos.length) { /* projeto sem estrutura: a pessoa cria */ }
}

function levEnviar(silencioso) {
  levCarimbarAmbientes();
  lev.doc.atualizado_em = levAgora();
  const horas = levHorasParaEnviar(), corpo = levClone(lev.doc);
  if (horas) corpo.horas = [horas];
  levCarimbarRasc(); const rasc = {}, agora = levAgora(); Object.keys(lev.local.rasc || {}).forEach((id) => { const r = lev.local.rasc[id]; if (r._env !== r._em) rasc[id] = levClone(r); });
  const guardado = comando("levantamento_obra", { projeto: lev.proj.codigo, levantamento: corpo, rascunhos: rasc, rascunhos_removidos: lev.local.rascApagados || [] }, null);
  Object.keys(rasc).forEach((id) => { lev.local.rasc[id]._env = rasc[id]._em; lev.local.rasc[id]._sent = agora; }); lev.local.rascApagados = [];
  if (horas) levCronZerar();
  if (guardado !== false) { lev.local.apagados = (lev.local.apagados || []).concat(lev.doc.removidos || []); lev.doc.removidos = []; lev.local.sujo = false; }      // sem espaço para guardar o envio: continua "a enviar"
  levGravar();
  if (!silencioso) avisar("Levantamento enviado ao Dudoo. Os pavimentos e ambientes novos entram no projeto quando o computador abrir.");
}

// ------------------------------------------------------------------ tela do levantamento (estrutura)
function levAbrir(projetoId) {
  const proj = ((estado.dados && estado.dados.projetos) || []).find((x) => x.id === projetoId);
  if (!proj) return;
  levCarregar(proj);
  lev.tela = "inicio"; lev.pav = ""; lev.amb = "";
  let el = document.getElementById("lev");
  if (!el) { el = document.createElement("div"); el.id = "lev"; document.body.appendChild(el); }
  document.body.style.overflow = "hidden";
  levCronIniciar(); levTelaLigada(true); levPersistir(); levFotosSoltar();
  levDesenhar();
}
function levFechar() {
  levFecharPavimentoCanvas(); levCronPausar(); levTelaLigada(false);
  const el = document.getElementById("lev"); if (el) el.remove();
  document.body.style.overflow = "";
  if (lev.local && lev.local.sujo) levEnviar(true);
}
function levTopo(titulo, voltar, extra) {
  return `<div class="lev-topo"><button class="btn o peq" data-lev="${voltar}">‹ Voltar</button><b>${esc(titulo)}</b><span class="lev-extra">${extra || ""}${levIndicadores()}</span></div>`;
}
function levIndicadores() {
  const pend = levPendentesEnvio();
  return `<button class="lev-ind ${navigator.onLine ? "" : "lev-off"}${pend ? " lev-pend" : ""}" id="lev-rede" data-lev="enviar-agora" title="Enviar agora ao Dudoo">${levRedeTexto()}</button>` + `<button class="lev-ind" data-lev="cron-menu" title="Tempo no levantamento: pausar, retomar ou ajustar"><span id="lev-cron-ind">${lev.cron.pausado ? "⏸" : "⏱"} ${levFmtHora(levCronSeg())}</span></button>${lev.tela_ligada ? '<span class="lev-ind" title="A tela não apaga enquanto o levantamento está aberto">☀ tela ligada</span>' : ""}`;
}
const levCor = (n) => (n ? "lev-falta" : "lev-ok");

function levDesenhar() {
  const el = document.getElementById("lev"); if (!el) return;
  levFecharPavimentoCanvas();
  if (lev.tela === "pav") return levTelaPavimento(el);
  if (lev.tela === "amb") return levTelaAmbiente(el);
  const faltam = levTotalFalta();
  el.innerHTML = `${levTopo("Levantamento · " + lev.proj.codigo, "sair", faltam ? `<span class="lev-chip lev-falta">pendente ${faltam}/${levTotalAmbientes()}</span>` : "")}
    <div class="lev-corpo"><div class="mini">${esc(lev.proj.nome)}. Crie os pavimentos e os ambientes; cada ambiente tem a sua página de levantamento e o pavimento mostra todos juntos.</div>
    ${lev.doc.pavimentos.map((p, i) => `<div class="card lev-card toque" data-lev="pav" data-id="${p.id}"><div class="linha"><div class="t"><b>${esc(p.nome)}</b>
        <div class="p">${p.tipo === "externo" ? "Área externa" : "Interno"} · ${p.ambientes.length} ambiente(s)</div></div>
        ${levChipPav(p)}</div>
      <div class="lev-acoes">
        <button class="btn o peq" data-lev="pav-sobe" data-id="${p.id}" ${i === 0 ? "disabled" : ""}>↑</button><button class="btn o peq" data-lev="pav-desce" data-id="${p.id}" ${i === lev.doc.pavimentos.length - 1 ? "disabled" : ""}>↓</button>
        <button class="btn o peq" data-lev="pav-nome" data-id="${p.id}">Renomear</button><button class="btn o peq" data-lev="pav-exclui" data-id="${p.id}">Excluir</button></div></div>`).join("")
      || '<div class="vazio">Nenhum pavimento ainda. Comece criando o térreo.</div>'}
    <button class="btn" data-lev="pav-novo">+ Pavimento</button>
    <div class="mini" style="margin-top:12px">Espessura da parede (cm), para os desenhos e o DXF: <input class="campo lev-peq" id="lev-esp" readonly value="${levFmt(lev.doc.espessura_parede)}"></div>
    <div class="mini" style="margin-top:8px">Dudoo Web v${typeof VERSAO_WEB !== "undefined" ? VERSAO_WEB : "?"} · <button class="btn o peq" data-atualizar-app="1">Atualizar app</button></div>
    <button class="btn o" data-lev="offline">Baixar projeto para a obra${lev.local.offlineOk ? " ✓" : ""}</button><div class="mini" id="lev-lote">${typeof levLoteTexto === "function" ? esc(levLoteTexto()) : ""}</div><div id="lev-lote-res">${typeof levLoteResultadoHtml === "function" ? levLoteResultadoHtml() : ""}</div><button class="btn o peq" id="lev-lote-parar" data-lev="lote-parar" ${lev.loteEstado && lev.loteEstado.rodando ? "" : "hidden"}>Parar</button>
    <button class="btn o" data-lev="enviar">Enviar ao Dudoo agora</button>${lev.local.sujo ? '<div class="mini">Há alterações ainda não enviadas ao computador.</div>' : ""}</div>`;
}

function levTelaPavimento(el) {
  const pav = lev.doc.pavimentos.find((p) => p.id === lev.pav); if (!pav) { lev.tela = "inicio"; return levDesenhar(); }
  el.innerHTML = `${levTopo(pav.nome, "inicio", levChipPav(pav))}
    <div class="lev-corpo lev-pav">${levLixeiraHtml()}<div class="mini">Arraste os ambientes para ver como se conectam; ao soltar, eles encaixam pela parede em comum. Toque num ambiente para selecionar e girar; dois toques abrem o desenho dele; dois dedos ampliam e movem a área.</div>
      <div class="lev-quadro"><canvas id="lev-cv"></canvas></div>
      <div class="lev-acoes"><button class="btn o peq" data-lev="girar">Girar 90°</button><button class="btn o peq" data-lev="enquadrar">Enquadrar</button><button class="btn o peq" data-lev="arrumar">Arrumar em fila</button><button class="btn o peq" data-lev="pavdesfaz">Desfazer movimento</button><button class="btn o peq" data-lev="quadro">Quadro de esquadrias</button><button class="btn o peq" data-lev="norte">Norte</button><button class="btn o peq" data-lev="areas">Quadro de áreas</button></div>
      ${pav.ambientes.map((a, i) => `<div class="card lev-card toque" data-lev="amb" data-id="${a.id}"><div class="linha"><div class="t"><b>${esc(a.nome)}</b>
        <div class="p">${a.modo === "foto" ? "Foto do croqui" : levTextoDesenho(a)}</div></div>
        <span class="lev-estado"><span class="lev-chip lev-st-${levEstadoAmb(a).k}">${levEstadoAmb(a).rotulo}</span>
        ${levEstadoAmb(a).k === "sem" ? "" : `<span class="lev-chip ${levCor(levFaltaAmb(a))}">${levFaltaAmb(a) ? "faltam " + levFaltaAmb(a) : "ok"}</span>`}</span></div>
        <div class="lev-acoes">
        <button class="btn o peq" data-lev="amb-sobe" data-id="${a.id}" ${i === 0 ? "disabled" : ""}>↑</button><button class="btn o peq" data-lev="amb-desce" data-id="${a.id}" ${i === pav.ambientes.length - 1 ? "disabled" : ""}>↓</button><button class="btn o peq" data-lev="amb-nome" data-id="${a.id}">Renomear</button><button class="btn o peq" data-lev="amb-exclui" data-id="${a.id}" style="color:#B3261E">Excluir</button>${levAmbTemAlgo(a) ? `<button class="btn o peq lev-zerar" data-lev="amb-zerar" data-id="${a.id}" aria-label="Zerar o ambiente: apaga o desenho e tudo que tem dentro" title="Zerar o ambiente: apaga o desenho e tudo que tem dentro" style="margin-left:auto"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="#B3261E" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg></button>` : ""}</div></div>`).join("")
        || '<div class="vazio">Nenhum ambiente neste pavimento.</div>'}
      <button class="btn" data-lev="amb-novo">+ Ambiente</button></div>`;
  levMontarPavimentoCanvas(pav);
}

function levTelaAmbiente(el) {
  const f = levAchar(lev.amb); if (!f) { lev.tela = "inicio"; return levDesenhar(); }
  const a = levAmb() || f.amb, falta = levPendentes(a), g = levGeo(a), rasc = !!lev.local.rasc[f.amb.id];      // com rascunho, as faltas e sugestões são as dele (10/12/2026)
  const pronto = a.modo !== "foto" && (rasc ? lev.local.rasc[f.amb.id].finalizado === true : ["fec", "cot"].includes(levEstadoAmb(a).k));   // já finalizado: o botão é "Alterar ambiente"
  const converte = a.modo === "foto" && (a.foto.cotas || []).filter((c) => c.tipo === "parede" && c.medida).length >= 3;
  el.innerHTML = `${levTopo(a.nome, "pav", `<span class="lev-chip ${levCor(falta.length)}">${falta.length ? "faltam " + falta.length : "ok"}</span>`)}
    <div class="lev-corpo"><div class="seg lev-seg"><button class="${a.modo === "desenho" ? "on" : ""}" data-lev="modo" data-modo="desenho">Desenhar no iPad</button><button class="${a.modo === "foto" ? "on" : ""}" data-lev="modo" data-modo="foto">Foto do croqui</button></div>
      <div class="mini">${a.modo === "foto" ? "Tire ou escolha a foto do croqui feito à mão e trace cada cota sobre ela." : "Toque nos cantos das paredes; o Dudoo cria a lista de cotas para você preencher."}</div>
      ${a.modo === "foto" ? "" : ((rasc ? lev.local.rasc[a.id] : a).cantos || []).length >= 2 ? '<canvas id="lev-previa" class="lev-previa" data-lev="editar" aria-label="Prévia do croqui: toque para abrir o desenho"></canvas>' : '<div class="lev-previa lev-previa-vazia" data-lev="editar">O desenho aparece aqui</div>'}
      ${rasc ? `<div class="mini">${levRascEstado(lev.local.rasc[a.id])}</div>` : ""}
      <button class="btn" data-lev="editar">${pronto ? "Alterar ambiente" : rasc ? "Continuar de onde parou" : a.modo === "foto" ? "Abrir a foto e as cotas" : g.pontos.length ? "Abrir o desenho" : "Começar o desenho"}</button>
      ${a.modo !== "foto" && !pronto && (a.cantos || []).length >= 2 ? '<button class="btn" data-lev="finalizar-amb" style="background:#2F7D3B;border-color:#2F7D3B;color:#fff">Finalizar</button>' : ""}
      ${converte ? '<button class="btn o" data-lev="converter">Converter as paredes medidas em desenho</button>' : ""}
      <div class="lev-grade">
        <button class="btn o peq" data-lev="ficha">Ficha de observações${Object.keys(a.ficha || {}).length ? " ✓" : ""}</button>
        <button class="btn o peq ${a.cantos.length < 3 ? "lev-sem-desenho" : ""}" data-lev="vista">Vista da parede</button>
        <button class="btn o peq" data-lev="pdireito">Pé-direito e zonas${(a.zonas_pd || []).length ? " (" + a.zonas_pd.length + ")" : ""}</button>
        <button class="btn o peq" data-lev="escadas">Escadas${(a.escadas || []).length ? " (" + a.escadas.length + ")" : ""}</button>
        <button class="btn o peq" data-lev="pinos">Detalhes${(a.pinos || []).length ? " (" + a.pinos.length + ")" : ""}</button>
        <button class="btn o peq" data-lev="cortes">Detalhes em corte${(a.cortes || []).length ? " (" + a.cortes.length + ")" : ""}</button>
        <button class="btn peq" data-lev="detalhe-novo">Adicionar detalhe</button>
        <button class="btn peq" data-lev="foto-medidas">Foto com medidas</button>
        ${f.pav.tipo === "externo" ? `<button class="btn o peq" data-lev="piscinas">Piscina${(a.piscinas || []).length ? " (" + a.piscinas.length + ")" : ""}</button>` : ""}
      </div>
      ${levAvisos(a).map((t) => `<div class="card pendente"><div class="p" style="margin:0">${esc(t)}</div></div>`).join("")}
      <h2 class="sec">${falta.length ? "Falta medir · " + falta.length : "Tudo medido"}</h2>
      ${Object.keys(levSugestoes(a)).length ? `<button class="btn o peq" data-lev="sugtodas">Aceitar sugestões (${Object.keys(levSugestoes(a)).length})</button>` : ""}
      ${falta.map((c) => { const sg = c.id.startsWith("parede:") && !c.id.split(":")[2] ? levSugestoes(a)[+c.id.split(":")[1]] : null; return `<div class="card lev-item lev-falta-borda" data-lev="digitar" data-cota="${esc(c.id)}"><div class="p" style="margin:0">${esc(c.rotulo)} <span class="mini">· tocar para digitar</span>${sg ? ` <button class="btn o peq lev-sug" data-lev="sugaceitar" data-cota="${esc(c.id)}">Aceitar ${levFmt(sg.valor)}?</button>` : ""}</div></div>`; }).join("")}
      ${Object.keys(a.estimadas || {}).map((k) => `<div class="card lev-item lev-est-borda"><div class="p" style="margin:0">~ ${esc(levNomeCota(a, k))}: estimada pela foto (margem ~${levFmt(a.estimadas[k].margem_pct)}%). Confira com a trena.</div></div>`).join("")}
      <div class="lev-acoes" style="margin-top:14px"><button class="btn o peq" data-lev="amb-nome">Renomear</button><button class="btn o peq" data-lev="amb-exclui">Excluir ambiente</button></div></div>`;
  levPreviaAmbiente(rasc && lev.local.rasc[a.id] ? levClone(lev.local.rasc[a.id]) : a, null, { extra: true, cotas: true, pad: 64 });
}

// ------------------------------------------------------------------ página do pavimento: ambientes no lugar, arrastar e encaixar
const levPav = { cv: null, pav: null, arrasto: null, escala: 1, ox: 0, oy: 0, ajustado: false, sel: "", ptrs: new Map(), pinca: null, undo: [] };

// Ambiente sem desenho ainda: retângulo reservado (tracejado) para a pessoa poder arrastar e organizar (04/12/2026).
const levReservado = [[0, 0], [300, 0], [300, 250], [0, 250]];
const levSemDesenho = (a) => levDesenhoDoAmbiente(a).pontos.length < 2;
function levTextoDesenho(a) { const d = levDesenhoDoAmbiente(a); return d.fechado && d.geo && d.origem === "gravado" ? `${d.geo.area} m²` : d.pontos.length ? "desenho iniciado" : "sem desenho ainda"; }
function levMundo(a) {
  const g = a.pos.giro || 0, rot = ([x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]);
  const base = levDesenhoDoAmbiente(a).pontos;
  return (base.length < 2 ? levReservado : base).map((p) => { const r = rot(p); return [r[0] + a.pos.x, r[1] + a.pos.y]; });
}
function levLimites(pav) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  pav.ambientes.forEach((a) => levMundo(a).forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
  return x0 > x1 ? null : [x0, y0, x1, y1];
}
function levMontarPavimentoCanvas(pav) {
  const cv = document.getElementById("lev-cv"); if (!cv) return;
  levPav.cv = cv; levPav.pav = pav; levPav.ajustado = false; levPav.ptrs.clear(); levPav.pinca = null; levPav.arrasto = null; levPav.undo = [];
  if (pav.ambientes.length > 1 && pav.ambientes.every((a) => !a.pos.x && !a.pos.y)) levArrumarEmFila(pav, true); else levPosicionarSoltos(pav);
  levAjustarVista();
  cv.style.touchAction = "none";
  cv.addEventListener("pointerdown", levPavDown); cv.addEventListener("pointermove", levPavMove);
  cv.addEventListener("pointerup", levPavUp); cv.addEventListener("pointercancel", levPavUp);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); levPavZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); levPavDesenhar(); }, { passive: false });
  levPavDesenhar();
}
function levFecharPavimentoCanvas() { levPav.cv = null; levPav.arrasto = null; }
function levAjustarVista() {
  const cv = levPav.cv; if (!cv) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(100, Math.round(r.width * dpr)); cv.height = Math.max(100, Math.round(r.height * dpr));
  const b = levLimites(levPav.pav) || [0, 0, 400, 300], w = b[2] - b[0] + 160, h = b[3] - b[1] + 160;
  levPav.escala = Math.min(cv.width / w, cv.height / h); levPav.ox = (cv.width - (b[2] - b[0]) * levPav.escala) / 2 - b[0] * levPav.escala; levPav.oy = (cv.height - (b[3] - b[1]) * levPav.escala) / 2 - b[1] * levPav.escala;
}
function levPavDesenhar() {
  const cv = levPav.cv; if (!cv) return;
  const ctx = cv.getContext("2d"), s = levPav.escala, esp = lev.doc.espessura_parede;
  ctx.clearRect(0, 0, cv.width, cv.height);
  [...levPav.pav.ambientes].filter((x) => !x.conjunto).sort((x, y) => (x.id === levPav.sel) - (y.id === levPav.sel)).forEach((a) => {          // o selecionado vai para a frente
    const m = levMundo(a); if (m.length < 2) return;
    if (levSemDesenho(a)) {
      const X = (p) => p[0] * s + levPav.ox, Y = (p) => p[1] * s + levPav.oy;
      ctx.save(); ctx.beginPath(); m.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath();
      ctx.fillStyle = a.id === levPav.sel ? "rgba(156,138,110,.25)" : "rgba(156,138,110,.08)"; ctx.fill();
      ctx.setLineDash([10, 7]); ctx.lineWidth = 2; ctx.strokeStyle = "#8a8578"; ctx.stroke(); ctx.setLineDash([]);
      const cx = m.reduce((t, p) => t + p[0], 0) / m.length, cy = m.reduce((t, p) => t + p[1], 0) / m.length;
      ctx.fillStyle = "#555"; ctx.textAlign = "center"; ctx.font = `600 ${Math.max(14, 34 * s)}px Jost, sans-serif`; ctx.fillText(a.nome, X([cx, cy]), Y([cx, cy]));
      ctx.font = `${Math.max(11, 22 * s)}px Jost, sans-serif`; ctx.fillText("sem desenho ainda", X([cx, cy]), Y([cx, cy]) + Math.max(16, 34 * s));
      ctx.restore(); return;
    }
    const des = levDesenhoDoAmbiente(a), g = a.pos.giro || 0, local = ([x, y]) => { const r = g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]; return [r[0] + a.pos.x, r[1] + a.pos.y]; };
    levMiniAmbiente(ctx, a, m, s, levPav.ox, levPav.oy, { fechado: des.fechado, rotulo: true, sel: a.id === levPav.sel, fonteDesenho: des.fonte, local });
  });  levNortePintar(ctx, cv);
}
// UM desenhista de ambiente para a planta do pavimento e para a prévia da tela do ambiente (04/12/2026): contorno com quinas em esquadro (miter) e pontas retas, nome no meio.
// `m` = pontos em cm; `o.extra` liga vãos, pinos e o número de cada parede (prévia do croqui em andamento); `o.fechado` fecha o contorno e pinta o piso.
function levForaNormal(s, pts) {                                       // normal unitária da parede s apontando para FORA do contorno fechado pts (a face interna é a linha; a espessura cresce para fora)
  const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l;
  const mx = (s[0][0] + s[1][0]) / 2, my = (s[0][1] + s[1][1]) / 2;
  if (pts && pts.length >= 3 && levDentro([mx + nx * 0.5, my + ny * 0.5], pts)) { nx = -nx; ny = -ny; }
  return [nx, ny];
}
// divisórias na miniatura e na composição do pavimento, com os mesmos encontros da planta (levJuncoes); o.local leva o ponto solto {x,y} para as coordenadas de `m`
function levMiniDivisorias(ctx, a, m, s, ox, oy, o, fc, esp) {
  const fonte = o.fonteDesenho || a, n = m.length, tela = (p) => [p[0] * s + ox, p[1] * s + oy];
  const ponto = (an) => { if (an.p == null) return o.local ? o.local([an.x, an.y]) : [an.x, an.y]; const q = m[an.p], r = an.p < n - 1 || fc ? m[(an.p + 1) % n] : null; return q && (r || !an.t) ? (r ? [q[0] + (r[0] - q[0]) * an.t, q[1] + (r[1] - q[1]) * an.t] : q) : null; };
  const divs = (fonte.divisorias || []).map((d) => { const p = ponto(d.a), q = ponto(d.b); return p && q ? { a: tela(p), b: tela(q), w: Math.max(2, (d.espessura || levEsp(a)) * s) } : null; }).filter(Boolean);
  if (!divs.length) return;
  const paredes = [];
  for (let i = 0; i < n; i++) { if (!(i < n - 1 || fc)) continue; const sg = [m[i], m[(i + 1) % n]], nf = fc ? levForaNormal(sg, m) : null; paredes.push({ p0: tela(sg[0]), p1: tela(sg[1]), meia: fc ? 0 : esp / 2, m: nf ? [-nf[0], -nf[1]] : null, branco: 0, miolo: 0.6 }); }
  levJuncoesPintar(ctx, levJuncoes(divs, paredes).map((f) => (f.solido ? f : { solido: true, borda: [], quinas: [], branco: null, miolo: f.miolo })));      // paredes cheias na miniatura: a divisória também
}
function levMiniAmbiente(ctx, a, m, s, ox, oy, o) {
  const X = (p) => p[0] * s + ox, Y = (p) => p[1] * s + oy, n = m.length;
  ctx.save();
  ctx.beginPath(); m.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); if (o.fechado) ctx.closePath();
  if (o.fechado) { ctx.fillStyle = o.sel ? "rgba(156,138,110,.35)" : "rgba(156,138,110,.18)"; ctx.fill(); }
  const esp = Math.max(2, levEsp(a) * s);
  const fc = !!o.fechado && n >= 3;                                                                 // fechado: a espessura vai para FORA da face interna (recorta o lado de dentro)
  if (fc) { ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); m.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath(); ctx.clip("evenodd"); ctx.beginPath(); m.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath(); }
  if (levEspTem(a) && fc && m.length === (a.cantos || m).length) {                                   // espessura própria por parede: anel com o afastamento de cada uma (levContornoDeslocado)
    ctx.restore(); ctx.save();
    const T = m.map((p, i) => [[X(p), Y(p)], [X(m[(i + 1) % n]), Y(m[(i + 1) % n])]]), NF = m.map((p, i) => levForaNormal([p, m[(i + 1) % n]], m)), E = m.map((p, i) => Math.max(2, levEspP(a, i) * s));
    ctx.beginPath(); T.forEach((q, k) => { k ? ctx.lineTo(q[0][0], q[0][1]) : ctx.moveTo(q[0][0], q[0][1]); }); ctx.closePath(); levContornoDeslocado(T, NF, E).forEach((q, k) => { k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fillStyle = "#555"; ctx.fill("evenodd");
  } else if (levEspTem(a) && !fc) {
    ctx.lineJoin = "miter"; ctx.lineCap = "butt"; ctx.strokeStyle = "#555"; for (let i = 0; i < n - 1; i++) { ctx.lineWidth = Math.max(2, levEspP(a, i) * s); ctx.beginPath(); ctx.moveTo(X(m[i]), Y(m[i])); ctx.lineTo(X(m[i + 1]), Y(m[i + 1])); ctx.stroke(); }
  } else { ctx.lineWidth = fc ? esp * 2 : esp; ctx.strokeStyle = "#555"; ctx.lineJoin = "miter"; ctx.lineCap = "butt"; ctx.miterLimit = 4; ctx.stroke(); }
  if (fc) ctx.restore();
  levMiniDivisorias(ctx, a, m, s, ox, oy, o, fc, esp);
  const desl = (sg) => { if (!fc) return [0, 0]; const nf = levForaNormal(sg, m); return [nf[0] * esp / 2, nf[1] * esp / 2]; };        // meia espessura para fora (px)
  const seg = (i) => (i < n - 1 || (o.fechado && n > 2) ? [m[i], m[(i + 1) % n]] : null);
  if (o.destaque != null && seg(o.destaque)) { const sg = seg(o.destaque); const [dx0, dy0] = desl(sg); ctx.lineWidth = esp + 2; ctx.strokeStyle = "#D32F2F"; ctx.beginPath(); ctx.moveTo(X(sg[0]) + dx0, Y(sg[0]) + dy0); ctx.lineTo(X(sg[1]) + dx0, Y(sg[1]) + dy0); ctx.stroke(); }      // parede em foco (Vista da parede)
  if (o.extra) {
    (a.vaos || []).forEach((v) => {
      const sg = seg(v.parede); if (!sg) return;
      const esp = Math.max(2, levEspP(a, v.parede) * s), desl = (g) => { if (!fc) return [0, 0]; const nf0 = levForaNormal(g, m); return [nf0[0] * esp / 2, nf0[1] * esp / 2]; };      // a esquadria segue a espessura da parede dela
      const L = Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) || 1, ux = (sg[1][0] - sg[0][0]) / L, uy = (sg[1][1] - sg[0][1]) / L, [ini, fim] = levIntervalo(v, L);
      const p0 = [sg[0][0] + ux * ini, sg[0][1] + uy * ini], p1 = [sg[0][0] + ux * fim, sg[0][1] + uy * fim];
      const [sx, sy] = desl(sg);
      ctx.lineWidth = esp + 1; ctx.strokeStyle = "#EFEEEA"; ctx.beginPath(); ctx.moveTo(X(p0) + sx, Y(p0) + sy); ctx.lineTo(X(p1) + sx, Y(p1) + sy); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = v.tipo === "janela" || v.tipo === "porta_janela" ? "#2f6f9f" : "#8a5a2b";
      const nfv = levForaNormal(sg, m), simbolo = levEsqUsa(v, fim - ini) && levEsqPintar(ctx, v, { x: X(p0), y: Y(p0), ux, uy, nx: nfv[0], ny: nfv[1], esc: s, tb: fc ? 0 : -esp / 2, larg: fim - ini, esp: esp / s });      // símbolo do Util2000
      if (!simbolo) { ctx.beginPath(); ctx.moveTo(X(p0) + sx, Y(p0) + sy); ctx.lineTo(X(p1) + sx, Y(p1) + sy); ctx.stroke(); }
      if (!simbolo && (v.tipo === "porta" || v.tipo === "porta_janela")) {                                  // porta: folha aberta a 90 graus e o arco de giro (lado e dobradiça da ficha)
        const nf = levForaNormal(sg, m), lado = v.abertura === "fora" ? 1 : -1, hing = v.dobradica === "fim" ? p1 : p0, livre = v.dobradica === "fim" ? p0 : p1, Lf = Math.hypot(livre[0] - hing[0], livre[1] - hing[1]) * s;
        const hx = X(hing) + sx, hy = Y(hing) + sy, ex = nf[0] * lado, ey = nf[1] * lado, fx = X(livre) + sx, fy = Y(livre) + sy;
        ctx.lineWidth = 1.5; ctx.strokeStyle = "#8a5a2b"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + ex * Lf, hy + ey * Lf); ctx.stroke();
        ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); const a0 = Math.atan2(fy - hy, fx - hx), a1 = Math.atan2(ey, ex), dif = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI; ctx.arc(hx, hy, Lf, a0, a0 + dif, dif < 0); ctx.stroke(); ctx.setLineDash([]);
      }
    });
    (a.pinos || []).forEach((q) => {
      let p = [q.x, q.y];
      if (q.parede != null) { const sg = seg(q.parede); if (!sg) return; const L = Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) || 1, d = Math.max(0, Math.min(L, q.x || 0)); p = [sg[0][0] + (sg[1][0] - sg[0][0]) / L * d, sg[0][1] + (sg[1][1] - sg[0][1]) / L * d]; }
      ctx.fillStyle = "#6B4FA0"; ctx.beginPath(); ctx.arc(X(p), Y(p), 10, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "600 10px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText("D" + q.numero, X(p), Y(p) + 3.5);
    });
  }
  if (o.cotas) levMiniCotas(ctx, a, m, s, ox, oy, o, seg, esp);
  else if (o.extra || o.destaque != null) {
    ctx.font = "700 17px Jost, sans-serif"; ctx.textAlign = "center";
    for (let i = 0; i < n; i++) {
      if (!o.extra && i !== o.destaque) continue;                                        // número da parede (o mesmo da lista "Falta medir"), um pouco para fora do contorno
      const sg = seg(i); if (!sg) continue;
      const dx = sg[1][0] - sg[0][0], dy = sg[1][1] - sg[0][1], L = Math.hypot(dx, dy) || 1, cxm = (sg[0][0] + sg[1][0]) / 2, cym = (sg[0][1] + sg[1][1]) / 2;
      const cx = m.reduce((t, p) => t + p[0], 0) / n, cy = m.reduce((t, p) => t + p[1], 0) / n;
      let nx = dy / L, ny = -dx / L; if ((cxm - cx) * nx + (cym - cy) * ny < 0) { nx = -nx; ny = -ny; }
      const tx = LEV_PAR + (i + 1), pw = ctx.measureText(tx).width + 16, ph = 28, afast = esp / 2 + 6 + Math.abs(nx) * pw / 2 + Math.abs(ny) * ph / 2;      // pílula ~2x maior, afastada da parede pelo próprio tamanho
      const px = cxm * s + ox + nx * afast, py = cym * s + oy + ny * afast;
      const foco = i === o.destaque; ctx.fillStyle = foco ? "#D32F2F" : "#fff"; ctx.strokeStyle = foco ? "#D32F2F" : "#555"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px - pw / 2, py - ph / 2, pw, ph, 14) : ctx.rect(px - pw / 2, py - ph / 2, pw, ph); ctx.fill(); ctx.stroke(); ctx.fillStyle = foco ? "#fff" : "#222"; ctx.fillText(tx, px, py + 6);
    }
  }
  if (o.fechado || o.rotulo) {
    const cx = m.reduce((t, p) => t + p[0], 0) / n, cy = m.reduce((t, p) => t + p[1], 0) / n;
    ctx.fillStyle = "#222"; ctx.font = `600 ${o.fonte || Math.max(14, 34 * s)}px Jost, sans-serif`; ctx.textAlign = "center"; ctx.fillText(a.nome, cx * s + ox, cy * s + oy);
  }
  ctx.restore();
}
// Número + medida de cada parede (tela do ambiente, 08/12/2026). Paredes compridas primeiro; a etiqueta que cairia sobre outra (quinas pequenas) procura lugar livre e ganha um fio até a parede.
function levMiniCotas(ctx, a, m, s, ox, oy, o, seg, esp) {
  const k = o.k || 1, ph = 20 * k, n = m.length, postas = [], cx = m.reduce((t, p) => t + p[0], 0) / n, cy = m.reduce((t, p) => t + p[1], 0) / n;
  const sug = levSugestoes(a);
  ctx.save(); ctx.font = `600 ${12.5 * k}px Jost, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const comp = (i) => { const g = seg(i); return g ? Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) : 0; };
  [...Array(n).keys()].filter((i) => seg(i)).sort((i, j) => comp(j) - comp(i)).forEach((i) => {
    const sg = seg(i), dx = sg[1][0] - sg[0][0], dy = sg[1][1] - sg[0][1], L = Math.hypot(dx, dy) || 1, mx = (sg[0][0] + sg[1][0]) / 2, my = (sg[0][1] + sg[1][1]) / 2;
    let nx = dy / L, ny = -dx / L; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    const med = ((a.paredes || [])[i] || {}).medida, tx = LEV_PAR + (i + 1) + (med ? " · " + levFmt(med) : sug[i] ? " · " + levFmt(sug[i].valor) + "?" : ""), pw = ctx.measureText(tx).width + 12 * k;
    const wx = mx * s + ox, wy = my * s + oy, afast = esp / 2 + 3 * k + Math.abs(nx) * pw / 2 + Math.abs(ny) * ph / 2;
    const lugar = (d, lado) => ({ x: Math.max(pw / 2 + 2, Math.min(ctx.canvas.width - pw / 2 - 2, wx + nx * d - ny * lado)), y: Math.max(ph / 2 + 2, Math.min(ctx.canvas.height - ph / 2 - 2, wy + ny * d + nx * lado)), w: pw });
    const livre = (c) => postas.every((q) => Math.abs(q.x - c.x) >= (q.w + c.w) / 2 + 2 || Math.abs(q.y - c.y) >= ph + 2);
    let c = null;
    for (const d of [1, -1, 1.9, 2.8, -1.9, 3.7]) { for (const lado of [0, ph * 1.2, -ph * 1.2]) { const t = lugar(d * afast, lado); if (livre(t)) { c = t; break; } } if (c) break; }
    c = c || lugar(afast, 0); postas.push(c);
    if (Math.hypot(c.x - wx, c.y - wy) > afast * 1.4) { ctx.strokeStyle = "#999"; ctx.lineWidth = k; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(c.x, c.y); ctx.stroke(); }
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#555"; ctx.lineWidth = k; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(c.x - pw / 2, c.y - ph / 2, pw, ph, ph / 2) : ctx.rect(c.x - pw / 2, c.y - ph / 2, pw, ph); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#222"; ctx.fillText(tx, c.x, c.y + k);
  });
  ctx.restore();
}
// Prévia do croqui em andamento na tela do ambiente: um ambiente só, enquadrado e centralizado; tocar abre o desenho. Sem desenho ainda: não aparece.
function levPreviaAmbiente(a, cv, o) {
  cv = cv || document.getElementById("lev-previa"); if (!cv) return; o = o || { extra: true };
  const g = levGeo(a), fechado = a.fechado !== false && g.pontos.length >= 3, m = fechado ? g.pontos : (a.cantos || []);      // sem a marca = fechado, como o pavimento (levDesenhoDoAmbiente); `a.fechado` só é false no contorno aberto
  if (m.length < 2) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = Math.max(100, Math.round(r.width * dpr)); cv.height = Math.max(100, Math.round(r.height * dpr));
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; m.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  const pad = (o.pad || 30) * dpr, w = Math.max(x1 - x0, 50), h = Math.max(y1 - y0, 50), s = Math.min((cv.width - 2 * pad) / w, (cv.height - 2 * pad) / h);
  const ox = (cv.width - (x1 - x0) * s) / 2 - x0 * s, oy = (cv.height - (y1 - y0) * s) / 2 - y0 * s, ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height); ctx.save(); ctx.scale(1, 1);
  cv._levGeo = { m, s, ox, oy, fechado };                                                   // para tocar na parede da miniatura (Vista da parede)
  levMiniAmbiente(ctx, a, m, s, ox, oy, Object.assign({ fechado, fonte: 16 * dpr, k: dpr }, o));
  ctx.restore();
}
function levPavPonto(e) { const r = levPav.cv.getBoundingClientRect(), k = levPav.cv.width / r.width; return [((e.clientX - r.left) * k - levPav.ox) / levPav.escala, ((e.clientY - r.top) * k - levPav.oy) / levPav.escala]; }
function levParedeNaMini(cv, e, tolPx) {                                            // parede mais perto do toque na miniatura (null se longe de todas)
  const g = cv && cv._levGeo; if (!g) return null;
  const r = cv.getBoundingClientRect(), k = cv.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k, tol = tolPx * k, n = g.m.length; let melhor = null, d0 = tol;
  for (let i = 0; i < n; i++) {
    if (!(i < n - 1 || (g.fechado && n > 2))) continue;
    const a = g.m[i], b = g.m[(i + 1) % n], ax = a[0] * g.s + g.ox, ay = a[1] * g.s + g.oy, bx = b[0] * g.s + g.ox, by = b[1] * g.s + g.oy, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d < d0) { d0 = d; melhor = i; }
  }
  return melhor;
}
function levPertoDoTraco(p, m, tol) {       // desenho aberto de 2 pontos (uma parede só): toque perto do traço seleciona/arrasta
  const [a, b] = m, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) <= tol;
}
function levDentro(p, poly) { let d = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d; } return d; }
const levPavSnap = () => levPav.pav.ambientes.map((a) => ({ id: a.id, x: a.pos.x, y: a.pos.y, giro: a.pos.giro || 0 }));
function levPavGuardarUndo() { levPav.undo.push(levPavSnap()); if (levPav.undo.length > 30) levPav.undo.shift(); }
function levPavDesfazer() {
  const s = levPav.undo.pop(); if (!s) { avisar("Nada para desfazer."); return; }
  s.forEach((q) => { const a = levPav.pav.ambientes.find((x) => x.id === q.id); if (a) a.pos = { x: q.x, y: q.y, giro: q.giro }; });
  levMarcarSujo(); levPavDesenhar();
}
function levPavCv(e) { const r = levPav.cv.getBoundingClientRect(), k = levPav.cv.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; }       // toque em pixels do canvas
function levPavZoom(f, cx, cy) {
  const r = levPav.cv.getBoundingClientRect(), k = levPav.cv.width / r.width, px = (cx - r.left) * k, py = (cy - r.top) * k, nova = Math.min(8, Math.max(0.02, levPav.escala * f));
  levPav.ox = px - ((px - levPav.ox) / levPav.escala) * nova; levPav.oy = py - ((py - levPav.oy) / levPav.escala) * nova; levPav.escala = nova;
}
function levPavAcharAmb(p) {                                           // o selecionado (na frente) tem prioridade; depois do último desenhado para o primeiro
  const lista = [...levPav.pav.ambientes].reverse(); lista.sort((x, y) => (y.id === levPav.sel) - (x.id === levPav.sel));
  return lista.find((a) => { const m = levMundo(a); return m.length > 2 ? levDentro(p, m) : levPertoDoTraco(p, m, 25 / levPav.escala); });
}
function levPavDown(e) {
  if (levCanetaMao(e)) return;
  if (e.pointerType === "pen") {                                          // a mão encostou antes: o que ela começou é desfeito
    const g = levPav.arrasto; if (g && g.tipo === "amb") { const am = levPav.pav.ambientes.find((x) => x.id === g.id); if (am) { am.pos.x = g.x0; am.pos.y = g.y0; } }
    levPav.ptrs.clear(); levPav.pinca = null; levPav.arrasto = null;
  }
  try { levPav.cv.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ }
  const agora = Date.now(); levPav.ptrs.forEach((v, k) => { if (agora - v.t > 3000) levPav.ptrs.delete(k); });
  const pc = levPavCv(e); levPav.ptrs.set(e.pointerId, { x: pc[0], y: pc[1], t: agora });
  if (levPav.ptrs.size === 2) {                                         // dois dedos: pinça (zoom) e pan; cancela qualquer arrasto de um dedo
    const a = levPav.arrasto; if (a && a.tipo === "amb") { const am = levPav.pav.ambientes.find((x) => x.id === a.id); if (am) { am.pos.x = a.x0; am.pos.y = a.y0; } }
    levPav.arrasto = null; const [p1, p2] = [...levPav.ptrs.values()];
    levPav.pinca = { d0: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, esc0: levPav.escala, ox0: levPav.ox, oy0: levPav.oy, mx0: (p1.x + p2.x) / 2, my0: (p1.y + p2.y) / 2 };
    levPavDesenhar(); return;
  }
  if (levPav.ptrs.size > 2) return;
  const p = levPavPonto(e), achou = levPavAcharAmb(p);
  levPav.sel = achou ? achou.id : "";
  levPav.tocado = levPav.sel;
  levPav.arrasto = achou && !levCanetaDedoPapel(e) ? { tipo: "amb", id: achou.id, p0: p, x0: achou.pos.x, y0: achou.pos.y, c0: pc, mexeu: false, antes: levPavSnap() } : { tipo: "pan", c0: pc, ox0: levPav.ox, oy0: levPav.oy, mexeu: false };
  levPavDesenhar();
}
function levPavMove(e) {
  const reg = levPav.ptrs.get(e.pointerId); if (!reg) return;
  const pc = levPavCv(e); reg.x = pc[0]; reg.y = pc[1];
  const pi = levPav.pinca;
  if (pi && levPav.ptrs.size >= 2) {
    const [p1, p2] = [...levPav.ptrs.values()], d = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2, nova = Math.min(8, Math.max(0.02, pi.esc0 * d / pi.d0));
    levPav.ox = mx - ((pi.mx0 - pi.ox0) / pi.esc0) * nova; levPav.oy = my - ((pi.my0 - pi.oy0) / pi.esc0) * nova; levPav.escala = nova; levPavDesenhar(); return;
  }
  const a = levPav.arrasto; if (!a) return;
  if (!a.mexeu && Math.hypot(pc[0] - a.c0[0], pc[1] - a.c0[1]) > (e.pointerType === "mouse" ? 5 : 12) * (levPav.cv.width / levPav.cv.getBoundingClientRect().width)) a.mexeu = true;       // toque curto com folga é toque, não arrasto
  if (!a.mexeu) return;
  if (a.tipo === "pan") { levPav.ox = a.ox0 + pc[0] - a.c0[0]; levPav.oy = a.oy0 + pc[1] - a.c0[1]; levPavDesenhar(); return; }
  const amb = levPav.pav.ambientes.find((x) => x.id === a.id), p = levPavPonto(e);
  amb.pos.x = a.x0 + p[0] - a.p0[0]; amb.pos.y = a.y0 + p[1] - a.p0[1];
  levPavDesenhar();
}
function levPavUp(e) {
  levPav.ptrs.delete(e.pointerId);
  if (levPav.pinca) { if (levPav.ptrs.size < 2) levPav.pinca = null; levPav.arrasto = null; levPavDesenhar(); return; }
  const a = levPav.arrasto; if (!a) return;
  levPav.arrasto = null;
  if (a.tipo === "amb" && a.mexeu) {
    const amb = levPav.pav.ambientes.find((x) => x.id === a.id);
    if (e.type === "pointercancel") { amb.pos.x = a.x0; amb.pos.y = a.y0; levPavDesenhar(); return; }
    levPav.undo.push(a.antes); if (levPav.undo.length > 30) levPav.undo.shift();       // o botão "Desfazer movimento" volta o último
    levEncaixar(levPav.pav, amb); levMarcarSujo();
  }
  levPavDesenhar();
  if (!a.mexeu && e.type === "pointerup") levPavToqueDuplo(levPav.tocado);
}
// Dois toques no mesmo ambiente abrem o desenho dele em edição (08/12/2026), o mesmo que entrar nele e tocar em Editar.
function levPavToqueDuplo(id) {
  const antes = levPav.toque || {}, agora = Date.now();
  levPav.toque = { id, t: agora };
  if (!id || antes.id !== id || agora - antes.t > 450) return;
  levPav.toque = null;
  setTimeout(() => {                                                    // depois do toque acabar, para ele não cair num botão da tela nova
    const f = levAchar(id); if (!f) return;
    lev.tela = "amb"; lev.amb = id; levDesenhar();
    if (f.amb.modo === "foto") levFotoAbrir(f.amb); else levDesAbrir(f.amb);
  }, 60);
}
// Caixa (cm) de um ambiente numa posição/giro dados, sem mexer nos dados.
function levCaixaCom(a, pos) {
  const g = pos.giro || 0, rot = ([x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]), base = levDesenhoDoAmbiente(a).pontos, pts = (base.length < 2 ? levReservado : base).map(rot);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [Math.min(...xs) + pos.x, Math.min(...ys) + pos.y, Math.max(...xs) + pos.x, Math.max(...ys) + pos.y];
}
// Empacota ambientes em LINHAS que quebram na largura `wrap` (cm), a partir de (x0, y0): nunca sobrepõe nem sai em fila única.
function levEmpacotar(lista, x0, y0, wrap, giro0) {
  const folga = Math.max(40, lev.doc.espessura_parede * 3); let x = x0, y = y0, alt = 0;
  lista.forEach((a) => {
    const giro = giro0 ? 0 : (a.pos.giro || 0), c = levCaixaCom(a, { x: 0, y: 0, giro }), w = c[2] - c[0], h = c[3] - c[1];
    if (x > x0 && x - x0 + w > wrap) { x = x0; y += alt + folga; alt = 0; }
    a.pos = { x: x - c[0], y: y - c[1], giro }; x += w + folga; alt = Math.max(alt, h);
  });
}
function levLargQuebra(lista, giro0) {
  const cx = lista.map((a) => levCaixaCom(a, { x: 0, y: 0, giro: giro0 ? 0 : (a.pos.giro || 0) })), maxW = Math.max(...cx.map((c) => c[2] - c[0])), area = cx.reduce((s, c) => s + (c[2] - c[0]) * (c[3] - c[1]), 0);
  const asp = levPav.cv && levPav.cv.height ? levPav.cv.width / levPav.cv.height : 2;
  return Math.max(maxW, Math.sqrt(area * asp) * 1.15);
}
function levArrumarEmFila(pav, silencioso) {
  if (!silencioso) levPavGuardarUndo();
  levEmpacotar(pav.ambientes, 0, 0, levLargQuebra(pav.ambientes, true), true);
  if (!silencioso) { levMarcarSujo(); levAjustarVista(); levPavDesenhar(); }
}
// Ambiente que ainda não foi posicionado (0,0) e está em cima de outro (ex.: desenho novo sobre o retângulo de outro ambiente): vai para uma área livre embaixo dos demais.
function levPosicionarSoltos(pav) {
  const esp = lev.doc.espessura_parede, enc = (A, B) => Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > esp * 2 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > esp * 2;
  const cx = new Map(pav.ambientes.map((a) => [a.id, levCaixaCom(a, a.pos)]));
  const soltos = pav.ambientes.filter((a) => !a.pos.x && !a.pos.y && pav.ambientes.some((o) => o !== a && enc(cx.get(a.id), cx.get(o.id))));
  if (!soltos.length) return;
  const fixos = pav.ambientes.filter((a) => !soltos.includes(a)), b = fixos.length ? fixos.map((a) => cx.get(a.id)).reduce((r, c) => [Math.min(r[0], c[0]), Math.min(r[1], c[1]), Math.max(r[2], c[2]), Math.max(r[3], c[3])]) : [0, 0, 0, -Math.max(40, esp * 3)];
  levEmpacotar(soltos, b[0], b[3] + Math.max(40, esp * 3), Math.max(levLargQuebra(soltos, false), b[2] - b[0]), false); levMarcarSujo();
}
// Encaixe: parede do ambiente arrastado quase paralela e de frente para a de outro, a uma espessura de distância (parede em comum) → cola; as pontas alinham se estiverem perto.
function levEncaixar(pav, amb) {
  const esp = lev.doc.espessura_parede, limite = Math.max(40, esp * 3), meu = levMundo(amb);
  let melhor = null;
  pav.ambientes.forEach((o) => {
    if (o.id === amb.id || !levDesenhoDoAmbiente(o).fechado || !levDesenhoDoAmbiente(amb).fechado) return;
    const outro = levMundo(o), og = levDesenhoDoAmbiente(o).geo;
    for (let i = 0; i < meu.length; i++) {
      const a = meu[i], b = meu[(i + 1) % meu.length], dx = b[0] - a[0], dy = b[1] - a[1], comp = Math.hypot(dx, dy); if (comp < 1) continue;
      const ux = dx / comp, uy = dy / comp;
      for (let j = 0; j < outro.length; j++) {
        const c = outro[j], d = outro[(j + 1) % outro.length], ex = d[0] - c[0], ey = d[1] - c[1], cmp = Math.hypot(ex, ey); if (cmp < 1) continue;
        const vx = ex / cmp, vy = ey / cmp;
        if (Math.abs(ux * vx + uy * vy) < 0.98) continue;                                   // não são paralelas
        const [nx, ny] = levNormal(vx, vy, og.orient * (((o.pos.giro || 0) % 180) ? 1 : 1));          // normal externa da parede do outro
        const dist = (a[0] - c[0]) * nx + (a[1] - c[1]) * ny, falta = esp - dist;
        if (Math.abs(falta) > limite) continue;
        const t0 = (a[0] - c[0]) * vx + (a[1] - c[1]) * vy, t1 = (b[0] - c[0]) * vx + (b[1] - c[1]) * vy;
        if (Math.min(Math.max(t0, t1), cmp) - Math.max(Math.min(t0, t1), 0) < 10) continue;      // sem trecho em comum
        let alinha = 0; const ini = Math.min(t0, t1);
        if (Math.abs(ini) < 15) alinha = -ini; else if (Math.abs(Math.max(t0, t1) - cmp) < 15) alinha = cmp - Math.max(t0, t1);
        const custo = Math.abs(falta) + Math.abs(alinha);
        if (!melhor || custo < melhor.custo) melhor = { custo, dx: nx * falta + vx * alinha, dy: ny * falta + vy * alinha };
      }
    }
  });
  if (melhor) { amb.pos.x += melhor.dx; amb.pos.y += melhor.dy; }
}

// ------------------------------------------------------------------ cliques da estrutura
function levEstrutura(acao, el) {
  const id = el.dataset.id || "", pavimentos = lev.doc.pavimentos, atual = () => pavimentos.find((p) => p.id === lev.pav);
  const mover = (lista, i, d) => { const j = i + d; if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; levMarcarSujo(); levDesenhar(); };
  const pedirNome = (titulo, valor, ok, tipo) => abrirFolha(titulo, `<label class="rot">Nome</label><input class="campo" id="lev-nome" value="${esc(valor)}" autocomplete="off">` + (tipo ? `<label class="rot">Tipo</label><select class="campo" id="lev-tipo"><option value="interno">Interno</option><option value="externo">Área externa (jardim, piscina…)</option></select>` : ""), "Salvar", () => {
    const nome = (($("#lev-nome") || {}).value || "").trim(); if (!nome) { avisar("Escreva o nome."); return false; }
    ok(nome, ($("#lev-tipo") || {}).value); levMarcarSujo(); levDesenhar();
  });
  switch (acao) {
    case "sair": levFechar(); break;
    case "inicio": lev.tela = "inicio"; levDesenhar(); break;
    case "pav": lev.tela = "pav"; lev.pav = id || lev.pav; levDesenhar(); break;
    case "pav-sobe": mover(pavimentos, pavimentos.findIndex((p) => p.id === id), -1); break;
    case "pav-desce": mover(pavimentos, pavimentos.findIndex((p) => p.id === id), 1); break;
    case "pav-novo": pedirNome("Novo pavimento", "", (nome, tipo) => pavimentos.push(levNovoPav(nome, tipo)), true); break;
    case "pav-nome": { const p = pavimentos.find((x) => x.id === id); pedirNome("Renomear pavimento", p.nome, (nome) => { p.nome = nome; }); break; }
    case "pav-exclui": {
      const p = pavimentos.find((x) => x.id === id), comDesenho = p.ambientes.filter((a) => levGeo(a).pontos.length || (a.foto.cotas || []).length || (a.piscinas || []).length).length;
      if (!confirm(comDesenho ? `Excluir "${p.nome}" e os ${p.ambientes.length} ambiente(s), ${comDesenho} com levantamento feito? Isso apaga o levantamento deles. No projeto, ambientes com imagens ou itens só são arquivados.` : `Excluir "${p.nome}"${p.ambientes.length ? " e os " + p.ambientes.length + " ambiente(s)" : ""}?`)) break;
      p.ambientes.forEach((a) => { levAnotarRemovido(p, a); levRascApagar(a.id); });
      lev.doc.pavimentos = pavimentos.filter((x) => x.id !== id); levMarcarSujo(); levDesenhar(); break;
    }
    case "amb-novo": pedirNome("Novo ambiente", "", (nome) => { const a = levNovoAmb(nome); atual().ambientes.push(a); }); break;
    case "amb": lev.tela = "amb"; lev.amb = id || lev.amb; levDesenhar(); break;
    case "amb-sobe": { const p = atual(); mover(p.ambientes, p.ambientes.findIndex((a) => a.id === id), -1); break; }
    case "amb-desce": { const p = atual(); mover(p.ambientes, p.ambientes.findIndex((a) => a.id === id), 1); break; }
    case "amb-zerar": levAmbZerar(id); break;
    case "amb-nome": {                                                    // da lista do pavimento (data-id) ou da tela do ambiente; o nome leva a hora do renomear (`nome_em`)
      const f = levAchar(id || lev.amb); if (!f) break; const a = f.amb;
      pedirNome("Renomear ambiente", a.nome, (nome) => {
        if (levAmbientesDe(lev.doc).some((x) => x.amb !== a && x.pav === f.pav && x.amb.nome.trim().toLowerCase() === nome.toLowerCase())) { avisar("Já existe um ambiente com esse nome neste pavimento. Nada foi renomeado."); return; }
        if (nome !== a.nome) { a.nome = nome; a.nome_em = levAgora(); }
      });
      break;
    }
    case "amb-exclui": levAmbExcluir(id || lev.amb); break;
    case "amb-desfaz": levAmbDesfazerExclusao(); break;
    case "modo": { const a = levAchar(lev.amb).amb; a.modo = el.dataset.modo; levMarcarSujo(); levDesenhar(); break; }
    case "converter": {
      const a = levAchar(lev.amb).amb, ps = (a.foto.cotas || []).filter((c) => c.tipo === "parede" && c.medida).map((c) => c.medida);
      if (!confirm(`Montar o desenho com as ${ps.length} paredes medidas na foto (cada uma vira à direita)? Dá para ajustar os cantos depois.`)) break;
      const cantos = [[0, 0]]; let x = 0, y = 0, d = [1, 0];
      ps.slice(0, -1).forEach((m) => { x += d[0] * m; y += d[1] * m; cantos.push([x, y]); d = [-d[1], d[0]]; });
      a.cantos = cantos; a.paredes = ps.map((m) => ({ medida: m })); a.vaos = []; a.modo = "desenho"; levMarcarSujo(); levDesenhar(); break;
    }
    case "enviar": levEnviar(false); levFotosSoltar(); levDesenhar(); break;
    case "enviar-agora": levEnviarAgora(); break;
    case "offline": levPrepararOffline().then(() => levDesenhar()); break;
    case "lote-parar": levLoteParar(); break;
    case "lote-res-fechar": if (typeof levLoteResultadoFechar === "function") levLoteResultadoFechar(); break;
    case "quadro": levQuadroEsquadrias(); break;
    case "norte": levNorteEditar(levPav.pav); break;
    case "areas": levQuadroDeAreas(); break;
    case "girar": { const a = levAchar(levPav.sel); if (!a) { avisar("Toque num ambiente primeiro."); break; } levPavGuardarUndo(); a.amb.pos.giro = ((a.amb.pos.giro || 0) + 90) % 360; levEncaixar(a.pav, a.amb); levMarcarSujo(); levPavDesenhar(); break; }
    case "enquadrar": levAjustarVista(); levPavDesenhar(); break;
    case "pavdesfaz": levPavDesfazer(); break;
    case "arrumar": levArrumarEmFila(levPav.pav); break;
    case "editar": { const a = levAchar(lev.amb).amb; if (a.modo === "foto") levFotoAbrir(a); else levDesAbrir(a); break; }
    case "finalizar-amb": levDesAbrir(levAchar(lev.amb).amb); if (!levDesFinalizar()) levDesSair(false); break;      // o MESMO Finalizar do desenho (confirmações, outros da folha, envio)
    case "cron-menu":                                                    // o tempo aparece uma vez só (pílula do topo); pausar e ajustar ficam aqui
      abrirFolha("Tempo no levantamento", `<div class="mini">Tempo: <b id="lev-tempo-txt">${levFmtHora(levCronSeg())}</b>${lev.cron.pausado ? " (pausado)" : ""}</div>
        <button class="btn o" data-lev="cron-pausa">${lev.cron.pausado ? "Retomar" : "Pausar"}</button><button class="btn o" data-lev="cron-ajusta">Ajustar o tempo</button>`, "Fechar", () => true);
      break;
    case "cron-pausa": if (lev.cron.pausado) levCronRetomar(); else levCronPausar(); levCronMostrar(); fecharFolha(); if (lev.tela === "inicio") levDesenhar(); break;
    case "cron-ajusta": {
      abrirFolha("Ajustar o tempo", `<label class="rot">Minutos gastos no levantamento (antes de enviar)</label><input class="campo" id="lev-min" inputmode="numeric" value="${Math.round(levCronSeg() / 60)}">`, "Salvar", () => {
        const m = levNum(($("#lev-min") || {}).value); if (m == null) { avisar("Digite os minutos."); return false; }
        lev.cron.seg = m * 60; levCronGuardar(); levDesenhar();
      });
      break;
    }
    default: if (typeof levExtra === "function") levExtra(acao, el); break;
  }
}

document.addEventListener("click", (e) => {
  const abrir = e.target.closest && e.target.closest("[data-acao='levantamento']");
  if (abrir) { e.preventDefault(); e.stopPropagation(); levAbrir(estado.projeto); return; }
  if (e.target && e.target.id === "lev-esp") {                                       // espessura da parede da obra: roda (toque no campo)
    e.preventDefault(); e.stopPropagation();
    levForm("Espessura da parede da obra (cm)", [{ k: "v", rot: "Para os desenhos e o DXF", v: lev.doc.espessura_parede, roda: { min: 5, max: 60, passo: 0.5, passos: [0.5, 1], padrao: LEV_ESPESSURA } }], "Salvar", (r) => { const era = lev.doc.espessura_parede; lev.doc.espessura_parede = r.v || LEV_ESPESSURA; levColaObra(era, lev.doc.espessura_parede); levMarcarSujo(); levDesenhar(); });
    return;
  }
  const el = e.target.closest && e.target.closest("#lev [data-lev], #folha [data-lev]");   // #folha: botões dentro das folhas (escada-nova, escada-edita, pino-edita) ficam fora do #lev
  if (!el) return;
  e.stopPropagation(); levEstrutura(el.dataset.lev, el);
}, true);
window.addEventListener("resize", () => { if (levPav.cv) { levAjustarVista(); levPavDesenhar(); } });

// ------------------------------------------------------------------ cronômetro (tempo gasto no levantamento → relatório de horas do projeto no Arq)
const LEV_OCIOSO_S = 300;
lev.cron = { seg: 0, ultimo: 0, pausado: true, toque: 0, id: "", timer: 0 };
function levFmtHora(seg) { const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = Math.floor(seg % 60); return `${h ? h + ":" : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`; }
function levCronSeg() { return Math.floor(lev.cron.seg); }
// Conta do cronômetro: soma o intervalo desde o último tick, no máximo 5 s por tick (o aparelho dormiu, o app ficou em segundo plano: o buraco não conta).
function levCronSomar(agora) { const c = lev.cron; if (c.pausado || !c.ultimo) return; c.seg += Math.min(5, Math.max(0, (agora - c.ultimo) / 1000)); c.ultimo = agora; }
function levCronIniciar() {
  const c = lev.cron, salvo = lev.local.cron;
  c.seg = salvo ? salvo.seg || 0 : 0; c.id = (salvo && salvo.id) || levId() + Date.now().toString(36); c.dia = (salvo && salvo.dia) || levHoje();
  c.ultimo = Date.now(); c.pausado = false; c.toque = Date.now();
  clearInterval(c.timer); c.timer = setInterval(levCronTick, 1000);
}
function levHoje() { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
// A tela do levantamento é a lista (#lev) ou qualquer overlay de desenho/foto/cotas aberto por cima dela.
const levTelaDoLevantamentoAberta = () => !!(document.getElementById("lev") || document.getElementById("levd") || document.getElementById("leve") || document.getElementById("levf"));
function levCronTick() {
  const c = lev.cron, agora = Date.now();
  if (!levTelaDoLevantamentoAberta()) { levCronPausar(); levCronMostrar(); return; }
  // Conta direto enquanto a tela do levantamento está aberta e ativa (04/12/2026): só pausa com o app em segundo plano ou a tela do aparelho apagada; olhar o desenho sem tocar NÃO pausa.
  if (!c.pausado && document.hidden) { c.pausado = true; c.ultimo = 0; levCronGuardar(); levCronMostrar(); return; }
  levCronSomar(agora);
  if (Math.floor(c.seg) % 15 === 0 && !(typeof ed !== "undefined" && ed.arrasto)) levCronGuardar();      // gravar no aparelho no meio de um traço trava a caneta
  levCronMostrar();
}
function levCronMostrar() {
  const a = document.getElementById("lev-cron-ind"), b = document.getElementById("lev-tempo-txt");
  if (a) a.textContent = `${lev.cron.pausado ? "⏸" : "⏱"} ${levFmtHora(levCronSeg())}`;
  if (b) b.textContent = levFmtHora(levCronSeg());
}
function levCronGuardar() { if (!lev.local) return; lev.local.cron = { seg: lev.cron.seg, id: lev.cron.id, dia: lev.cron.dia }; levGravar(); }
function levCronPausar() { levCronSomar(Date.now()); lev.cron.pausado = true; lev.cron.ultimo = 0; clearInterval(lev.cron.timer); if (lev.proj) levCronGuardar(); levCronMostrar(); }
function levCronRetomar() { lev.cron.pausado = false; lev.cron.ultimo = Date.now(); lev.cron.toque = Date.now(); clearInterval(lev.cron.timer); lev.cron.timer = setInterval(levCronTick, 1000); }
function levCronZerar() { lev.cron.seg = 0; lev.cron.id = levId() + Date.now().toString(36); lev.cron.dia = levHoje(); lev.cron.ultimo = lev.cron.pausado ? 0 : Date.now(); levCronGuardar(); }
function levHorasParaEnviar() {
  levCronSomar(Date.now());
  const seg = Math.round(lev.cron.seg);
  if (seg < 60) return null;
  const f = lev.amb ? levAchar(lev.amb) : null;
  return { id: lev.cron.id, data: lev.cron.dia || levHoje(), segundos: seg, ambiente: f ? f.amb.nome : "", pavimento: f ? f.pav.nome : "" };
}
["pointerdown", "keydown", "touchstart"].forEach((t) => document.addEventListener(t, () => { lev.cron.toque = Date.now(); if (lev.cron.pausado && lev.cron.auto && levTelaDoLevantamentoAberta()) { lev.cron.auto = false; levCronRetomar(); } }, true));

// ------------------------------------------------------------------ tela sempre ligada (Screen Wake Lock) enquanto o levantamento está aberto
let levTrava = null;
async function levTelaLigada(ligar) {
  if (!ligar) { lev.querTela = false; lev.tela_ligada = false; try { if (levTrava) await levTrava.release(); } catch (e) { /* já liberada */ } levTrava = null; return; }
  lev.querTela = true;
  if (!("wakeLock" in navigator)) { if (!lev.avisouTela) { lev.avisouTela = true; avisar("Este aparelho não deixa manter a tela ligada: ela pode apagar durante o levantamento."); } return; }
  try {
    levTrava = await navigator.wakeLock.request("screen"); lev.tela_ligada = true;
    levTrava.addEventListener("release", () => { lev.tela_ligada = false; levTrava = null; });
  } catch (e) { lev.tela_ligada = false; }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (lev.querTela) levCronPausar(); return; }
  if (lev.querTela && levTelaDoLevantamentoAberta()) { levTelaLigada(true); lev.cron.auto = true; lev.cron.toque = Date.now(); levCronRetomar(); }
});

// ------------------------------------------------------------------ offline: armazenamento persistente, fila de fotos e envio automático ao voltar a internet
// O levantamento funciona sem internet e sem o Arq: o documento e os rascunhos ficam no aparelho (localStorage, pequeno: sem fotos), as FOTOS ficam no IndexedDB e só entram na fila de envio
// quando há rede (uma por comando, já reduzidas), para não encher o localStorage da fila de comandos. Tudo reenvia sozinho ao voltar a internet; o Arq importa quando abrir.
function levPersistir() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* sem suporte */ } }
function levPendentesEnvio() { return (typeof pendentes === "function" ? pendentes() : 0) + ((lev.local && lev.local.fotosPend) || []).length + (lev.local && lev.local.sujo ? 1 : 0); }
async function levFilaFoto(meta, dataUrl) {
  try { await levFotoGuardar("pend:" + meta.id, dataUrl); } catch (e) { levSemEspaco(); return; }
  lev.local.fotosPend = (lev.local.fotosPend || []).concat([meta]); levGravar(); levFotosSoltar();
}
let levFotosSoltando = false;
async function levFotosSoltar() {
  if (levFotosSoltando || !lev.proj || !lev.local || !navigator.onLine) return;
  levFotosSoltando = true;
  try { await levFotosPassarParaFila(); } finally { levFotosSoltando = false; }
}
async function levFotosPassarParaFila() {
  if (typeof levFundosSoltar === "function") levFundosSoltar();                       // plantas de fundo que ainda não saíram do aparelho
  const lista = (lev.local.fotosPend || []).slice();
  for (const m of lista) {
    const img = await levFotoLer("pend:" + m.id); if (!img) { lev.local.fotosPend = lev.local.fotosPend.filter((x) => x.id !== m.id); continue; }
    comando("medida_foto", { projeto: lev.proj.codigo, ambiente: m.ambiente, data: m.data, hora: m.hora, medidas: m.medidas || [], local_id: m.id, imagem: img, ...(m.tipo_foto ? { tipo_foto: m.tipo_foto } : {}) }, null);
    if (!(await filaGuardada())) return;                                       // a fila não coube: a foto continua guardada aqui
    lev.local.fotosPend = lev.local.fotosPend.filter((x) => x.id !== m.id); levGravar();
    levFotoDescartarPendente(m.id);
  }
}
// O aviso do topo é o próprio botão de enviar; ele se atualiza quando o envio termina (08/12/2026: ficava parado em "1 a enviar" mesmo já enviado).
function levRedeTexto() { const n = levPendentesEnvio(); return (navigator.onLine ? "online" : "sem internet") + (n ? ` · ${n} a enviar${navigator.onLine ? " · Enviar agora" : ""}` : " · tudo enviado"); }
function levRedeMostrar() { const el = document.getElementById("lev-rede"); if (el && lev.local) { el.textContent = levRedeTexto(); el.classList.toggle("lev-off", !navigator.onLine); el.classList.toggle("lev-pend", !!levPendentesEnvio()); } }
async function levEnviarAgora() {
  if (!navigator.onLine) { avisar("Sem internet. Fica guardado no aparelho e sobe quando a conexão voltar."); return; }
  if (lev.local.sujo) levEnviar(true);
  levFotosSoltar(); await enviarFila(); levRedeMostrar();
  avisar(levPendentesEnvio() ? "Não consegui enviar agora. Continua guardado no aparelho; tente de novo." : "Enviado. O computador recebe em até 1 minuto com o Dudoo aberto.");
}
function levRedeMudou() {
  levRedeMostrar();
  if (navigator.onLine && lev.proj && lev.local) { if (lev.local.sujo) levEnviar(true); levFotosSoltar(); }
}
window.addEventListener("online", levRedeMudou); window.addEventListener("offline", levRedeMudou);
// "Baixar projeto para a obra": confere que o app está guardado no aparelho e que os dados do projeto (estrutura, ambientes) estão em cache; avisa se faltar algo.
async function levPrepararOffline() {
  if (lev.loteEstado && lev.loteEstado.rodando) { avisar("Já estou baixando as plantas: aguarde ou toque em Parar."); return; }
  const falhas = [];
  if (navigator.onLine && typeof carregar === "function") { try { await carregar(true); lev.proj = ((estado.dados && estado.dados.projetos) || []).find((x) => x.id === lev.proj.id) || lev.proj; } catch (e) { falhas.push("não consegui atualizar os dados do projeto"); } }
  try {
    const chaves = await caches.keys(), nome = chaves.find((k) => k.startsWith("dudoo-web-")), c = nome ? await caches.open(nome) : null;
    const faltam = [];
    for (const f of ["index.html", "app.js", "levantamento.js", "levantamentodesenho.js", "levantamentoficha.js", "levantamentofoto.js", "styles.css"]) if (!c || !(await c.match(f))) faltam.push(f);
    if (faltam.length) falhas.push("o app ainda não foi guardado no aparelho (" + faltam.join(", ") + "): abra uma vez com internet e feche e abra de novo");
  } catch (e) { falhas.push("este navegador não guarda o app para uso sem internet"); }
  if (!lev.doc.pavimentos.length) falhas.push("o projeto ainda não tem pavimentos/ambientes: crie aqui mesmo, funciona sem internet");
  let plantas = { faltam: [], semPlanta: [], total: 0 };
  if (navigator.onLine && typeof levFundosLote === "function" && lev.proj) { try { plantas = await levFundosLote(); } catch (e) { plantas.faltam.push("plantas (" + String(e.message || e) + ")"); } }
  else if (!navigator.onLine && typeof levFundosFaltando === "function") { const f = levFundosFaltando(); if (f.length) falhas.push("sem internet agora e ainda não baixei as plantas de " + f.join(", ") + " (baixe online, com o Dudoo do computador aberto)"); }
  plantas.faltam.forEach((f) => falhas.push("falta a planta de " + f));
  levPersistir();
  lev.local.offlineOk = falhas.length ? "" : levAgora(); levGravar();
  const sem = plantas.semPlanta.length ? " Sem planta cadastrada no computador (nada a baixar): " + plantas.semPlanta.join(", ") + "." : "";
  if (typeof levLoteResultado === "function") levLoteResultado(falhas, plantas);                     // resultado fixo abaixo do botão (nunca toast gigante)
  else avisar(falhas.length ? "Atenção: " + falhas.length + " pendência(s)." : "Pronto para trabalhar offline.");
}
