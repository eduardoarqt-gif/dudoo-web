// Planta do cliente como fundo do desenho (05/12/2026): imagem (foto/captura da planta) calibrada por 2 pontos e esmaecida atrás do desenho para decalcar.
// A imagem fica no aparelho (IndexedDB, mesma base das fotos); no desenho vai a calibração (`amb.fundo`: x,y do centro em cm, esc cm/pixel, rot, larg, alt, visivel) e `img`, a identidade da imagem.
// Desde 07/12/2026 uma cópia reduzida vai ao Dudoo pelo canal das fotos (`fundo_imagem`), só quando a imagem muda, e o aparelho que não a tem baixa só ao abrir o ambiente (`pedir_fundo` com `img`).
// PDF: o iPad não desenha PDF sem biblioteca; mande a página do PDF como imagem (captura de tela ou "Salvar como imagem").
const levFundoChave = () => "fundo:" + lev.proj.id + ":" + ed.orig.id;
const levFundoNovaId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const LEV_FUNDO_PESO = 270000;                                            // a cópia que viaja: no máximo ~200 KB (texto base64)
function levFundoReduzir(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      let saida = "";
      for (const [lado, q] of [[1600, 0.72], [1400, 0.65], [1200, 0.58], [1000, 0.5], [800, 0.45]]) {
        const m = Math.min(1, lado / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * m); cv.height = Math.round(im.height * m);
        cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); saida = cv.toDataURL("image/jpeg", q); cv.width = 0; cv.height = 0;
        if (saida.length <= LEV_FUNDO_PESO) break;
      }
      res(saida);
    };
    im.onerror = rej; im.src = url;
  });
}
function levFundoMarcarEnvio(chave, ambiente, img) {
  if (!lev.local) return;
  lev.local.fundosPend = (lev.local.fundosPend || []).filter((x) => x.chave !== chave).concat([{ chave, ambiente, img }]); levGravar(); levFundosSoltar();
}
let levFundosSoltando = false;
async function levFundosSoltar() {                                        // igual às fotos: só entra na fila de comandos quando há internet, para não encher o armazenamento
  if (levFundosSoltando || !lev.proj || !lev.local || !navigator.onLine) return;
  levFundosSoltando = true;
  try {
    for (const m of (lev.local.fundosPend || []).slice()) {
      const url = await levFotoLer(m.chave), marca = await levFotoLer(m.chave + ":img");
      if (url && marca === m.img) { comando("fundo_imagem", { projeto: lev.proj.codigo, ambiente: m.ambiente, img: m.img, imagem: await levFundoReduzir(url) }, null); if (!(await filaGuardada())) break; await levFotoGuardar(m.chave + ":env", m.img); }
      lev.local.fundosPend = (lev.local.fundosPend || []).filter((x) => !(x.chave === m.chave && x.img === m.img)); levGravar();
    }
  } catch (e) { /* tenta de novo na próxima abertura */ } finally { levFundosSoltando = false; }
}
function levFundoEsperar() {                                             // o computador responde na foto seguinte: confere algumas vezes enquanto o editor está aberto
  clearInterval(lev.fundoRelogio); let n = 0;
  lev.fundoRelogio = setInterval(async () => { if (++n > 30 || !document.getElementById("levd")) { clearInterval(lev.fundoRelogio); return; } try { await carregar(true); } catch (e) { /* tenta de novo */ } }, 8000);
}
function levFundoBaixar() {                                              // só do ambiente aberto, uma vez por abertura
  const f = ed.amb.fundo, ach = levAchar(ed.orig.id), marca = ed.orig.id + "|" + (f && f.img);
  if (!f || !f.img || !ach || ed.fundoPedido === marca || !navigator.onLine) return;
  ed.fundoPedido = marca;
  comando("pedir_fundo", { projeto: lev.proj.codigo, pavimento: ach.pav.nome, ambiente: ed.orig.id, img: f.img });
  avisar("Baixando a planta de fundo deste ambiente (o Dudoo do computador precisa estar aberto)."); levFundoEsperar();
}
function levFundoCarregar() {                                            // lê a imagem (e as paredes em vetor, se vieram) guardadas, uma vez por abertura do editor
  const a = ed.amb; if (!a || !a.fundo || !lev.proj) return;
  const chave = levFundoChave();
  if (ed.fundoImg && a.fundo.img && ed.fundoDe && ed.fundoDe !== chave + "|" + a.fundo.img) { ed.fundoImg = null; ed.fundoVet = null; }      // trocou a imagem (desfazer, outro aparelho)
  if (ed.fundoImg || ed.fundoCarregando || ler(levFundoChavePend(), {})[lev.proj.id + ":" + ed.orig.id]) return;
  ed.fundoCarregando = true;
  Promise.all(["", ":img", ":vetor", ":env"].map((s) => levFotoLer(chave + s))).then(([url, marca, vet, env]) => {
    ed.fundoCarregando = false;
    const f = ed.amb && ed.amb.fundo; if (!f || levFundoChave() !== chave) return;
    if (!url || (f.img && marca !== f.img)) { levFundoBaixar(); return; }
    const id = f.img || marca || levFundoNovaId();
    if (!f.img) { f.img = id; levDesGuardar(); levDesSincronizarRascunho(); }                // planta guardada antes de 07/12/2026: ganha identidade e vai ao Dudoo
    (marca === id ? Promise.resolve() : levFotoGuardar(chave + ":img", id)).then(() => { if (env !== id) levFundoMarcarEnvio(chave, ed.orig.id, id); });
    try { ed.fundoVet = vet ? JSON.parse(vet) : null; } catch (e) { ed.fundoVet = null; }
    const im = new Image(); im.onload = () => { ed.fundoImg = im; ed.fundoDe = chave + "|" + id; levDesPintar(); }; im.src = url;
  });
}
function levFundoPintar(ctx) {
  const f = ed.amb.fundo; if (!f) return; levFundoCarregar();
  if (!ed.fundoImg || f.visivel === false) return;
  const [cx, cy] = levDesTela(f.x, f.y), vet = ed.fundoVet && ed.fundoVet.length && ed.fundoModo !== "imagem";
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.rot || 0); ctx.scale(f.esc * ed.esc, f.esc * ed.esc);
  if (vet) {                                                              // paredes da planta oficial em VETOR (nítidas em qualquer zoom), sem o ruído da imagem
    ctx.globalAlpha = 0.9; ctx.strokeStyle = "#5C6670"; ctx.lineWidth = 1.4 / (f.esc * ed.esc); ctx.lineCap = "round"; ctx.beginPath();
    for (const t of ed.fundoVet) { ctx.moveTo(t[0] - f.larg / 2, t[1] - f.alt / 2); ctx.lineTo(t[2] - f.larg / 2, t[3] - f.alt / 2); }
    ctx.stroke();
  } else { ctx.globalAlpha = 0.45; ctx.drawImage(ed.fundoImg, -f.larg / 2, -f.alt / 2, f.larg, f.alt); }
  ctx.restore();
  levFundoPintarCotas(ctx);
  (ed.fundoCal && ed.fundoCal.pts || []).forEach((p, i) => { const [x, y] = levDesTela(p[0], p[1]); ctx.save(); ctx.fillStyle = "#B3261E"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "700 11px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(i ? "B" : "A", x, y); ctx.restore(); });
}
// Medidas da PLANTA OFICIAL sobre o fundo (16/12/2026): o contorno do ambiente na planta (em pixels da imagem, `f.contorno`) vira cotas em cm (distância x cm por pixel), dentro do ambiente,
// em marrom e com um "p" na frente, para o Eduardo conferir com a obra e digitar as medidas reais. Só existem quando a planta veio recortada em volta do ambiente (com contorno).
function levFundoCotasDaPlanta(f) {
  const c = f && f.contorno; if (!c || c.length < 3 || !f.esc) return [];
  const rot = f.rot || 0, co = Math.cos(rot), si = Math.sin(rot);
  const mundo = c.map((p) => { const dx = (p[0] - f.larg / 2) * f.esc, dy = (p[1] - f.alt / 2) * f.esc; return [f.x + dx * co - dy * si, f.y + dx * si + dy * co]; });
  const cx = mundo.reduce((s, p) => s + p[0], 0) / mundo.length, cy = mundo.reduce((s, p) => s + p[1], 0) / mundo.length;
  return c.map((p, i) => { const q = c[(i + 1) % c.length], a = mundo[i], b = mundo[(i + 1) % mundo.length]; return { cm: Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) * f.esc), meio: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], centro: [cx, cy] }; }).filter((x) => x.cm >= 10);
}
function levFundoPintarCotas(ctx) {
  const f = ed.amb.fundo; if (!f || f.visivel === false || !ed.fundoImg) return;
  ctx.save(); ctx.font = "700 11px Jost, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  levFundoCotasDaPlanta(f).forEach((k) => {
    const [x, y] = levDesTela(...k.meio), [cx, cy] = levDesTela(...k.centro), d = Math.hypot(cx - x, cy - y) || 1, tx = x + (cx - x) / d * 16, ty = y + (cy - y) / d * 16, t = "p " + levFmt(k.cm), w = ctx.measureText(t).width + 8;
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(tx - w / 2, ty - 8, w, 16); ctx.fillStyle = "#8A6D3B"; ctx.fillText(t, tx, ty);
  });
  ctx.restore();
}
function levFundoEscolher() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
  inp.onchange = () => {
    const arq = inp.files && inp.files[0]; if (!arq) return;
    if (/pdf/i.test(arq.type) || /\.pdf$/i.test(arq.name)) { avisar("PDF: use o botão Planta oficial (o Dudoo do computador converte) ou escolha uma imagem da planta."); return; }
    const url = URL.createObjectURL(arq), im = new Image();
    im.onload = () => {
      const m = Math.min(1, 2200 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * m); cv.height = Math.round(im.height * m);
      cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      const dataUrl = cv.toDataURL("image/jpeg", 0.82), r = document.getElementById("levd-cv").getBoundingClientRect(), centro = levDesMundo(r.left + r.width / 2, r.top + r.height / 2);
      const chave = levFundoChave(), id = levFundoNovaId(), ambiente = ed.orig.id;
      ed.fundoCarregando = true;
      Promise.all([levFotoGuardar(chave, dataUrl), levFotoGuardar(chave + ":img", id), levFotoGuardar(chave + ":vetor", "")]).then(() => {
        const antes = levDesSnap(), vis = 0.8 * r.width / ed.esc;           // começa ocupando ~80% da largura da tela
        ed.fundoCarregando = false; ed.fundoVet = null; ed.fundoDe = chave + "|" + id;
        ed.fundoImg = new Image(); ed.fundoImg.onload = () => levDesPintar(); ed.fundoImg.src = dataUrl;
        ed.amb.fundo = { x: Math.round(centro[0]), y: Math.round(centro[1]), esc: vis / cv.width, rot: 0, larg: cv.width, alt: cv.height, img: id, visivel: true, nome: arq.name.slice(0, 60) };
        levDesMudou(antes); levFundoMarcarEnvio(chave, ambiente, id); avisar("Agora toque em Calibrar e marque dois pontos de uma medida conhecida da planta.");
      });
    };
    im.onerror = () => { URL.revokeObjectURL(url); avisar("Não consegui abrir essa imagem."); };
    im.src = url;
  };
  inp.click();
}
function levFundoAjusteEscala(f, A, B, D) {                              // calibrar = só escala, em torno do ponto A; devolve esc/x/y (sem rot)
  const k = D / Math.hypot(B[0] - A[0], B[1] - A[1]);
  return { esc: f.esc * k, x: Math.round(A[0] + (f.x - A[0]) * k), y: Math.round(A[1] + (f.y - A[1]) * k) };
}
function levFundoCalibrar() {
  if (!ed.amb.fundo) { avisar("Escolha a imagem da planta primeiro."); return; }
  ed.fundoCal = { pts: [] }; levDesPintar(); avisar("Toque o ponto A (uma medida conhecida da planta do cliente, ex.: uma parede com cota).");
}
function levFundoToque(w) {
  if (!ed.fundoCal) { if (!ed.amb.fundo) levFundoEscolher(); return; }
  ed.fundoCal.pts.push([w[0], w[1]]); levDesPintar();
  if (ed.fundoCal.pts.length === 1) { avisar("Agora o ponto B."); return; }
  const [A, B] = ed.fundoCal.pts, dw = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (dw < 1) { ed.fundoCal = null; levDesPintar(); avisar("Os dois pontos ficaram no mesmo lugar."); return; }
  levForm("Calibrar a planta de fundo", [{ k: "d", rot: "Distância real entre A e B (cm)", v: "", roda: { min: 1, max: 5000, passo: 1, passos: [1, 10, 50, 100], padrao: 300, recolhida: true } }], "Calibrar", (r) => {
    const D = r.d; ed.fundoCal = null; if (!(D > 0)) { levDesPintar(); return; }
    const antes = levDesSnap(), f = ed.amb.fundo;
    Object.assign(f, levFundoAjusteEscala(f, A, B, D));                                                         // SÓ escala (em torno de A): a rotação nunca muda
    levDesMudou(antes); avisar("Planta calibrada. Na ferramenta Fundo, arraste para encaixar o desenho por cima.");
  });
}
function levFundoDown(w) {                                               // arrastar o fundo (ferramenta Fundo, sem calibração em andamento)
  const f = ed.amb.fundo; if (!f || ed.fundoCal) return false;
  ed.arrasto = { tipo: "fundomover", dx: f.x - w[0], dy: f.y - w[1], antes: levDesSnap(), mexeu: false }; return true;
}
function levFundoMover(g, w) { const f = ed.amb.fundo; if (!f) return; f.x = Math.round(w[0] + g.dx); f.y = Math.round(w[1] + g.dy); levDesPintar(); }
function levFundoAcao(acao) {
  const a = ed.amb;
  if (acao === "fundooficial") levFundoPedirOficial();
  else if (acao === "fundocontorno") levFundoContorno();
  else if (acao === "fundoescolher") levFundoEscolher();
  else if (acao === "fundocal") levFundoCalibrar();
  else if (!a.fundo) avisar("Escolha a imagem da planta primeiro.");
  else if (acao === "fundomodo") { ed.fundoModo = ed.fundoModo === "imagem" ? "" : "imagem"; levDesPintar(); levDesFerramentas(); }
  else if (acao === "fundovis") { const antes = levDesSnap(); a.fundo.visivel = a.fundo.visivel === false; levDesMudou(antes); }
  else if (acao === "fundogiro") levForm("Girar a planta de fundo", [{ k: "g", rot: "Giro adicional (graus, sentido horário)", v: 0, num: true }], "Girar", (r) => { const antes = levDesSnap(); a.fundo.rot = (a.fundo.rot || 0) + (r.g || 0) * Math.PI / 180; levDesMudou(antes); });
  else if (acao === "fundozerar") { const antes = levDesSnap(); a.fundo.rot = 0; levDesMudou(antes); avisar("Giro da planta zerado."); }
  else if (acao === "fundoremover") { if (!confirm("Tirar a planta de fundo deste desenho?")) return; const antes = levDesSnap(); delete a.fundo; ed.fundoImg = null; ed.fundoVet = null; ed.fundoCal = null; levFotoApagarLocalFundo(); levDesMudou(antes); }
}
function levFundoRemoverChave() { return levFundoChave(); }
async function levFotoApagarLocalFundo() { try { const db = await levFotosDb(); const os = db.transaction("f", "readwrite").objectStore("f"); ["", ":vetor", ":img", ":env"].forEach((s) => os.delete(levFundoRemoverChave() + s)); } catch (e) { /* sem IndexedDB: nada a limpar */ } }
function levFundoBotoes() {
  const b = (acao, rot, dica) => `<button class="btn o peq" data-levd="${acao}" title="${dica}">${rot}</button>`;
  return b("fundooficial", "Planta oficial", "Pede ao Dudoo a planta oficial do projeto, recortada neste ambiente e já na escala real (o Dudoo do computador precisa estar aberto)")
    + (ed.amb.fundo && ed.amb.fundo.contorno && !ed.amb.cantos.length ? b("fundocontorno", "Desenhar pelo contorno", "Traça as paredes seguindo o contorno do ambiente na planta oficial; as medidas você digita depois") : "")
    + b("fundoescolher", ed.amb.fundo ? "Trocar imagem" : "Escolher imagem", "Foto ou captura da planta do cliente") + b("fundocal", "Calibrar (2 pontos)", "Marque dois pontos de uma medida conhecida da planta e digite a distância real")
    + (ed.amb.fundo && ed.fundoVet && ed.fundoVet.length ? b("fundomodo", ed.fundoModo === "imagem" ? "Ver paredes (vetor)" : "Ver imagem", "Alterna entre as paredes da planta oficial em vetor (nítidas) e a imagem inteira da planta") : "")
    + (ed.amb.fundo ? b("fundovis", ed.amb.fundo.visivel === false ? "Mostrar" : "Ocultar", "Liga/desliga a planta de fundo") + b("fundogiro", "Girar", "Gira a planta de fundo") + ((ed.amb.fundo.rot || 0) ? b("fundozerar", "Zerar giro", "Volta a planta de fundo para sem giro") : "") + b("fundoremover", "Remover", "Tira a planta de fundo deste desenho") : "");
}


