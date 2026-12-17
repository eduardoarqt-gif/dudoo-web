/* Dudoo Web — LEVANTAMENTO DE OBRA, MODO DESENHO em TELA CHEIA (03/12/2026). Overlay limpo (como `#medida`/`med-ver`): só a ferramenta e uma barra mínima — Salvar (sai guardando o
   rascunho), Finalizar (grava no ambiente e encerra), Descartar (volta ao que era quando o ambiente foi aberto) e Reiniciar (limpa o desenho). O rascunho é guardado no aparelho a cada mudança (`lev.local.rasc[ambiente]`) e reaberto de onde parou.
   Toque, dedo ou Apple Pencil: tudo por pointer events; a página de baixo não rola. Geometria e cotas pendentes: levantamento.js (espelho do Arq). */
"use strict";

const ed = { amb: null, orig: null, tool: "canto", vaoTipo: "porta", livre: false, painel: false, hist: [], fut: [], esc: 0.45, ox: 40, oy: 40, ptrs: new Map(), arrasto: null, zonaPts: [], sel: "", croqui: false, dd: null, selCanto: -1, cantoLivre: false, ponta: "fim", projModo: "unica", projCadeia: null };
const LEV_ENCAIXE_GRAUS = 8;                                       // desenhando a parede arrastando: dentro dessa folga o ângulo "encaixa" em 0/45/90...
const levEsp = (a) => (a && a.espessura_parede > 0 ? a.espessura_parede : lev.doc.espessura_parede);   // espessura da parede: a do ambiente, senão a da obra
// Espessura PRÓPRIA de cada parede (16/12/2026): `paredes[i].espessura` (cm; vazio = a do ambiente/obra). O alinhamento é sempre pela face de DENTRO do ambiente: a espessura cresce para fora.
const LEV_ESP_PAREDE_ATIVA = true;       // espessura própria por parede (16/12/2026): desenho, junção por campo, PC, DXF e 3D prontos e testados; false esconde o campo
const levEspP = (a, i) => { const p = a && a.paredes && a.paredes[i], e = p ? Number(p.espessura) : 0; return e > 0 ? e : levEsp(a); };
const levEspTem = (a) => !!(a && a.paredes && a.paredes.some((p) => p && Number(p.espessura) > 0));
// Contorno deslocado para fora com um afastamento por parede (tela): `ss` = [[A, B], ...] (tela), `nfs` = normais para fora, `offs` = afastamentos. Cantos em esquadro (interseção das retas deslocadas); paredes alinhadas com espessuras diferentes dão um degrau.
function levContornoDeslocado(ss, nfs, offs) {
  const n = ss.length, saida = [];
  for (let k = 0; k < n; k++) {
    const j = (k + n - 1) % n, A = ss[j], B = ss[k];
    const pa = [A[1][0] + nfs[j][0] * offs[j], A[1][1] + nfs[j][1] * offs[j]], da = [A[1][0] - A[0][0], A[1][1] - A[0][1]];
    const pb = [B[0][0] + nfs[k][0] * offs[k], B[0][1] + nfs[k][1] * offs[k]], db = [B[1][0] - B[0][0], B[1][1] - B[0][1]];
    const cr = da[0] * db[1] - da[1] * db[0];
    if (Math.abs(cr) < 1e-6 * (Math.hypot(...da) * Math.hypot(...db) || 1)) { saida.push(pa, pb); continue; }
    const t = ((pb[0] - pa[0]) * db[1] - (pb[1] - pa[1]) * db[0]) / cr;
    saida.push([pa[0] + da[0] * t, pa[1] + da[1] * t]);
  }
  return saida;
}
const LEV_PADROES_CHAVE = "dudoo_lev_padroes";
const levPadroes = () => Object.assign({}, LEV_PADROES, ler(LEV_PADROES_CHAVE, {}));

function levDesAbrir(a) {
  const rasc = lev.local.rasc[a.id];
  if (!document.getElementById("levd")) { levFolha.aberto = {}; levFolha.colados = {}; levFolha.colaPor.clear(); }      // entrou no editor: começa uma abertura nova
  levDesLembrarAbertura(a.id, a);
  ed.retMode = false; ed.fundoImg = null; ed.fundoVet = null; ed.fundoModo = ""; ed.fundoCal = null; ed.fundoCarregando = false; ed.fundoPedido = ""; ed.fundoDe = "";
  ed.usaCaneta = false; ed.canetaFim = 0; ed.cena = null;
  ed.orig = a; ed.amb = levClone(rasc || a); ed.hist = []; ed.fut = []; ed.tool = "canto"; ed.ajuda = "canto"; ed.zonaPts = []; ed.sel = ""; ed.painel = false; ed.croqui = false; ed.arrasto = null; ed.pinch = null; ed.ptrs.clear(); ed.selCanto = -1; ed.cantoLivre = false; ed.projCadeia = null; ed.ponta = "fim"; levSelLimpar();
  ed.amb.cantos = ed.amb.cantos || []; ed.amb.paredes = ed.amb.paredes || []; ed.amb.anotacoes = ed.amb.anotacoes || [];
  levDesCroquiCriar();
  levEsqVaosDoAmbiente(ed.amb).forEach((v) => { if (v.tipo === "porta_janela" && !v.confirmado && v.folhas === "abrir" && !(v.n_folhas > 1)) { v.folhas = "correr"; v.n_folhas = 2; } });      // porta-janela nunca conferida nascia de giro (07/12/2026)
  ed.amb.fechado = ed.amb.cantos.length >= 3 && ed.amb.fechado !== false;
  let el = document.getElementById("levd");
  if (!el) { el = document.createElement("div"); el.id = "levd"; document.body.appendChild(el); }
  levFolhaAbrir();
  levDesMontar(); levDesEnquadrar(true);
}
// Como o ambiente estava quando foi aberto (o "Descartar" volta para cá, nunca apaga o que veio de antes). Trocar de ambiente na mesma folha não reinicia.
function levDesLembrarAbertura(id, a) {
  if (id in levFolha.aberto) return;
  const rasc = lev.local.rasc[id];
  levFolha.aberto[id] = { rasc: rasc ? levClone(rasc) : null, pos: a.pos ? Object.assign({}, a.pos) : null };
}
function levDesDescartar() {
  if (!confirm("Descartar o que foi feito desde que você abriu este ambiente? O que já estava desenhado continua. (Para apagar o ambiente todo, use Reiniciar.)")) return;
  const orig = ed.orig, id = orig.id, foi = levFolha.aberto[id] || { rasc: null, pos: orig.pos };
  const nasceu = levFolha.novos.has(id) && !(orig.cantos || []).length && !foi.rasc;
  if (foi.pos) orig.pos = Object.assign({}, foi.pos); else delete orig.pos;
  levColaVoltar(levFolha.colados[id] || {}); delete levFolha.colados[id];      // quem andou junto volta para o lugar
  if (foi.rasc) {
    const volta = levClone(foi.rasc); delete volta._h;                  // carimbo novo: o rascunho já enviado nesta abertura não volta por cima
    lev.local.rasc[id] = volta; lev.local.rascApagados = (lev.local.rascApagados || []).filter((x) => x !== id);
  }
  levMarcarSujo(); levDesSair(!foi.rasc);
  if (nasceu) { levFolhaRemover(id); lev.tela = "pav"; levDesenhar(); }
}
function levDesRedesenhar() { if (document.getElementById("levd")) { if (ed.amb && levAmb()) { /* mudanças feitas por folhas já estão no objeto do ambiente */ } levDesPintar(); levDesPainel(); } }
function levDesMontar() {
  const el = document.getElementById("levd");
  el.innerHTML = `<div class="levd-barra"><button class="btn peq" data-levd="salvar">Salvar</button><button class="btn peq" data-levd="finalizar" style="background:#2F7D3B;border-color:#2F7D3B;color:#fff">Finalizar</button><button class="btn o peq" data-levd="descartar">Descartar</button><button class="btn o peq" data-levd="reiniciar">Reiniciar</button>
      <button class="levd-nome" data-levd="folhanome" title="Dizer qual ambiente é este desenho">${esc(ed.amb.nome)} ▾</button>${levIndicadores()}<button class="btn o peq" data-levd="ajuda" aria-label="Ajuda desta ferramenta" title="Ajuda">?</button><div class="levd-zoom" id="levd-lat"></div></div>
    <div class="levd-ferr" id="levd-ferr"></div>
    <canvas id="levd-cv"></canvas><canvas id="levd-tinta" aria-hidden="true"></canvas><div id="levd-dd"></div><div class="levd-canto" id="levd-canto" style="display:none"></div>
    <div class="levd-painel" id="levd-painel"></div>`;
  const cv = document.getElementById("levd-cv");
  cv.addEventListener("pointerdown", levDesDown); cv.addEventListener("pointermove", levDesMove); cv.addEventListener("pointerup", levDesUp); cv.addEventListener("pointercancel", levDesUp);
  levLupaLigar(cv); cv.addEventListener("touchend", levCotaToqueFim, { passive: false });
  cv.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });          // iPad: sem isto o Escrever à Mão (Scribble) e os gestos do Safari seguram os eventos da caneta
  cv.addEventListener("wheel", (e) => { e.preventDefault(); levDesZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
  levDesFerramentas(); levDesPintar(); levDesPainel();
  if (typeof levFundoAplicarPendente === "function") levFundoAplicarPendente();
}
// ------------------------------------------------------------------ faixa de ajuda da ferramenta (04/12/2026)
// Textos num único objeto (edite aqui). Cada ferramenta: o que faz + passos numerados conforme o comportamento real do código. O × recolhe e a escolha fica lembrada POR ferramenta; o "?" reabre.
const LEV_AJUDA = {
  canto: { t: "Paredes: desenha o contorno do ambiente.", p: ["Toque num ponto, ou arraste a caneta: um traço sem levantar faz várias paredes, que aparecem certinhas ao levantar (em Ortogonal ficam em 0 ou 90 graus; \"Ângulo livre\" solta). Para continuar um contorno, comece (ou termine) o traço na bolinha de uma ponta: risco solto não é ligado a nada. O papel anda com o dedo.", "Ambiente anexo (banheiro, closet): com o contorno fechado, risque por fora saindo de uma parede ou canto e volte em outra. Ele nasce encostado, com a parede em comum única, e o Dudoo pergunta qual ambiente do projeto é. Parou no meio? O traço fica pontilhado: continue da ponta solta (Desfazer tira).", "Continue por qualquer das duas pontas: toque na ponta inicial (ponto vermelho) ou na final para escolher de qual sai o próximo traço (anel verde); o botão Fechar contorno, ou soltar perto da outra ponta, fecha.", "Toque num canto para selecionar: arraste a alça laranja para esticar ou use Medida, Remover nó ou Apagar canto.", "Riscar longe do contorno cria outro ambiente na mesma folha; para editar um vizinho, toque no nome dele ou toque duas vezes nele (área ou parede), em qualquer ferramenta; o nome no alto diz qual ambiente é. Em aparelho com caneta o dedo só move o papel. Na ferramenta Mover: selecione parede ou cantos e arraste o ambiente até encostar."] },
  canto_fechado: { t: "Paredes: contorno fechado.", p: ["Toque num canto para selecionar; arraste a alça laranja para esticar a parede.", "Risque a partir de um canto ou de um ponto de parede para fazer uma divisória (ou use o botão Divisória, que começa em qualquer ponto): virou a caneta, faz a quina (L, U).", "Toque numa parede para destacá-la ou numa medida (ex.: 1 · 400) para digitar ali mesmo (cm, ou com m/mm); Enter grava, serve para trena Bluetooth."] },
  divisoria: { t: "Divisória: parede interna, com o contorno aberto ou fechado.", p: ["Risque como as paredes: aparece só a tinta e, ao levantar, vira divisória reta; virando a caneta faz a quina (L, U). Gruda em canto, parede ou outra divisória, ou fica solta. Um desfazer tira o traço inteiro.", "Em Ortogonal fica em 0, 45 ou 90 graus; \"Ângulo livre\" solta. Com a caneta o arrasto sempre desenha; o papel anda com o dedo.", "Toque na etiqueta (DV1) para digitar a medida ali mesmo; toque na divisória para espessura ou excluir."] },
  mover: { t: "Mover: reposiciona e edita os itens do desenho.", p: ["Arraste um canto, escada, detalhe ou zona para a nova posição.", "Arraste a parede (pelo meio ou pelo nome) para deslocá-la; as vizinhas acompanham. Num dente dá para passar para o outro lado (aparece o fundo e se é para dentro ou para fora), ou toque na parede e use o botão Dente.", "Arraste uma abertura ao longo da parede (solte em outra parede para trocar); aparecem as distâncias até os cantos.", "Toque, sem arrastar, para editar o item ou destacar a parede."] },
  vao: { t: "Aberturas: porta, janela, porta-janela ou vão livre.", p: ["Escolha o tipo na linha de baixo (Medidas padrão ajusta os tamanhos iniciais).", "Toque na parede: a abertura aparece na hora; sem soltar, arraste para ajustar a posição (as cotas até os cantos aparecem) e solte para abrir as medidas. No contorno aberto o lado do toque define para onde a porta abre.", "Tocar numa abertura já criada edita; arrastar a move."] },
  zona: { t: "Zona PD: área com pé-direito diferente (forro rebaixado, viga...).", p: ["Risque o contorno da zona num traço só (voltar ao começo fecha), ou toque nos pontos um a um.", "Toque em Fechar zona (precisa de 3 pontos ou mais).", "Escreva o rótulo e digite o pé-direito da zona."] },
  pino: { t: "Detalhe: marca um ponto com desenho livre, fotos e texto.", p: ["Toque no ponto da planta onde está o detalhe (aparece como D1, D2...).", "Escreva o título e o comentário, desenhe à mão e adicione fotos; arraste com a ferramenta Mover para reposicionar.", "Toque no marcador depois para editar ou excluir."] },
  objeto: { t: "Objeto: móvel ou equipamento.", p: ["Escolha o tipo e toque onde ele fica: a lista Item preenche nome e medidas típicas. Medidas padrão edita a lista do escritório.", "Toque num objeto para editar ou excluir; arraste para mover. Toque numa cota para digitar a distância.", "Vai para o DXF nas camadas de mobiliário (ES-MOB-MOVEIS / ES-MOB-ELETROS)."] },
  inst: { t: "Instalações: cuba, chuveiro, vaso, ducha, registro, torneira, ralo, tanque.", p: ["Escolha o tipo e toque na parede onde o ponto fica: abre a ficha com a distância do canto de início, a altura do piso e, no vaso e no ralo, o afastamento da parede. Sem medida o ponto fica vermelho e entra em Falta medir.", "Toque num ponto para editar ou excluir. A vista da parede já mostra o ponto na posição e na altura, cotado dos dois cantos.", "Vai para o DXF na camada ES-ARQ-INSTALACOES e, no projeto, vira ponto hidrossanitário."] },
  estrutura: { t: "Estrutura: pilar e viga.", p: ["Viga: risque do início ao fim; virando a caneta saem as vigas ligadas, com a quina. Pilar: arraste o retângulo, ou toque para um de 20 × 20. Gruda nas faces e cantos.", "Ao soltar abre a ficha: medida com ? é estimativa até Salvar. Toque na peça para reabrir; arraste para mover.", "Vai para o DXF em camadas próprias (ES-ARQ-ESTRUTURA-PILARES / -VIGAS)."] },
  fundo: { t: "Fundo: planta do cliente atrás do desenho.", p: ["Planta oficial: o Dudoo do computador (aberto) manda a planta do projeto recortada neste ambiente, já na escala, com as paredes em vetor quando a planta é DXF; \"Desenhar pelo contorno\" traça as paredes por ela.", "Ou escolha a imagem da planta do cliente (foto ou captura; PDF não) e use Calibrar: toque dois pontos de uma medida conhecida e digite a distância real.", "Arraste para encaixar o desenho por cima. Ocultar/Remover quando terminar."] },
  comodo: { t: "Cômodo: nome e área de cada divisão do ambiente.", p: ["Desenhe o contorno todo e feche. Depois risque as divisórias de parede a parede (retas, em L ou em U).", "Com esta ferramenta, toque dentro de um cômodo e digite o nome: a área aparece sozinha (A=1,54 m²).", "Mudou uma divisória ou medida? A área se atualiza na hora."] },
  proj: { t: "Projeção: linha tracejada (desnível no piso, beiral, laje, qualquer elemento).", p: ["Risque a linha: ela aparece certinha ao levantar a caneta (Ortogonal encaixa nos eixos). Em Linha única vira uma reta; em Contínua um L ou um quadrado sai num traço só (voltar ao começo fecha a figura; Concluir encerra).", "Toque na linha para selecionar; arraste o corpo para movê-la e as bolinhas para esticar. As cotas até as paredes aparecem enquanto arrasta.", "Toque de novo na linha selecionada para dar nome ou excluir."] },
  nivel: { t: "Nível: marca a cota de altura de um ponto da planta.", p: ["Toque no ponto da planta e escolha acima ou abaixo do piso e o valor em cm.", "Arraste o marcador para reposicionar (as cotas até as paredes aparecem).", "Toque no marcador para editar ou excluir."] },
  apagar: { t: "Apagar (lixeira): borracha.", p: ["Passe a caneta (ou o mouse) por cima: o que ela toca fica vermelho e sai ao soltar; um desfazer devolve tudo. O dedo só move o papel.", "Ou toque em um item só: porta, janela ou vão (no vão ou no selo P1/J1), detalhe, escada, objeto, nível, projeção, zona ou risco.", "Parede: toque no nome dela (W1) ou num trecho cheio, fora das aberturas.", "O Dudoo confirma com o nome. Errou? O botão desfazer, na direita, volta."] },
  livre: { t: "Ortogonal / Ângulo livre: como as novas paredes encaixam.", p: ["Ortogonal mantém as paredes em 0 ou 90 graus (divisórias também em 45).", "Ângulo livre deixa a parede ir exatamente onde você soltar.", "Toque de novo no botão para alternar."] },
  cotas: { t: "Cotas: lista do que falta medir.", p: ["Toque numa linha para destacar a parede na planta.", "Use Digitar para informar a medida da trena.", "Quando tudo estiver medido o botão mostra ✓."] },
  espessura: { t: "Espessura: grossura das paredes deste ambiente.", p: ["Role a roda até o valor (toque no número para digitar).", "Voltar ao padrão da obra remove o ajuste só deste ambiente.", "Toque em Salvar."] },
  croqui: { t: "Desenho livre: riscos e anotações sobre o croqui.", p: ["Escolha lápis, marcador, forma ou texto na barra.", "Risque; dois dedos movem e ampliam o papel.", "Toque em ✓ para voltar às paredes."] },
};
const levDesChaveAjuda = () => (ed.ajuda === "canto" && ed.amb.fechado ? "canto_fechado" : ed.ajuda);
function levDesAjudaHtml() {
  const k = levDesChaveAjuda(), aj = LEV_AJUDA[k]; if (!k || !aj) return "";
  const rec = ler("dudoo_web_levd_ajuda_recolhida", {});
  if (rec[k]) return "";
  return `<div class="levd-ajuda"><button class="levd-ajuda-x" data-levd="ajudax" aria-label="Recolher a ajuda" title="Recolher">×</button><b>${esc(aj.t)}</b><ol>${aj.p.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>${levCanetaTem() ? `<button class="btn o peq" data-levd="dedodesenha">Dedo desenha: ${ler(LEV_CANETA.dedo, false) ? "sim" : "não, só a caneta"}</button>` : ""}</div>`;
}
function levDesFerramentas() {
  const f = document.getElementById("levd-ferr"); if (!f) return;
  const lat = document.getElementById("levd-lat");          // coluna da direita: desfazer, refazer e enquadrar (o zoom é pela pinça)
  if (lat) lat.innerHTML = (ed.croqui ? '<button class="btn o" data-levd="ddfaz" aria-label="Desfazer" title="Desfazer">↶</button><button class="btn o" data-levd="ddrefaz" aria-label="Refazer" title="Refazer">↷</button>' : `<button class="btn o" data-levd="desfaz" aria-label="Desfazer" title="Desfazer" ${ed.hist.length ? "" : "disabled"}>↶</button><button class="btn o" data-levd="refaz" aria-label="Refazer" title="Refazer" ${ed.fut.length ? "" : "disabled"}>↷</button>`) + '<button class="btn o" data-levd="enquadra" aria-label="Enquadrar" title="Enquadrar">⤢</button>';
  if (ed.croqui) { ed.ajuda = "croqui"; f.innerHTML = '<button class="btn peq" data-levd="croqui">✓ Sair do desenho livre</button><span class="mini">Risque, escreva, use setas e formas. Dois dedos movem e ampliam o papel.</span>' + levDesAjudaHtml(); return; }
  const b = (t, rot) => `<button class="btn ${ed.tool === t ? "" : "o"} peq" data-levd="ferr" data-t="${t}">${rot}</button>`;
  const bi = (t, nome, inner) => `<button class="btn ${ed.tool === t ? "" : "o"} peq levd-esp" data-levd="ferr" data-t="${t}" aria-label="${nome}" title="${nome}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></button>`;
  const sub = (ed.tool === "vao" ? Object.entries(LEV_VAOS).map(([k, n]) => `<button class="btn ${ed.vaoTipo === k ? "" : "o"} peq" data-levd="vaotipo" data-t="${k}">${n}</button>`).join("") + '<button class="btn o peq" data-levd="padroes">Medidas padrão</button>' : "")
    + (ed.tool === "zona" && ed.zonaPts.length >= 3 ? '<button class="btn peq" data-levd="zonafecha">Fechar zona</button>' : "")
    + (ed.tool === "canto" && !ed.croqui && !ed.amb.fechado && ed.amb.cantos.length >= 3 ? '<button class="btn o peq" data-levd="fechar">Fechar contorno</button>' : "")
    + (ed.tool === "canto" && !ed.croqui && !ed.amb.cantos.length ? `<button class="btn ${ed.retMode ? "" : "o"} peq" data-levd="retangulo" title="Ambiente retangular: arraste na tela de um canto ao canto oposto. O contorno nasce fechado e as medidas você digita depois.">Retângulo</button>` : "")
    + (ed.tool === "canto" && !ed.croqui && levDesNosColineares().length ? `<button class="btn o peq" data-levd="limparnos">Limpar nós (${levDesNosColineares().length})</button>` : "")
    + (ed.tool === "comodo" ? (ed.amb.conjunto ? '<button class="btn o peq" data-levd="comodovolta" title="Desfaz a separação e mostra o desenho conjunto de novo">Voltar ao conjunto</button>' : (ed.amb.fechado && (ed.amb.divisorias || []).length ? `<button class="btn peq" data-levd="comodosep" title="Cada cômodo vira um ambiente do pavimento, com suas paredes, portas e janelas">Separar em ambientes (${levComodosFaces().length})</button>` : "")) : "")
    + (ed.tool === "objeto" ? Object.entries(LEV_OBJ_TIPOS).map(([k, n]) => `<button class="btn ${(ed.objTipo || "movel") === k ? "" : "o"} peq" data-levd="objtipo" data-t="${k}">${n}</button>`).join("") + '<button class="btn o peq" data-levd="objetoslista">Medidas padrão</button>' : "")
    + (ed.tool === "inst" ? Object.entries(LEV_INST_TIPOS).map(([k, n]) => `<button class="btn ${(ed.instTipo || "CB") === k ? "" : "o"} peq" data-levd="insttipo" data-t="${k}">${n}</button>`).join("") : "")
    + (ed.tool === "estrutura" ? Object.entries(LEV_EST_TIPOS).map(([k, n]) => `<button class="btn ${(ed.estTipo || "pilar") === k ? "" : "o"} peq" data-levd="estipo" data-t="${k}">${n}</button>`).join("") : "")
    + (ed.tool === "fundo" ? levFundoBotoes() : "")
    + (ed.tool === "proj" ? `<button class="btn ${ed.projModo === "unica" ? "" : "o"} peq" data-levd="projmodo" data-m="unica" title="Cada arrasto faz uma linha só">Linha única</button><button class="btn ${ed.projModo === "continua" ? "" : "o"} peq" data-levd="projmodo" data-m="continua" title="Desenhe em sequência: cada linha continua da ponta da anterior (quadrado, L...); toque na ponta e arraste para a próxima">Contínua</button>` + (ed.projCadeia ? '<button class="btn o peq" data-levd="projfim">Concluir</button>' : "") : "")
    + (ed.sel.startsWith("e:") ? '<button class="btn o peq" data-levd="girar">Girar escada</button>' : "");
  f.innerHTML = `<div class="levd-ferr-l">${b("canto", "Paredes")}${b("mover", "Mover")}${b("zona", "Zona PD")}${b("pino", "Detalhe")}<button class="btn ${ed.livre ? "" : "o"} peq" data-levd="livre">${ed.livre ? "Ângulo livre" : "Ortogonal"}</button><span class="levd-icones">${bi("divisoria", "Divisória: parede interna, com o contorno aberto ou fechado", '<path d="M4 20V4h16v16H4" stroke-dasharray="2.6 2.4"/><path d="M12 4v11" stroke-width="3.2"/>')}${bi("vao", "Aberturas: porta, janela, vão", '<path d="M2 20h4M18 20h4"/><path d="M6 20V6"/><path d="M6 6A14 14 0 0 1 18 20" stroke-dasharray="2.6 2.4"/>')}${bi("apagar", "Apagar: parede, divisória ou risco do desenho livre", '<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v6M14 11v6"/>')}<button class="btn o peq levd-esp" data-levd="croqui" aria-label="Desenho livre" title="Desenho livre"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/></svg></button>${bi("proj", "Projeção", '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3.2 2.6"/>')}${bi("comodo", "Cômodo: dar nome e ver a área de cada divisão do ambiente", '<rect x="3.5" y="4" width="17" height="16" rx="1"/><path d="M12 4v7M3.5 11h17M15 11v9"/>')}${bi("objeto", "Objeto: móvel, equipamento, pilar ou viga com largura, profundidade e altura", '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M4 10h16M9 10v8"/>')}${bi("fundo", "Fundo: planta do cliente (imagem) calibrada atrás do desenho", '<rect x="3.5" y="4" width="17" height="16" rx="1.5"/><path d="M3.5 15l5-5 4 4 3-3 5 5"/><circle cx="9" cy="8.5" r="1.3"/>')}${bi("inst", "Instalações: cuba, chuveiro, vaso, ducha, registro, torneira, ralo, tanque, com a distância da parede e a altura", '<path d="M12 3.5c3 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.200 2.500-6 5.500-10z"/><path d="M9.500 14a2.500 2.500 0 0 0 2.500 2.500"/>')}${bi("estrutura", "Estrutura: pilar e viga, em camadas próprias", '<rect x="9" y="3" width="6" height="18" rx="0.5"/><path d="M3 8h6M15 8h6" stroke-dasharray="2 2"/>')}${bi("nivel", "Nível", '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/><path d="M12 12V3.5A8.5 8.5 0 0 0 3.5 12z" fill="currentColor"/><path d="M12 12v8.5a8.5 8.5 0 0 0 8.5-8.5z" fill="currentColor"/>')}<button class="btn o peq levd-esp" data-levd="painel" aria-label="Cotas: lista do que falta medir" title="Cotas: lista do que falta medir"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6v12M20.5 6v12M3.5 12h17"/><path d="M6.5 9.2L3.5 12l3 2.8M17.5 9.2l3 2.8-3 2.8"/></svg><span>${levPendentes(ed.amb).length || "✓"}</span></button><button class="btn o peq levd-esp" data-levd="angulos" aria-label="Paredes em ângulo e diagonais" title="Paredes em ângulo e diagonais"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5L3.5 21H21"/><path d="M6 12.35A9 9 0 0 1 12.5 21" stroke-dasharray="3 2.6"/><circle cx="18" cy="12.5" r="2.2"/></svg></button><button class="btn o peq levd-esp" data-levd="espessura" aria-label="Espessura da parede" title="Espessura da parede"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5 4v7M19 4v7M5 7.5h14" fill="none" stroke="#E8751A" stroke-width="1.7" stroke-linecap="round"/><path d="M5 13h14v7H5z" fill="#222" stroke="#222" stroke-width="1.7" stroke-linejoin="round"/></svg><span>${levFmt(levEsp(ed.amb))}${ed.amb.espessura_parede ? "*" : ""}</span></button></span></div>${sub ? `<div class="levd-ferr-l levd-sub">${sub}</div>` : ""}${levDesAjudaHtml()}`;
}
function levDesGuardar() { lev.local.rasc[ed.orig.id] = levEspelhosTirar(levClone(ed.amb)); levGravar(); }
// Rascunho no ar (05/12/2026, Eduardo: o desenho em andamento no iPad tem de aparecer nas outras telas): 20 s depois da última mudança o rascunho é guardado e enviado ao Dudoo
// (quem abrir o ambiente em outro aparelho vê "Continuar de onde parou"). Sem internet, sobe quando voltar (o app envia o que está sujo ao reconectar).
function levDesSincronizarRascunho() {
  clearTimeout(ed.tmSinc);
  ed.tmSinc = setTimeout(() => { if (!ed.amb || !ed.orig) return; if (ed.arrasto) { levDesSincronizarRascunho(); return; } levDesGuardar(); levMarcarSujo(); if (navigator.onLine) levEnviar(true); }, 20000);
}
function levDesMudou(antes) {
  levDesSincronizarRascunho();
  ed.amb.finalizado = false;                                                              // editou/reabriu: volta a "iniciado" até tocar em Finalizar
  ed.hist.push(antes || JSON.stringify(ed.amb)); if (ed.hist.length > 60) ed.hist.shift(); ed.fut = [];
  while (ed.amb.paredes.length < ed.amb.cantos.length) ed.amb.paredes.push(levNovaParede());
  ed.amb.paredes.length = ed.amb.cantos.length;
  if (ed.selCanto >= ed.amb.cantos.length) ed.selCanto = -1;
  ed.destaque = null;
  levFolhaRebasear();
  levColaMudou(antes);                                                                    // os ambientes encostados vão junto
  levGemeoPropagar(antes);                                                                // a porta da parede em comum é uma só: o outro lado acompanha
  levDesGuardar(); levDesBarraSemPular(); levDesPintar(); levDesPainel(); levDesPainelCanto();
}
// A linha de botões que aparece/some depois do traço mudava a altura do papel e o desenho "pulava" na tela: compensa o deslocamento.
function levDesBarraSemPular() {
  const cv = document.getElementById("levd-cv"), antes = cv ? cv.getBoundingClientRect().top : 0;
  levDesFerramentas();
  if (cv) ed.oy -= cv.getBoundingClientRect().top - antes;
}
const levDesSnap = () => JSON.stringify(Object.assign({}, ed.amb, { anotacoes: undefined }));      // o desfazer da geometria não leva os riscos do desenho livre (eles têm o desfazer deles)
function levDesRestaurar(texto) { levColaRestaurar(texto); levSelLimpar(); ed.selCanto = -1; ed.ponta = "fim"; const an = ed.amb.anotacoes || [], era = Object.assign({ x: 0, y: 0 }, ed.orig.pos); ed.amb = JSON.parse(texto); if (!ed.amb.anotacoes) ed.amb.anotacoes = an; if (ed.amb.pos) { ed.orig.pos = Object.assign({}, ed.amb.pos); const m = levFolhaDesgirar(levFolhaGiro(ed.orig), [ed.orig.pos.x - era.x, ed.orig.pos.y - era.y]); ed.ox += m[0] * ed.esc; ed.oy += m[1] * ed.esc; } ed.base0 = levFolhaOrigem(ed.amb); levFolhaVizinhos(); levDesGuardar(); levDesBarraSemPular(); levDesPintar(); levDesPainel(); }

// ------------------------------------------------------------------ coordenadas
function levDesTela(x, y) { return [x * ed.esc + ed.ox, y * ed.esc + ed.oy]; }
function levDesMundo(cx, cy) { const r = document.getElementById("levd-cv").getBoundingClientRect(); return [(cx - r.left - ed.ox) / ed.esc, (cy - r.top - ed.oy) / ed.esc]; }
function levDesZoom(f, cx, cy) {
  const r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, nova = Math.min(4, Math.max(0.05, ed.esc * f));
  ed.ox = px - ((px - ed.ox) / ed.esc) * nova; ed.oy = py - ((py - ed.oy) / ed.esc) * nova; ed.esc = nova; levDesPintar();
}
// Vãos em contorno ABERTO (04/12/2026): cada parede tem seu vetor pelo desenho (cantos crus); "dentro/fora" vira o lado da parede (esquerda do sentido do traço = "dentro"), escolhido pelo lado do toque.
function levDesVet(a) {
  if (a.fechado) return levVetores(a);
  return a.cantos.map((p, i) => { const q = a.cantos[i + 1]; if (!q) return { ux: 1, uy: 0, c: 0 }; const dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy); return { ux: c > 1e-9 ? dx / c : 1, uy: c > 1e-9 ? dy / c : 0, c }; });
}
const levDesPontaIni = () => !ed.amb.fechado && ed.ponta === "ini" && ed.amb.cantos.length >= 2;      // ponta ativa = início do contorno aberto (o próximo canto entra ANTES do 1º)
const levDesIdxPonta = () => (levDesPontaIni() ? 0 : ed.amb.cantos.length - 1);                       // canto de onde sai o próximo traço
function levDesAddCanto(q) {                                                                          // novo canto na ponta ativa; no início, as paredes antigas descem um índice (vãos, pinos, divisórias, estimativas vão junto)
  const a = ed.amb;
  if (levDesPontaIni()) { a.cantos.unshift(q); a.paredes.unshift(levNovaParede()); levDesRemapear(a, (p) => p + 1, false, 0); ed.selCanto = -1; ed.sel = ""; return; }
  a.cantos.push(q);
  while (a.paredes.length < a.cantos.length) a.paredes.push(levNovaParede());      // a tela pinta no meio do traço: canto sem parede quebrava o desenho (travava na 1ª quina)
}
// Linhas guia (04/12/2026): ao arrastar um canto (ou traçar um novo), o ponto alinha com X/Y dos outros cantos dentro de ~8 px de tela; encaixe leve (só quando `encaixa`) e linhas tracejadas até todos os cantos que casam.
function levDesGuias(q, excl, encaixa) {
  const a = ed.amb, tol = 8 / ed.esc; let bx = null, by = null, dbx = tol, dby = tol;
  const alvos = a.cantos.map((c, k) => (excl.includes(k) ? null : c)).filter(Boolean).concat(typeof levFolhaCantos === "function" ? levFolhaCantos() : []);
  alvos.forEach((c) => { const dx = Math.abs(c[0] - q[0]), dy = Math.abs(c[1] - q[1]); if (dx < dbx) { dbx = dx; bx = c[0]; } if (dy < dby) { dby = dy; by = c[1]; } });
  const p = encaixa ? [bx != null ? bx : q[0], by != null ? by : q[1]] : q, l = [];
  const grupo = (eixo) => { const m = new Map(); alvos.forEach((c) => { if (Math.abs(c[eixo] - p[eixo]) >= tol) return; const v = c[eixo]; if (!m.has(v)) m.set(v, [p[1 - eixo]]); m.get(v).push(c[1 - eixo]); }); m.forEach((o, v) => l.push(eixo === 0 ? { x0: v, y0: Math.min(...o), x1: v, y1: Math.max(...o) } : { x0: Math.min(...o), y0: v, x1: Math.max(...o), y1: v })); };
  grupo(0); grupo(1);
  return { q: [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], l };
}
function levDesPintarGuias(ctx) {
  const l = ed.guias; if (!l || !l.length || !ed.arrasto || !ed.arrasto.mexeu) return;
  ctx.save(); ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(47,111,159,.75)";
  l.forEach((s) => { const [x0, y0] = levDesTela(s.x0, s.y0), [x1, y1] = levDesTela(s.x1, s.y1); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); });
  ctx.restore();
}
const levDesOrient = (a) => (a.fechado ? levGeo(a).orient : 1);
function levDesPontosGeo() { const g = levGeo(ed.amb); return ed.amb.fechado && g.pontos.length >= 3 ? g.pontos : ed.amb.cantos; }
function levDesEnquadrar(primeira) {
  const cv = document.getElementById("levd-cv"); if (!cv) return;
  const r = cv.getBoundingClientRect(), pts = levDesPontosGeo().length ? levDesPontosGeo() : levFolhaCantos();
  if (!pts.length) { ed.esc = 0.45; ed.ox = r.width / 2 - 200; ed.oy = r.height / 2 - 150; if (!primeira) levDesPintar(); return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs) + 160, h = Math.max(...ys) - Math.min(...ys) + 160;
  ed.esc = Math.min(r.width / w, (r.height - 120) / h, 2); ed.ox = (r.width - (Math.max(...xs) - Math.min(...xs)) * ed.esc) / 2 - Math.min(...xs) * ed.esc; ed.oy = 60 + ((r.height - 120) - (Math.max(...ys) - Math.min(...ys)) * ed.esc) / 2 - Math.min(...ys) * ed.esc;
  if (!primeira) levDesPintar();
}

