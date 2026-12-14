/* Dudoo Web — Quadro (Ferramentas → Quadro). 18/10/2026, Eduardo: desenhar à mão no iPhone (dedo ou Apple Pencil) e desenhar em cima das plantas de projeto.
   O desenho é uma lista de itens NO MESMO FORMATO do Quadro do Dudoo do computador (lápis, marcador, linha, seta, retângulo, elipse, texto), em unidades lógicas
   da página (o MOTOR de desenho e a BARRA de ferramentas são do núcleo padrão: `desenho.js` = DudooDesenho, cópia de nucleo_padrao/web/desenho_web.js); cada página é mandada pelo comando `salvar_quadro_pagina`. Planta de fundo: o app só mostra uma prévia leve (pedida com `pedir_planta`); no Dudoo
   entra a planta real, na mesma posição, e o traço fica por cima. Tela inteira em branco; a barra de ferramentas abre visível e o lápis só recolhe/expande (a escolha fica lembrada). */
"use strict";

const CHAVE_QUADROS = "dudoo_web_quadros", CHAVE_SO_PENCIL = "dudoo_web_so_pencil";
const FORMATOS_QUADRO = { paisagem: [1600, 900], paisagem_a3: [1600, 1131], retrato_a3: [1131, 1600], quadrado: [1200, 1200] };
const LIMITE_COMANDO_BYTES = 380000;                 // a fila do Wix guarda cada comando num item (~500 KB); acima disso, simplifica mais
const LIMITE_HISTORICO_QUADRO = 60;

const rascunhos = () => ler(CHAVE_QUADROS, []);
const gravarRascunhos = (lista) => gravar(CHAVE_QUADROS, lista);
const novoLocalId = () => "ip-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------------------------------------------------------------- geometria (a mesma conta do Dudoo: quadro_web_service.formato_pelo_aspecto / caixa_que_cabe)
function formatoPeloAspecto(largura, altura) {
  const a = largura / Math.max(1, altura);
  if (a < 0.85) return "retrato_a3";
  if (a < 1.2) return "quadrado";
  if (a < 1.55) return "paisagem_a3";
  return "paisagem";
}
function caixaQueCabe(lp, ap, li, ai) {
  const e = Math.min(lp / Math.max(1, li), ap / Math.max(1, ai));
  const w = li * e, h = ai * e;
  return { x: (lp - w) / 2, y: (ap - h) / 2, w, h };
}
const { simplificarTraco, arred } = DudooDesenho;                  // Douglas-Peucker e arredondamento: núcleo padrão