// ------------------------------------------------------------------ Planta oficial como fundo (05/12/2026): o Dudoo do computador corta a planta oficial do pavimento em volta do ambiente e manda já na escala real
const levFundoChavePend = () => "dudoo_lev_fundo_pend";
// Cada planta recebida vale UMA vez (16/12/2026): enquanto o Dudoo ainda manda a mesma planta (o `fundo_recebido` demora a chegar), ela não é regravada, não reaparece o aviso e o encaixe que o Eduardo arrastou não volta ao lugar.
const levFundoChaveVistos = () => "dudoo_lev_fundo_vistos";
const levFundoAssinatura = (p) => [p.largura, p.altura, p.cm_por_px, String(p.img || p.imagem || "").length, String(p.img || p.imagem || "").slice(-48)].join("|");
function levFundoJaVisto(chave, p) { return ler(levFundoChaveVistos(), {})[chave] === levFundoAssinatura(p); }
function levFundoMarcarVisto(chave, p) { const v = ler(levFundoChaveVistos(), {}); v[chave] = levFundoAssinatura(p); gravar(levFundoChaveVistos(), v); }
function levFundoEsquecerVisto(chave) { const v = ler(levFundoChaveVistos(), {}); if (v[chave] !== undefined) { delete v[chave]; gravar(levFundoChaveVistos(), v); } }
async function levFundoPedirOficial() {
  const f = levAchar(ed.orig.id); if (!f) return;
  if (await levFundoUsarCache()) return;                                  // já baixada para a obra: aplica na hora, sem internet e sem o Dudoo do computador
  if (!navigator.onLine) { avisar("Sem internet agora: peça a planta quando estiver online."); return; }
  levFundoEsquecerVisto(lev.proj.id + ":" + ed.orig.id);                  // pedido novo: a planta que chegar agora é nova e vale de novo
  comando("pedir_fundo", { projeto: lev.proj.codigo, pavimento: f.pav.nome, ambiente: ed.orig.id, amb_id: ed.orig.amb_id || "" });
  avisar("Pedi a planta ao Dudoo (o computador precisa estar aberto). Ela aparece aqui sozinha em instantes.");
  levFundoEsperar();
}
// Chamado a cada foto nova do Dudoo: guarda a imagem recebida e a calibração; se o ambiente está aberto, já aplica.
async function levFundoReceber(d) {
  levLoteErros(d);
  for (const p of (d && d.fundos_pedidos) || []) {
    if (!p || !p.imagem) continue;
    const proj = ((estado.dados && estado.dados.projetos) || []).find((x) => x.codigo === p.projeto); if (!proj) continue;
    const visto = proj.id + ":" + p.ambiente;
    if (levFundoJaVisto(visto, p)) continue;
    const lote = ler(levLoteChave(), {}), item = lote[visto];
    if (!p.img && item && item.estado === "pedido") {                    // pedida pelo "Baixar projeto para a obra": só guarda, não aplica, não avisa e não mexe no desenho do ambiente
      await levFotoGuardar("fundocache:" + visto, p.imagem);
      await levFotoGuardar("fundocache:" + visto + ":vetor", p.vetor && p.vetor.length ? JSON.stringify(p.vetor) : "");
      const meta = ler(levCacheMeta(), {}); meta[visto] = { larg: p.largura, alt: p.altura, esc: p.cm_por_px, contorno: p.contorno || null, inteira: !!p.inteira, em: levAgora() }; gravar(levCacheMeta(), meta);
      item.estado = "chegou"; delete item.erro; gravar(levLoteChave(), lote);
      levFundoMarcarVisto(visto, p);
      comando("fundo_recebido", { projeto: p.projeto, pavimento: p.pavimento, ambiente: p.ambiente });
      levLoteMostrar();
      continue;
    }                              // a mesma planta que já recebi: nada a regravar, avisar ou reencaixar
    if (p.img) {                                                          // a cópia pedida por este (ou outro) aparelho: a calibração já está no desenho
      const chave = "fundo:" + proj.id + ":" + p.ambiente;
      for (const [s, v] of [["", p.imagem], [":img", p.img], [":env", p.img], [":vetor", ""]]) await levFotoGuardar(chave + s, v);
      levFundoMarcarVisto(visto, p);
      comando("fundo_recebido", { projeto: p.projeto, pavimento: p.pavimento, ambiente: p.ambiente });
      if (document.getElementById("levd") && ed.orig && ed.orig.id === p.ambiente) { clearInterval(lev.fundoRelogio); ed.fundoImg = null; levDesPintar(); }
      continue;
    }
    await levFotoGuardar("fundo:" + proj.id + ":" + p.ambiente + ":img", "");
    await levFotoGuardar("fundo:" + proj.id + ":" + p.ambiente, p.imagem);
    await levFotoGuardar("fundo:" + proj.id + ":" + p.ambiente + ":vetor", p.vetor && p.vetor.length ? JSON.stringify(p.vetor) : "");
    const pend = ler(levFundoChavePend(), {}); pend[proj.id + ":" + p.ambiente] = { larg: p.largura, alt: p.altura, esc: p.cm_por_px, contorno: p.contorno || null, inteira: !!p.inteira }; gravar(levFundoChavePend(), pend);
    levFundoMarcarVisto(visto, p);
    comando("fundo_recebido", { projeto: p.projeto, pavimento: p.pavimento, ambiente: p.ambiente });
    if (document.getElementById("levd")) levFundoAplicarPendente();
  }
}
// ------------------------------------------------------------------ Plantas de TODOS os ambientes para a obra (16/12/2026, botão "Baixar projeto para a obra")
// O botão pede ao Dudoo a planta oficial recortada de cada ambiente cadastrado no computador (em fila: o Dudoo manda uma por foto) e guarda imagem, vetor e contorno em chaves PRÓPRIAS
// (`fundocache:`), sem aplicar, sem aviso e sem tocar no que já está desenhado. Depois, em "Planta oficial", o editor usa o cache na hora, sem internet.
const levLoteChave = () => "dudoo_lev_fundo_lote", levCacheMeta = () => "dudoo_lev_fundo_cache";
const LEV_CACHE_FRESCO_MS = 12 * 3600 * 1000;
function levLoteErros(d) {                                              // pedido que o Dudoo recusou (sem planta, sem escala...) vira "erro" com o motivo
  const lote = ler(levLoteChave(), {}), erros = new Map((((d && d.comandos) || {}).erros || []).map((e) => [e.id, e.erro])); let mudou = false;
  Object.values(lote).forEach((i) => { if (i.estado === "pedido" && i.cmd && erros.has(i.cmd)) { i.estado = "erro"; i.erro = String(erros.get(i.cmd)); mudou = true; } });
  if (mudou) { gravar(levLoteChave(), lote); levLoteMostrar(); }
}
function levLoteResumo() {
  const lote = Object.values(ler(levLoteChave(), {})), n = (e) => lote.filter((i) => i.estado === e);
  return { total: lote.length, chegou: n("chegou").length, pedido: n("pedido"), erro: n("erro") };
}
const levLoteSemPlanta = (i) => /n[ãa]o tem planta|sem escala|n[ãa]o tem o pavimento/i.test(i.erro || "");        // não é falha: o PC não tem planta para esse pavimento
const levLoteTempo = () => { const s = Math.max(0, Math.round((Date.now() - (lev.loteEstado.inicio || Date.now())) / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const LEV_LOTE_AVISO = "Deixe esta tela aberta e o iPad desbloqueado até terminar (o app mantém a tela ligada).";
// Onde o pedido está de verdade (16/12/2026): ainda no iPad, no servidor sem o computador ter lido, ou lido pelo computador (que manda as plantas aos poucos). Nunca culpa o computador sem prova.
function levLoteSituacao(r, feitas) {
  const fila = (typeof estado !== "undefined" && estado.fila) || [], c = (typeof estado !== "undefined" && estado.dados && estado.dados.comandos) || {};
  const ok = new Set(c.ok || []), erros = new Set((c.erros || []).map((e) => e.id)), cmds = r.pedido.map((i) => i.cmd).filter(Boolean);
  const naFila = cmds.filter((id) => fila.some((q) => q.id === id && q.status === "pendente")).length, lidos = cmds.filter((id) => ok.has(id) || erros.has(id)).length;
  if (naFila) return `${naFila} pedido(s) AINDA NÃO SAÍRAM do iPad (envio parado: confira a internet e toque em "Enviar agora" no topo). Sigo tentando. `;
  if (lidos || feitas) return `O computador já leu ${lidos + feitas} dos pedidos e manda as plantas aos poucos (algumas por minuto). `;
  if (Date.now() - lev.loteEstado.inicio > 180000) return "Os pedidos saíram do iPad, mas o computador ainda não confirmou ter lido: confira se o Dudoo do computador está aberto e com internet. Sigo tentando. ";
  return "Pedidos enviados; esperando o computador ler (até 1 minuto). ";
}
function levLoteTexto() {
  const r = levLoteResumo(); if (!r.total) return "";
  const feitas = r.chegou, semN = r.erro.filter(levLoteSemPlanta).length, alvo = r.total - semN, base = `Baixando plantas ${feitas}/${alvo}`;      // o progresso conta só os ambientes que TÊM planta (18/18, não 18/21)
  if (lev.loteEstado && lev.loteEstado.rodando) {                         // sempre diz o que está acontecendo: nunca fica só em "0/21"
    return `${base} · ${levLoteTempo()}. ` + levLoteSituacao(r, feitas)
      + (lev.tela_ligada ? "" : "ATENÇÃO: a tela não está presa ligada, toque nela de vez em quando. ") + LEV_LOTE_AVISO;
  }
  if (r.pedido.length) return base + ": parado. Toque em Baixar de novo para continuar (pede só as que faltam).";
  const faltam = r.erro.filter((i) => !levLoteSemPlanta(i)), sem = r.erro.filter(levLoteSemPlanta);
  if (!faltam.length && lev.loteRes) return "";                           // o resultado fixo abaixo já diz tudo: sem linha de progresso sobrando
  return faltam.length ? `Plantas ${feitas}/${alvo}. Faltam: ${faltam.map((i) => i.nome + " (" + i.erro + ")").join("; ")}.` : `✓ Pronto para a obra. ${feitas} plantas guardadas.` + (sem.length ? ` ${sem.length} ambientes sem planta cadastrada no computador (nada a baixar).` : "");
}
// Resultado do "Baixar projeto para a obra" (17/12/2026): bloco FIXO abaixo do botão, resumido numa frase, com "Ver quais faltam" (rolável) e Tentar de novo / Fechar. Nunca vira toast.
function levLoteResultado(falhas, plantas) {
  const r = levLoteResumo(), nomes = (plantas && plantas.faltam) || [], outras = (falhas || []).filter((f) => !/^falta a planta de /.test(f));
  const semPlanta = [...new Set([...((plantas && plantas.semPlanta) || []), ...r.erro.filter(levLoteSemPlanta).map((i) => i.nome)])], faltam = nomes.length, alvo = r.total - semPlanta.length;
  let frase;
  if (!faltam && !outras.length) frase = `✓ Pronto para a obra. ${r.chegou} plantas guardadas.` + (semPlanta.length ? ` ${semPlanta.length} ambientes sem planta cadastrada no computador (nada a baixar).` : "");
  else {
    const parou = nomes.some((n) => /você parou/.test(n)), semResposta = nomes.some((n) => /não respondeu/.test(n));
    frase = `Baixadas ${r.chegou} de ${alvo}.` + (faltam ? ` Faltam ${faltam}: ${parou ? "você parou o download" : semResposta ? "o Dudoo do computador ainda não mandou (ele manda poucas por minuto; deixe aberto e toque em Tentar de novo)" : "veja a lista"}.` : "") + (outras.length ? ` ${outras.length} outra(s) pendência(s).` : "");
  }
  lev.loteRes = { frase, ok: !faltam && !outras.length, lista: [...nomes.map((n) => "Falta: " + n.replace(/ \(o Dudoo do computador não respondeu[^)]*\)/, "")), ...outras], semPlanta };
  levLoteResultadoMostrar(); levLoteMostrar();                            // some a linha de progresso e o Parar
  avisar(lev.loteRes.ok ? "Plantas baixadas." : "Download terminou com pendências: veja abaixo do botão.");
}
function levLoteResultadoHtml() {
  const x = lev.loteRes; if (!x) return "";
  const lista = x.lista.length || x.semPlanta.length ? `<details style="margin-top:6px"><summary>${x.lista.length ? "Ver quais faltam" : "Ver quais"}</summary><div style="max-height:160px;overflow-y:auto;margin-top:4px">${x.lista.map((l) => `<div>${esc(l)}</div>`).join("")}${x.semPlanta.length ? `<div style="margin-top:4px">Sem planta cadastrada (nada a baixar): ${esc(x.semPlanta.join(", "))}</div>` : ""}</div></details>` : "";
  return `<div class="mini" style="margin-top:8px;padding:8px 10px;border:1px solid var(--borda);border-radius:8px"><div>${esc(x.frase)}</div>${lista}<div style="margin-top:8px;display:flex;gap:8px">${x.ok ? "" : '<button class="btn peq" data-lev="offline">Tentar de novo</button>'}<button class="btn o peq" data-lev="lote-res-fechar">Fechar</button></div></div>`;
}
function levLoteResultadoMostrar() { const el = document.getElementById("lev-lote-res"); if (el) el.innerHTML = levLoteResultadoHtml(); }
function levLoteResultadoFechar() { lev.loteRes = null; levLoteResultadoMostrar(); }
function levLoteMostrar() {
  const el = document.getElementById("lev-lote"), pa = document.getElementById("lev-lote-parar");
  if (el) el.textContent = levLoteTexto();
  if (pa) pa.hidden = !(lev.loteEstado && lev.loteEstado.rodando);
}
function levLoteParar() { if (lev.loteEstado && lev.loteEstado.rodando) { lev.loteEstado.parar = true; avisar("Parando: as plantas que já chegaram ficam guardadas."); } }
function levFundosFaltando() {                                           // ambientes do computador cuja planta ainda não está guardada neste aparelho
  const meta = ler(levCacheMeta(), {}), lote = ler(levLoteChave(), {});
  return levAmbientesDe(lev.doc).filter(({ amb }) => amb.amb_id && !meta[lev.proj.id + ":" + amb.id] && !(lote[lev.proj.id + ":" + amb.id] && levLoteSemPlanta(lote[lev.proj.id + ":" + amb.id]))).map(({ amb }) => amb.nome);
}
// pede (ou repete só as que faltam) e acompanha até chegarem todas, ou até o tempo acabar; devolve { faltam: [nomes + motivo], semPlanta: [nomes] }
async function levFundosLote(maxMs) {
  const lote = ler(levLoteChave(), {}), meta = ler(levCacheMeta(), {}), agora = Date.now();
  const itens = levAmbientesDe(lev.doc).filter(({ amb }) => amb.amb_id).map(({ pav, amb }) => ({ chave: lev.proj.id + ":" + amb.id, pav: pav.nome, amb }));
  for (const it of itens) {
    const fresco = meta[it.chave] && agora - Date.parse(meta[it.chave].em) < LEV_CACHE_FRESCO_MS;
    if (fresco && !(lote[it.chave] && lote[it.chave].estado === "pedido")) { lote[it.chave] = Object.assign(lote[it.chave] || {}, { nome: it.amb.nome, estado: "chegou" }); continue; }
    if (lote[it.chave] && lote[it.chave].estado === "pedido" && agora - (lote[it.chave].em || 0) < 15 * 60000) continue;      // já pedida há pouco: só espera chegar
    levFundoEsquecerVisto(it.chave);
    comando("pedir_fundo", { projeto: lev.proj.codigo, pavimento: it.pav, ambiente: it.amb.id, amb_id: it.amb.amb_id || "", lote: true });
    lote[it.chave] = { nome: it.amb.nome, pav: it.pav, estado: "pedido", cmd: estado.fila[estado.fila.length - 1].id, em: agora };
  }
  Object.keys(lote).forEach((k) => { if (!itens.some((it) => it.chave === k)) delete lote[k]; });
  gravar(levLoteChave(), lote);
  lev.loteRes = null; levLoteResultadoMostrar();
  lev.loteEstado = { rodando: true, inicio: Date.now(), parar: false };
  if (!lev.tela_ligada && typeof levTelaLigada === "function") await levTelaLigada(true);        // tela sempre ligada enquanto baixa
  levLoteMostrar();
  const relogio = setInterval(levLoteMostrar, 1000), fim = Date.now() + (maxMs || 30 * 60000);
  try {
    while (levLoteResumo().pedido.length && Date.now() < fim && navigator.onLine && !lev.loteEstado.parar) {
      await (typeof enviarFila === "function" ? enviarFila() : null);
      try { await carregar(true); } catch (e) { /* tenta de novo */ }
      levLoteMostrar();
      for (let k = 0; k < 10 && levLoteResumo().pedido.length && !lev.loteEstado.parar; k++) await new Promise((ok) => setTimeout(ok, 500));
    }
  } finally { clearInterval(relogio); lev.loteEstado.rodando = false; levLoteMostrar(); }
  const r = levLoteResumo(), l = ler(levLoteChave(), {});
  return { faltam: r.pedido.map((i) => i.nome + (lev.loteEstado.parar ? " (você parou o download)" : " (o Dudoo do computador não respondeu: confira se está aberto e com internet)")).concat(r.erro.filter((i) => !levLoteSemPlanta(i)).map((i) => i.nome + " (" + i.erro + ")")), semPlanta: r.erro.filter(levLoteSemPlanta).map((i) => i.nome), total: Object.keys(l).length };
}
// "Planta oficial" dentro do editor: se já foi baixada, aplica do aparelho (sem pedir nada ao computador)
async function levFundoUsarCache() {
  if (!ed.orig || !lev.proj) return false;
  const visto = lev.proj.id + ":" + ed.orig.id, r = ler(levCacheMeta(), {})[visto]; if (!r) return false;
  const url = await levFotoLer("fundocache:" + visto); if (!url) return false;
  const vet = await levFotoLer("fundocache:" + visto + ":vetor"), chave = "fundo:" + visto;
  await levFotoGuardar(chave + ":img", ""); await levFotoGuardar(chave, url); await levFotoGuardar(chave + ":vetor", vet || "");
  const pend = ler(levFundoChavePend(), {}); pend[visto] = { larg: r.larg, alt: r.alt, esc: r.esc, contorno: r.contorno || null, inteira: !!r.inteira }; gravar(levFundoChavePend(), pend);
  levFundoAplicarPendente();
  return true;
}
function levFundoAplicarPendente() {
  if (!ed.orig || !ed.amb || !lev.proj || !document.getElementById("levd")) return;
  const pend = ler(levFundoChavePend(), {}), chave = lev.proj.id + ":" + ed.orig.id, r = pend[chave]; if (!r) return;
  delete pend[chave]; gravar(levFundoChavePend(), pend);
  ed.fundoCarregando = true;
  levFotoLer("fundo:" + chave).then((url) => {
    if (!url) { ed.fundoCarregando = false; return; }
    const im = new Image(); im.onload = () => {
      const antes = levDesSnap(), c = r.contorno && r.contorno.length ? r.contorno : null;
      const cx = c ? c.reduce((s, p) => s + p[0], 0) / c.length : r.larg / 2, cy = c ? c.reduce((s, p) => s + p[1], 0) / c.length : r.alt / 2;
      let tx = 0, ty = 0; const g = ed.amb.cantos.length >= 3 ? levDesPontosGeo() : null;
      if (g) { tx = g.reduce((s, p) => s + p[0], 0) / g.length; ty = g.reduce((s, p) => s + p[1], 0) / g.length; }              // com o contorno já desenhado: o centro da planta cai no centro do ambiente
      const id = levFundoNovaId(), guarda = "fundo:" + chave;
      ed.fundoImg = im; ed.fundoDe = guarda + "|" + id; ed.fundoCarregando = false; ed.fundoModo = ""; levFotoLer("fundo:" + chave + ":vetor").then((txt) => { try { ed.fundoVet = txt ? JSON.parse(txt) : null; } catch (e) { ed.fundoVet = null; } levDesPintar(); levDesFerramentas(); });
      ed.amb.fundo = { x: Math.round(tx - (cx - r.larg / 2) * r.esc), y: Math.round(ty - (cy - r.alt / 2) * r.esc), esc: r.esc, rot: 0, larg: r.larg, alt: r.alt, visivel: true, nome: r.inteira ? "Planta oficial (inteira)" : "Planta oficial", contorno: c, img: id };
      const ambiente = ed.orig.id; levFotoGuardar(guarda + ":img", id).then(() => levFundoMarcarEnvio(guarda, ambiente, id));
      ed.tool = "fundo"; levDesMudou(antes); levDesFerramentas(); levDesEnquadrar();
      avisar(r.inteira ? "Planta oficial recebida, já na escala. Arraste para encaixar neste ambiente." : "Planta oficial recebida, já na escala real. Use \"Desenhar pelo contorno\" ou decalque as paredes; se o giro não bater, use Girar.");
    };
    im.src = url;
  });
}
function levFundoContorno() {
  const a = ed.amb, f = a.fundo; if (!f || !f.contorno || a.cantos.length) return;
  const antes = levDesSnap();
  a.cantos = f.contorno.map((p) => [Math.round((p[0] - f.larg / 2) * f.esc + f.x), Math.round((p[1] - f.alt / 2) * f.esc + f.y)]);
  a.paredes = a.cantos.map(() => levNovaParede()); a.fechado = true; ed.ponta = "fim"; ed.selCanto = -1; ed.tool = "canto";
  levDesMudou(antes); levDesFerramentas(); levDesPainelCanto(); levDesEnquadrar();
  avisar("Contorno desenhado a partir da planta oficial. Toque nos \"?\" para digitar as medidas que você conferir na obra.");
}