// ------------------------------------------------------------------ desenho
function levDesParedeSeg(i, g) {
  const a = ed.amb, n = a.cantos.length, pts = levDesPontosGeo();
  if (a.fechado) return [pts[i], pts[(i + 1) % n]];
  return i < n - 1 ? [a.cantos[i], a.cantos[i + 1]] : null;
}
function levDesEscadaPolis(e) {
  const g = e.pos.giro || 0, rot = ([x, y]) => (g === 90 ? [-y, x] : g === 180 ? [-x, -y] : g === 270 ? [y, -x] : [x, y]);
  return levEscadaPoligonos(e).map((p) => p.map((q) => { const r = rot(q); return [r[0] + e.pos.x, r[1] + e.pos.y]; }));
}
const LEV_POCHE_VAZIO = 1.5;      // cm: a faixa em branco entre o contorno e o miolo (igual a POCHE_VAZIO_CM do núcleo)
function levPocheGap(esp) { return Math.min(LEV_POCHE_VAZIO * ed.esc, esp / 2.5); }
// Batente do vão: a faixa em branco junto à abertura (apaga o miolo `gp` antes e depois) e as linhas do contorno retomadas até o batente.
function levPocheBatente(ctx, cx0, cy0, cx1, cy1, ux, uy, nf, esp, gp) {
  ctx.save(); ctx.lineCap = "butt";
  ctx.strokeStyle = "#EFEEEA"; ctx.lineWidth = esp + 1;
  ctx.beginPath(); ctx.moveTo(cx0 - ux * gp, cy0 - uy * gp); ctx.lineTo(cx0, cy0); ctx.moveTo(cx1, cy1); ctx.lineTo(cx1 + ux * gp, cy1 + uy * gp); ctx.stroke();
  ctx.strokeStyle = "#1F1E1B"; ctx.lineWidth = 1.4; ctx.beginPath();
  [-1, 1].forEach((k) => {
    const afast = k > 0 ? esp / 2 - 0.7 : -esp / 2, ox = nf[0] * afast, oy = nf[1] * afast;      // a linha de fora coincide com a face externa da parede
    ctx.moveTo(cx0 - ux * gp + ox, cy0 - uy * gp + oy); ctx.lineTo(cx0 + ox, cy0 + oy); ctx.moveTo(cx1 + ox, cy1 + oy); ctx.lineTo(cx1 + ux * gp + ox, cy1 + uy * gp + oy);
  });
  [[cx0, cy0], [cx1, cy1]].forEach(([x, y]) => { ctx.moveTo(x - nf[0] * esp / 2, y - nf[1] * esp / 2); ctx.lineTo(x + nf[0] * esp / 2, y + nf[1] * esp / 2); });
  ctx.stroke(); ctx.restore();
}
function levDesPintar(semPrevia) {
  const cv = document.getElementById("levd-cv"); if (!cv || !ed.amb) return;
  ed.cena = null;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const a = ed.amb, n = a.cantos.length, esp = Math.max(3, levEsp(a) * ed.esc), pts = levDesPontosGeo(), vet = levDesVet(a);
  ctx.fillStyle = "#EFEEEA"; ctx.fillRect(0, 0, r.width, r.height);
  ed.caixas = [];                                                        // etiquetas desta pintura: nomes e cotas não se cobrem
  // grade discreta
  ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.lineWidth = 1; const passo = 100 * ed.esc;
  if (passo > 8) { for (let x = ed.ox % passo; x < r.width; x += passo) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, r.height); ctx.stroke(); } for (let y = ed.oy % passo; y < r.height; y += passo) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(r.width, y); ctx.stroke(); } }
  levFundoPintar(ctx);
  levFolhaPintar(ctx);
  // zonas de pé-direito
  (a.zonas_pd || []).forEach((z) => { ctx.beginPath(); z.poligono.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = z.altura ? "rgba(138,109,59,.18)" : "rgba(179,38,30,.15)"; ctx.fill(); ctx.setLineDash([6, 4]); ctx.strokeStyle = "#8a6d3b"; ctx.stroke(); ctx.setLineDash([]); const cx = z.poligono.reduce((t, p) => t + p[0], 0) / z.poligono.length, cy = z.poligono.reduce((t, p) => t + p[1], 0) / z.poligono.length, [tx, ty] = levDesTela(cx, cy); ctx.fillStyle = z.altura ? "#6b5428" : "#B3261E"; ctx.font = "12px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText(`PD ${z.altura ? levFmt(z.altura) : "?"} ${z.rotulo || ""}`, tx, ty); });
  if (a.fechado && pts.length >= 3) { ctx.beginPath(); pts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = "rgba(156,138,110,.14)"; ctx.fill(); }
  // paredes
  const segs = [];
  // Parede em planta (05/12/2026): linha por fora, faixa em branco e miolo cheio; na tela a faixa é ~25% da espessura de cada lado (levPocheFaixa). Fina demais para a faixa, volta ao traço cheio.
  const gpx = levPocheFaixa(esp), pocheOn = a.fechado && pts.length >= 3 && gpx > 0;
  // Quinas de parede de verdade (04/12/2026): o contorno é UM caminho com junção em esquadro (miter, limite 4 para ângulos muito agudos vira chanfro) e pontas retas (butt) — nada arredondado.
  {
    const ss = []; for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i); if (s) { segs.push(s); ss.push(s); } }
    const perto = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
    const fc = a.fechado && pts.length >= 3 && ss.length === n;       // fechado: a espessura vai para fora da face (recorta o lado de dentro)
    ctx.save();
    if (fc) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); pts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.clip("evenodd"); }
    const propria = levEspTem(a) && ss.length === n;                      // alguma parede com espessura própria: desenha por anéis com o afastamento de cada parede
    if (propria && fc) {
      ctx.restore(); ctx.save();
      const T = ss.map((s) => [levDesTela(...s[0]), levDesTela(...s[1])]), NF = ss.map((s) => levDesForaNormal(s, pts)), E = ss.map((s, k) => Math.max(3, levEspP(a, k) * ed.esc)), G = E.map((e) => levPocheFaixa(e));
      const anel = (offs, cor) => { ctx.beginPath(); T.forEach((s, k) => { k ? ctx.lineTo(s[0][0], s[0][1]) : ctx.moveTo(s[0][0], s[0][1]); }); ctx.closePath(); levContornoDeslocado(T, NF, offs).forEach((q, k) => { k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fillStyle = cor; ctx.fill("evenodd"); };
      if (G.some((g) => g > 0)) { anel(E, "#1F1E1B"); anel(E.map((e) => e - 1.4), "#EFEEEA"); anel(E.map((e, k) => e - G[k]), "#555"); anel(G, "#EFEEEA"); }
      else anel(E, "#555");
      ctx.restore();
      ctx.beginPath(); pts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.lineWidth = 1.4; ctx.lineJoin = "miter"; ctx.strokeStyle = "#1F1E1B"; ctx.stroke();
    } else if (propria) {                                                  // contorno aberto: cada parede com a sua largura
      ctx.lineCap = "butt"; ss.forEach((s, k) => { const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]); ctx.lineWidth = Math.max(3, levEspP(a, k) * ed.esc); ctx.strokeStyle = "#555"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); });
      ctx.restore();
    } else {
    ctx.lineCap = "butt"; ctx.lineJoin = "miter"; ctx.miterLimit = 4; ctx.beginPath();
    ss.forEach((s, k) => {
      const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]), ant = k ? levDesTela(...ss[k - 1][1]) : null;
      if (!ant || !perto(ant, [x0, y0])) ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    });
    if (ss.length >= 3 && ss.length === n && perto(levDesTela(...ss[n - 1][1]), levDesTela(...ss[0][0]))) ctx.closePath();     // contorno fechado: a última quina também em esquadro
    const traco = (w, cor) => { ctx.lineWidth = fc ? w * 2 : w; ctx.strokeStyle = cor; ctx.stroke(); };       // fechado: metade da faixa fica dentro do clip, então a largura é o dobro
    if (fc && pocheOn) { traco(esp, "#1F1E1B"); traco(esp - 1.4, "#EFEEEA"); traco(esp - gpx, "#555"); traco(gpx, "#EFEEEA"); }
    else traco(esp, "#555");
    ctx.restore();
    if (fc && pocheOn) { ctx.beginPath(); pts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.lineWidth = 1.4; ctx.lineJoin = "miter"; ctx.strokeStyle = "#1F1E1B"; ctx.stroke(); }     // face de dentro
    }
  }
  // vãos
  const vaosSug = [];
  a.vaos.forEach((v) => {
    const s = levDesParedeSeg(v.parede); if (!s || !vet) return;
    const esp = Math.max(3, levEspP(a, v.parede) * ed.esc), gpx = levPocheFaixa(esp);                // a esquadria segue a espessura da parede onde está
    const comp = vet[v.parede].c, [ini, fim] = levIntervalo(v, comp), ux = vet[v.parede].ux, uy = vet[v.parede].uy, p0 = [s[0][0] + ux * ini, s[0][1] + uy * ini], p1 = [s[0][0] + ux * fim, s[0][1] + uy * fim];
    const [x0, y0] = levDesTela(...p0), [x1, y1] = levDesTela(...p1);
    const nf = a.fechado && pts.length >= 3 ? levDesForaNormal(s, pts) : null, sx = nf ? nf[0] * esp / 2 : 0, sy = nf ? nf[1] * esp / 2 : 0;      // centro da espessura (fechado: meia espessura para fora da face)
    ctx.lineCap = "butt"; ctx.lineWidth = esp + 1; ctx.strokeStyle = "#EFEEEA"; ctx.beginPath(); ctx.moveTo(x0 + sx, y0 + sy); ctx.lineTo(x1 + sx, y1 + sy); ctx.stroke();
    if (pocheOn && nf) levPocheBatente(ctx, x0 + sx, y0 + sy, x1 + sx, y1 + sy, ux, uy, nf, esp, gpx);
    const pend = !v.confirmado || (v.distancia == null && !v.centralizado);
    ctx.strokeStyle = pend ? "#B3261E" : v.tipo === "janela" || v.tipo === "porta_janela" ? "#2f6f9f" : "#8a5a2b"; ctx.lineWidth = 2;
    const ang0 = Math.atan2(y1 - y0, x1 - x0), sd = levDesOrient(a) > 0 ? 1 : -1, nrm0 = nf || [-Math.cos(ang0 + sd * Math.PI / 2), -Math.sin(ang0 + sd * Math.PI / 2)];
    const simbolo = levEsqUsa(v, fim - ini) && levEsqPintar(ctx, v, { x: x0, y: y0, ux, uy, nx: nrm0[0], ny: nrm0[1], esc: ed.esc, tb: nf ? 0 : -esp / 2, larg: fim - ini, esp: esp / ed.esc });      // símbolo do Util2000 (levantamentoesquadrias.js)
    if (!simbolo) {
      if (v.tipo === "janela" || v.tipo === "porta_janela") { const nx = -uy * esp * 0.4, ny = ux * esp * 0.4; [-1, 0, 1].forEach((k) => { ctx.beginPath(); ctx.moveTo(x0 + sx + nx * k, y0 + sy + ny * k); ctx.lineTo(x1 + sx + nx * k, y1 + sy + ny * k); ctx.stroke(); }); }
      if (v.tipo === "porta" || v.tipo === "porta_janela") { const l = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0), ini0 = v.dobradica === "inicio", [hx, hy] = ini0 ? [x0, y0] : [x1, y1], base = ini0 ? ang : ang + Math.PI, sinal = (v.abertura === "dentro" ? 1 : -1) * (levDesOrient(a) > 0 ? -1 : 1) * (ini0 ? -1 : 1); ctx.setLineDash([7, 5]); const th = (v.abertura === "fora" ? esp : 0) - (nf ? 0 : esp / 2); ctx.beginPath(); ctx.arc(hx + nrm0[0] * th, hy + nrm0[1] * th, l, base, base + sinal * Math.PI / 2, sinal < 0); ctx.stroke(); ctx.setLineDash([]); }          // arco da porta tracejado (04/12/2026); a folha aberta é o retângulo cinza de levDesPintarPorta
      if (v.tipo === "porta" || v.tipo === "porta_janela") levDesPintarPorta(ctx, v, { x0, y0, x1, y1, ux, uy, esp, esc: ed.esc, orient: levDesOrient(a), fechado: !!nf });
    }
    if (v.tipo === "vao_livre") { ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); }
    vaosSug.push({ v, esp, x0: x0 + sx, y0: y0 + sy, x1: x1 + sx, y1: y1 + sy, ux, uy, nf, ini, fim, comp });
  });
  // lacuna do fechamento
  if (a.fechado) { const g = levGeo(a); if (!g.fecha && pts.length) { const fim = [g.pontos[n - 1][0] + vet[n - 1].ux * vet[n - 1].c, g.pontos[n - 1][1] + vet[n - 1].uy * vet[n - 1].c], [x0, y0] = levDesTela(...fim), [x1, y1] = levDesTela(...g.pontos[0]); ctx.setLineDash([6, 4]); ctx.strokeStyle = "#B3261E"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); } }
  // escadas
  (a.escadas || []).forEach((e) => { const ps = levDesEscadaPolis(e); ps.forEach((p) => { ctx.beginPath(); p.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.closePath(); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fill(); ctx.strokeStyle = ed.sel === "e:" + e.id ? "#B3261E" : "#7a6a55"; ctx.lineWidth = 1; ctx.stroke(); }); if (ps.length) { const c = ps[0][0], [sx, sy] = levDesTela(...c); ctx.fillStyle = "#555"; ctx.font = "11px Jost, sans-serif"; ctx.textAlign = "left"; ctx.fillText("SOBE", sx + 4, sy - 4); } });
  levAnexoPintar(ctx);
  levDesPintarDestaque(ctx);
  // COTAS DAS PAREDES (04/12/2026, Eduardo: "em formato de cota", como as do Dudoo): linha fina PARA FORA da parede, tracinhos nas pontas, linhas de chamada vermelho-claro saindo exatamente dos cantos (a linha do contorno)
  // e o número abaixo da linha. O nome da parede (W1) vira uma etiqueta pequena do lado de dentro. Tocar no número (ou no nome) edita a medida; sugestão = cinza itálico com "?"; pendente = "?" vermelho.
  ed.rotulos = [];
  const sugs = levSugestoes(a), itens = [];
  for (let i = 0; i < n; i++) {
    const s = levDesParedeSeg(i); if (!s) continue;
    const p = a.paredes[i] || levNovaParede(), ang = p.angular, pend = ang && ang.metodo === "catetos" ? !(ang.a && ang.b) : !p.medida;
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l = Math.hypot(dx, dy) || 1;
    let nx = dy / l, ny = -dx / l; if (a.fechado && levGeo(a).orient < 0) { nx = -nx; ny = -ny; }
    const v = a.fechado ? levVetores(a)[i].c : l, est = (a.estimadas || {})["parede:" + i] ? "~" : "", sug = pend && sugs[i], calc = !pend && a.calculadas && a.calculadas["parede:" + i];
    const txt = sug ? `${levFmt(sug.valor)}?` : pend ? "?" : `${est}${levFmt(v)}`;
    ctx.font = `${sug || calc ? "italic " : ""}600 13px Jost, sans-serif`; const w = ctx.measureText(txt).width + 12;
    const A = levDesTela(...s[0]), B = levDesTela(...s[1]), ux = (B[0] - A[0]) / (Math.hypot(B[0] - A[0], B[1] - A[1]) || 1), uy = (B[1] - A[1]) / (Math.hypot(B[0] - A[0], B[1] - A[1]) || 1);
    const espi = Math.max(3, levEspP(a, i) * ed.esc), dist = (a.fechado ? espi : espi / 2) + 24;                    // do contorno até a linha de cota: passa a espessura da parede (fechado: toda para fora)
    itens.push({ i, A, B, nx, ny, ux, uy, dist, txt, w, sug, calc, pend, est, p, ang, curto: Math.hypot(B[0] - A[0], B[1] - A[1]) < w + 12, off: 0 });
  }
  const cen = itens.length ? [itens.reduce((t, it) => t + (it.A[0] + it.B[0]) / 2, 0) / itens.length, itens.reduce((t, it) => t + (it.A[1] + it.B[1]) / 2, 0) / itens.length] : [0, 0];
  itens.forEach((it) => { const m = [(it.A[0] + it.B[0]) / 2, (it.A[1] + it.B[1]) / 2], sg = (it.ux * (m[0] - cen[0]) + it.uy * (m[1] - cen[1])) >= 0 ? 1 : -1; it.tdx = it.ux * sg; it.tdy = it.uy * sg; });      // parede curta: a chamada segue a direção da própria parede, para FORA do desenho
  const caixas = [];
  const bate = (x, y, w) => caixas.some(([cx, cy, cw, ch]) => Math.abs(x - (cx + cw / 2)) < (w + cw) / 2 + 3 && Math.abs(y - (cy + ch / 2)) < ch + 2);
  itens.forEach((it) => {                                             // posição do número: abaixo da linha de cota; parede curta -> na ponta da chamada, fora do desenho; se bater em outro número, desliza
    const m = [(it.A[0] + it.B[0]) / 2, (it.A[1] + it.B[1]) / 2];
    const mx = it.curto ? m[0] + it.tdx * (it.dist + 52) : m[0] + it.nx * (it.dist + 13), my = it.curto ? m[1] + it.tdy * (it.dist + 52) : m[1] + it.ny * (it.dist + 13);
    const sx = it.curto ? it.nx : it.ux, sy = it.curto ? it.ny : it.uy;
    let cx = mx, cy = my;
    for (const k of (it.curto ? [1, -1, 2, -2, 3, -3, 4, -4] : [0, 1, -1, 2, -2, 3, -3, 4, -4])) {      // parede curta: nunca na mesma reta das chamadas das cotas vizinhas -> chamada em diagonal
      cx = mx + sx * k * (it.w + 4) * (it.curto ? 0.8 : 0.7); cy = my + sy * k * (it.w + 4) * (it.curto ? 0.8 : 0.7); if (!bate(cx, cy, it.w)) break; }
    it.tx = cx; it.ty = cy; caixas.push([cx - it.w / 2, cy - 11, it.w, 22]);
  });
  itens.forEach((it) => {
    const { i, A, B, nx, ny, ux, uy, dist, txt, sug, calc, pend, est, p, ang } = it, ca = [A[0] + nx * dist, A[1] + ny * dist], cb = [B[0] + nx * dist, B[1] + ny * dist];
    ctx.save();
    if (it.curto) {
      // Parede curta (04/12/2026, Eduardo): sem cota própria; um PONTO em cima da linha da parede e uma chamada vermelho-claro puxando o número para FORA do desenho (acima das outras cotas).
      const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      ctx.strokeStyle = "#E8908A"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(it.tx - Math.sign(it.tx - m[0] || 1) * (it.w / 2 + 3), it.ty); ctx.stroke();
      ctx.fillStyle = "#E2572B"; ctx.beginPath(); ctx.arc(m[0], m[1], 3.2, 0, 7); ctx.fill();
    } else {
      ctx.strokeStyle = "#E8908A"; ctx.lineWidth = 1; [[A, ca], [B, cb]].forEach(([o, c]) => { ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(c[0] + nx * 5, c[1] + ny * 5); ctx.stroke(); });      // linhas de chamada, saindo exatamente do canto
      ctx.strokeStyle = sug ? "#F0A58C" : "#E2572B"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ca[0], ca[1]); ctx.lineTo(cb[0], cb[1]); ctx.stroke();
      ctx.lineWidth = 2; [ca, cb].forEach((c) => { ctx.beginPath(); ctx.moveTo(c[0] - nx * 4, c[1] - ny * 4); ctx.lineTo(c[0] + nx * 4, c[1] + ny * 4); ctx.stroke(); });
    }
    ctx.font = `${sug || calc ? "italic " : ""}600 13px Jost, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = pend && !sug ? "#B3261E" : sug ? "#8A8880" : est ? "#C27A00" : "#D2481C";
    ctx.fillText(txt, it.tx, it.ty + 4.5); ed.rotulos.push({ i, x: it.tx, y: it.ty, w: it.w, sug: !!sug });
    // nome da parede: etiqueta pequena do lado de dentro (paredes curtas dispensam: o número já identifica)
    if (!it.curto) { const nome = `${LEV_PAR}${i + 1}`; ctx.font = "700 11px Jost, sans-serif"; const nw = ctx.measureText(nome).width + 10, bx = (A[0] + B[0]) / 2 - nx * 18, by = (A[1] + B[1]) / 2 - ny * 18; ctx.fillStyle = pend ? "rgba(179,38,30,.92)" : "rgba(46,125,50,.92)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx - nw / 2, by - 9, nw, 18, 5) : ctx.rect(bx - nw / 2, by - 9, nw, 18); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(nome, bx, by + 4); ed.rotulos.push({ i, x: bx, y: by, w: nw, sug: !!sug, nome: true }); }
    if (ed.livre || p.angulo || ang) { const g = a.fechado ? levTrechoAngulo(a, i) : null; if (g) { ctx.fillStyle = "#555"; ctx.font = "11px Jost, sans-serif"; ctx.fillText(`${levFmt(g)}°`, it.tx, it.ty + 17); } }
    ctx.restore();
  });
  levDesPintarVaosSug(ctx, vaosSug, esp);
  levComodosPintar(ctx);
  levDesPintarDivisorias(ctx);
  levDivVaosPintar(ctx);
  levEsqPintarCodigos(ctx);
  levObjPintar(ctx);
  levInstPintar(ctx);
  levDesPintarRetangulo(ctx);
  // cantos
  if (ed.tool === "canto" || ed.tool === "divisoria") a.cantos.forEach((c, i) => { const [x, y] = levDesTela(...(pts[i] || c)); ctx.beginPath(); ctx.arc(x, y, i === 0 ? 8 : 6, 0, 7); ctx.fillStyle = i === 0 ? "#B3261E" : "#fff"; ctx.fill(); ctx.strokeStyle = "#333"; ctx.lineWidth = 2; ctx.stroke(); });
  if (ed.tool === "canto" && !a.fechado && n >= 2 && !ed.croqui) { const [px0, py0] = levDesTela(...a.cantos[levDesIdxPonta()]); ctx.beginPath(); ctx.arc(px0, py0, 13, 0, 7); ctx.strokeStyle = "#2F7D3B"; ctx.lineWidth = 3; ctx.stroke(); }      // ponta ativa: de onde sai o próximo traço
  if (ed.tool === "canto" && ed.selCanto >= 0 && ed.selCanto < a.cantos.length && !ed.croqui) { const [hx, hy] = levDesTela(...(pts[ed.selCanto] || a.cantos[ed.selCanto])); ctx.beginPath(); ctx.arc(hx, hy, 16, 0, 7); ctx.fillStyle = "rgba(226,87,43,.18)"; ctx.fill(); ctx.strokeStyle = "#E2572B"; ctx.lineWidth = 3; ctx.stroke(); }      // alça do canto selecionado
  levDesPintarProjNivel(ctx);
  levDesPintarCotasArr(ctx);
  // pinos da planta
  (a.pinos || []).forEach((q) => { const pp = levDesPinoPos(q); if (!pp) return; const [x, y] = levDesTela(pp[0], pp[1]); ctx.font = "700 13px Jost, sans-serif"; ctx.textAlign = "center"; const tx = "D" + q.numero, pw = ctx.measureText(tx).width + 14; ctx.fillStyle = "#6B4FA0"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - pw / 2, y - 12, pw, 24, 12) : ctx.rect(x - pw / 2, y - 12, pw, 24); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(tx, x, y + 4.5); });      // marcador numerado do detalhe (D1, D2...), tocar abre e Mover arrasta
  levDesPintarAnotacoes(ctx);
  levSelPintar(ctx);
  if (semPrevia !== true) { levDesPintarGuias(ctx); }
  // zona em desenho
  if (ed.zonaPts.length) { ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 2; ctx.beginPath(); ed.zonaPts.forEach(([x, y], k) => { const [sx, sy] = levDesTela(x, y); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.stroke(); ed.zonaPts.forEach(([x, y]) => { const [sx, sy] = levDesTela(x, y); ctx.fillStyle = "#8a6d3b"; ctx.fillRect(sx - 4, sy - 4, 8, 8); }); }
  // avisos
  const av = levAvisos(a).concat(a.escadas.flatMap((e) => levEscadaCalc(e).avisos));
  levDesPintarAlerta(ctx, a);
  ed.avisoBox = null;
  if (av.length && ed.avisoOculto !== av[0]) {                          // faixa de aviso: texto inteiro (quebra em linhas), botão X para fechar e toque para ver as paredes envolvidas
    ctx.font = "12px Jost, sans-serif"; ctx.textAlign = "left";
    const larg = Math.min(r.width - 20, 640), max = larg - 52, linhas = []; let atual = "";
    av[0].split(" ").forEach((pl) => { const t = atual ? atual + " " + pl : pl; if (ctx.measureText(t).width > max && atual) { linhas.push(atual); atual = pl; } else atual = t; });
    if (atual) linhas.push(atual);
    const mostradas = linhas.slice(0, 5), extra = linhas.length > 5 || av.length > 1, alt = mostradas.length * 16 + 12 + (extra ? 16 : 0), y0 = r.height - alt - 8;
    ctx.fillStyle = "rgba(179,38,30,.94)"; ctx.fillRect(10, y0, larg, alt); ctx.fillStyle = "#fff";
    mostradas.forEach((t, k) => ctx.fillText(t, 18, y0 + 17 + k * 16));
    if (extra) { ctx.font = "italic 11px Jost, sans-serif"; ctx.fillText(linhas.length > 5 ? "… toque para ler tudo" : `+ ${av.length - 1} aviso(s): toque para ver`, 18, y0 + alt - 8); }
    ctx.font = "700 18px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillText("×", 10 + larg - 20, y0 + 22);
    ed.avisoBox = { x: 10, y: y0, w: larg, h: alt, fechar: [10 + larg - 44, y0, 44, 40], texto: av[0] };
  }
}
// Aviso de medidas que não fecham: tocar na faixa mostra as paredes envolvidas em vermelho na planta e diz o que fazer (remedir ou marcar parede torta).
function levDesToqueAviso(px, py) {
  const b = ed.avisoBox; if (!b || px < b.x || px > b.x + b.w || py < b.y || py > b.y + b.h) return false;
  const [fx, fy, fw, fh] = b.fechar;
  if (px >= fx && px <= fx + fw && py >= fy && py <= fy + fh) { ed.avisoOculto = b.texto; ed.alerta = null; levDesPintar(); return true; }
  levDesAvisoAbrir(b.texto); return true;
}
function levDesAvisoAbrir(texto) {
  const a = ed.amb, det = levSugContradicoesDet(a).find((x) => x.texto === texto);
  if (!det) { abrirFolha("Aviso", `<div class="mini">${esc(texto)}</div>`, "Entendi", () => {}); return; }
  ed.alerta = { texto, paredes: det.paredes }; levDesPintar();
  const lista = det.paredes.map((i) => `<button type="button" class="btn o peq" data-av-medir="${i}">Remedir ${LEV_PAR}${i + 1}</button>`).join(" ");
  const vsInc = levVetores(a, true), inclinar = a.paredes.map((p, i) => ({ p, i, v: vsInc[i] })).filter((x) => x.v && Math.abs(det.eixo ? x.v.ux : x.v.uy) > 0.9 && Math.abs(det.eixo ? x.v.uy : x.v.ux) < 0.3)
    .map((x) => `<button type="button" class="btn o peq" data-av-incl="${x.i}" data-on="0">${LEV_PAR}${x.i + 1} (${x.p.medida ? levFmt(x.p.medida) + " cm" : "?"})</button>`).join(" ");
  // Atalhos por lado (17/12/2026, Eduardo: "toda a lateral direita"): as paredes perpendiculares ao eixo que ficam na borda do desenho.
  const eixoC = det.eixo ? 1 : 0, cs = a.cantos.map((c) => c[eixoC]), mn = Math.min(...cs), mx = Math.max(...cs), faixa = Math.max(1, (mx - mn) * 0.08), n = a.cantos.length;
  const ladoDe = (i) => { const m = (a.cantos[i][eixoC] + a.cantos[(i + 1) % n][eixoC]) / 2; return m >= mx - faixa ? "max" : m <= mn + faixa ? "min" : ""; };
  const idxInc = inclinar.match(/data-av-incl="(\d+)"/g) ? [...inclinar.matchAll(/data-av-incl="(\d+)"/g)].map((m) => +m[1]) : [];
  const nomeLado = det.eixo ? { max: "Todo o fundo (embaixo)", min: "Todo o topo" } : { max: "Toda a lateral direita", min: "Toda a lateral esquerda" };
  const atalhos = ["max", "min"].filter((l) => idxInc.some((i) => ladoDe(i) === l)).map((l) => `<button type="button" class="btn peq" data-av-lado="${l}">${nomeLado[l]}</button>`).join(" ");
  abrirFolha("Medidas que não fecham", `<div class="mini" style="color:#B3261E">${esc(texto)}</div>
    <div class="mini">As paredes envolvidas estão em vermelho na planta. Uma delas está com a medida errada, ou há uma parede levemente torta (fora de esquadro). O que fazer:</div>
    <div class="levd-cota-l" style="flex-wrap:wrap;margin:8px 0">${lista}</div>
    <div class="mini">Se a trena confirma as medidas, a causa mais provável é uma parede torta:</div>
    <div class="levd-cota-l" style="margin-top:6px"><button type="button" class="btn peq" data-av-torta="1">Marcar parede torta (fora de esquadro)</button></div>
    ${inclinar ? `<div class="mini" style="margin-top:10px">Ou deixe o Dudoo ajustar pelas suas medidas (a trena vale): marque TODAS as paredes que seguem inclinadas (ex.: a lateral inteira) e toque em Ajustar.</div><div class="levd-cota-l" style="flex-wrap:wrap;margin:6px 0">${atalhos}</div><div class="levd-cota-l" style="flex-wrap:wrap;margin:6px 0">${inclinar}</div><div class="mini">As paredes marcadas ficam em vermelho na planta (acima).</div><div class="levd-cota-l"><button type="button" class="btn peq" data-av-ajustar="1">Ajustar pelas minhas medidas</button></div>` : ""}`, "Fechar", () => {});
  const f = document.getElementById("folha"); if (!f) return;
  f.addEventListener("click", (ev) => {
    const m = ev.target.closest("[data-av-medir]"), t = ev.target.closest("[data-av-torta]"), q = ev.target.closest("[data-av-incl]"), z = ev.target.closest("[data-av-ajustar]"), lado = ev.target.closest("[data-av-lado]");
    const marcar = () => { const on = [...f.querySelectorAll("[data-av-incl]")].filter((b) => b.dataset.on === "1").map((b) => +b.dataset.avIncl); ed.alerta = { texto, paredes: on.length ? on : det.paredes }; levDesPintar(); };
    if (m) { fecharFolha(); levDesCota(+m.dataset.avMedir); } else if (t) { fecharFolha(); levAngulosAbrir(); }
    else if (q) { q.classList.toggle("o"); q.dataset.on = q.dataset.on === "1" ? "0" : "1"; marcar(); }
    else if (lado) { f.querySelectorAll("[data-av-incl]").forEach((b) => { const on = ladoDe(+b.dataset.avIncl) === lado.dataset.avLado; b.dataset.on = on ? "1" : "0"; b.classList.toggle("o", !on); }); marcar(); }
    else if (z) { const ks = [...f.querySelectorAll("[data-av-incl]")].filter((b) => b.dataset.on === "1").map((b) => +b.dataset.avIncl); if (!ks.length) { avisar("Marque ao menos uma parede."); return; } fecharFolha(); levDesInclinarParede(ks, det.eixo); }
  });
}
function levDesInclinarParede(ks, e) {                                 // gira as paredes marcadas até as medidas fecharem (desfazer volta ao que estava)
  const a = ed.amb, antes = levDesSnap(), r = levAjustarInclinada(a, ks, e);
  if (!r.ok) { avisar(r.msg); return; }
  levMarcarSujo(); levDesMudou(antes);
  avisar(`${ks.map((k) => LEV_PAR + (k + 1)).join(" + ")} inclinada(s) ${levFmt(r.graus)}° para fechar com as suas medidas. Toque em Desfazer para voltar.`);
}
function levDesPintarAlerta(ctx, a) {                                  // paredes do conflito em cor de alerta (some quando o conflito some)
  const al = ed.alerta; if (!al) return;
  if (!levSugContradicoesDet(a).some((x) => x.texto === al.texto)) { ed.alerta = null; return; }
  ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "rgba(179,38,30,.75)"; ctx.lineWidth = Math.max(3, levEsp(a) * ed.esc) + 8;
  al.paredes.forEach((i) => { const s = levDesParedeSeg(i); if (!s) return; const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); });
  ctx.restore();
}
// Porta como na obra (04/12/2026): marco em C "abraçando" a ponta da parede nos dois lados do vão (batente dentro + guarnição nas duas faces) e a folha aberta a 90° com espessura,
// em cinza claro. Mesma geometria de `desenho_da_porta` (levantamentoobra.py): q = distância a partir da face do batente para dentro da parede, t = para fora a partir da face interna.
function levDesPintarPorta(ctx, v, g) {
  const m = (v.marco || LEV_PORTA_PADRAO.marco) * g.esc, gu = levGuarnicaoFora(v) * g.esc, eg = LEV_PORTA_PADRAO.guarnicao_esp * g.esc, f = (v.folha_esp || LEV_PORTA_PADRAO.folha_esp) * g.esc, E = g.esp;
  const ini0 = v.dobradica === "inicio", ang = Math.atan2(g.y1 - g.y0, g.x1 - g.x0), base = ini0 ? ang : ang + Math.PI;
  const sinD = (g.orient > 0 ? -1 : 1) * (ini0 ? -1 : 1), inv = [Math.cos(base + sinD * Math.PI / 2), Math.sin(base + sinD * Math.PI / 2)];      // para dentro do ambiente (abertura "dentro")
  const nrm = [-inv[0], -inv[1]], tb = g.fechado ? 0 : -E / 2, w = [g.ux, g.uy], L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0);
  const poli = (pts) => { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  ctx.fillStyle = "#D9D7D1"; ctx.strokeStyle = "#77746C"; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.lineJoin = "miter";
  [[-1, g.x0, g.y0], [1, g.x1, g.y1]].forEach(([lado, bx, by]) => {
    const P = (q, t) => [bx + w[0] * lado * q + nrm[0] * (t + tb), by + w[1] * lado * q + nrm[1] * (t + tb)];
    poli([P(gu, -eg), P(-m, -eg), P(-m, E + eg), P(gu, E + eg), P(gu, E), P(0, E), P(0, 0), P(gu, 0)]);
  });
  const fora = v.abertura === "fora", dl = fora ? nrm : inv, [hx, hy] = ini0 ? [g.x0, g.y0] : [g.x1, g.y1], sh = ini0 ? 1 : -1, th = (fora ? E : 0) + tb;
  const c0 = [hx + w[0] * sh * m + nrm[0] * th, hy + w[1] * sh * m + nrm[1] * th], c1 = [c0[0] + w[0] * sh * f, c0[1] + w[1] * sh * f];
  poli([c0, c1, [c1[0] + dl[0] * L, c1[1] + dl[1] * L], [c0[0] + dl[0] * L, c0[1] + dl[1] * L]]);
}
function levTrechoAngulo(a, i) {
  const v = levVetores(a), n = v.length, p = a.paredes[i]; if (!(p.angulo || p.angular)) return null;
  const ant = v[(i + n - 1) % n], seg = v[(i + 1) % n], t = levTrecho(a, i, [ant.ux, ant.uy], [seg.ux, seg.uy], ant.c, levOrientCroqui(a.cantos), v[i].c);
  return t ? t.angulo : null;
}

// ------------------------------------------------------------------ forma inteira do vão desenhado (acerto do toque): faixa na parede + arco/folha da porta + folhas da janela
// Em coordenadas do mundo (cm do croqui); a escala do desenho é a mesma da parede: largura do vão (cm) = comprimento desenhado do vão.
// Convenção das paredes (04/12/2026): o contorno desenhado/medido é a FACE INTERNA da parede (onde a trena encosta; é assim no servidor e no DXF); a espessura cresce PARA FORA.
// Contorno fechado: o traço da parede é pintado só do lado de fora da face, e a abertura (distância 0 = no canto, máx. = comprimento livre entre faces) é recortada nessa faixa externa.
// Contorno aberto não tem "fora": segue centrado na linha. Dado antigo não muda: a distância já era contada de face a face; só o desenho passou a respeitar isso.
const levDesForaNormal = (s, pts) => levForaNormal(s, pts);                  // (levantamento.js)
function levDesVaoForma(v) {
  const a = ed.amb, vet = levDesVet(a);
  const s = levDesParedeSeg(v.parede), vt = vet[v.parede]; if (!s || !vt) return null;
  const [ini, fim] = levIntervalo(v, vt.c), p0 = [s[0][0] + vt.ux * ini, s[0][1] + vt.uy * ini], p1 = [s[0][0] + vt.ux * fim, s[0][1] + vt.uy * fim], f = { v, p0, p1, ux: vt.ux, uy: vt.uy, comp: fim - ini, porta: null };
  if ((v.tipo === "porta" || v.tipo === "porta_janela") && LEV_ESQ_GIRAM.includes(v.folhas || (v.tipo === "porta" ? "abrir" : "correr"))) {
    const ini0 = v.dobradica === "inicio", ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), base = ini0 ? ang : ang + Math.PI;
    const sinal = (v.abertura === "dentro" ? 1 : -1) * (levDesOrient(a) > 0 ? -1 : 1) * (ini0 ? -1 : 1);
    const nf = v.abertura === "fora" && a.fechado ? levDesForaNormal(s, levDesPontosGeo()) : null, h = ini0 ? p0 : p1;      // abrindo para fora, o giro parte da face de fora
    f.porta = { h: nf ? [h[0] + nf[0] * levEsp(a), h[1] + nf[1] * levEsp(a)] : h, r: fim - ini, base, sinal };
  }
  return f;
}
function levDesVaoDentro(f, w, raio) {
  const dx = f.p1[0] - f.p0[0], dy = f.p1[1] - f.p0[1], l2 = dx * dx + dy * dy || 1, t = ((w[0] - f.p0[0]) * dx + (w[1] - f.p0[1]) * dy) / l2;
  if (t >= 0 && t <= 1 && levDesDistSeg(w, f.p0, f.p1) < raio) return true;                                        // faixa do vão na parede
  if (!f.porta) return false;
  const { h, r, base, sinal } = f.porta, vx = w[0] - h[0], vy = w[1] - h[1], d = Math.hypot(vx, vy);
  if (d > r + raio * 0.5 || d < 1e-6) return false;
  let rel = (Math.atan2(vy, vx) - base) * sinal; rel = ((rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);        // ângulo medido a partir da parede, no sentido da abertura
  const margem = Math.min(0.35, (raio * 0.5) / Math.max(d, 1));
  return rel <= Math.PI / 2 + margem || rel >= 2 * Math.PI - margem;                                                // setor de 90° (folha aberta) com folga
}
function levDesVaoEm(w, raio) {
  const a = ed.amb; let achado = null, melhor = Infinity;
  (a.vaos || []).forEach((v) => { const f = levDesVaoForma(v); if (!f || !levDesVaoDentro(f, w, raio)) return; const d = levDesDistSeg(w, f.p0, f.p1); if (d < melhor) { melhor = d; achado = v; } });
  return achado;
}

// ------------------------------------------------------------------ toque
function levDesDistSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function levDesRotuloEm(cx, cy) {                                      // etiqueta da parede (P3?) sob o dedo: alvo mínimo de ~44 px, vale em qualquer ferramenta
  const r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
  return (ed.rotulos || []).find((l) => (l.i != null || l.vao) && Math.abs(px - l.x) < Math.max(l.w / 2 + 4, 22) && Math.abs(py - l.y) < 22) || null;
}
// Aparelho com caneta: o dedo só anda e amplia o papel (levantamentocaneta.js); mão apoiada (parada, ou 3 contatos) não faz nada.
function levDesDedoDown(e) {
  const agora = Date.now();
  ed.ptrs.forEach((v, k) => { if (v.tipo !== "pen" && (agora - v.t > 3000 || (agora - v.t0 > LEV_CANETA.parado && !(v.longe > v.tol)))) ed.ptrs.delete(k); });      // a que já está apoiada não vira pinça
  if ([...ed.ptrs.values()].some((v) => v.tipo === "pen")) return;
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ }
  if (!ed.ptrs.size) ed.vistaDedo = { em: agora, v: { esc: ed.esc, ox: ed.ox, oy: ed.oy } };
  ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: agora, t0: agora, tipo: "touch", tol: 14, papel: true });
  if (ed.ptrs.size === 2) { levDesPinca("inicio", [...ed.ptrs.values()]); ed.arrasto = null; return; }
  if (ed.ptrs.size > 2) { ed.pinch = null; ed.arrasto = null; return; }
  ed.arrasto = { tipo: "pan", papel: true, ox: ed.ox, oy: ed.oy, cx: e.clientX, cy: e.clientY, mexeu: false };
}
// A caneta chegou (pairando ou no vidro): o que a mão começou antes é desfeito por inteiro, inclusive o que ela andou no papel.
function levDesCanetaChegou() {
  const toques = [...ed.ptrs].filter(([, v]) => v.tipo === "touch"); if (!toques.length) return;
  const g = ed.arrasto;
  if (g && g.novo) ed.amb.vaos = ed.amb.vaos.filter((q) => q.id !== g.id);
  else if (g && g.mexeu && g.tipo === "ambmover") { levFolhaPos(g.pos0.x, g.pos0.y, g.pos0.giro); ed.ox = g.c0[0]; ed.oy = g.c0[1]; levFolhaVizinhos(); }
  else if (g && g.mexeu && g.antes && g.tipo !== "parede" && g.tipo !== "linha") ed.amb = Object.assign(JSON.parse(g.antes), { anotacoes: ed.amb.anotacoes });
  if (ed.vistaDedo && Date.now() - ed.vistaDedo.em < LEV_CANETA.desfaz) Object.assign(ed, ed.vistaDedo.v);
  toques.forEach(([k]) => ed.ptrs.delete(k)); ed.pinch = null; ed.arrasto = null; ed.vistaDedo = null; ed.guias = null; ed.cotasArr = null;
  levDesTintaApagar(); levDesPintar();
}
if (typeof levCaneta !== "undefined") levCaneta.ouvintes.push(() => { if (ed.amb && ed.ptrs.size && document.getElementById("levd-cv")) levDesCanetaChegou(); });
function levDesDown(e) {
  if (levCanetaMao(e)) return;
  if (levCanetaDedoPapel(e)) { levDesDedoDown(e); return; }
  if (ed.croqui && ed.dd) { ed.dd.ponteiroBaixo(e); return; }
  const cv = e.currentTarget; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ }
  const agora = Date.now(), caneta = e.pointerType === "pen";
  ed.ptrs.forEach((v, k) => { if (agora - v.t > 3000 && !(v.tipo === "pen" && e.pointerType === "touch")) ed.ptrs.delete(k); });          // toque que ficou "preso" (levantou sem avisar) não pode virar pinça para sempre
  if (e.pointerType === "touch" && ([...ed.ptrs.values()].some((v) => v.tipo === "pen") || agora - (ed.canetaFim || 0) < LEV_TRACO.palma)) return;      // mão apoiada enquanto a caneta desenha
  if (levCotaToqueFora(e)) return;
  if (caneta) { const presa = [...ed.ptrs].find(([, v]) => v.tipo === "pen"); if (presa) levDesUp({ pointerId: presa[0], type: "pointercancel", clientX: presa[1].x, clientY: presa[1].y, timeStamp: e.timeStamp }); }      // só existe uma caneta: traço sem "levantou" é encerrado, não vira pinça
  levDesTintaApagar(); ed.recusado = false;
  if (caneta) { ed.usaCaneta = true; levDesCanetaChegou(); }                            // a mão pode encostar ANTES da ponta: a caneta manda, os toques saem
  if (e.pointerType === "touch" && !ed.ptrs.size) ed.vistaDedo = { em: agora, v: { esc: ed.esc, ox: ed.ox, oy: ed.oy } };
  ed.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: agora, t0: agora, tipo: e.pointerType, tol: e.pointerType === "mouse" ? 5 : 14 });
  if (ed.ptrs.size === 2) { levDesTintaApagar(); levDesPinca("inicio", [...ed.ptrs.values()]); ed.arrasto = null; ed.cotasArr = null; ed.guias = null; levDesPintar(); return; }
  const cota = levLivreEm(e.clientX, e.clientY);
  if (cota) { ed.arrasto = { tipo: "toque", cotaLivre: cota, mexeu: false }; return; }      // tocou numa cota do elemento solto: abre o campo ao levantar
  if (ed.cotasSel) { ed.cotasSel = null; levDesPintar(); }
  const w = levDesMundo(e.clientX, e.clientY), raio = 20 / ed.esc, a = ed.amb, pts = levDesPontosGeo();
  const desenha = (ed.tool === "canto" || ed.tool === "divisoria" || ed.tool === "estrutura" || ed.tool === "zona") && caneta;          // caneta em Cantos/Divisória/Estrutura: nunca move o papel
  ed.arrasto = { tipo: desenha ? "toque" : "pan", ox: ed.ox, oy: ed.oy, cx: e.clientX, cy: e.clientY, mexeu: false };
  if (ed.tool === "apagar" && e.pointerType !== "touch") { ed.arrasto = levBorrachaNova(e); return; }      // borracha: passando por cima apaga; o toque curto segue como antes
  const traco = (extra) => Object.assign({ w0: w, antes: levDesSnap(), mexeu: false, res: null, am: [] }, extra);
  if (ed.tool === "canto" && !a.fechado && !ed.retMode) {                              // começou numa ponta livre: continua dela, mesmo com etiqueta ou alça por cima (toque curto segue valendo como toque)
    const ponta = levTracoPonta(a.cantos, w, ed.esc, ed.ponta);
    if (ponta) { ed.arrasto = traco({ tipo: "parede", ponta, daPonta: true, rastro: [[e.clientX, e.clientY]] }); return; }
  }
  if ((ed.tool === "canto" || ed.tool === "mover") && !ed.retMode) {         // arrastar o nome da parede a desloca; sem arrastar, continua abrindo a medida
    const nome = levDesRotuloEm(e.clientX, e.clientY);
    if (nome && nome.i != null && levDesParedeSeg(nome.i) && !(ed.tool === "mover" && levDesVaoEm(w, raio))) { ed.arrasto = levSelArrastoParede(nome.i, w); return; }
  }
  if (!desenha && ed.tool !== "apagar" && !((ed.tool === "vao" || ed.tool === "mover") && levDesVaoEm(w, raio)) && levDesRotuloEm(e.clientX, e.clientY)) return;      // (a abertura sob o dedo ganha da etiqueta: senão não dá para arrastá-la)      // a etiqueta tem prioridade sobre alça, canto e parede por baixo: toque abre a medida; arrastar só move o papel
  if (ed.tool === "vao" && !levDesPinoEm(w)) {                                 // ferramenta Aberturas: tocar na parede cria e já deixa arrastar; abertura existente também arrasta
    const vh = levDesVaoEm(w, raio); if (vh) { ed.arrasto = { tipo: "vao", id: vh.id, antes: levDesSnap(), mexeu: false }; return; }
    const dvh = levDivVaoEm(w, raio); if (dvh) { ed.arrasto = { tipo: "divvao", did: dvh.d.id, id: dvh.v.id, antes: levDesSnap(), mexeu: false }; return; }
    let m = -1, d0 = raio; for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (!s) continue; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; m = i; } }
    if (m >= 0) { const antes = levDesSnap(), r = levDesNovoVao(w, m); ed.arrasto = { tipo: "vao", id: r.v.id, antes, mexeu: false, novo: true }; levDesPintar(); return; }
  }
  if ((ed.tool === "proj" || ed.tool === "nivel") && levDesDownProjNivel(w, raio, e)) return;
  if (ed.tool === "objeto" && levObjDown(w)) return;
  if (ed.tool === "estrutura") { levEstDown(w, e); return; }
  if (ed.tool === "zona" && e.pointerType !== "touch") { ed.arrasto = levLinhaNovo("zona", w, e); return; }      // contorno da zona num traço só; o toque curto segue marcando pontos
  if (ed.tool === "fundo" && levFundoDown(w)) return;
  if (ed.retMode && ed.tool === "canto" && !a.cantos.length) { ed.arrasto = { tipo: "retangulo", w0: w, w1: w, antes: levDesSnap(), mexeu: false, am: [] }; return; }
  if (ed.tool === "canto" && ed.selCanto >= 0 && ed.selCanto < a.cantos.length) { const c = pts[ed.selCanto] || a.cantos[ed.selCanto]; if (Math.hypot(c[0] - w[0], c[1] - w[1]) < raio * 1.3) { ed.arrasto = { tipo: "canto", k: ed.selCanto, antes: levDesSnap(), mexeu: false, sync: false, modo: ed.cantoLivre ? "livre" : "esticar", p0: [c[0], c[1]] }; return; } }      // arrastar a alça: estica/encolhe
  if ((ed.tool === "canto" || ed.tool === "divisoria") && e.pointerType === "touch" && ed.usaCaneta) return;        // com a caneta em uso, o dedo só move o papel (toque curto continua)
  if (ed.tool === "divisoria") {                                                       // começa em canto/parede/ponta de divisória ou solta em qualquer ponto
    const hit = levDesAncoraPerto(w, raio);
    if (hit || !a.fechado || levDentro(w, pts) || levLinhaAncora(w, raio)) ed.arrasto = levLinhaNovo("divisoria", w, e);
    return;
  }
  if (ed.tool === "canto" && a.fechado && levDesAncoraPerto(w, raio)) { ed.arrasto = levLinhaNovo("divisoria", w, e); return; }      // contorno fechado: arrastar a partir de canto/parede traça divisória
  if (ed.tool === "canto" && a.fechado && caneta && !ed.retMode) { ed.arrasto = traco({ tipo: "parede", rastro: [[e.clientX, e.clientY]] }); return; }      // risco solto com o contorno fechado: aparece a tinta e o aviso, nunca some calado
  if (ed.tool === "canto" && !a.fechado) { ed.arrasto = traco({ tipo: "parede", rastro: [[e.clientX, e.clientY]] }); return; }      // área vazia: só vira parede ligada se começar ou terminar numa ponta (levDesParedeSoltar); o papel anda com 2 dedos
  if (ed.tool === "mover") {
    const gc = levSelDownCantos(w, raio); if (gc) { ed.arrasto = gc; return; }
    const vh = levDesVaoEm(w, raio); if (vh) { ed.arrasto = { tipo: "vao", id: vh.id, antes: levDesSnap(), mexeu: false }; return; }
    const dvh = levDivVaoEm(w, raio); if (dvh) { ed.arrasto = { tipo: "divvao", did: dvh.d.id, id: dvh.v.id, antes: levDesSnap(), mexeu: false }; return; }
    const pn = levDesPinoEm(w); if (pn) { ed.arrasto = { tipo: "pino", id: pn.id, antes: levDesSnap(), mexeu: false }; return; }
    const corpo = levSelCorpoEm(w, raio * 0.8); if (corpo >= 0) { ed.arrasto = levSelArrastoParede(corpo, w); return; }
    const k = pts.findIndex((c) => Math.hypot(c[0] - w[0], c[1] - w[1]) < raio);
    if (k >= 0) { ed.arrasto = { tipo: "canto", k, antes: levDesSnap(), mexeu: false, sync: false }; return; }
    const es = levEstPilarEm(w) || levEstVigaEm(w); if (es) { levEstMoverInicio(es, w); return; }
    const esc = [...(a.escadas || [])].reverse().find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p)));
    if (esc) { ed.sel = "e:" + esc.id; ed.arrasto = { tipo: "escada", id: esc.id, x0: esc.pos.x, y0: esc.pos.y, w0: w, antes: levDesSnap(), mexeu: false }; levDesFerramentas(); levDesPintar(); return; }
    const zn = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono));
    if (zn) { ed.arrasto = { tipo: "zona", id: zn.id, w0: w, pol0: levClone(zn.poligono), antes: levDesSnap(), mexeu: false }; return; }
    const gs = levSelDown(w, raio, caneta); if (gs) ed.arrasto = gs;
  }
}
function levDesMove(e) {
  if (ed.croqui && ed.dd && !(ed.ptrs.get(e.pointerId) || {}).papel) { ed.dd.ponteiroMove(e); return; }
  const p = ed.ptrs.get(e.pointerId); if (!p) return;
  p.x = e.clientX; p.y = e.clientY; p.t = Date.now(); p.longe = Math.max(p.longe || 0, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
  if (ed.ptrs.size === 2 && ed.pinch) { levDesPinca("move", [...ed.ptrs.values()]); return; }
  const g = ed.arrasto; if (!g) return;
  if (g.papel && !g.mexeu && Date.now() - p.t0 > LEV_CANETA.parado) { ed.arrasto = null; return; }      // contato que ficou parado é mão apoiada: não anda o papel depois
  if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > (p.tol || 6)) g.mexeu = true;       // dedo e caneta tremem mais que o mouse: toque curto com folga é toque, não arrasto
  if (g.tipo === "borracha") { levBorrachaAndar(g, e); return; }
  if (g.tipo === "parede" || g.tipo === "linha") { levDesTracoAndar(g, e); return; }          // antes do limiar: o começo do traço não se perde
  if (!g.mexeu) return;
  if (g.tipo === "toque") return;
  const w = levDesMundo(e.clientX, e.clientY), a = ed.amb;
  if (g.am) {                                                                          // caneta saindo do vidro: não mexe na prévia
    const pressao = e.pointerType === "pen" ? e.pressure : 0.5, saindo = levTracoSaindo(g.am, pressao);
    levTracoAmostra(g.am, { x: e.clientX, y: e.clientY, t: e.timeStamp, p: pressao });
    if (saindo) return;
  }
  if (g.tipo === "retangulo") { g.w1 = w; levDesPintar(); return; }
  if (g.tipo === "selparede" || g.tipo === "selcantos") { levSelDeslocar(g, w); return; }
  if (g.tipo === "ambmover") { levSelAmbMover(g, w, e); return; }
  if (g.tipo === "caixa") { g.w1 = w; levDesPintar(); return; }
  if (g.tipo === "objmover") { levObjMover(g, w); return; }
  if (g.tipo === "estnovo") { g.res = levEstPrevia(g, w); levDesPintar(); return; }
  if (g.tipo === "fundomover") { levFundoMover(g, w); return; }
  if (g.tipo === "projmover" || g.tipo === "projfim" || g.tipo === "nivelmover") { levDesArrastarProjNivel(g, w); return; }
  if (g.tipo === "pan") { ed.ox = g.ox + e.clientX - g.cx; ed.oy = g.oy + e.clientY - g.cy; levDesPintar(); }
  else if (g.tipo === "canto") {
    if (!g.sync) { levSelCantoInicio(g); const pts = levDesPontosGeo(); if (a.fechado) { a.cantos = pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); ed.base0 = [0, 0]; } g.sync = true; }
    const q0 = g.modo === "esticar" ? levDesEsticar(g, w) : [Math.round(w[0]), Math.round(w[1])], gu = levDesGuias(q0, [g.k], g.modo !== "esticar");
    a.cantos[g.k] = gu.q; ed.guias = gu.l; levDesPintar();
  } else if (g.tipo === "escada") { const s = a.escadas.find((q) => q.id === g.id); s.pos.x = Math.round(g.x0 + w[0] - g.w0[0]); s.pos.y = Math.round(g.y0 + w[1] - g.w0[1]); levDesPintar(); }
  else if (g.tipo === "divvao") levDivVaoMover(g, w);
  else if (g.tipo === "pino" || g.tipo === "vao" || g.tipo === "zona") levDesArrastarItem(g, w);
}
function levDesUp(e) {                                                  // a tinta é temporária: sai em TODA saída (recusa, aviso, erro, cancelamento, palma)
  try { levDesUpTratar(e); } finally { if (!ed.ptrs.size) levDesTintaApagar(); }
}
function levDesUpTratar(e) {
  if (ed.croqui && ed.dd && !(ed.ptrs.get(e.pointerId) || {}).papel) { ed.dd.ponteiroCima(e); return; }
  const p = ed.ptrs.get(e.pointerId); if (!p) return;                                 // toque ignorado (palma) não derruba o traço da caneta
  ed.ptrs.delete(e.pointerId);
  if (p.tipo === "pen") ed.canetaFim = Date.now();
  if (ed.ptrs.size < 2) ed.pinch = null;
  const g = ed.arrasto; ed.arrasto = null; ed.cotasArr = null; ed.guias = null; if (!g) return;
  if (ed.quadro) { cancelAnimationFrame(ed.quadro); ed.quadro = 0; }
  if (g.papel) {                                                         // dedo em aparelho com caneta: nada além de andar o papel
    if (!g.mexeu && e.type !== "pointercancel" && !ler(LEV_CANETA.visto, false) && !levCaneta.avisou) { levCaneta.avisou = true; avisar("Neste aparelho o dedo só move o papel. Para desenhar com o dedo: botão ?, Dedo desenha."); }
    return;
  }
  ed.toqueCurto = Date.now() - p.t0 < LEV_CANETA.curto && !(p.longe > p.tol) ? [p.x0, p.y0] : null;      // só o toque curto e parado troca de ambiente
  ed.toqueLeve = Date.now() - p.t0 < 800 && !(p.longe > 30);             // toque duplo: a caneta pode escorregar um pouco no vidro
  if (ed.toqueLeve && g.mexeu && p.tipo === "pen" && e.type !== "pointercancel" && ["pan", "toque", "estnovo", "linha", "parede", "caixa", "borracha"].includes(g.tipo)) {
    const w = levDesMundo(p.x0, p.y0);                                    // caneta que escorregou um pouco num VIZINHO ainda é toque: nada é desenhado e o papel volta
    if (!levFolhaEhMeu(w) && levFolhaVizinhoSob(w)) { if (g.tipo === "pan") { ed.ox = g.ox; ed.oy = g.oy; } levDesTintaApagar(); levDesPintar(); levDesToque(p.x0, p.y0); return; }
  }
  if (g.tipo === "toque") { if (!g.mexeu && e.type !== "pointercancel") { if (g.cotaLivre) levLivreAbrir(g.cotaLivre); else levDesToque(e.clientX, e.clientY); } return; }
  if (g.tipo === "selparede" || g.tipo === "selcantos" || g.tipo === "ambmover" || g.tipo === "caixa") {
    if (!g.mexeu) { if (e.type !== "pointercancel") levDesToque(e.clientX, e.clientY); return; }
    if (g.tipo === "caixa") levSelSoltarCaixa(g); else if (g.tipo === "ambmover") levSelSoltarAmb(g); else levSelSoltarArrasto(g);
    return;
  }
  if (g.tipo === "borracha") {
    if (e.type === "pointercancel") { levDesTintaApagar(); levDesPintar(); } else if (g.mexeu) levBorrachaSoltar(g); else levDesToque(e.clientX, e.clientY);
    return;
  }
  const fim = g.am && g.mexeu ? levTracoFinal(g.am, { x: e.clientX, y: e.clientY, t: e.timeStamp }) : null, solta = fim ? { clientX: fim.x, clientY: fim.y } : e;
  if (g.tipo === "retangulo" && fim) g.w1 = levDesMundo(fim.x, fim.y);
  if (g.tipo === "estnovo") {
    if (e.type === "pointercancel") { levDesPintar(); return; }
    if (!g.mexeu) { levDesToque(e.clientX, e.clientY); return; }
    g.res = levEstPrevia(g, levDesMundo(fim.x, fim.y)); levEstSoltar(g); return;
  }
  if (g.novo) {                                                              // abertura nova: soltar confirma a posição e abre a ficha; cancelar descarta
    if (e.type === "pointercancel") { ed.amb.vaos = ed.amb.vaos.filter((q) => q.id !== g.id); levDesPintar(); return; }
    levPortaAjustar(g.id); levDesMudou(g.antes); levVaoEditar(ed.amb, g.id); return;      // porta nova que bateria em outra já abre para o lado livre
  }
  if (g.tipo === "retangulo") { if (e.type !== "pointercancel" && g.mexeu) levDesRetanguloSoltar(g); else levDesPintar(); return; }
  if (g.tipo === "parede" || g.tipo === "linha") {                    // toda linha de caneta: converte ao levantar
    const soltar = g.tipo === "parede" ? levDesParedeSoltar : levLinhaSoltar;
    if (e.type === "pointercancel") {                                   // o iPad tomou o ponteiro no meio do traço: o que a caneta já riscou vale (um desfazer tira)
      const u = g.rastro[g.rastro.length - 1];
      if (p.tipo === "pen" && g.mexeu && p.longe >= LEV_TRACO.minimo) soltar(g, { clientX: u[0], clientY: u[1] }); else { levDesTintaApagar(); levDesPintar(); }
      return;
    }
    if (g.mexeu && p.longe >= LEV_TRACO.minimo) { levDesCortarRastro(g, solta); soltar(g, solta); return; }      // caneta que só escorregou conta como toque
    levDesTintaApagar(); levDesPintar(); levDesToque(e.clientX, e.clientY); return;
  }
  if (g.mexeu && g.tipo === "canto" && g.sync) { levSelCantoFim(g); return; }
  if (g.mexeu) { if (g.tipo !== "pan") { levDesMudou(g.antes); const s = levLivreDoArrasto(g); if (s) { levLivreSelecionar(s.campo, s.id); levDesPintar(); } } return; }
  levDesToque(e.clientX, e.clientY);
}
// ------------------------------------------------------------------ Mover itens arrastando (04/12/2026): vão desliza pela parede (e troca de parede), pino e zona andam, escada já andava
// Ordem do toque na ferramenta Mover: item (vão, pino) -> canto -> escada -> zona -> parede/fundo. Durante o arrasto `ed.cotasArr` guarda as cotas temporárias (distâncias ao vivo).
function levDesProjetar(w) {                                          // parede mais perto de w e a distância (cm) ao longo dela, do início
  const a = ed.amb, vet = levDesVet(a); let melhor = null;
  for (let i = 0; i < a.cantos.length; i++) {
    const s = levDesParedeSeg(i), vt = vet[i]; if (!s || !vt || !(vt.c > 0)) continue;
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((w[0] - s[0][0]) * dx + (w[1] - s[0][1]) * dy) / l2)), d = Math.hypot(w[0] - s[0][0] - t * dx, w[1] - s[0][1] - t * dy);
    if (!melhor || d < melhor.dist) melhor = { i, dist: d, t, c: vt.c, s, ux: vt.ux, uy: vt.uy };
  }
  return melhor;
}
function levDesCotaPontas(i, ini, fim, vao) {                         // cotas do arrasto sobre a parede i: sem medida digitada, só a distância ao canto de referência e a largura
  const s = levDesParedeSeg(i), vt = levDesVet(ed.amb)[i], p0 = [s[0][0] + vt.ux * ini, s[0][1] + vt.uy * ini], p1 = [s[0][0] + vt.ux * fim, s[0][1] + vt.uy * fim], real = levParedeMedida(ed.amb, i);
  const canto = { a: s[0], b: p0, txt: levFmt(ini) }, meio = { a: p0, b: p1, txt: levFmt(fim - ini) };
  if (real) return vao ? [canto, meio, { a: p1, b: s[1], txt: levFmt(real - fim) }] : [canto, { a: p1, b: s[1], txt: levFmt(real - fim) }];
  if (!vao) return [canto];
  const perto = vt.c - fim < ini ? { a: p1, b: s[1], txt: levFmt(vt.c - fim) } : canto;      // sem medida: só a distância do canto mais perto (é a que a ficha mostra) e a largura
  return [perto, meio];
}
function levDesArrastarItem(g, w) {
  const a = ed.amb;
  if (g.tipo === "vao") {
    const v = a.vaos.find((q) => q.id === g.id), pj = levDesProjetar(w); if (!v || !pj) return;
    let ini = Math.max(0, Math.min(Math.max(0, pj.c - v.largura), Math.round(pj.t * pj.c - v.largura / 2)));
    const fimMax = Math.max(0, pj.c - v.largura), gu = levVaoMarco(v) > 0 ? levGuarnicaoFora(v) : 0;
    if (gu && Math.abs(ini - gu) <= 3.5) ini = gu; else if (gu && Math.abs(fimMax - ini - gu) <= 3.5) ini = fimMax - gu;      // porta "encostada": a guarnição toca a parede ao lado (distância = guarnição, sem sobrar 1 ou 2 cm)
    else if (ini < 3) ini = 0; else if (fimMax - ini < 3) ini = fimMax;                       // encaixe leve nos cantos da parede (distância 0 é válida)
    // a distância é a cota temporária na tela: contada do canto MAIS PERTO (o rótulo da ficha diz qual é)
    const depois = fimMax - ini, doFim = depois < ini;
    v.parede = pj.i; v.ref = doFim ? "fim" : "inicio"; v.distancia = doFim ? Math.round(depois) : ini; v.centralizado = false; levVaoAprox(v, !levParedeMedida(a, pj.i));
    if (g.novo && !a.fechado) v.abertura = (w[0] - pj.s[0][0]) * -(pj.s[1][1] - pj.s[0][1]) + (w[1] - pj.s[0][1]) * (pj.s[1][0] - pj.s[0][0]) > 0 ? "dentro" : "fora";      // contorno aberto: lado do toque na parede onde ele está
    ed.cotasArr = levDesCotaPontas(pj.i, ini, ini + v.largura, v);
  } else if (g.tipo === "pino") {
    const q = a.pinos.find((x) => x.id === g.id); if (!q) return;
    if (q.parede != null) { const pj = levDesProjetar(w); if (!pj) return; q.parede = pj.i; q.x = Math.round(pj.t * pj.c); ed.cotasArr = levDesCotaPontas(pj.i, q.x, q.x); }
    else { q.x = Math.round(w[0]); q.y = Math.round(w[1]); ed.cotasArr = levLivreCotas("pinos", q.id); }
  } else if (g.tipo === "zona") {
    const z = a.zonas_pd.find((x) => x.id === g.id); if (!z) return;
    z.poligono = g.pol0.map(([x, y]) => [Math.round(x + w[0] - g.w0[0]), Math.round(y + w[1] - g.w0[1])]);
  }
  levDesPintar();
}
function levDesPintarCotasArr(ctx) {                                   // cotas do arrasto e, depois de soltar, as do elemento (tocáveis)
  const l = levLivreAtuais(); ed.cotaCaixas = []; if (!l.length) return;
  ctx.save(); ctx.font = "700 13px Jost, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.setLineDash([]); ctx.lineWidth = 1.5; ctx.strokeStyle = "#E2572B";
  l.forEach((c) => {                                                    // linha de cota de verdade: contínua, com traço perpendicular nas DUAS pontas (na face do elemento e na do obstáculo)
    const [x0, y0] = levDesTela(...c.a), [x1, y1] = levDesTela(...c.b), cp = Math.hypot(x1 - x0, y1 - y0) || 1, tx = -(y1 - y0) / cp * 6, ty = (x1 - x0) / cp * 6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.moveTo(x0 - tx, y0 - ty); ctx.lineTo(x0 + tx, y0 + ty); ctx.moveTo(x1 - tx, y1 - ty); ctx.lineTo(x1 + tx, y1 + ty); ctx.stroke();
  });
  l.forEach((c) => {
    const [x0, y0] = levDesTela(...c.a), [x1, y1] = levDesTela(...c.b), w = ctx.measureText(c.txt).width + 12, comp = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / comp, ny = (x1 - x0) / comp;
    let lugar = null;
    for (const [t, af] of [[0.5, 0], [0.3, 0], [0.7, 0], [0.5, 24], [0.5, -24], [0.3, 24], [0.7, -24], [0.5, 48], [0.5, -48]]) {      // não cobre nome nem outra cota
      const x = x0 + (x1 - x0) * t + nx * af, y = y0 + (y1 - y0) * t + ny * af;
      if (levCaixaLivre(x, y, w, 22)) { lugar = [x, y]; break; }
    }
    const [mx, my] = lugar || [(x0 + x1) / 2, (y0 + y1) / 2];
    levCaixaGuardar(mx, my, w, 22);
    if (c.livre) ed.cotaCaixas.push({ x: mx, y: my, w, livre: c.livre });
    ctx.fillStyle = "#1F1E1B"; ctx.fillRect(mx - w / 2, my - 11, w, 22); ctx.fillStyle = "#fff"; ctx.fillText(c.txt, mx, my + 4.5);
  });
  ctx.restore();
}
// Pino na planta: solto ({x,y}) ou preso a uma parede ({parede, x = distância do início da parede}). Tocar nele em QUALQUER ferramenta abre o formulário (com Excluir); alvo de toque de 48 px, testado antes de paredes e cantos.
function levDesPinoPos(q) {
  if (q.parede == null) return [q.x, q.y];
  const s = levDesParedeSeg(q.parede), vt = s && levDesVet(ed.amb)[q.parede]; if (!s || !vt) return null;
  const d = Math.max(0, Math.min(vt.c, q.x || 0)); return [s[0][0] + vt.ux * d, s[0][1] + vt.uy * d];
}
function levDesPinoEm(w) {
  const r = 24 / ed.esc; let melhor = null, d0 = r;
  (ed.amb.pinos || []).forEach((q) => { const pp = levDesPinoPos(q); if (!pp) return; const d = Math.hypot(pp[0] - w[0], pp[1] - w[1]); if (d <= d0) { d0 = d; melhor = q; } });
  return melhor;
}
function levDesNovoVao(w, parede) {                                    // cria a abertura JÁ desenhada na parede (largura/altura padrão); devolve o item
  const a = ed.amb;
    const pad = levPadroes()[ed.vaoTipo], antes = levDesSnap();
    const v = { id: "v" + levId(), tipo: ed.vaoTipo, parede: parede, ...levVaoDeFolha({ tipo: ed.vaoTipo }, pad[0], pad[1]), peitoril: ed.vaoTipo === "porta" ? 0 : pad[2], confirmado: false, distancia: null, centralizado: false, ref: "inicio", dobradica: "inicio", abertura: "dentro",
      folhas: ed.vaoTipo === "janela" || ed.vaoTipo === "porta_janela" ? "correr" : ed.vaoTipo === "vao_livre" ? "fixa" : "abrir", n_folhas: ed.vaoTipo === "janela" || ed.vaoTipo === "porta_janela" ? 2 : 1, obs: "" };
    if (!a.fechado) { const s = levDesParedeSeg(parede), dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1]; v.abertura = (w[0] - s[0][0]) * -dy + (w[1] - s[0][1]) * dx > 0 ? "dentro" : "fora"; }      // lado do toque = sentido da abertura
  a.vaos.push(v); levDesArrastarItem({ tipo: "vao", id: v.id, novo: true }, w);       // centra no toque e liga as cotas temporárias
  return { v, antes };
}
function levDesToque(cx, cy) {
  const a = ed.amb, w = levDesMundo(cx, cy), r = document.getElementById("levd-cv").getBoundingClientRect(), px = cx - r.left, py = cy - r.top, pts = levDesPontosGeo(), raio = 20 / ed.esc;
  const rot = (ed.rotulos || []).find((l) => Math.abs(px - l.x) < Math.max(l.w / 2 + 4, 22) && Math.abs(py - l.y) < Math.max(14, l.i != null ? 22 : 0));
  if (levFolhaToqueVizinho(w, rot, px, py)) return;                     // vizinho: nome = um toque; área ou parede = dois toques; o 1º nunca cria nada
  if (levDesToqueAviso(px, py)) return;                                 // faixa de aviso: fechar ou ver as paredes envolvidas
  if (ed.tool === "apagar") { levDesApagarEm(cx, cy); return; }
  { const pn = levDesPinoEm(w); if (pn) { levPinoEditar(a, pn.id); return; } }
  if (ed.tool === "proj") { levDesToqueProj(w, raio); return; }
  if (ed.tool === "nivel") { levDesToqueNivel(w); return; }
  if (ed.tool === "comodo") { levComodoToque(w); return; }
  if (ed.tool === "objeto") { levObjToque(w); return; }
  if (ed.tool === "estrutura") { levEstToque(w); return; }
  if (ed.tool === "inst") { levInstToque(w); return; }
  if (ed.tool === "fundo") { levFundoToque(w); return; }
  if (rot && rot.vao && rot.lado) { levCotaVao(rot.vao, rot.lado, rot); return; }      // cota ao lado da abertura: digitar e ela vai para lá
  if (rot && rot.vao) { const vv = a.vaos.find((q) => q.id === rot.vao); if (vv && vv.confirmado) levVaoEditar(a, vv.id); else levVaoConfirmar(rot.vao); return; }
  if (rot && rot.div) { levCotaAbrir({ div: rot.div }, rot); return; }      // etiqueta = medir direto na cota (levantamentocota.js); o corpo da divisória abre a ficha
  if (rot && rot.sug) { levCotaAbrir({ i: rot.i }, rot); return; }          // sugestão esmaecida: o campo já vem com ela e OK confirma
  if ((ed.tool === "canto" && a.fechado) || ed.tool === "mover" || ed.tool === "divisoria") { const dv = levDivEm(w, raio * 0.7); if (dv) { levDivisoriaEditar(dv.id); return; } }
  if (rot && rot.i != null) { levCotaAbrir({ i: rot.i }, rot); return; }                 // tocar na etiqueta da parede abre direto a medida, em qualquer ferramenta
  if (ed.tool === "vao" || ed.tool === "mover" || (ed.tool === "canto" && a.fechado)) { const hit = levDesVaoEm(w, raio); if (hit) { levVaoEditar(a, hit.id); return; } }      // tocar num vão já desenhado (parede, arco ou folha) sempre edita
  if ((ed.tool === "mover" || (ed.tool === "canto" && a.fechado)) && levDesDuploParede(w, raio, pts)) return;      // dois toques na parede: insere um nó
  if (ed.tool === "mover" && levSelToque(w, raio)) return;
  if (ed.tool === "canto") {
    const kc = pts.findIndex((c) => Math.hypot(c[0] - w[0], c[1] - w[1]) < raio);
    if (kc === 0 && !a.fechado && a.cantos.length >= 2) { ed.selCanto = -1; ed.ponta = ed.ponta === "ini" ? "fim" : "ini"; avisar(ed.ponta === "ini" ? "Ponta inicial ativa: o próximo traço sai dela. Toque nela de novo para voltar à ponta final." : "Ponta final ativa."); levDesPintar(); levDesPainelCanto(); return; }        // tocar na ponta inicial alterna de qual ponta sai o próximo traço
    if (kc === a.cantos.length - 1 && !a.fechado && a.cantos.length >= 3 && levDesPontaIni()) { const antes = levDesSnap(); levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levDesMudou(antes); levDesEnquadrar(); return; }        // saindo do início, tocar na ponta final fecha o contorno
    if (kc < 0 && !a.fechado && a.cantos.length && ed.selCanto < 0 && levTracoPonta(a.cantos, w, ed.esc, ed.ponta)) return;      // toque quase em cima da ponta (a caneta quicou): não cria toco
    if (kc >= 0) { if (kc === a.cantos.length - 1) ed.ponta = "fim"; ed.selCanto = ed.selCanto === kc ? -1 : kc; levDesPintar(); levDesPainelCanto(); return; }        // tocar num canto seleciona (o 1º canto, com 3+ cantos abertos, continua fechando o contorno)
    if (ed.selCanto >= 0) { ed.selCanto = -1; levDesPintar(); levDesPainelCanto(); return; }                                                                                           // tocar fora solta a seleção
    if (a.fechado) { levDesDestacarNaParede(w, raio); return; }
    const n = a.cantos.length;
    let q = [Math.round(w[0]), Math.round(w[1])];
    const ref = levDesIdxPonta();
    if (n && !ed.livre) { const u = a.cantos[ref]; if (Math.abs(q[0] - u[0]) >= Math.abs(q[1] - u[1])) q[1] = u[1]; else q[0] = u[0]; }
    if (n && !ed.livre) { const t = 14 / ed.esc; a.cantos.forEach((c, k) => { if (k === ref) return; if (Math.abs(q[0] - c[0]) < t) q[0] = c[0]; if (Math.abs(q[1] - c[1]) < t) q[1] = c[1]; }); }
    if (n && Math.hypot(q[0] - a.cantos[ref][0], q[1] - a.cantos[ref][1]) < 10) return;
    const antes = levDesSnap(); levDesAddCanto(q); levDesMudou(antes); return;
  }
  if (ed.tool === "vao") {
    const n = a.cantos.length; let melhor = -1, d0 = raio;                          // contorno aberto também aceita vão (só as paredes já desenhadas)
    for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i); if (!s) continue; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; melhor = i; } }
    const exist = melhor >= 0 ? null : a.vaos.find((v) => false);
    if (levDivVaoToque(w, raio, melhor >= 0 ? d0 : null)) return;                     // divisória mais perto que a parede do contorno (ou vão de divisória existente)
    if (melhor < 0) return;
    const hit = levDesVaoEm(w, raio);
    if (hit) { levVaoEditar(a, hit.id); return; }
    void exist;
    levPortaAjustar(levDesNovoVao(w, melhor).v.id); levDesGuardar(); levDesPintar(); return;
  }
  if (ed.tool === "zona" && !ed.zonaPts.length) { const z = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono)); if (z) { levZonaEditar(z); return; } }       // tocar numa zona já desenhada edita/exclui
  if (ed.tool === "zona") { ed.zonaPts.push([Math.round(w[0]), Math.round(w[1])]); levDesFerramentas(); levDesPintar(); return; }
  if (ed.tool === "pino") { levPinoEditar(a, null, { x: Math.round(w[0]), y: Math.round(w[1]), parede: null }); return; }
  if (ed.tool === "mover") {
    const dv = levDivVaoEm(w, raio); if (dv) { levDivVaoEditar(dv.d, dv.v.id); return; }
    const v = levDesVaoEm(w, raio);
    if (v) { levVaoEditar(a, v.id); return; }
    const es = levEstPilarEm(w) || levEstVigaEm(w); if (es) { levObjEditar(es.id, null, "estrutura"); return; }
    const esc = a.escadas.find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p)));
    if (esc) { levEscadaEditar(a.escadas.indexOf(esc)); return; }
    const pino = (a.pinos || []).find((q) => q.parede == null && Math.hypot(q.x - w[0], q.y - w[1]) < raio); if (pino) { levPinoEditar(a, pino.id); return; }
    const zona = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono)); if (zona) { levZonaEditar(zona); return; }
    levDesDestacarNaParede(w, raio);
  }
}
// Cota da abertura (04/12/2026): CADEIA como as cotas do Dudoo nas telas de projeto (linha fina, tracinhos de 4 px, número acima, sem caixa): canto -> borda do vão | vão na parede | borda do vão -> canto.
// A distância é por dentro: do canto da parede até a face do batente (é o que a trena pega com a porta instalada). Não confirmada: cinza claro e itálico, com "?" (tocar abre Confirmar/Editar). Do lado oposto ao giro.
function levDesPintarVaosSug(ctx, lista, esp) {
  const sugs = levSugestoes(ed.amb);
  lista.forEach((q) => {
    const v = q.v, sug = !v.confirmado, sinal = v.abertura === "fora" ? -1 : 1;
    const nx = q.nf ? q.nf[0] : -q.uy, ny = q.nf ? q.nf[1] : q.ux, ext = q.nf ? sinal : 1, off = (q.esp || esp) / 2 + 14 + (ext > 0 ? 46 : 0), ox = nx * ext * off, oy = ny * ext * off;
    const dl = Math.hypot(q.x1 - q.x0, q.y1 - q.y0) || 1, dx = (q.x1 - q.x0) / dl, dy = (q.y1 - q.y0) / dl, O = [q.x0 - dx * q.ini * ed.esc, q.y0 - dy * q.ini * ed.esc];
    const ts = [0, q.ini, q.fim, q.comp], pt = (t) => [O[0] + dx * t * ed.esc + ox, O[1] + dy * t * ed.esc + oy], cor = sug ? "#F0A58C" : "#E2572B";
    const real = levCotasDoVao(v, levParedeMedida(ed.amb, v.parede));           // trecho que não é medida real não vira número
    // REGRA: o número é o comprimento DO TRECHO desenhado e a soma dá a parede (o do meio é o VÃO, não a folha: a folha está na ficha e no quadro). Arredonda as posições, não os pedaços.
    const r1 = (x) => Math.round(x * 10) / 10, medida = levParedeMedida(ed.amb, v.parede), p0 = r1(q.ini), p1 = r1(q.fim);
    const total = medida ? null : (sugs[v.parede] || {}).valor, deduz = total && (v.distancia != null || /^(true|s)/i.test(String(v.centralizado))) ? levCotasDoVao(v, total) : null;      // parede só sugerida: o resto também é sugestão
    const lateral = (x, d) => x != null ? (x < 0.05 ? null : levFmt(x)) : d == null || d < -0.5 ? "?" : d < 0.05 ? null : levFmt(r1(d)) + "?";      // os dois lados sempre tocáveis: sem como deduzir, "?"
    const textos = [lateral(real.antes, deduz && deduz.antes), levFmt(r1(p1 - p0)), lateral(real.depois == null ? null : medida ? r1(medida) - p1 : real.depois, deduz && deduz.depois)];
    ctx.save(); ctx.strokeStyle = cor; ctx.fillStyle = cor;
    for (let k = 0; k < 3; k++) {
      if (textos[k] == null) continue;
      const a0 = pt(ts[k]), a1 = pt(ts[k + 1]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.stroke();
      [a0, a1].forEach((c) => { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(c[0] - nx * ext * 4, c[1] - ny * ext * 4); ctx.lineTo(c[0] + nx * ext * 4, c[1] + ny * ext * 4); ctx.stroke(); });
    }
    ctx.font = `${sug ? "italic " : ""}600 13px Jost, sans-serif`; ctx.textAlign = "center";
    for (let k = 0; k < 3; k++) {
      if (textos[k] == null || ts[k + 1] - ts[k] < 1) continue;
      const c0 = pt(ts[k]), c1 = pt(ts[k + 1]), mx = (c0[0] + c1[0]) / 2 + nx * ext * 11, my = (c0[1] + c1[1]) / 2 + ny * ext * 11, calc = textos[k] !== "?" && textos[k].endsWith("?"), txt = textos[k] + (sug && !calc && textos[k] !== "?" ? "?" : "");
      ctx.fillStyle = sug || calc ? "#8A8880" : "#D2481C"; ctx.font = `${sug || calc ? "italic " : ""}600 13px Jost, sans-serif`; ctx.fillText(txt, mx, my + 4.5); ed.rotulos.push({ vao: v.id, lado: k === 0 ? "antes" : k === 2 ? "depois" : null, x: mx, y: my, w: Math.max(ctx.measureText(txt).width + 14, 44), sug });
    }
    ctx.restore();
  });
}
function levVaoConfirmar(id) {
  const a = ed.amb, v = a.vaos.find((q) => q.id === id); if (!v) return; const fo = levVaoFolha(v), porta = levVaoMarco(v) > 0;
  abrirFolha(`${LEV_VAOS[v.tipo]}: ${levFmt(fo.l)} × ${levFmt(fo.h)} cm?`, `<div class="mini">${porta ? "Largura e altura da folha. O batente e o vão na parede o Dudoo ajusta. A distância é do canto até a face do batente, por dentro." : "Medida sugerida."} Confirme se bate com a trena ou edite.</div><button type="button" class="btn o" id="lf-vao-editar" style="margin-top:12px;width:100%">Editar medida</button>`, "Confirmar", () => { const antes = levDesSnap(); v.confirmado = true; levDesMudou(antes); });
  const b = document.getElementById("lf-vao-editar"); if (b) b.addEventListener("click", () => { fecharFolha(); levVaoEditar(a, id); });
}
function levDesCota(i, inicial) {
  const a = ed.amb, ang = a.paredes[i].angular, id = ang && ang.metodo === "catetos" ? null : "parede:" + i;
  if (!id) { levAngulosAbrirEm(i); return; }
  levForm(`Parede ${LEV_PAR}${i + 1}: medida (cm)`, [{ k: "v", rot: "Do canto " + (i + 1) + " ao " + ((i + 1) % a.cantos.length + 1), v: a.paredes[i].medida || inicial, roda: { min: 10, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: 300, mostrado: true } },
    ...(!LEV_ESP_PAREDE_ATIVA ? [] : [{ k: "e", rot: `Espessura desta parede (cm; vazio = a do ambiente: ${levFmt(levEsp(a))})`, v: a.paredes[i].espessura || null, roda: { min: 5, max: 60, passo: 0.5, passos: [0.5, 1], padrao: levEsp(a), recolhida: true } }]),
    { k: "h", rot: `Altura desta parede (cm; vazio = pé-direito do ambiente${a.pe_direito ? ": " + levFmt(a.pe_direito) : ""})`, v: a.paredes[i].altura || null, roda: { min: 20, max: 1500, passo: 1, passos: [1, 5, 10, 50], padrao: a.pe_direito || 270, recolhida: true } }], "Salvar", (r) => {
    const antes = levDesSnap(); a.paredes[i].medida = r.v; if (r.v && a.estimadas) delete a.estimadas["parede:" + i]; levDesEspessuraDaParede(a, i, r.e); levDesAlturaDaParede(a, i, r.h); levDesMudou(antes);
  });
}
// Espessura PRÓPRIA da parede i (16/12/2026): vazio (ou igual à do ambiente) apaga e volta a valer a geral; o carimbo por campo leva só ela na junção (`levJuntarCampos`, campo "paredes_espessura").
function levDesAlturaDaParede(a, i, v) {                                 // altura PRÓPRIA do trecho (17/12/2026): vazio volta ao pé-direito do ambiente; o carimbo por campo é "alturas"
  const p = a.paredes[i]; if (!p) return;
  const h = Number(v) > 0 ? Math.round(Number(v) * 10) / 10 : 0;
  if (h) p.altura = h; else delete p.altura;
}
function levDesEspessuraDaParede(a, i, v) {
  const p = a.paredes[i]; if (!p) return;
  const e = Number(v) > 0 ? Math.round(Number(v) * 10) / 10 : 0;
  if (e && e !== levEsp(a)) p.espessura = e; else delete p.espessura;
}
function levAngulosAbrirEm(i) { avisar("Parede em ângulo por catetos: digite as duas medidas na lista de cotas."); ed.painel = true; levDesPainel(); }


// ------------------------------------------------------------------ pinça e arrasto de 2 dedos (papel anda e amplia ao mesmo tempo)
function levDesPinca(fase, pts) {
  if (fase === "fim") { ed.pinch = null; return; }
  const [a, b] = pts, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (fase === "inicio") { ed.pinch = { d, esc: ed.esc, mx, my }; return; }
  const p = ed.pinch; if (!p) return;
  ed.ox += mx - p.mx; ed.oy += my - p.my; p.mx = mx; p.my = my;
  levDesZoom((d / p.d) * p.esc / ed.esc, mx, my);
}

// ------------------------------------------------------------------ parede desenhada ARRASTANDO (ferramenta Cantos, contorno aberto)
// Toca e arrasta: traça do último canto (ou do ponto em que tocou, se for o 1º) até onde soltar; perto da direção horizontal/vertical/45° o ângulo encaixa (guia pontilhada).
// Soltar perto do 1º canto fecha o contorno. Toque curto continua marcando um canto (levDesToque).
// tira do fim do rastro o tranco de levantar a caneta: ele termina no ponto que levTracoFinal escolheu
function levDesCortarRastro(g, fim) {
  const t = g.rastro; let k = t.length - 1, melhor = Infinity;
  for (let i = t.length - 1, andado = 0; i >= 0 && andado <= 60; i--) { const d = Math.hypot(t[i][0] - fim.clientX, t[i][1] - fim.clientY); if (d < melhor) { melhor = d; k = i; } if (i) andado += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]); }
  t.length = k + 1;
}
function levDesFimParede(g, cx, cy, eixo) {                           // UMA parede: da ponta ativa até onde a caneta está (`eixo` = sentido lido no traço, quando ele saiu da ponta)
  const a = ed.amb, n = a.cantos.length, w = levDesMundo(cx, cy), ref = levDesIdxPonta(), outra = ref === 0 ? n - 1 : 0, ini = n ? a.cantos[ref] : g.w0.map(Math.round);
  if (n >= 3 && Math.hypot(w[0] - a.cantos[outra][0], w[1] - a.cantos[outra][1]) < LEV_TRACO.ponta / ed.esc) return { ini, fim: a.cantos[outra].slice(), fecha: true, snap: null };
  let q = [w[0], w[1]], snap = null;
  const dx = q[0] - ini[0], dy = q[1] - ini[1], l = Math.hypot(dx, dy);
  if (!ed.livre && l > 0) {                                           // Ortogonal: sempre em 0 ou 90 (histerese em levantamentotraco.js)
    snap = eixo != null ? eixo : levTracoEixo(g, dx * ed.esc, dy * ed.esc, 90); const r = snap * Math.PI / 180, reto = snap % 90 === 0, c = reto ? Math.round(Math.cos(r)) : Math.cos(r), s = reto ? Math.round(Math.sin(r)) : Math.sin(r), proj = Math.max(0, dx * c + dy * s);
    q = [ini[0] + proj * c, ini[1] + proj * s];
    const t = LEV_TRACO.alinhar / ed.esc; a.cantos.forEach((o, k) => { if (k === ref) return; if (!s && Math.abs(q[0] - o[0]) < t) q[0] = o[0]; if (!c && Math.abs(q[1] - o[1]) < t) q[1] = o[1]; });
  }
  let fim = [Math.round(q[0]), Math.round(q[1])], guias = null;
  if (n) { const gu = levDesGuias(fim, [ref], snap == null); if (snap == null) fim = gu.q.map(Math.round); guias = gu.l; }       // o eixo tem prioridade: as guias só encaixam o traço livre
  if (snap != null && snap % 180 === 0) fim[1] = ini[1]; else if (snap != null && snap % 90 === 0) fim[0] = ini[0];   // o arredondamento não entorta a parede
  return { ini, fim, fecha: false, snap, guias };
}
// Lê o traço INTEIRO (levTracoParedes) e devolve a prévia/resultado em coordenadas do desenho. Nada é gravado aqui: só ao levantar a caneta.
function levDesLerTraco(g, cx, cy) {
  const a = ed.amb, n = a.cantos.length, ref = levDesIdxPonta(), outra = ref === 0 ? n - 1 : 0, rc = document.getElementById("levd-cv").getBoundingClientRect();
  const tela = (c) => { const [x, y] = levDesTela(c[0], c[1]); return [x + rc.left, y + rc.top]; };
  const t = levTracoParedes(g.rastro.concat([[cx, cy]]), { esc: ed.esc, livre: ed.livre, ancora: n ? tela(a.cantos[ref]) : null, alvo: n >= 2 ? tela(a.cantos[outra]) : null, cantos: a.cantos.filter((_, k) => k !== ref).concat(levFolhaCantos()).map(tela) });
  if (!t || t.v.length < 3) {                                          // uma parede só: como sempre, com medida e ângulo na etiqueta
    if (n >= 3 && Math.hypot(cx - tela(a.cantos[outra])[0], cy - tela(a.cantos[outra])[1]) <= LEV_TRACO.ponta) return levDesFimParede(g, cx, cy);
    return levDesFimParede(g, cx, cy, t && !ed.livre && (g.daPonta || Math.round(t.ang[0]) % 90) ? Math.round(t.ang[0]) : null);
  }
  const v = t.v.map((p) => levDesMundo(p[0], p[1]).map(Math.round));
  if (n) v[0] = a.cantos[ref].slice();
  if (t.fecha && n >= 2) v[v.length - 1] = a.cantos[outra].slice();
  if (!ed.livre) t.ang.forEach((g0, k) => { if (Math.round(g0) % 90 || k + 1 >= v.length || (t.fecha && n >= 2 && k === t.ang.length - 1)) return; const e = Math.round(g0) % 180 === 0 ? 1 : 0; v[k + 1][e] = v[k][e]; });      // arredondar não entorta
  if (t.fecha && !n && !ed.livre && !(Math.round(t.ang[t.ang.length - 1]) % 90)) { const e = Math.round(t.ang[t.ang.length - 1]) % 180 === 0 ? 1 : 0; v[0][e] = v[v.length - 1][e]; }
  return { varias: true, v, fecha: t.fecha };
}
// a 1ª parede do traço segue reta a última já desenhada (sem medida nem nada preso nela): estica a mesma parede em vez de criar um nó no meio
function levDesEsticaUltima(q) {
  const a = ed.amb, n = a.cantos.length; if (n < 2) return false;
  const ref = levDesIdxPonta(), viz = ref === 0 ? 1 : n - 2, i = ref === 0 ? 0 : n - 2, u = a.cantos[ref], o = a.cantos[viz], p = a.paredes[i] || {};
  const ax = u[0] - o[0], ay = u[1] - o[1], bx = q[0] - u[0], by = q[1] - u[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (!la || !lb || ax * bx + ay * by <= 0 || Math.abs(ax * by - ay * bx) / (la * lb) > 0.02) return false;
  const preso = p.medida || p.angular || p.angulo || (a.vaos || []).some((v) => v.parede === i) || (a.pinos || []).some((x) => x.parede === i)
    || (a.divisorias || []).some((d) => [d.a, d.b].some((an) => an.p === i || an.p === ref)) || Object.keys(a.estimadas || {}).some((k) => k === "parede:" + i || k.startsWith("parede:" + i + ":"));
  if (preso) return false;
  a.cantos[ref] = q.slice(); return true;
}
function levDesTintaApagarSeFeito() { levDesTintaApagar(); }
// Recusado: a tinta sai na hora (09/12/2026: a linha ficava presa na tela e o Desfazer não tirava) e o aviso diz o que fazer.
function levDesTracoRecusado(texto) { levDesTintaApagar(); levDesPintar(); avisar(texto); }
// contorno acabou de fechar: sozinho na folha, enquadra; com vizinhos, encosta a parede em comum e a vista não pula
function levDesFechou() { if (levFolha.viz.length) { levFolhaEncaixar(); levDesPintar(); } else levDesEnquadrar(); }
function levDesParedeSoltar(g, e) {
  const a = ed.amb, antes = g.antes;
  if (a.fechado) { const traco = g.rastro.concat([[e.clientX, e.clientY]]); if (levAnexoTentar(g, traco) || levFolhaRiscoSolto(g, traco)) return; return levDesTracoRecusado("O contorno deste ambiente já está fechado: nada foi criado. Para divisória, risque por dentro saindo de uma parede; para um anexo, risque por fora."); }
  let rastro = g.rastro.concat([[e.clientX, e.clientY]]), n = a.cantos.length;
  const rc = document.getElementById("levd-cv").getBoundingClientRect(), tela = (c) => { const [x, y] = levDesTela(c[0], c[1]); return [x + rc.left, y + rc.top]; };
  if (n) {
    const pontas = (n >= 2 ? [{ lado: "ini", p: tela(a.cantos[0]) }] : []).concat([{ lado: "fim", p: tela(a.cantos[n - 1]) }]), em = levTracoEmenda(rastro, pontas, ed.ponta);
    if (em) { ed.ponta = em.lado; rastro = em.rastro; g.daPonta = true; }
    else if (n === 1) { a.cantos = []; a.paredes = []; n = 0; }          // um ponto solto, sem parede nenhuma: o traço novo começa o contorno
    else { if (levAnexoTentar(g, rastro) || levFolhaRiscoSolto(g, rastro)) return; return levDesTracoRecusado("Esse traço não começa nem termina numa ponta do contorno: nada foi ligado nem apagado. Para continuar, comece na bolinha de uma ponta."); }
  }
  if (!n) ed.ponta = "fim";                                             // contorno novo cresce sempre pelo fim (a ponta "início" de antes embaralhava a ordem das paredes)
  const fimT = rastro[rastro.length - 1], ref = n ? tela(a.cantos[levDesIdxPonta()]) : null, outra = n >= 2 ? tela(a.cantos[levDesIdxPonta() === 0 ? n - 1 : 0]) : null;
  g.rastro = rastro.slice(0, -1);
  const res = levDesLerTraco(g, fimT[0], fimT[1]);
  a.traco_diag = { v: typeof VERSAO_WEB !== "undefined" ? VERSAO_WEB : "", em: new Date().toISOString(), livre: !!ed.livre, rastro: rastro.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), cru: (g.cru || []).slice(0, 4000) };      // TEMPORÁRIO (08/12/2026): o traço cru vai no rascunho para achar o recuo que some no aparelho; tirar depois
  let novas;
  if (res.varias) { const v = res.v.map(tela); novas = v.slice(1).map((q, k) => [v[k], q]); if (res.fecha && !n) novas.push([v[v.length - 1], v[0]]); }
  else if (res.fecha) novas = [[ref, outra]];
  else novas = [[tela(res.ini), tela(res.fim)]];
  const conf = levTracoConfere(novas, rastro);
  if (conf.inventada) { if (!n) { a.cantos = []; a.paredes = []; } return levDesTracoRecusado("Não deu para ler esse traço sem inventar parede: nada foi criado. Risque de novo, mais reto (parede inclinada: Ângulo livre)."); }
  if (conf.sobrou) avisar("Parte do traço não virou parede: confira o desenho.");
  levDesTintaApagar();
  if (res.varias) {                                                    // várias paredes num traço só: um desfazer volta tudo
    const v = res.v.slice();
    if (!n) a.cantos.push(v[0]);
    const novos = v.slice(1); if (res.fecha && n) novos.pop();
    novos.forEach((q, k) => { if (!(k === 0 && levDesEsticaUltima(q))) levDesAddCanto(q); });
    while (a.paredes.length < a.cantos.length) a.paredes.push(levNovaParede());
    if (res.fecha && a.cantos.length >= 3) { levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levDesMudou(antes); levDesFechou(); return; }
    levDesMudou(antes); return;
  }
  if (res.fecha) { levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levDesMudou(antes); levDesFechou(); return; }
  const sobra = Math.hypot(res.fim[0] - res.ini[0], res.fim[1] - res.ini[1]);
  if (sobra < 10 || sobra * ed.esc < LEV_TRACO.minimo) return levDesTracoRecusado("Traço curto demais para virar parede: nada foi criado.");      // nunca criar toco
  if (!n) a.cantos.push([Math.round(res.ini[0]), Math.round(res.ini[1])]);
  if (!levDesEsticaUltima(res.fim)) levDesAddCanto(res.fim);
  levDesMudou(antes);
}
// Traço contínuo (07/12/2026, Eduardo: fluido como tinta): com a caneta no papel aparece SÓ a tinta, num canvas à parte e acrescentando o pedaço novo. Nada de prévia, encaixe
// nem repintura da cena a cada movimento; o traço inteiro vira parede ao levantar (levDesParedeSoltar).
function levDesPintarRastro(g) {
  const cv = document.getElementById("levd-cv"), el = document.getElementById("levd-tinta"); if (!cv || !el) return;
  if (!g.tinta) {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, ctx = el.getContext("2d");
    if (el.width !== cv.width || el.height !== cv.height) { el.width = cv.width; el.height = cv.height; }
    el.style.left = cv.offsetLeft + "px"; el.style.top = cv.offsetTop + "px"; el.style.width = r.width + "px"; el.style.height = r.height + "px";
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 2.5; ctx.strokeStyle = "#1F1E1B";
    g.tinta = { ctx, x: r.left, y: r.top, n: 1 }; el.dataset.tinta = "1";
  }
  const { ctx, x, y, n } = g.tinta, t = g.rastro; if (n >= t.length) return;
  ctx.beginPath(); ctx.moveTo(t[n - 1][0] - x, t[n - 1][1] - y); for (let k = n; k < t.length; k++) ctx.lineTo(t[k][0] - x, t[k][1] - y); ctx.stroke();
  g.tinta.n = t.length;
}
function levDesTintaApagar() {
  const el = document.getElementById("levd-tinta"); if (!el || !el.dataset.tinta) return;
  const ctx = el.getContext("2d"); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, el.width, el.height); delete el.dataset.tinta;
}
function levDesTracoAndar(g, e) {                                      // um evento do traço de parede (inclui os pontos intermediários que o iPad junta num evento só)
  const pressao = e.pointerType === "pen" ? e.pressure : 0.5, saindo = levTracoSaindo(g.am, pressao);
  levTracoAmostra(g.am, { x: e.clientX, y: e.clientY, t: e.timeStamp, p: pressao });
  (g.cru || (g.cru = [])).push([Math.round(e.clientX * 10) / 10, Math.round(e.clientY * 10) / 10, Math.round(pressao * 100) / 100, Math.round(e.timeStamp)]);
  if (!saindo) {                                                       // caneta saindo do vidro: o tranco não entra no rastro
    const juntos = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (juntos.length ? juntos : [e]).forEach((c) => { const u = g.rastro[g.rastro.length - 1]; if (Math.abs(c.clientX - u[0]) + Math.abs(c.clientY - u[1]) >= 1) g.rastro.push([c.clientX, c.clientY]); });
  }
  if (!g.mexeu) return;
  if (g.ponta || ed.selCanto >= 0) { if (g.ponta) { ed.ponta = g.ponta; g.ponta = null; } ed.selCanto = -1; levDesPintar(); levDesPainelCanto(); }      // uma vez só, no começo (a ponta só troca quando vira arrasto)
  levDesPintarRastro(g);
}
// ------------------------------------------------------------------ DIVISÓRIAS: paredes internas desenhadas com o contorno FECHADO (ferramenta Cantos)
// Modelo: a.divisorias = [{ id, a, b, medida, espessura }]. Cada ponta é uma âncora: { p, t } = ponto da parede p do contorno (t de 0 a 1; canto j = parede j com t 0; acompanha o contorno
// se as medidas mudarem) ou { x, y } livre dentro do ambiente. A medida real é digitada à parte (lista "Falta medir"); a espessura vazia herda a do ambiente. Não mexe em levGeo/área.
function levDivAoFechar(a) {                                          // chamar ANTES de a.fechado = true. Os itens soltos andam com a origem em levFolhaRebasear
  // aberto, "dentro" é um lado fixo do traço; fechado depende do sentido do contorno: no sentido contrário troca o nome para a porta não virar sozinha
  if (a.cantos.length >= 3 && levOrientCroqui(a.cantos) < 0) levDesTrocarLado(a);
}
function levDesTrocarLado(a) { (a.vaos || []).forEach((v) => { v.abertura = v.abertura === "dentro" ? "fora" : "dentro"; }); }
function levDivPonto(anc) {
  if (anc.p != null) { const s = levDesParedeSeg(anc.p); return s ? [s[0][0] + (s[1][0] - s[0][0]) * anc.t, s[0][1] + (s[1][1] - s[0][1]) * anc.t] : null; }
  return [anc.x, anc.y];
}
function levDivSeg(d) { const A = levDivPonto(d.a), B = levDivPonto(d.b); return A && B ? [A, B] : null; }
function levDesAncoraPerto(w, raio) {                                // ponta de divisória existente, canto ou ponto de parede perto de w
  const a = ed.amb, n = a.cantos.length;
  for (const d of (a.divisorias || [])) for (const an of [d.a, d.b]) { const pt = levDivPonto(an); if (pt && Math.hypot(pt[0] - w[0], pt[1] - w[1]) < raio) return { anc: levClone(an), pt }; }
  let melhor = null, d0 = raio;
  for (let i = 0; i < n; i++) {
    const s = levDesParedeSeg(i); if (!s) continue;
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((w[0] - s[0][0]) * dx + (w[1] - s[0][1]) * dy) / l2)), pt = [s[0][0] + t * dx, s[0][1] + t * dy], d = Math.hypot(w[0] - pt[0], w[1] - pt[1]);
    if (d < d0) { d0 = d; melhor = { p: i, t, pt, l: Math.sqrt(l2), s }; }
  }
  if (!melhor) return null;
  if (melhor.t * melhor.l < raio) return { anc: { p: melhor.p, t: 0 }, pt: melhor.s[0] };                         // perto do canto: gruda no canto
  if ((1 - melhor.t) * melhor.l < raio) return { anc: !a.fechado && melhor.p >= n - 2 ? { p: melhor.p, t: 1 } : { p: (melhor.p + 1) % n, t: 0 }, pt: melhor.s[1] };      // ponta livre do contorno aberto não tem "parede seguinte"
  return { anc: { p: melhor.p, t: Math.round(melhor.t * 10000) / 10000 }, pt: melhor.pt };
}
function levDesRaioParede(ini, dir, ignorarP) {                      // primeira parede do contorno que o raio encontra
  const n = ed.amb.cantos.length; let melhor = null;
  for (let i = 0; i < n; i++) {
    if (i === ignorarP) continue;
    const s = levDesParedeSeg(i); if (!s) continue;
    const ex = s[1][0] - s[0][0], ey = s[1][1] - s[0][1], den = dir[0] * ey - dir[1] * ex; if (Math.abs(den) < 1e-9) continue;
    const qx = s[0][0] - ini[0], qy = s[0][1] - ini[1], sr = (qx * ey - qy * ex) / den, u = (qx * dir[1] - qy * dir[0]) / den;
    if (sr > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && (!melhor || sr < melhor.s)) melhor = { s: sr, p: i, u: Math.max(0, Math.min(1, u)) };
  }
  return melhor;
}
function levDivEm(w, raio) {
  let achado = null, melhor = raio;
  (ed.amb.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (!s) return; const dist = levDesDistSeg(w, s[0], s[1]); if (dist < melhor) { melhor = dist; achado = d; } });
  return achado;
}
function levDivisoriaEditar(id) {
  const a = ed.amb, d = (a.divisorias || []).find((x) => x.id === id); if (!d) return;
  levForm(`Divisória DV${a.divisorias.indexOf(d) + 1}`, [{ k: "m", rot: "Medida real (cm)", v: d.medida, roda: { min: 5, max: 1500, passo: 1, passos: [1, 5, 10], padrao: 100 } }, { k: "e", rot: `Espessura (cm; vazio = a do ambiente: ${levFmt(levEsp(a))})`, v: d.espessura, roda: { min: 5, max: 60, passo: 0.5, passos: [0.5, 1], padrao: 15, recolhida: true } }, { html: levBotaoExcluir("Excluir esta divisória") }], "Salvar", (r) => {
    const antes = levDesSnap(); d.medida = r.m || null; d.espessura = r.e || null; levDesMudou(antes);
  });
  levLigarExcluir("Excluir esta divisória?", () => levExcluirItem(ed.amb, "divisorias", id));
}
function levDesPintarDivisorias(ctx) {
  const a = ed.amb, esp = Math.max(3, levEsp(a) * ed.esc), pts = levDesPontosGeo(), fc = a.fechado && pts.length >= 3, divs = [], paredes = [];
  for (let i = 0; i < a.cantos.length; i++) {
    const s = levDesParedeSeg(i); if (!s) continue;
    const nf = fc ? levDesForaNormal(s, pts) : null, espi = Math.max(3, levEspP(a, i) * ed.esc), gpw = fc ? levPocheFaixa(espi) : 0;
    paredes.push({ p0: levDesTela(...s[0]), p1: levDesTela(...s[1]), meia: fc ? 0 : espi / 2, m: nf ? [-nf[0], -nf[1]] : null, branco: gpw ? 0.9 : 0, miolo: gpw ? gpw + 0.6 : 0.6 });
  }
  (a.divisorias || []).forEach((d) => { const s = levDivSeg(d); if (s) divs.push({ a: levDesTela(...s[0]), b: levDesTela(...s[1]), w: Math.max(3, (d.espessura || levEsp(a)) * ed.esc) }); });
  levJuncoesPintar(ctx, levJuncoes(divs, paredes));                  // todas juntas: encontros limpos (levantamentotraco.js)
  (a.divisorias || []).forEach((d, k) => {
    const s = levDivSeg(d); if (!s) return;
    const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]);
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, mx = (x0 + x1) / 2 - (y1 - y0) / l * 20, my = (y0 + y1) / 2 + (x1 - x0) / l * 20, txt = d.medida ? `DV${k + 1} · ${levFmt(d.medida)}` : `DV${k + 1}?`;
    ctx.font = "600 13px Jost, sans-serif"; ctx.textAlign = "center"; const w = ctx.measureText(txt).width + 14;
    ctx.fillStyle = d.medida ? "#1B1B1B" : "#B3261E"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(mx - w / 2, my - 11, w, 22, 6) : ctx.rect(mx - w / 2, my - 11, w, 22); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(txt, mx, my + 4); ed.rotulos.push({ div: d.id, x: mx, y: my, w });
  });
}


// ------------------------------------------------------------------ PROJEÇÃO (linha tracejada) e NÍVEL (cota de altura) na planta (04/12/2026, pedido do Eduardo)
// a.projecoes = [{ id, a:{x,y}, b:{x,y}, rotulo }]: desnível do piso, beiral, laje, qualquer elemento projetado; clicar seleciona, arrastar move (alças nas pontas esticam) com cotas temporárias até as paredes.
// a.niveis = [{ id, x, y, valor (cm, pode ser negativo; relativo ao piso do ambiente), rotulo }]. Nada disso mexe em levGeo/área.
const levNivelTxt = (v) => (v < 0 ? "−" : "+") + (Math.abs(v) / 100).toFixed(2).replace(".", ",");
function levDesProjAlvo(w, raio) {                                       // { proj, parte: "a" | "b" | "corpo" } sob o ponto w; alças só da projeção selecionada
  const l = ed.amb.projecoes || [], sel = l.find((q) => q.id === ed.selProj);
  if (sel) for (const k of ["a", "b"]) if (Math.hypot(sel[k].x - w[0], sel[k].y - w[1]) < raio * 1.4) return { proj: sel, parte: k };
  let melhor = null, d0 = raio * 0.9;
  l.forEach((q) => { const d = levDesDistSeg(w, [q.a.x, q.a.y], [q.b.x, q.b.y]); if (d < d0) { d0 = d; melhor = q; } });
  return melhor ? { proj: melhor, parte: "corpo" } : null;
}
function levDesNivelEm(w) {
  const r = 22 / ed.esc; let melhor = null, d0 = r;
  (ed.amb.niveis || []).forEach((q) => { const d = Math.hypot(q.x - w[0], q.y - w[1]); if (d <= d0) { d0 = d; melhor = q; } });
  return melhor;
}
function levDesDownProjNivel(w, raio, e) {                                  // devolve true se já definiu o arrasto
  const a = ed.amb;
  if (ed.tool === "nivel") { const nv = levDesNivelEm(w); if (!nv) return false; ed.arrasto = { tipo: "nivelmover", id: nv.id, antes: levDesSnap(), mexeu: false }; return true; }
  const dedo = e.pointerType === "touch" && ed.usaCaneta;                  // com a caneta em uso o dedo só move o papel
  if (ed.projModo === "continua" && ed.projCadeia && !dedo) {             // modo contínuo: tocar na ponta da última linha continua dali (sem esticar a anterior)
    const f = ed.projCadeia.fim;
    if (Math.hypot(f[0] - w[0], f[1] - w[1]) < raio * 1.8) { ed.arrasto = levLinhaNovo("proj", w, e, { encadeada: true }); return true; }
  }
  const hit = levDesProjAlvo(w, raio);
  if (hit) {
    ed.arrasto = { tipo: hit.parte === "corpo" ? "projmover" : "projfim", id: hit.proj.id, parte: hit.parte, w0: w, a0: levClone(hit.proj.a), b0: levClone(hit.proj.b), antes: levDesSnap(), mexeu: false };
    return true;
  }
  if (dedo) return false; void a;
  ed.arrasto = levLinhaNovo("proj", w, e);
  return true;
}
function levDesArrastarProjNivel(g, w) {
  const a = ed.amb;
  if (g.tipo === "nivelmover") { const q = (a.niveis || []).find((x) => x.id === g.id); if (!q) return; q.x = Math.round(w[0]); q.y = Math.round(w[1]); ed.cotasArr = levLivreCotas("niveis", q.id); levDesPintar(); return; }
  const pj = (a.projecoes || []).find((x) => x.id === g.id); if (!pj) return;
  ed.selProj = pj.id;
  if (g.tipo === "projmover") { const ddx = Math.round(w[0] - g.w0[0]), ddy = Math.round(w[1] - g.w0[1]); pj.a = { x: g.a0.x + ddx, y: g.a0.y + ddy }; pj.b = { x: g.b0.x + ddx, y: g.b0.y + ddy }; }
  else {
    const fixo = g.parte === "a" ? g.b0 : g.a0; let q = [w[0], w[1]]; const dx = q[0] - fixo.x, dy = q[1] - fixo.y, l = Math.hypot(dx, dy);
    if (!ed.livre && l > 0) { const ang = Math.atan2(dy, dx) * 180 / Math.PI, alvo = Math.round(ang / 45) * 45; if (Math.abs(ang - alvo) <= LEV_ENCAIXE_GRAUS) { const rd = alvo * Math.PI / 180, c = Math.cos(rd), sn = Math.sin(rd), pr = dx * c + dy * sn; q = [fixo.x + pr * c, fixo.y + pr * sn]; } }
    pj[g.parte] = { x: Math.round(q[0]), y: Math.round(q[1]) };
  }
  ed.cotasArr = levLivreCotas("projecoes", pj.id); levDesPintar();
}
function levDesToqueProj(w, raio) {                                      // toque sem arrasto: seleciona; na já selecionada abre nome/excluir
  const hit = levDesProjAlvo(w, raio);
  if (!hit) { const t = ed.projCadeia; ed.projCadeia = null; if (ed.selProj || t) { ed.selProj = null; levDesPintar(); levDesFerramentas(); } return; }
  if (ed.selProj !== hit.proj.id) { ed.selProj = hit.proj.id; levLivreSelecionar("projecoes", hit.proj.id); levDesPintar(); return; }
  levProjecaoEditar(hit.proj.id);
}
function levProjecaoEditar(id) {
  const a = ed.amb, p = (a.projecoes || []).find((x) => x.id === id); if (!p) return;
  const comp = Math.round(Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y));
  levForm("Projeção tracejada", [{ k: "r", rot: `Nome (ex.: desnível do piso, beiral) · comprimento aprox. ${levFmt(comp)} cm`, v: p.rotulo || "" }, { html: levBotaoExcluir("Excluir esta projeção") }], "Salvar", (r) => {
    const antes = levDesSnap(); p.rotulo = r.r || ""; levDesMudou(antes);
  });
  levLigarExcluir("Excluir esta projeção?", () => { ed.selProj = null; levExcluirItem(ed.amb, "projecoes", id); });
}
function levDesToqueNivel(w) {
  const nv = levDesNivelEm(w); if (nv) { levNivelEditar(nv.id); return; }
  levNivelEditar(null, [Math.round(w[0]), Math.round(w[1])]);
}
function levNivelEditar(id, onde) {
  const a = ed.amb; let n = (a.niveis || []).find((x) => x.id === id); const novo = !n;
  if (novo) n = { id: "nv" + levId(), x: onde[0], y: onde[1], valor: 0, rotulo: "" };
  levForm(novo ? "Novo nível" : "Nível", [
    { k: "s", rot: "Em relação ao piso do ambiente", v: n.valor < 0 ? "-" : "+", op: [["+", "Acima (+)"], ["-", "Abaixo (−)"]] },
    { k: "v", rot: "Altura (cm)", v: Math.abs(n.valor), zero: true, roda: { min: 0, max: 500, passo: 1, passos: [1, 5, 10], padrao: 0 } },
    { k: "r", rot: "Nome (opcional: soleira, degrau, ralo...)", v: n.rotulo || "" },
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir este nível") }]),
  ], "Salvar", (r) => {
    const antes = levDesSnap(), v = Math.abs(r.v || 0); n.valor = r.s === "-" ? -v : v; n.rotulo = r.r || "";
    if (novo) { a.niveis = a.niveis || []; a.niveis.push(n); }
    levDesMudou(antes);
  });
  if (!novo) levLigarExcluir("Excluir este nível?", () => levExcluirItem(ed.amb, "niveis", id));
}
function levDesPintarProjNivel(ctx) {
  const a = ed.amb;
  ctx.save();
  const linha = (pa, pb, sel) => { const [x0, y0] = levDesTela(...pa), [x1, y1] = levDesTela(...pb); ctx.setLineDash([10, 6]); ctx.lineCap = "butt"; ctx.lineWidth = sel ? 3 : 2.2; ctx.strokeStyle = "#B35C00"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]); return [x0, y0, x1, y1]; };
  (a.projecoes || []).forEach((p) => {
    const sel = p.id === ed.selProj, [x0, y0, x1, y1] = linha([p.a.x, p.a.y], [p.b.x, p.b.y], sel);
    if (sel) [[x0, y0], [x1, y1]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#B35C00"; ctx.lineWidth = 3; ctx.stroke(); });
    if (p.rotulo) { ctx.font = "600 12px Jost, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#B35C00"; ctx.fillText(p.rotulo, (x0 + x1) / 2, (y0 + y1) / 2 - 8); }
  });
  (a.niveis || []).forEach((q) => {
    const [x, y] = levDesTela(q.x, q.y);
    ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#1F1E1B"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#1F1E1B"; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 8, 0, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 8, Math.PI, Math.PI * 1.5); ctx.closePath(); ctx.fill();
    const tx = levNivelTxt(q.valor) + (q.rotulo ? " " + q.rotulo : ""); ctx.font = "700 13px Jost, sans-serif"; ctx.textAlign = "left"; const w = ctx.measureText(tx).width + 12;
    ctx.fillStyle = "#1F1E1B"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 12, y - 11, w, 22, 6) : ctx.rect(x + 12, y - 11, w, 22); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(tx, x + 18, y + 4.5);
  });
  ctx.restore();
}

// ------------------------------------------------------------------ lixeira: o item sobre o desenho ganha da parede (07/12/2026)
// Ordem: nome da parede (toque intencional) -> esquadria (selo, vão, folha/arco, cota dela) -> detalhe, nível, objeto, risco, escada, projeção -> parede/divisória -> zona (a área toda).
function levDesAlvoApagar(w, px, py, raio) {
  const a = ed.amb, sob = (l, folga) => Math.abs(px - l.x) < Math.max(l.w / 2 + 4, folga) && Math.abs(py - l.y) < folga;
  const nome = (ed.rotulos || []).find((l) => l.nome && sob(l, 18)); if (nome) return { k: "parede", i: nome.i };
  const selo = (ed.selos || []).find((l) => Math.hypot(px - l.x, py - l.y) < 18) || (ed.rotulos || []).find((l) => l.vao && sob(l, 16));
  const idVao = selo ? selo.vao : null;
  const noContorno = idVao ? (a.vaos || []).find((v) => v.id === idVao) : levDesVaoEm(w, raio); if (noContorno) return { k: "vao", v: noContorno };
  for (const d of (a.divisorias || [])) { const v = (d.vaos || []).find((q) => q.id === idVao); if (v) return { k: "divvao", d, v }; }
  const dvv = levDivVaoEm(w, raio * 0.7); if (dvv) return { k: "divvao", d: dvv.d, v: dvv.v };
  const pino = levDesPinoEm(w); if (pino) return { k: "item", campo: "pinos", id: pino.id, nome: `o detalhe D${pino.numero}` };
  const nivel = levDesNivelEm(w); if (nivel) return { k: "item", campo: "niveis", id: nivel.id, nome: `o nível ${levNivelTxt(nivel.valor)}` };
  for (const campo of ["objetos", "estrutura"]) { const o = [...(a[campo] || [])].reverse().find((q) => levObjDentro(q, w)); if (o) return { k: "item", campo, id: o.id, nome: o.nome || { ...LEV_OBJ_TIPOS, ...LEV_EST_TIPOS }[o.tipo] || "este objeto" }; }
  let risco = -1, dr = raio * 0.6; (a.anotacoes || []).forEach((it, j) => { const d = DudooDesenho.distanciaAoItem(it, w[0], w[1]); if (d < dr) { dr = d; risco = j; } });
  if (risco >= 0) return { k: "risco", j: risco };
  const escada = [...(a.escadas || [])].reverse().find((s) => levDesEscadaPolis(s).some((p) => levDentro(w, p))); if (escada) return { k: "item", campo: "escadas", id: escada.id, nome: "esta escada" };
  const proj = (a.projecoes || []).find((q) => levDesDistSeg(w, [q.a.x, q.a.y], [q.b.x, q.b.y]) < raio * 0.7); if (proj) return { k: "item", campo: "projecoes", id: proj.id, nome: proj.rotulo || "esta projeção" };
  let parede = -1, d0 = raio;
  for (let i = 0; i < a.cantos.length; i++) { const s = levDesParedeSeg(i); if (!s) continue; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; parede = i; } }
  const dv = levDivEm(w, raio);
  if (dv) { const s = levDivSeg(dv); if (parede < 0 || levDesDistSeg(w, s[0], s[1]) < d0) return { k: "item", campo: "divisorias", id: dv.id, nome: `a divisória DV${a.divisorias.indexOf(dv) + 1}` }; }
  if (parede >= 0) return { k: "parede", i: parede };
  const zona = (a.zonas_pd || []).find((q) => levDentro(w, q.poligono)); if (zona) return { k: "item", campo: "zonas_pd", id: zona.id, nome: `a zona de pé-direito ${zona.rotulo || ""}`.trim() };
  return null;
}
function levDesApagarEm(cx, cy) {
  const a = ed.amb, r = document.getElementById("levd-cv").getBoundingClientRect(), al = levDesAlvoApagar(levDesMundo(cx, cy), cx - r.left, cy - r.top, 28 / ed.esc); if (!al) return;
  if (al.k === "parede") { levDesApagarParede(al.i); return; }
  if (al.k === "risco") { a.anotacoes = a.anotacoes.filter((_, j) => j !== al.j); levDesGuardar(); levDesPintar(); return; }
  const nome = al.v ? levCodigoDoVao(al.v) || LEV_VAOS[al.v.tipo] : al.nome;
  if (!confirm(`Excluir ${nome}?`)) return;
  const antes = levDesSnap();
  if (al.k === "vao") a.vaos = a.vaos.filter((v) => v.id !== al.v.id);
  else if (al.k === "divvao") al.d.vaos = al.d.vaos.filter((v) => v.id !== al.v.id);
  else a[al.campo] = a[al.campo].filter((q) => q.id !== al.id);
  levDesMudou(antes);
}

// ------------------------------------------------------------------ apagar parede (ferramenta "Apagar parede")
// Contorno aberto: 1ª ou última parede some junto com o canto da ponta; parede do meio vira um canto só (ponto médio) e as vizinhas perdem a medida. Fechado: o contorno abre (a parede some).
function levDesApagarParede(melhor) {
  const a = ed.amb, n = a.cantos.length;
  const nv = a.vaos.filter((v) => v.parede === melhor).length, meio = !a.fechado && melhor > 0 && melhor < n - 2;
  if (!confirm(`Excluir a parede ${LEV_PAR}${melhor + 1}?${meio ? " Os dois cantos dela viram um só e as medidas das paredes vizinhas são apagadas." : ""}${nv ? ` ${nv} abertura(s) dela também saem.` : ""}`)) return;
  levDesRemoverParede(melhor);
}
function levDesRemapear(a, mapa, meio, i) {                       // depois de remover/fundir paredes: leva vãos, pinos, divisórias e estimativas para os novos índices (some o que estava numa parede que saiu)
  a.vaos = a.vaos.filter((v) => { const k = mapa(v.parede); if (k < 0) return false; v.parede = k; return true; });
  a.pinos = (a.pinos || []).filter((q) => { if (q.parede == null) return true; const k = mapa(q.parede); if (k < 0) return false; q.parede = k; return true; });
  if (a.divisorias) a.divisorias = a.divisorias.filter((d) => { for (const an of [d.a, d.b]) { if (an.p == null) continue; const k = mapa(an.p); if (k < 0) return false; an.p = k; } return true; });
  const est = {}; Object.keys(a.estimadas || {}).forEach((chave) => { const m = /^parede:(\d+)(:.*)?$/.exec(chave); if (!m) { est[chave] = a.estimadas[chave]; return; } const k = mapa(+m[1]); if (k >= 0) est["parede:" + k + (m[2] || "")] = a.estimadas[chave]; });
  if (meio) { delete est["parede:" + (i - 1)]; delete est["parede:" + i]; }
  a.estimadas = est;
  if (a.calculadas) {                                                   // a marca "calculada" acompanha a parede certa
    const calc = {}; Object.keys(a.calculadas).forEach((chave) => { const m = /^parede:(\d+)(:.*)?$/.exec(chave); if (!m) { calc[chave] = a.calculadas[chave]; return; } const k = mapa(+m[1]); if (k >= 0) calc["parede:" + k + (m[2] || "")] = a.calculadas[chave]; });
    a.calculadas = calc;
  }
}
function levDesRemoverParede(i) {
  const a = ed.amb, antes = levDesSnap(), n = a.cantos.length; let mapa, meio = false, limpou = false;
  if (a.fechado) {
    const c = levDesPontosGeo().map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), pr = a.paredes;
    if (levGeo(a).orient < 0) levDesTrocarLado(a);
    ed.base0 = [0, 0]; a.cantos = c.slice(i + 1).concat(c.slice(0, i + 1));
    a.paredes = []; for (let j = 0; j < n - 1; j++) a.paredes.push(pr[(i + 1 + j) % n]); a.paredes.push(levNovaParede());
    a.fechado = false; mapa = (p) => (p === i ? -1 : (p - (i + 1) + n) % n);
  } else if (i === n - 2) { a.cantos.pop(); a.paredes.splice(i, 1); mapa = (p) => (p === i ? -1 : p); }
  else if (i === 0) { a.cantos.shift(); a.paredes.splice(0, 1); mapa = (p) => (p === 0 ? -1 : p - 1); }
  else {
    meio = true; const m = [Math.round((a.cantos[i][0] + a.cantos[i + 1][0]) / 2), Math.round((a.cantos[i][1] + a.cantos[i + 1][1]) / 2)];
    a.cantos.splice(i, 2, m); a.paredes.splice(i, 1);
    [i - 1, i].forEach((k) => { const p = a.paredes[k]; if (p) { if (p.medida || p.angular || p.angulo) limpou = true; p.medida = null; p.angular = null; p.angulo = null; } });
    mapa = (p) => (p === i ? -1 : p > i ? p - 1 : p);
  }
  levDesRemapear(a, mapa, meio, i);
  ed.sel = ""; ed.selCanto = -1;
  levDesMudou(antes);
  if (limpou) avisar("As medidas das paredes vizinhas foram apagadas: digite de novo.");
}


// ------------------------------------------------------------------ canto selecionado (ferramenta Cantos): alça maior, esticar/encolher arrastando, medida exata, apagar canto, mover livre
// Tocar num canto o seleciona (alça laranja). Arrastar A ALÇA estica/encolhe: ponta do contorno aberto anda só na direção da própria parede; canto do meio mantém o alinhamento com os vizinhos.
// "Mover livre" solta a direção. Arrastar fora da alça continua como antes: traça parede nova (aberto) ou divisória (fechado). Medidas das paredes ligadas são apagadas COM aviso; vãos nunca somem em silêncio.
function levDesParedesDoCanto(k) {
  const a = ed.amb, n = a.cantos.length;
  if (a.fechado) return [(k + n - 1) % n, k];
  return [k > 0 ? k - 1 : -1, k < n - 1 ? k : -1].filter((x) => x >= 0);
}
function levDesEsticar(g, w) {
  const a = ed.amb, n = a.cantos.length, k = g.k, pts = a.cantos;
  const prev = k > 0 ? pts[k - 1] : (a.fechado ? pts[n - 1] : null), prox = k < n - 1 ? pts[k + 1] : (a.fechado ? pts[0] : null);
  if (!a.fechado && (!prev || !prox)) {                                                  // ponta do contorno aberto: só anda na direção da parede
    const o = prev || prox; if (!o) return [Math.round(w[0]), Math.round(w[1])];
    let dx = g.p0[0] - o[0], dy = g.p0[1] - o[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const c = Math.max(10, (w[0] - o[0]) * dx + (w[1] - o[1]) * dy);
    return [Math.round(o[0] + dx * c), Math.round(o[1] + dy * c)];
  }
  const q = [w[0], w[1]], t = 14 / ed.esc;
  [prev, prox].forEach((o) => { if (!o) return; if (Math.abs(q[0] - o[0]) < t) q[0] = o[0]; if (Math.abs(q[1] - o[1]) < t) q[1] = o[1]; });
  return [Math.round(q[0]), Math.round(q[1])];
}
function levDesPainelCanto() {
  const el = document.getElementById("levd-canto"); if (!el) return;
  const a = ed.amb, k = ed.selCanto;
  if (levSelPainel(el)) return;
  if ((ed.tool !== "canto" && ed.tool !== "mover") || k < 0 || !a || k >= a.cantos.length || ed.croqui) { el.style.display = "none"; return; }
  el.style.display = "flex";
  const ps = levDesParedesDoCanto(k);
  el.innerHTML = `<b>Canto ${k + 1}</b>${ps.map((w) => `<button class="btn o peq" data-levd="cantomedida" data-i="${w}">Medida da parede ${LEV_PAR}${w + 1}…</button>`).join("")}
    <button class="btn ${ed.cantoLivre ? "" : "o"} peq" data-levd="cantolivre">${ed.cantoLivre ? "Mover livre ✓" : "Mover livre"}</button><button class="btn o peq" data-levd="sel-soltar" style="${a.fechado ? "" : "display:none"}">Soltar</button><button class="btn o peq" data-levd="cantoremover" style="${levDesNoInfo(k).ok ? "" : "opacity:.55"}">Remover nó</button><button class="btn o peq" data-levd="cantoapagar">Apagar canto</button><button class="btn o peq" data-levd="cantofecha">✕</button>
    <span class="mini" style="flex-basis:100%">Arraste a alça laranja para esticar ou encolher${a.fechado ? "" : (k === a.cantos.length - 1 ? " (a ponta aberta anda na direção da parede)" : "")}.</span>`;
}
function levDesCantoMedida(w) {
  const a = ed.amb, k = ed.selCanto; if (k < 0) return;
  if (a.fechado) { levDesCota(w); return; }                                              // fechado: a geometria vem das medidas; digitar a medida já ajusta o desenho
  const fixo = k === w ? w + 1 : w, o = a.cantos[fixo], c = a.cantos[k], atual = Math.hypot(c[0] - o[0], c[1] - o[1]), outra = k === w ? k - 1 : k;
  levForm(`Parede ${LEV_PAR}${w + 1}: medida (cm)`, [{ k: "v", rot: `Comprimento exato (canto ${w + 1} ao ${w + 2}); o canto ${k + 1} anda na direção da parede`, v: a.paredes[w].medida || Math.round(atual), roda: { min: 10, max: 3000, passo: 1, passos: [1, 5, 10, 50], padrao: 300 } }], "Aplicar", (r) => {
    if (!r.v) return false;
    const antes = levDesSnap(); let dx = c[0] - o[0], dy = c[1] - o[1], l = Math.hypot(dx, dy); if (l < 1) { dx = 1; dy = 0; l = 1; }
    a.cantos[k] = [Math.round(o[0] + dx / l * r.v), Math.round(o[1] + dy / l * r.v)]; a.paredes[w].medida = r.v;
    const vz = a.paredes[outra]; let limpou = false; if (outra >= 0 && outra < a.cantos.length - 1 && outra !== w && vz && vz.medida) { vz.medida = null; limpou = true; }
    levDesMudou(antes); if (limpou) avisar("A medida da parede vizinha foi apagada: digite de novo.");
  });
}
function levDesApagarCanto(k) {
  const a = ed.amb, n = a.cantos.length; if (k < 0 || k >= n) return;
  if (!a.fechado) { if (k === 0 && n > 1) { ed.selCanto = -1; levDesRemoverParede(0); return; } if (k === n - 1 && n > 1) { ed.selCanto = -1; levDesRemoverParede(n - 2); return; } }
  if (a.fechado && n <= 3) { avisar("Um contorno fechado precisa de pelo menos 3 cantos: apague uma parede para abrir o contorno."); return; }
  const w1 = a.fechado ? (k + n - 1) % n : k - 1, w2 = k, perde = a.vaos.filter((v) => v.parede === w1 || v.parede === w2).length;
  const somem = [w1, w2].reduce((t, w) => t + (((a.paredes[w] || {}).pontos || []).length), 0) + (a.pinos || []).filter((q) => q.parede === w1 || q.parede === w2).length;
  if (n > 1 && !confirm(`Apagar o canto ${k + 1}? As duas paredes dele viram uma só (medida apagada)${perde ? ` e ${perde} abertura(s) dessas paredes saem` : ""}.${somem ? ` ATENÇÃO: ${somem} ponto(s)/detalhe(s) dessas paredes também são apagados.` : ""}`)) return;
  const antes = levDesSnap();
  if (n === 1) { a.cantos = []; a.paredes = []; }
  else {
    if (a.fechado) { a.cantos = levDesPontosGeo().map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); ed.base0 = [0, 0]; }
    a.cantos.splice(k, 1); a.paredes.splice(w2, 1);
    const idx = w1 > w2 ? w1 - 1 : w1, p = a.paredes[idx]; if (p) { p.medida = null; p.angular = null; p.angulo = null; p.pontos = []; }
    levDesRemapear(a, (q) => (q === w1 || q === w2 ? -1 : q > w2 ? q - 1 : q), false, 0);
    if (a.fechado && a.cantos.length < 3) a.fechado = false;
  }
  ed.selCanto = -1; levDesMudou(antes); avisar("As medidas da parede que ficou foram apagadas: digite de novo.");
}


// ------------------------------------------------------------------ remover nó (emenda de duas paredes alinhadas) e "Limpar nós"
// Nó = canto entre duas paredes colineares (mesma direção, < ~1°): vira UMA parede só. Medida = soma; vãos/pontos/divisórias/pinos vão para a parede nova nas posições certas (distância sempre do início).
function levDesNoInfo(k) {
  const a = ed.amb, n = a.cantos.length;
  if (k < 0 || k >= n) return { ok: false, msg: "Selecione um canto." };
  if (!a.fechado && (k === 0 || k === n - 1)) return { ok: false, msg: "Este é uma ponta do contorno aberto: não tem emenda para remover (use Apagar canto)." };
  if (a.fechado && n <= 3) return { ok: false, msg: "Um contorno fechado precisa de pelo menos 3 cantos." };
  const pts = a.fechado ? levDesPontosGeo() : a.cantos, w1 = a.fechado ? (k + n - 1) % n : k - 1, w2 = k, ant = pts[(k + n - 1) % n], p = pts[k], prox = pts[(k + 1) % n];
  const ux = p[0] - ant[0], uy = p[1] - ant[1], vx = prox[0] - p[0], vy = prox[1] - p[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
  if (lu < 1e-9 || lv < 1e-9) return { ok: true, w1, w2 };
  const cruz = (ux * vy - uy * vx) / (lu * lv), pont = ux * vx + uy * vy;
  const pa = a.paredes[w1] || {}, pb = a.paredes[w2] || {};
  if (Math.abs(cruz) > 0.02 || pont <= 0) return { ok: false, msg: "As duas paredes deste nó não estão alinhadas: ele é um canto de verdade e continua." };
  if (pa.angulo || pa.angular || pb.angulo || pb.angular) return { ok: false, msg: "Uma das paredes tem medida em ângulo: apague essa medida antes de juntar." };
  if (pa.altura && pb.altura && Math.abs(pa.altura - pb.altura) > 0.05) return { ok: false, msg: "As duas paredes têm alturas diferentes: o nó marca a mudança de altura e continua." };
  return { ok: true, w1, w2, proprio: !!(pa.altura || pb.altura || pa.corte || pb.corte) };            // "proprio": nó de trecho com altura própria (ou inserido por dois toques) não é limpo pelo "Limpar nós"
}
function levDesUnirFazer(k, info) {                                  // muda ed.amb; quem chama cuida do desfazer e do redesenho
  const a = ed.amb, { w1, w2 } = info, vet = levDesVet(a), c1 = vet[w1].c, c2 = vet[w2].c, tot = c1 + c2;
  const p1 = a.paredes[w1] || (a.paredes[w1] = levNovaParede()), p2 = a.paredes[w2] || {};
  a.vaos.forEach((v) => {
    if (v.parede !== w1 && v.parede !== w2) return;
    const [ini] = levIntervalo(v, v.parede === w1 ? c1 : c2), abs = Math.round((v.parede === w1 ? ini : c1 + ini) * 10) / 10;
    v.parede = w1; v.distancia = abs; v.ref = "inicio"; v.centralizado = false;
  });
  (a.pinos || []).forEach((q) => { if (q.parede === w2) { q.parede = w1; if (q.x != null) q.x += c1; } });
  (a.divisorias || []).forEach((d) => [d.a, d.b].forEach((an) => { if (an.p === w1) an.t = Math.round(an.t * c1 / tot * 1e4) / 1e4; else if (an.p === w2) { an.p = w1; an.t = Math.round((c1 + an.t * c2) / tot * 1e4) / 1e4; } }));
  p1.pontos = (p1.pontos || []).concat((p2.pontos || []).map((q) => Object.assign({}, q, { x: q.x == null ? q.x : q.x + c1 })));
  p1.medida = p1.medida && p2.medida ? Math.round((p1.medida + p2.medida) * 10) / 10 : null;
  if (!p1.altura && p2.altura) p1.altura = p2.altura;                  // a altura própria que sobra vale para a parede inteira; o marcador de corte some
  delete p1.corte;
  if (a.fechado) { a.cantos = levDesPontosGeo().map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]); ed.base0 = [0, 0]; }
  a.cantos.splice(k, 1); a.paredes.splice(w2, 1);
  const est = a.estimadas || {}; delete est["parede:" + w1]; delete est["parede:" + w2];
  const m = (q) => (q === w2 ? w1 : q), apos = (q) => { const r = m(q); return r > w2 ? r - 1 : r; };
  levDesRemapear(a, apos, false, 0);
}
function levDesUnirNo(k) {
  const info = levDesNoInfo(k); if (!info.ok) { avisar(info.msg); return; }
  const antes = levDesSnap(); levDesUnirFazer(k, info);
  ed.selCanto = -1; ed.sel = ""; levDesMudou(antes);
}
function levDesNosColineares() { const r = []; for (let k = 0; k < ed.amb.cantos.length; k++) { const i = levDesNoInfo(k); if (i.ok && !i.proprio) r.push(k); } return r; }
function levDesLimparNos() {
  const a = ed.amb, antes = levDesSnap(); let n = 0;
  for (let guarda = 0; guarda < 200; guarda++) { const ks = levDesNosColineares(); if (!ks.length) break; levDesUnirFazer(ks[ks.length - 1], levDesNoInfo(ks[ks.length - 1])); n++; }
  if (!n) { avisar("Nenhum nó para limpar: todos os cantos são cantos de verdade."); return; }
  ed.selCanto = -1; ed.sel = ""; levDesMudou(antes); levDesEnquadrar(); avisar(`${n} nó(s) juntado(s).`);
}

// ------------------------------------------------------------------ dois toques na parede: insere um nó e divide a parede em duas (17/12/2026)
// Para marcar alturas diferentes no mesmo muro/platibanda. Cada trecho fica com `corte: true` (protegido do "Limpar nós"; a altura dele vira cota a medir). Medidas dos dois trechos
// somam a da parede (proporcionais até medir); vãos, pontos, pinos e divisórias vão para o trecho certo (distância sempre do início). Um desfazer volta tudo.
function levDesDuploParede(w, raio, pts) {                               // true = o 2º toque inseriu o nó; false = foi só o 1º (o toque comum segue)
  const i = levDesParedeEm(w, raio * 1.4);
  if (i < 0 || pts.some((c) => Math.hypot(c[0] - w[0], c[1] - w[1]) < raio)) { ed.duploPar = null; return false; }
  const agora = Date.now(), d = ed.duploPar;
  if (d && d.i === i && agora - d.t < 800 && Math.hypot(d.w[0] - w[0], d.w[1] - w[1]) < raio * 1.5) { ed.duploPar = null; levDesNoInserir(i, w); return true; }
  ed.duploPar = { i, t: agora, w }; return false;
}
function levDesNoInserir(i, w) {
  const a = ed.amb, par = a.paredes[i] || (a.paredes[i] = levNovaParede()), seg = levDesParedeSeg(i); if (!seg) return;
  if (par.angulo || par.angular) { avisar("A parede tem medida em ângulo: apague essa medida antes de dividir."); return; }
  const c = levDesVet(a)[i].c, dx = seg[1][0] - seg[0][0], dy = seg[1][1] - seg[0][1];
  const t = Math.max(0, Math.min(1, ((w[0] - seg[0][0]) * dx + (w[1] - seg[0][1]) * dy) / (dx * dx + dy * dy || 1))), corte = Math.round(t * c);
  if (corte < 20 || c - corte < 20) { avisar("Toque mais para o meio da parede: cada trecho precisa de pelo menos 20 cm."); return; }
  if (a.vaos.some((v) => { if (v.parede !== i) return false; const [ini, fim] = levIntervalo(v, c); return ini - 2 < corte && corte < fim + 2; })) { avisar("O ponto cai dentro de uma porta ou janela: toque em outro lugar da parede."); return; }
  const antes = levDesSnap(), n = a.cantos.length, ca = a.cantos[i], cb = a.cantos[(i + 1) % n], f = corte / c, medida = par.medida;
  a.cantos.splice(i + 1, 0, [Math.round((ca[0] + (cb[0] - ca[0]) * f) * 10) / 10, Math.round((ca[1] + (cb[1] - ca[1]) * f) * 10) / 10]);
  a.paredes.splice(i + 1, 0, levNovaParede());
  levDesRemapear(a, (q) => (q > i ? q + 1 : q), false, 0);
  const p1 = a.paredes[i], p2 = a.paredes[i + 1];
  if (p1.espessura) p2.espessura = p1.espessura;
  if (p1.altura) p2.altura = p1.altura;
  p1.corte = p2.corte = true;
  if (medida) { p1.medida = Math.round(medida * f * 10) / 10; p2.medida = Math.round((medida - p1.medida) * 10) / 10; }
  a.vaos.forEach((v) => {
    if (v.parede !== i) return;
    const ini = Math.round(levIntervalo(v, c)[0] * 10) / 10; v.ref = "inicio"; v.centralizado = false;
    if (ini >= corte) { v.parede = i + 1; v.distancia = Math.round((ini - corte) * 10) / 10; } else v.distancia = ini;
  });
  (a.pinos || []).forEach((q) => { if (q.parede === i && q.x != null && q.x >= corte) { q.parede = i + 1; q.x -= corte; } });
  const resto = (p1.pontos || []).filter((q) => q.x != null && q.x >= corte);
  if (resto.length) { p1.pontos = p1.pontos.filter((q) => !(q.x != null && q.x >= corte)); p2.pontos = resto.map((q) => Object.assign({}, q, { x: q.x - corte })); }
  (a.divisorias || []).forEach((d) => [d.a, d.b].forEach((an) => { if (an.p !== i) return; const pos = an.t * c; if (pos > corte) { an.p = i + 1; an.t = Math.round((pos - corte) / (c - corte) * 1e4) / 1e4; } else an.t = Math.round(pos / corte * 1e4) / 1e4; }));
  if (a.estimadas) delete a.estimadas["parede:" + i];
  ed.selParede = -1; ed.selCanto = -1; ed.sel = "";
  levDesMudou(antes);
  if (medida) levDesMedirTrecho(i); else avisar("Nó inserido: a parede virou duas. Meça os dois trechos e a altura de cada um.");
}
function levDesMedirTrecho(i) {                                          // a medida real do 1º trecho; o 2º fica com o que sobra da parede original
  const a = ed.amb, p1 = a.paredes[i], p2 = a.paredes[i + 1]; if (!p1 || !p2 || !p1.medida || !p2.medida) return;
  const total = Math.round((p1.medida + p2.medida) * 10) / 10;
  levForm("Nó inserido: medir os dois trechos", [{ k: "v", rot: `A parede tinha ${levFmt(total)} cm. Quanto mede o 1º trecho (do canto ${i + 1} ao nó)? O 2º fica com o resto.`, v: p1.medida, roda: { min: 5, max: Math.max(10, total - 5), passo: 1, passos: [1, 5, 10, 50], padrao: Math.round(p1.medida), mostrado: true } }], "Salvar", (r) => {
    if (!(r.v > 0 && r.v < total)) { avisar("O 1º trecho precisa ser menor que a parede inteira."); return false; }
    const antes = levDesSnap(); p1.medida = Math.round(r.v * 10) / 10; p2.medida = Math.round((total - p1.medida) * 10) / 10; levDesMudou(antes);
  });
}

// ------------------------------------------------------------------ numeração na planta e destaque (lista "Faltam N" <-> planta)
// Parede PN = a mesma numeração do formulário "Parede PN: medida", dos vãos ("parede PN") e do DXF; divisória = "DV1", "DV2"... (ordem em que foram desenhadas).
function levDesAlvoDaCota(id) {
  const t = id.split(":"), a = ed.amb;
  if (t[0] === "parede") return { k: "p", i: +t[1] };
  if (t[0] === "div") return { k: "d", id: t[1] };
  if (t[0] === "vao") { const v = (a.vaos || []).find((q) => q.id === t[1]); return v ? { k: "p", i: v.parede } : null; }
  return null;
}
const levDesMesmoAlvo = (x, y) => !!x && !!y && x.k === y.k && (x.k === "p" ? x.i === y.i : x.id === y.id);
function levDesSegDoAlvo(al) { return al.k === "p" ? levDesParedeSeg(al.i) : (() => { const d = (ed.amb.divisorias || []).find((q) => q.id === al.id); return d ? levDivSeg(d) : null; })(); }
function levDesDestacar(alvo) {
  ed.destaque = alvo ? Object.assign({ t0: Date.now() }, alvo) : null;
  if (alvo) {
    const s = levDesSegDoAlvo(alvo), cv = document.getElementById("levd-cv");
    if (s && cv) {                                                   // fora da tela (ou atrás do painel de cotas): centraliza a parede na parte visível
      const r = cv.getBoundingClientRect(), p = document.getElementById("levd-painel"), ph = p && p.style.display !== "none" ? p.offsetHeight : 0, visH = r.height - ph;
      const [x, y] = levDesTela((s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2);
      if (x < 30 || x > r.width - 30 || y < 30 || y > visH - 30) { ed.ox += r.width / 2 - x; ed.oy += visH / 2 - y; }
    }
    levDesPulso();
  }
  levDesPintar(); levDesPainel();
}
function levDesPulso() { const d = ed.destaque; if (!d) return; levDesPintar(); if (Date.now() - d.t0 < 1800) requestAnimationFrame(levDesPulso); }
function levDesParedeEm(w, raio) {
  const n = ed.amb.cantos.length; let melhor = -1, d0 = raio;
  for (let i = 0; i < n; i++) { const s = levDesParedeSeg(i); if (!s) continue; const d = levDesDistSeg(w, s[0], s[1]); if (d < d0) { d0 = d; melhor = i; } }
  return melhor;
}
function levDesDestacarNaParede(w, raio) { const i = levDesParedeEm(w, raio * 1.4); if (i >= 0) levDesDestacar({ k: "p", i }); else if (ed.destaque) levDesDestacar(null); }
function levDesPintarDestaque(ctx) {
  const d = ed.destaque; if (!d) return; const s = levDesSegDoAlvo(d); if (!s) return;
  const [x0, y0] = levDesTela(...s[0]), [x1, y1] = levDesTela(...s[1]), dt = Date.now() - d.t0, amp = dt < 1800 ? 5 * Math.abs(Math.sin(dt / 160)) : 0;
  ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "rgba(226,87,43,.6)"; ctx.lineWidth = Math.max(3, levEsp(ed.amb) * ed.esc) + 10 + amp * 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
}

// ------------------------------------------------------------------ espessura da parede DESTE ambiente (vazio = a da obra)
function levDesEspessura() {
  const a = ed.amb, obra = lev.doc.espessura_parede;
  levForm("Espessura da parede deste ambiente (cm)", [{ k: "v", rot: `Valor (padrão da obra: ${levFmt(obra)} cm)`, v: levEsp(a), roda: { min: 5, max: 60, passo: 0.5, padrao: obra } }, { html: '<button type="button" class="btn o peq" id="lf-esp-obra" style="margin-top:8px">Voltar ao padrão da obra</button>' }], "Salvar", (r) => {
    const antes = levDesSnap(), v = r.v && r.v > 0 ? r.v : obra;
    if (v === obra) delete a.espessura_parede; else a.espessura_parede = v;
    levDesMudou(antes);
  });
  const bt = document.getElementById("lf-esp-obra"); if (bt) bt.addEventListener("click", () => levRodaDefinir("v", obra));
}

// ------------------------------------------------------------------ desenho livre (núcleo padrão: DudooDesenho, mesma barra do Quadro) — riscos em `amb.anotacoes`, no mesmo plano (cm) do croqui
function levDesCroquiCriar() {
  ed.dd = DudooDesenho.criar({
    itens: () => (ed.amb.anotacoes = ed.amb.anotacoes || []), definirItens: (nova) => { ed.amb.anotacoes = nova; },
    paraLogico: (cx, cy) => levDesMundo(cx, cy), zoom: () => ed.esc, zoomBase: () => 1, fatorEspessura: () => 1 / ed.esc,
    repintar: () => levDesPintar(), aoMudar: () => levDesGuardar(),
    pedirTexto: (x, y, colocar) => levForm("Texto no desenho", [{ k: "t", rot: "Escreva a anotação" }], "Colocar", (r) => { if (!r.t) return false; colocar(r.t); }),
    gesto: (fase, dois) => levDesPinca(fase, dois),
  });
}
function levDesCroqui(ligar) {
  ed.croqui = !!ligar; ed.arrasto = null; ed.ptrs.clear(); ed.pinch = null; ed.zonaPts = [];
  const el = document.getElementById("levd-dd"); if (!el || !ed.dd) return;
  if (ed.croqui) {
    el.style.setProperty("--dd-topo", "150px");
    ed.dd.reiniciarHistorico();
    ed.dd.montarBarra(el, { semDesfazer: true, depois: () => `<button class="dd-b${ed.dd.soPencil ? " on" : ""}" data-levd="sopencil" aria-label="Só Apple Pencil" title="Só Apple Pencil">${DudooDesenho.ICONES.soPencil}</button><hr><button class="dd-b ok" data-levd="croqui" aria-label="Sair do desenho livre" title="Sair do desenho livre">✓</button>` });
  } else ed.dd.desmontarBarra();
  levDesFerramentas(); levDesPintar();
}
function levDesPintarAnotacoes(ctx) {
  if (!ed.dd) return;
  ctx.save(); ctx.translate(ed.ox, ed.oy); ctx.scale(ed.esc, ed.esc); ed.dd.pintar(ctx); ctx.restore();
}

// ------------------------------------------------------------------ painel de cotas (recolhível)
function levDesPainel() {
  const p = document.getElementById("levd-painel"); if (!p) return;
  const falta = levPendentes(ed.amb); p.style.display = ed.painel ? "" : "none";
  if (!ed.painel) return;
  p.innerHTML = `<div class="levd-p-topo"><b>${falta.length ? "Faltam " + falta.length : "Tudo medido"}</b><button class="btn o peq" data-levd="painel">Fechar</button></div>
    ${Object.keys(levSugestoes(ed.amb)).length ? `<button class="btn o peq" data-levd="sugtodas">Aceitar sugestões (${Object.keys(levSugestoes(ed.amb)).length})</button>` : ""}${levSugAvisos(ed.amb).map((t) => `<div class="mini" style="color:#B3261E">${esc(t)}</div>`).join("")}
    ${falta.map((c) => { const alvo = levDesAlvoDaCota(c.id); return `<div class="levd-p-item${alvo && levDesMesmoAlvo(alvo, ed.destaque) ? " levd-p-sel" : ""}" data-levd="${alvo ? "destacar" : "digitar"}" data-cota="${esc(c.id)}"><span>${esc(c.rotulo)}${(() => { const sg = /^parede:\d+$/.test(c.id) ? levSugestoes(ed.amb)[+c.id.split(":")[1]] : null; return sg ? ` <i class="levd-sug">· sugestão ${levFmt(sg.valor)}?</i>` : ""; })()}</span>${alvo ? `<button class="btn peq" data-levd="digitar" data-cota="${esc(c.id)}">Digitar</button>` : ""}</div>`; }).join("") || '<div class="mini">Nada pendente.</div>'}`;
}

// ------------------------------------------------------------------ ações da barra
// Rascunho idêntico ao desenho gravado não é rascunho: some sozinho (08/12/2026).
function levDesRascSemMudanca(gravado, rasc) {
  if (!gravado || !rasc || (gravado.cantos || []).length < 3 || rasc.fechado === false) return false;
  const fora = ["_em", "_h", "_env", "_sent", "fechado", "finalizado"];
  const limpo = (v) => (Array.isArray(v) ? v.map(limpo) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, limpo(v[k])])) : v);
  const vazio = (v) => v == null || v === "" || (typeof v === "object" && !Object.keys(v).length);
  const forma = (a) => JSON.stringify(limpo(Object.fromEntries(Object.entries(a).filter(([k, v]) => !fora.includes(k) && !vazio(v)))));
  return forma(gravado) === forma(rasc);
}
function levDesSair(apagarRascunho) {
  if (ed.dd) { ed.dd.desmontarBarra(); ed.dd = null; }
  ed.croqui = false; ed.arrasto = null; ed.pinch = null; ed.ptrs.clear();
  const el = document.getElementById("levd"); if (el) el.remove();
  clearTimeout(ed.tmSinc);
  if (apagarRascunho || levDesRascSemMudanca(ed.orig, lev.local.rasc[ed.orig.id])) { levRascApagar(ed.orig.id); apagarRascunho = true; }
  if (!apagarRascunho && lev.local.rasc[ed.orig.id]) levMarcarSujo(); else levGravar();      // saiu com rascunho: marca para subir ao Dudoo
  ed.amb = null; lev.tela = "amb"; levDesenhar();
}
// Barra do desenho (04/12/2026): SALVAR = guarda o rascunho no aparelho e sai (a tela do ambiente mostra "Continuar de onde parou"); FINALIZAR = grava no ambiente do levantamento e encerra (sobe para o Dudoo).
// Menos de 3 cantos (nenhuma parede ou 1 só) não forma ambiente: o Finalizar AVISA e pergunta antes de apagar o traço; nunca apaga em silêncio. Contorno aberto com 2 paredes ou mais é válido e é gravado.
function levDesFinalizar() {
  const a = ed.amb, n = a.cantos.length;
  if (n >= 1 && n < 3) {
    if (!confirm(`O desenho tem só ${n === 1 ? "1 canto" : "1 parede"}: não dá para formar um ambiente. Finalizar apaga esse traço (cantos, paredes e aberturas). Apagar e finalizar?

Toque em Cancelar para voltar ao desenho.`)) return false;
  } else if (!confirm("Finalizar o desenho? Ele é gravado no ambiente e sobe para o Dudoo.")) return false;
  levDesSalvar();
  return true;
}
function levDesSalvar() {
  const a = ed.amb; levEspelhosTirar(a);                                  // o espelho da porta do vizinho é derivado: não vira abertura nova daqui
  delete a.anexo_traco;                                                 // traço de anexo pela metade não vai para o desenho gravado
  if (a.cantos.length < 3) { a.cantos = []; a.paredes = []; a.vaos = []; a.divisorias = (a.divisorias || []).filter((d) => d.a.p == null && d.b.p == null); a.fechado = false; } else { if (!a.fechado) levDivAoFechar(a); a.fechado = true; }
  levFolhaRebasear();
  const outros = levFolhaPendentesDeGravar();
  if (outros.length && confirm(`Finalizar também os outros desenhados nesta folha (${outros.map((x) => x.nome).join(", ")})?\n\nCancelar = eles continuam como rascunho.`)) levFolhaGravarOutros(outros);
  levFolhaSoltarOrigem(a); const faltam = levFolhaAindaRascunho();      // quem ficou só como rascunho avisa na hora (não parece finalizado)
  const alvo = ed.orig; delete a.fechado; a.finalizado = a.cantos.length >= 3;      // marcador do Finalizar: o "fechado" da lista só existe depois dele
  if (a.cantos.length >= 2) delete a.desenho_apagado; else if ((alvo.cantos || []).length >= 2) a.desenho_apagado = levAgora();      // vazio de propósito (o computador só aceita assim)
  Object.keys(alvo).forEach((k) => delete alvo[k]); Object.assign(alvo, levClone(a));      ['_em', '_h', '_env', '_sent'].forEach((k) => delete alvo[k]);
  delete levFolha.colados[alvo.id]; levRascApagar(alvo.id); levMarcarSujo(); levDesSair(false);
  if (navigator.onLine) { levEnviar(true); levRedeMudou(); }      // finalizou: sobe na hora (08/12/2026, Eduardo); sem internet fica "a enviar" e vai quando voltar
  avisar((navigator.onLine ? "Desenho finalizado. Enviando ao Dudoo." : "Desenho finalizado. Sem internet: sobe quando a conexão voltar.") + (faltam.length ? ` Ainda é rascunho (não finalizado): ${faltam.join(", ")}.` : ""));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("#levd [data-levd]"); if (!b) return;
  e.stopPropagation();
  const acao = b.dataset.levd, a = ed.amb;
  switch (acao) {
    case "salvar": levDesGuardar(); levDesSair(false); avisar("Rascunho salvo neste aparelho. Toque em Continuar de onde parou para retomar."); break;
    case "finalizar": levDesFinalizar(); break;
    case "descartar": levDesDescartar(); break;
    case "reiniciar": levDesReiniciar(); break;
    case "ferr": { ed.retMode = false; const neutro = a.fechado ? "mover" : "canto", t = b.dataset.t; ed.tool = ed.tool === t ? neutro : t; ed.ajuda = ed.tool; ed.zonaPts = []; ed.sel = ""; ed.selProj = null; ed.projCadeia = null; ed.selCanto = -1; levSelLimpar(); ed.ponta = "fim"; ed.destaque = null; levDesFerramentas(); levDesPintar(); levDesPainelCanto(); levDesPainel(); break; }       // tocar de novo na ferramenta ativa desativa (volta à neutra)
    case "retangulo": ed.retMode = !ed.retMode; levDesFerramentas(); if (ed.retMode) avisar("Arraste de um canto ao canto oposto do ambiente."); break;
    case "fechar": if (!a.fechado && a.cantos.length >= 3) { const antes = levDesSnap(); levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; levDesMudou(antes); levDesFechou(); } break;
    case "cantomedida": levDesCantoMedida(+b.dataset.i); break;
    case "cantolivre": ed.cantoLivre = !ed.cantoLivre; levDesPainelCanto(); break;
    case "cantoapagar": levDesApagarCanto(ed.selCanto); break;
    case "cantoremover": levDesUnirNo(ed.selCanto); break;
    case "limparnos": levDesLimparNos(); break;
    case "cantofecha": ed.selCanto = -1; levDesPintar(); levDesPainelCanto(); break;
    case "vaotipo": ed.vaoTipo = b.dataset.t; levDesFerramentas(); break;
    case "fundooficial": case "fundocontorno": case "fundomodo": case "fundoescolher": case "fundocal": case "fundovis": case "fundogiro": case "fundozerar": case "fundoremover": levFundoAcao(b.dataset.levd); break;
    case "objtipo": ed.objTipo = b.dataset.t; levDesFerramentas(); break;
    case "estipo": ed.estTipo = b.dataset.t; levDesFerramentas(); break;
    case "insttipo": ed.instTipo = b.dataset.t; levDesFerramentas(); break;
    case "padroes": levPadroesEditar(); break;
    case "objetoslista": levCatalogoAbrir(); break;
    case "comodosep": levComodosSeparar(); break;
    case "comodovolta": levComodosVoltar(); break;
    case "projmodo": ed.projModo = b.dataset.m; ed.projCadeia = null; levDesFerramentas(); levDesPintar(); break;
    case "projfim": ed.projCadeia = null; ed.selProj = null; levDesFerramentas(); levDesPintar(); break;
    case "livre": ed.livre = !ed.livre; ed.ajuda = "livre"; levDesFerramentas(); break;
    case "ajudax": { const rec = ler("dudoo_web_levd_ajuda_recolhida", {}); rec[levDesChaveAjuda()] = true; gravar("dudoo_web_levd_ajuda_recolhida", rec); levDesFerramentas(); break; }
    case "ajuda": { const rec = ler("dudoo_web_levd_ajuda_recolhida", {}), k = levDesChaveAjuda() || "canto"; if (!ed.ajuda) ed.ajuda = ed.tool; if (rec[k]) delete rec[k]; else rec[k] = true; gravar("dudoo_web_levd_ajuda_recolhida", rec); levDesFerramentas(); break; }
    case "ddfaz": if (ed.dd) ed.dd.desfazer(); break;
    case "ddrefaz": if (ed.dd) ed.dd.refazer(); break;
    case "desfaz": if (ed.hist.length) { ed.fut.push(levDesSnap()); levDesRestaurar(ed.hist.pop()); levFolhaDesfez(); } break;
    case "folhanome": levFolhaEscolher(); break;
    case "refaz": if (ed.fut.length) { ed.hist.push(levDesSnap()); levDesRestaurar(ed.fut.pop()); } break;
    case "angulos": if (a.cantos.length < 3) { avisar("Desenhe ao menos 3 cantos para medir paredes em ângulo."); break; } levAngulosAbrir(); break;
    case "painel": ed.painel = !ed.painel; ed.ajuda = "cotas"; levDesFerramentas(); levDesPainel(); break;
    case "croqui": levDesCroqui(!ed.croqui); break;
    case "dedodesenha": gravar(LEV_CANETA.dedo, !ler(LEV_CANETA.dedo, false)); levDesFerramentas(); break;
    case "sopencil": ed.dd.definirSoPencil(!ed.dd.soPencil); break;
    case "espessura": ed.ajuda = "espessura"; levDesFerramentas(); levDesEspessura(); break;
    case "digitar": levDigitar(b.dataset.cota); break;
    case "sugtodas": levSugAceitar(null); break;
    case "destacar": levDesDestacar(levDesAlvoDaCota(b.dataset.cota)); break;
    case "mais": { const r = document.getElementById("levd-cv").getBoundingClientRect(); levDesZoom(1.25, r.left + r.width / 2, r.top + r.height / 2); break; }
    case "menos": { const r = document.getElementById("levd-cv").getBoundingClientRect(); levDesZoom(0.8, r.left + r.width / 2, r.top + r.height / 2); break; }
    case "enquadra": levDesEnquadrar(); break;
    case "girar": { const s = a.escadas.find((q) => "e:" + q.id === ed.sel); if (s) { const antes = levDesSnap(); s.pos.giro = ((s.pos.giro || 0) + 90) % 360; levDesMudou(antes); } break; }
    case "zonafecha": levZonaConcluir(levDesSnap()); break;
    default: if (acao.startsWith("sel-")) levSelAcao(acao); break;
  }
}, true);
// "Reiniciar": ambiente em BRANCO. Apaga cantos, paredes (medidas e ângulos), vãos, escadas, zonas, pinos (todos), desenho livre, diagonais, estimativas e as cotas gerais.
// Fica só: nome/id/posição no pavimento, pé-direito já digitado, ficha do ambiente, espessura própria e a foto do croqui. Grava na hora (rascunho e documento) e entra no desfazer.
function levDesReiniciar() {
  if (!confirm("Apagar TUDO deste ambiente e começar do zero?\n\nSão apagados: cantos, paredes e medidas, aberturas, escadas, zonas de pé-direito, detalhes, o desenho livre e as diagonais.\nFicam só: o nome, o pé-direito digitado e a ficha. Dá para desfazer logo em seguida.")) return;
  const a = ed.amb, antes = JSON.stringify(a), foto = {};          // este desfazer leva o desenho livre junto (o snapshot normal não leva)
  Object.keys(a.estimadas || {}).forEach((k) => { if (k.startsWith("foto:")) foto[k] = a.estimadas[k]; });
  Object.assign(a, { anotacoes: [], divisorias: [], projecoes: [], niveis: [], comodos: [], objetos: [], estrutura: [], cortes: [], cantos: [], paredes: [], vaos: [], zonas_pd: [], escadas: [], pinos: [], geral_x: null, geral_y: null, diagonais: { ativo: false, d1: null, d2: null }, estimadas: foto, fechado: false, finalizado: false, desenho_apagado: levAgora() });
  ed.zonaPts = []; ed.sel = "";                                      // só o rascunho muda: o gravado só é apagado no Finalizar (Descartar traz de volta)
  levDesMudou(antes); levDesEnquadrar();
}
function levZonaEditar(z) {
  levForm("Zona de pé-direito", [{ k: "r", rot: "Rótulo (forro rebaixado, pé-direito duplo, sob viga...)", v: z.rotulo || "" }, { k: "h", rot: "Pé-direito desta zona (cm; vazio = medir depois)", v: z.altura, roda: { min: 200, max: 500, passo: 1, passos: [1, 5], padrao: 270, recolhida: true } }, { html: levBotaoExcluir("Excluir esta zona") }], "Salvar", (r) => {
    const antes = levDesSnap(); z.rotulo = r.r; z.altura = r.h; levDesMudou(antes);
  });
  levLigarExcluir("Excluir esta zona de pé-direito?", () => levExcluirItem(ed.amb, "zonas_pd", z.id));
}
function levPadroesEditar() {
  const pd = levPadroes(), folha = (k) => (k === "porta" || k === "porta_janela" ? " (medida da folha)" : "");
  const roda = (k, rot, v, min, max) => ({ k, rot, v, zero: true, roda: { min, max, passo: 1, passos: [1, 5, 10], padrao: v ?? min } });
  levForm("Medidas padrão das aberturas (cm)", Object.entries(LEV_VAOS).flatMap(([k, n]) => [{ html: `<div class="lev-padrao-tit">${esc(n)}${folha(k)}</div>` }, roda(k + "l", `${n}: largura`, pd[k][0], 10, 600), roda(k + "h", `${n}: altura`, pd[k][1], 10, 320), ...(k === "porta" ? [] : [roda(k + "p", `${n}: peitoril`, pd[k][2], 0, 250)])]), "Salvar", (r) => {
    const novo = {}; Object.keys(LEV_VAOS).forEach((k) => { novo[k] = [r[k + "l"] || pd[k][0], r[k + "h"] || pd[k][1], k === "porta" ? 0 : r[k + "p"] ?? pd[k][2]]; }); gravar(LEV_PADROES_CHAVE, novo);
  });
}
window.addEventListener("resize", () => { if (document.getElementById("levd")) levDesPintar(); });


// Ambiente retangular (05/12/2026, Eduardo: "primeiro insere o desenho, depois eu meço"): arrasta de um canto ao oposto; o contorno nasce fechado, com as 4 paredes SEM medida (o "?" vermelho
// pede as medidas depois, como em qualquer parede). Só vale num ambiente vazio.
function levDesRetanguloBox(g) {
  const x0 = Math.round(Math.min(g.w0[0], g.w1[0])), x1 = Math.round(Math.max(g.w0[0], g.w1[0])), y0 = Math.round(Math.min(g.w0[1], g.w1[1])), y1 = Math.round(Math.max(g.w0[1], g.w1[1]));
  return { x0, y0, x1, y1, ok: x1 - x0 >= 30 && y1 - y0 >= 30 };
}
function levDesPintarRetangulo(ctx) {
  const g = ed.arrasto; if (!g || g.tipo !== "retangulo" || !g.mexeu) return;
  const b = levDesRetanguloBox(g), [ax, ay] = levDesTela(b.x0, b.y0), [bx, by] = levDesTela(b.x1, b.y1);
  ctx.save(); ctx.setLineDash([8, 6]); ctx.lineWidth = 3; ctx.strokeStyle = b.ok ? "#555" : "#B3261E"; ctx.fillStyle = "rgba(120,120,120,.10)"; ctx.fillRect(ax, ay, bx - ax, by - ay); ctx.strokeRect(ax, ay, bx - ax, by - ay); ctx.restore();
}
function levDesRetanguloSoltar(g) {
  const a = ed.amb, b = levDesRetanguloBox(g); if (a.cantos.length) return;
  if (!b.ok) { levDesPintar(); avisar("Retângulo pequeno demais: arraste de um canto ao canto oposto."); return; }
  a.cantos = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
  a.paredes = a.cantos.map(() => levNovaParede());
  levDivAoFechar(a); a.fechado = true; ed.ponta = "fim"; ed.selCanto = -1; ed.retMode = false;
  levDesMudou(g.antes); levDesEnquadrar(); levDesFerramentas(); levDesPainelCanto();
  avisar("Retângulo desenhado. Toque nos \"?\" para digitar as medidas.");
}