// ---------------------------------------------------------------- IndexedDB das prévias de planta (imagens não cabem no localStorage)
const BD_PLANTAS = { nome: "dudoo_web_plantas", loja: "plantas" };
function abrirBd() {
  return new Promise((ok, erro) => {
    if (!window.indexedDB) { erro(new Error("sem IndexedDB")); return; }
    const r = indexedDB.open(BD_PLANTAS.nome, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(BD_PLANTAS.loja);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}
async function guardarPlanta(chave, imagem) {
  try { const bd = await abrirBd(); bd.transaction(BD_PLANTAS.loja, "readwrite").objectStore(BD_PLANTAS.loja).put(imagem, chave); } catch (e) { /* segue em memória */ }
  estadoQuadro.plantas[chave] = imagem;
}
async function lerPlanta(chave) {
  if (estadoQuadro.plantas[chave]) return estadoQuadro.plantas[chave];
  try {
    const bd = await abrirBd();
    const v = await new Promise((ok) => { const r = bd.transaction(BD_PLANTAS.loja).objectStore(BD_PLANTAS.loja).get(chave); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
    if (v) estadoQuadro.plantas[chave] = v;
    return v || null;
  } catch (e) { return null; }
}

const estadoQuadro = { aberto: null, pagina: 0, desenho: null, plantas: {}, imagensFundo: {}, zoom: 1, ox: 0, oy: 0, gesto: null, esperando: null, relogio: null };

// ---------------------------------------------------------------- lista (Ferramentas → Quadro)
function podarApagadosNoDudoo() {                // quadro enviado que o Dudoo não tem mais (apagado lá) sai da lista do iPhone; só com a lista do Dudoo completa e envio com mais de 10 min
  const doDudoo = estado.dados && estado.dados.quadros;
  if (!Array.isArray(doDudoo) || doDudoo.length >= 25) return;
  const ids = new Set(doDudoo.map((x) => x.local_id).filter(Boolean));
  const todos = rascunhos(), ficam = todos.filter((x) => x.tipo === "pdf" || x.pendente || ids.has(x.local_id) || (x.enviado_em && Date.now() - x.enviado_em < 600000));
  if (ficam.length !== todos.length) gravarRascunhos(ficam);
}
function horaDoQuadro(q) {                        // título antigo não tem a hora: mostra a do último salvamento
  const t = String(q.titulo || "Quadro");
  return /[0-9]{2}:[0-9]{2}/.test(t) || !q.atualizado ? t : t + " " + new Date(q.atualizado).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function rotuloProjetoQuadro(v) {                // "032-26" ou "032-26 ELLIOTT" -> "032-26 · Elliott"; vazio -> "sem projeto"
  const t = String(v || "").trim();
  if (!t) return "sem projeto";
  const p = ((estado.dados && estado.dados.projetos) || []).find((x) => x.codigo && (t === x.codigo || t.indexOf(x.codigo + " ") === 0));
  return p ? p.codigo + (p.nome ? " · " + p.nome : "") : t;
}
function telaQuadroLista() {
  podarApagadosNoDudoo();
  const lista = rascunhos().filter((x) => x.tipo !== "pdf"), doDudoo = (estado.dados && estado.dados.quadros) || [];      // revisões de PDF ficam em Ferramentas → Revisar PDF
  const cartao = (q) => `<div class="card toque" data-quadro-abrir="${esc(q.local_id)}"><div class="linha"><div class="t"><b>${esc(horaDoQuadro(q))}</b>
      <div class="p">${q.paginas.length} página(s) · ${esc(rotuloProjetoQuadro(q.projeto))} · ${q.pendente ? "ainda não enviado" : "enviado ao Dudoo"}</div></div>
      <button class="btn o peq" data-quadro-apagar="${esc(q.local_id)}">Apagar</button></div></div>`;
  return `<div class="linha" style="margin-top:6px"><h2 class="sec" style="flex:1;margin:14px 0 8px">Desenhar</h2></div>
    <div class="linha" style="gap:8px"><button class="btn" data-acao="quadro-novo" style="flex:1">+ Novo quadro</button>
    <button class="btn o" data-acao="quadro-planta" style="flex:1">+ Sobre planta</button>
    <button class="btn o" data-acao="assinatura" style="flex:1">Assinatura</button></div>
    <h2 class="sec">Meus desenhos neste iPhone · ${lista.length}</h2>${lista.map(cartao).join("") || '<div class="vazio">Nenhum desenho ainda.</div>'}
    <h2 class="sec">Quadros do Dudoo · ${doDudoo.length}</h2>
    ${doDudoo.map((q) => `<div class="card"><div class="t"><b>${esc(q.nome)}</b><div class="p">${q.paginas} página(s) · ${esc(rotuloProjetoQuadro(q.projeto))}</div></div></div>`).join("") || '<div class="vazio">Nenhum quadro no Dudoo.</div>'}
    <div class="mini" style="margin-top:6px">Aqui você cria quadros novos e desenha sobre as plantas dos projetos. Editar um quadro que já existe no computador fica pro próximo passo.</div>`;
}

function novoRascunho(opcoes) {
  const retrato = window.innerHeight > window.innerWidth;
  const q = Object.assign({ local_id: novoLocalId(), titulo: "Quadro do iPhone " + new Date().toLocaleDateString("pt-BR") + " " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), projeto: "",
    formato: retrato ? "retrato_a3" : "paisagem_a3", paginas: [{ itens: [], fundo_planta: null }], pendente: true, atualizado: new Date().toISOString() }, opcoes || {});
  const lista = rascunhos(); lista.unshift(q); gravarRascunhos(lista);
  return q;
}

function escolherPlanta() {
  const d = estado.dados, disp = d.plantas_disponiveis || {};
  const projetos = (d.projetos || []).filter((p) => (disp[p.codigo] || []).length);
  if (!projetos.length) { avisar("Nenhum projeto com planta cadastrada no Dudoo ainda."); return; }
  const optProj = projetos.map((p) => `<option value="${esc(p.codigo)}">${esc(p.codigo)} ${esc(p.nome)}</option>`).join("");
  abrirFolha("Desenhar sobre a planta", `<label class="rot">Projeto</label><select class="campo" id="pl-proj">${optProj}</select>
    <label class="rot">Pavimento</label><select class="campo" id="pl-pav"></select>
    <div class="mini">O Dudoo do computador precisa estar aberto pra mandar a planta; o desenho entra por cima da planta real no Quadro do Dudoo.</div>`, "Abrir", () => {
    const projeto = $("#pl-proj").value, pavimento = $("#pl-pav").value;
    if (!projeto || !pavimento) return false;
    const proj = projetos.find((p) => p.codigo === projeto);
    const q = novoRascunho({ titulo: `${projeto} · ${pavimento}`, projeto, paginas: [{ itens: [], fundo_planta: { projeto, pavimento } }] });
    setTimeout(() => abrirQuadro(q.local_id), 200);
    return true;
  });
  const preencher = () => { $("#pl-pav").innerHTML = (disp[$("#pl-proj").value] || []).map((n) => `<option>${esc(n)}</option>`).join(""); };
  $("#pl-proj").addEventListener("change", preencher);
  preencher();
}

// ---------------------------------------------------------------- tela de desenho
function abrirQuadro(localId) {
  const q = rascunhos().find((x) => x.local_id === localId);
  if (!q) return;
  fecharQuadro(false);
  estadoQuadro.aberto = q; estadoQuadro.pagina = 0; estadoQuadro.gesto = null;
  const tela = document.createElement("div");
  tela.id = "qd";
  tela.innerHTML = `<canvas id="qd-c"></canvas><div id="qd-dd"></div><div id="qd-aviso" hidden></div>`;
  document.body.appendChild(tela);
  document.body.classList.add("qd-aberto");
  criarDesenho();
  ligarCanvas();
  redimensionarQuadro(true);
  carregarFundoDaPagina();
  window.addEventListener("resize", aoRedimensionar);
}
function aoRedimensionar() { redimensionarQuadro(false); }

function fecharQuadro(salvar) {
  const q = estadoQuadro.aberto;
  if (q) {
    if (salvar !== false) salvarRascunho(true);
    clearInterval(estadoQuadro.relogio);
    if (estadoQuadro.desenho) estadoQuadro.desenho.cancelarEmCurso();
    window.removeEventListener("resize", aoRedimensionar);
  }
  const t = $("#qd"); if (t) t.remove();
  document.body.classList.remove("qd-aberto");
  estadoQuadro.aberto = null; estadoQuadro.esperando = null; estadoQuadro.desenho = null;
  if (q) desenhar();
}

const paginaAtual = () => estadoQuadro.aberto.paginas[estadoQuadro.pagina];
// Página de PDF (Revisar PDF, 30/10/2026): cada página tem a própria medida lógica (proporção do PDF).
const dimensoesQuadro = () => { const pg = estadoQuadro.aberto.paginas[estadoQuadro.pagina]; return (pg && pg.dim) || FORMATOS_QUADRO[estadoQuadro.aberto.formato] || FORMATOS_QUADRO.paisagem; };

function salvarRascunho(marcarPendente) {
  const q = estadoQuadro.aberto; if (!q) return;
  q.atualizado = new Date().toISOString();
  if (marcarPendente) q.pendente = true;
  const lista = rascunhos(); const i = lista.findIndex((x) => x.local_id === q.local_id);
  if (i >= 0) lista[i] = q; else lista.unshift(q);
  gravarRascunhos(lista);
}

function ligarCanvas() {
  const c = $("#qd-c");
  c.style.touchAction = "none";
  const d = () => estadoQuadro.desenho;
  c.addEventListener("pointerdown", (e) => d() && d().ponteiroBaixo(e));
  c.addEventListener("pointermove", (e) => d() && d().ponteiroMove(e));
  c.addEventListener("pointerup", (e) => d() && d().ponteiroCima(e));
  c.addEventListener("pointercancel", (e) => d() && d().ponteiroCima(e));
  c.addEventListener("wheel", (e) => { e.preventDefault(); zoomEm(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
}

// Motor + barra do núcleo (desenho.js). O Quadro só diz onde estão os itens (itens da página atual), como converter toque em ponto da página e o que fazer no gesto de 2 dedos.
function criarDesenho() {
  const eq = estadoQuadro;
  eq.desenho = DudooDesenho.criar({
    itens: () => paginaAtual().itens, definirItens: (nova) => { paginaAtual().itens = nova; },
    paraLogico: (cx, cy) => paraPagina(cx, cy), zoom: () => eq.zoom, zoomBase: () => eq.zoomBase || 1,
    repintar: pintarQuadro, aoMudar: () => salvarRascunho(true),
    soPencil: ler(CHAVE_SO_PENCIL, false), aoMudarSoPencil: (v) => gravar(CHAVE_SO_PENCIL, v),
    pedirTexto: (x, y, colocar) => {
      abrirFolha("Texto", `<textarea class="campo" id="qd-texto" style="min-height:120px" placeholder="Escreva e toque em Colocar"></textarea>`, "Colocar", () => colocar($("#qd-texto").value || ""));
      setTimeout(() => { const t = $("#qd-texto"); if (t) t.focus(); }, 80);
    },
    gesto: (fase, dois) => {                                                               // 2 dedos: mover e ampliar a página
      if (fase === "inicio") { eq.gesto = { d0: Math.hypot(dois[0].x - dois[1].x, dois[0].y - dois[1].y) || 1, cx0: (dois[0].x + dois[1].x) / 2, cy0: (dois[0].y + dois[1].y) / 2, z0: eq.zoom, ox0: eq.ox, oy0: eq.oy }; return; }
      if (fase === "fim") { eq.gesto = null; return; }
      const g = eq.gesto; if (!g) return;
      const d = Math.hypot(dois[0].x - dois[1].x, dois[0].y - dois[1].y) || 1, cx = (dois[0].x + dois[1].x) / 2, cy = (dois[0].y + dois[1].y) / 2;
      const base = eq.zoomBase || 1, novo = Math.max(base * 0.5, Math.min(base * 8, g.z0 * d / g.d0)), f = novo / g.z0;
      eq.zoom = novo; eq.ox = cx - (g.cx0 - g.ox0) * f; eq.oy = cy - (g.cy0 - g.oy0) * f;
      pintarQuadro();
    },
  });
  eq.desenho.montarBarra($("#qd-dd"), { acoes: () => '<button class="dd-b" data-qd-acao="ajustar" aria-label="Ajustar à tela" title="Ajustar à tela">⤢</button>', depois: barraExtras });
}

function redimensionarQuadro(ajustar) {
  const c = $("#qd-c"); if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(window.innerWidth * dpr); c.height = Math.round(window.innerHeight * dpr);
  c.style.width = window.innerWidth + "px"; c.style.height = window.innerHeight + "px";
  if (ajustar) ajustarVista();
  pintarQuadro();
}
function ajustarVista() {
  const [w, h] = dimensoesQuadro(), margem = 6;
  const z = Math.min((window.innerWidth - 2 * margem) / w, (window.innerHeight - 2 * margem) / h);
  estadoQuadro.zoom = z; estadoQuadro.ox = (window.innerWidth - w * z) / 2; estadoQuadro.oy = (window.innerHeight - h * z) / 2;
  estadoQuadro.zoomBase = z;
}
const paraTela = (x, y) => [estadoQuadro.ox + x * estadoQuadro.zoom, estadoQuadro.oy + y * estadoQuadro.zoom];
const paraPagina = (px, py) => [(px - estadoQuadro.ox) / estadoQuadro.zoom, (py - estadoQuadro.oy) / estadoQuadro.zoom];
function zoomEm(px, py, fator) {
  const base = estadoQuadro.zoomBase || 1, novo = Math.max(base * 0.5, Math.min(base * 8, estadoQuadro.zoom * fator)), f = novo / estadoQuadro.zoom;
  estadoQuadro.ox = px - (px - estadoQuadro.ox) * f; estadoQuadro.oy = py - (py - estadoQuadro.oy) * f; estadoQuadro.zoom = novo;
  pintarQuadro();
}

// ---------------------------------------------------------------- pintura
function pintarQuadro() {
  const c = $("#qd-c"); if (!c || !estadoQuadro.aberto) return;
  const dpr = window.devicePixelRatio || 1, g = c.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--qd-fora").trim() || "#E4E2DC";
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const [w, h] = dimensoesQuadro(), z = estadoQuadro.zoom;
  g.save();
  g.translate(estadoQuadro.ox, estadoQuadro.oy); g.scale(z, z);
  g.fillStyle = "#FFFFFF"; g.shadowColor = "rgba(0,0,0,.18)"; g.shadowBlur = 10 / z; g.fillRect(0, 0, w, h); g.shadowBlur = 0;
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const fundo = estadoQuadro.imagensFundo[estadoQuadro.pagina];
  if (fundo) { const b = caixaQueCabe(w, h, fundo.naturalWidth, fundo.naturalHeight); g.drawImage(fundo, b.x, b.y, b.w, b.h); }
  if (estadoQuadro.desenho) estadoQuadro.desenho.pintar(g);
  g.restore();
}

// ---------------------------------------------------------------- o que o Quadro acrescenta à barra do núcleo (páginas, só Pencil, enviar, fechar)
function barraExtras() {
  const eq = estadoQuadro, n = eq.aberto.paginas.length, pdf = eq.aberto.tipo === "pdf", so = eq.desenho && eq.desenho.soPencil;
  return `<div class="dd-pag"><button class="dd-b" data-qd-acao="pag-menos" aria-label="Página anterior">‹</button><span>${eq.pagina + 1}/${n}</span><button class="dd-b" data-qd-acao="pag-mais" aria-label="Próxima página">›</button></div>
    ${pdf ? "" : '<button class="dd-b" data-qd-acao="pag-nova" aria-label="Nova página">＋</button>'}
    <button class="dd-b${so ? " on" : ""}" data-qd-acao="so-pencil" aria-label="Só Apple Pencil" title="Só Apple Pencil">${DudooDesenho.ICONES.soPencil}</button><hr>
    <button class="dd-b ok" data-qd-acao="enviar" aria-label="${pdf ? "Salvar como A revisar" : "Salvar e enviar ao Dudoo"}">✓</button><button class="dd-b" data-qd-acao="sair" aria-label="Fechar">✕</button>`;
}
function avisoQuadro(texto, ms) {
  const a = $("#qd-aviso"); if (!a) return;
  a.textContent = texto; a.hidden = false; clearTimeout(avisoQuadro.t);
  if (ms) avisoQuadro.t = setTimeout(() => { a.hidden = true; }, ms);
}
document.addEventListener("click", (e) => {
  const eq = estadoQuadro; if (!eq.aberto) return;
  const a = e.target.closest("[data-qd-acao]"); if (!a) return;
  const acao = a.dataset.qdAcao;
  if (acao === "ajustar") { ajustarVista(); pintarQuadro(); }
  else if (acao === "pag-menos" && eq.pagina > 0) { mudarPagina(eq.pagina - 1); }
  else if (acao === "pag-mais" && eq.pagina < eq.aberto.paginas.length - 1) { mudarPagina(eq.pagina + 1); }
  else if (acao === "pag-nova") { eq.aberto.paginas.push({ itens: [], fundo_planta: null }); salvarRascunho(true); mudarPagina(eq.aberto.paginas.length - 1); }
  else if (acao === "so-pencil") { eq.desenho.definirSoPencil(!eq.desenho.soPencil); avisoQuadro(eq.desenho.soPencil ? "Só o Apple Pencil desenha (dedo só move e amplia)." : "Dedo e Pencil desenham.", 2200); }
  else if (acao === "enviar") { if (eq.aberto.tipo === "pdf" && typeof salvarRevisaoPdf === "function") salvarRevisaoPdf(); else enviarQuadro(); }
  else if (acao === "sair") { fecharQuadro(true); }
});
function mudarPagina(i) {
  const eq = estadoQuadro;
  eq.pagina = i; eq.desenho.reiniciarHistorico();
  if (paginaAtual().dim) ajustarVista();                                    // PDF: cada página tem sua proporção
  carregarFundoDaPagina();
  eq.desenho.renderizarBarra(); pintarQuadro();
}

// ---------------------------------------------------------------- planta de fundo (prévia leve; no Dudoo entra a real)
async function carregarFundoDaPagina() {
  const eq = estadoQuadro, i = eq.pagina, pg = paginaAtual();
  delete eq.imagensFundo[i];
  clearInterval(eq.relogio); eq.esperando = null;
  if (pg.fundo_pdf !== undefined && typeof carregarFundoPdf === "function") { pintarQuadro(); carregarFundoPdf(i, pg); return; }          // PDF renderizado de fundo (revisao.js)
  if (!pg.fundo_planta) { pintarQuadro(); return; }
  const chave = `${pg.fundo_planta.projeto}|${pg.fundo_planta.pavimento}`;
  let url = await lerPlanta(chave);
  if (!url) {
    eq.esperando = chave;
    comando("pedir_planta", { projeto: pg.fundo_planta.projeto, pavimento: pg.fundo_planta.pavimento });
    avisoQuadro("Pedindo a planta ao Dudoo… (o Dudoo do computador precisa estar aberto)");
    eq.relogio = setInterval(async () => {                                              // a prévia chega na próxima foto do Dudoo
      await carregar(true);
      const v = await lerPlanta(chave);
      if (v) { clearInterval(eq.relogio); eq.esperando = null; usarImagemFundo(i, v); avisoQuadro("Planta recebida.", 1800); }
    }, 8000);
    pintarQuadro();
    return;
  }
  usarImagemFundo(i, url);
}
function usarImagemFundo(i, url) {
  const img = new Image();
  img.onload = () => { estadoQuadro.imagensFundo[i] = img; pintarQuadro(); };
  img.src = url;
}
// Chamado a cada foto nova do Dudoo: guarda as prévias de planta pedidas e avisa que chegaram (o Dudoo as tira da foto).
async function processarPlantasRecebidas(d) {
  for (const p of (d && d.plantas_pedidas) || []) {
    if (!p || !p.imagem) continue;
    await guardarPlanta(`${p.projeto}|${p.pavimento}`, p.imagem);
    comando("planta_recebida", { projeto: p.projeto, pavimento: p.pavimento });
  }
}

// ---------------------------------------------------------------- envio ao Dudoo (uma página por comando)
function suavizarTraco(p) {                    // média móvel de 3 pontos (tira o serrilhado) + curva Catmull-Rom entre as amostras (traço rápido tem poucos pontos)
  if (p.length < 3) return p;
  const m = p.length < 5 ? p : p.map((q, i) => (i === 0 || i === p.length - 1) ? q : [(p[i - 1][0] + q[0] + p[i + 1][0]) / 3, (p[i - 1][1] + q[1] + p[i + 1][1]) / 3]);
  const r = [m[0]];
  for (let i = 0; i < m.length - 1; i++) {
    const p0 = m[Math.max(0, i - 1)], p1 = m[i], p2 = m[i + 1], p3 = m[Math.min(m.length - 1, i + 2)];
    const passos = Math.min(12, Math.floor(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 4));
    for (let k = 1; k <= passos; k++) {
      const t = k / (passos + 1), t2 = t * t, t3 = t2 * t;
      r.push([0, 1].map((e) => 0.5 * ((2 * p1[e]) + (-p0[e] + p2[e]) * t + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * t2 + (-p0[e] + 3 * p1[e] - 3 * p2[e] + p3[e]) * t3)));
    }
    r.push(p2);
  }
  return r;
}
function itensDaPagina(pg, tolerancia) {
  return pg.itens.map((it) => ((it.tipo === "lapis" || it.tipo === "marcador") ? Object.assign({}, it, { pontos: simplificarTraco(suavizarTraco(it.pontos), tolerancia).map((p) => [arred(p[0]), arred(p[1])]) }) : it));
}
function enviarQuadro() {
  const q = estadoQuadro.aberto; if (!q) return;
  salvarRascunho(false);
  let enviados = 0;
  q.paginas.forEach((pg, indice) => {
    if (!pg.itens.length && !pg.fundo_planta && indice > 0) return;
    let itens = itensDaPagina(pg, 0.4), carga;
    for (let tol = 0.4; tol <= 6; tol *= 1.7) {                                        // simplifica mais até o comando caber
      itens = itensDaPagina(pg, tol);
      carga = { local_id: q.local_id, titulo: q.titulo, projeto: q.projeto, formato: q.formato, indice, itens, fundo_planta: pg.fundo_planta || null };
      if (JSON.stringify(carga).length <= LIMITE_COMANDO_BYTES) break;
    }
    comando("salvar_quadro_pagina", carga);
    enviados++;
  });
  q.pendente = false; q.enviado_em = Date.now(); salvarRascunho(false);
  avisar(enviados ? "Quadro enviado. O Dudoo guarda quando estiver aberto." : "Nada pra enviar ainda.");
  fecharQuadro(false);
}


// ---------------------------------------------------------------- Assinatura do escritório (14/12/2026, Eduardo: a assinatura feita no quadro saía serrilhada)
// Tela cheia só pra assinar: a precisão do iPad (pixel inteiro de tela) rende muito mais que numa folha A3 inteira. O resultado é um PNG transparente, recortado
// no traço, que o Dudoo guarda como a assinatura do escritório (carimbo do contrato aceito).
function abrirAssinatura() {
  if (document.getElementById("assinatura-tela")) return;
  const tela = document.createElement("div");
  tela.id = "assinatura-tela";
  tela.style.cssText = "position:fixed;inset:0;z-index:9999;background:#fff;display:flex;flex-direction:column;touch-action:none";
  tela.innerHTML = '<div style="display:flex;gap:8px;padding:10px;align-items:center;background:#f4f2ec"><b style="flex:1;color:#141412">Assinatura do escritório: <span id="as-dica">deite o aparelho e assine ocupando a tela</span></b>'
    + '<button class="btn o peq" id="as-limpar" style="color:#141412;border-color:#141412;background:#fff">Limpar</button><button class="btn o peq" id="as-cancelar" style="color:#141412;border-color:#141412;background:#fff">Cancelar</button><button class="btn peq" id="as-enviar" style="color:#fff;background:#141412">Enviar ao Dudoo</button></div>'
    + '<canvas id="as-canvas" style="flex:1;width:100%;touch-action:none"></canvas>';
  document.body.appendChild(tela);
  const c = tela.querySelector("#as-canvas"), g = c.getContext("2d"), tracos = [];
  let atual = null, usouPencil = false;
  const ajustar = () => { const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); repintar(); };
  const curva = (ctx, p, k) => {                                   // curva suave passando pelos pontos (k = escala)
    ctx.beginPath(); ctx.moveTo(p[0][0] * k, p[0][1] * k);
    if (p.length < 3) { p.forEach((q) => ctx.lineTo(q[0] * k, q[1] * k)); }
    else { for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0] * k, p[i][1] * k, (p[i][0] + p[i + 1][0]) / 2 * k, (p[i][1] + p[i + 1][1]) / 2 * k); ctx.lineTo(p[p.length - 1][0] * k, p[p.length - 1][1] * k); }
    ctx.stroke();
  };
  const riscar = (ctx, k, largura) => {
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#141412"; ctx.lineWidth = largura;
    tracos.forEach((t) => { if (t.length === 1) { ctx.beginPath(); ctx.arc(t[0][0] * k, t[0][1] * k, largura / 2, 0, 6.2832); ctx.fillStyle = "#141412"; ctx.fill(); } else curva(ctx, t, k); });
  };
  function repintar() {
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    riscar(g, 1, 3);
  }
  const ponto = (ev) => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  c.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "pen") usouPencil = true;
    if (e.pointerType === "touch" && usouPencil) return;           // palma da mão
    c.setPointerCapture(e.pointerId); atual = [ponto(e)]; tracos.push(atual); repintar();
  });
  c.addEventListener("pointermove", (e) => {
    if (!atual) return;
    for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) { const p = ponto(ev), u = atual[atual.length - 1]; if (Math.hypot(p[0] - u[0], p[1] - u[1]) >= 0.4) atual.push(p); }
    repintar();
  });
  const soltar = () => { atual = null; };
  c.addEventListener("pointerup", soltar); c.addEventListener("pointercancel", soltar);
  window.addEventListener("resize", ajustar);
  const fechar = () => { window.removeEventListener("resize", ajustar); tela.remove(); };
  tela.querySelector("#as-limpar").onclick = () => { tracos.length = 0; repintar(); };
  tela.querySelector("#as-cancelar").onclick = fechar;
  tela.querySelector("#as-enviar").onclick = () => {
    if (!tracos.length) { avisar("Assine na tela primeiro."); return; }
    const suaves = tracos.map((t) => suavizarTraco(t)), xs = suaves.flat().map((p) => p[0]), ys = suaves.flat().map((p) => p[1]);
    const x0 = Math.min(...xs) - 8, y0 = Math.min(...ys) - 8, larg = Math.max(...xs) - x0 + 8, alt = Math.max(...ys) - y0 + 8;
    let escala = Math.min(3, 1400 / Math.max(larg, alt)), png = "";
    for (let tent = 0; tent < 5; tent++) {                         // reduz até o comando caber no limite da fila
      const o = document.createElement("canvas"); o.width = Math.max(1, Math.round(larg * escala)); o.height = Math.max(1, Math.round(alt * escala));
      const og = o.getContext("2d"), original = tracos.slice();
      tracos.length = 0; suaves.forEach((t) => tracos.push(t.map((p) => [p[0] - x0, p[1] - y0])));
      riscar(og, escala, 3 * escala);
      tracos.length = 0; original.forEach((t) => tracos.push(t));
      png = o.toDataURL("image/png");
      if (png.length <= 300000) break;
      escala *= 0.7;
    }
    if (png.length > 300000) { avisar("A assinatura ficou grande demais; assine com menos voltas."); return; }
    comando("assinatura_escritorio", { imagem: png }, null);
    avisar("Assinatura enviada. O Dudoo guarda quando estiver aberto.");
    fechar();
  };
  const dica = () => { const d = tela.querySelector("#as-dica"); if (d) d.textContent = window.innerHeight > window.innerWidth ? "deite o aparelho (horizontal) e assine ocupando a tela" : "assine ocupando a tela"; };
  window.addEventListener("resize", dica); dica();
  setTimeout(ajustar, 0);
}
