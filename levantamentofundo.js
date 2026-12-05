// Planta do cliente como fundo do desenho (05/12/2026): imagem (foto/captura da planta) calibrada por 2 pontos e esmaecida atrás do desenho para decalcar.
// A imagem fica no aparelho (IndexedDB, mesma base das fotos); o que sobe ao Dudoo é só a calibração (`amb.fundo`: x,y do centro em cm, esc cm/pixel, rot, larg, alt, visivel).
// PDF: o iPad não desenha PDF sem biblioteca; mande a página do PDF como imagem (captura de tela ou "Salvar como imagem").
const levFundoChave = () => "fundo:" + lev.proj.id + ":" + ed.orig.id;
function levFundoCarregar() {                                            // lê a imagem (e as paredes em vetor, se vieram) guardadas, uma vez por abertura do editor
  const a = ed.amb; if (!a || !a.fundo || ed.fundoImg || ed.fundoCarregando) return;
  ed.fundoCarregando = true;
  levFotoLer(levFundoChave() + ":vetor").then((txt) => { try { ed.fundoVet = txt ? JSON.parse(txt) : null; } catch (e) { ed.fundoVet = null; } });
  levFotoLer(levFundoChave()).then((url) => { ed.fundoCarregando = false; if (!url) return; const im = new Image(); im.onload = () => { ed.fundoImg = im; levDesPintar(); }; im.src = url; });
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
  (ed.fundoCal && ed.fundoCal.pts || []).forEach((p, i) => { const [x, y] = levDesTela(p[0], p[1]); ctx.save(); ctx.fillStyle = "#B3261E"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "700 11px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(i ? "B" : "A", x, y); ctx.restore(); });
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
      levFotoGuardar(levFundoChave(), dataUrl).then(() => {
        const antes = levDesSnap(), vis = 0.8 * r.width / ed.esc;           // começa ocupando ~80% da largura da tela
        ed.fundoImg = new Image(); ed.fundoImg.onload = () => levDesPintar(); ed.fundoImg.src = dataUrl;
        ed.amb.fundo = { x: Math.round(centro[0]), y: Math.round(centro[1]), esc: vis / cv.width, rot: 0, larg: cv.width, alt: cv.height, visivel: true, nome: arq.name.slice(0, 60) };
        levDesMudou(antes); avisar("Agora toque em Calibrar e marque dois pontos de uma medida conhecida da planta.");
      });
    };
    im.onerror = () => { URL.revokeObjectURL(url); avisar("Não consegui abrir essa imagem."); };
    im.src = url;
  };
  inp.click();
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
  levForm("Calibrar a planta de fundo", [{ k: "d", rot: "Distância real entre A e B (cm)", v: "", num: true }], "Calibrar", (r) => {
    const D = r.d; ed.fundoCal = null; if (!(D > 0)) { levDesPintar(); return; }
    const antes = levDesSnap(), f = ed.amb.fundo, k = D / dw, th = -Math.atan2(B[1] - A[1], B[0] - A[0]);       // escala em torno de A e giro para a medida ficar na horizontal
    let cx = A[0] + (f.x - A[0]) * k, cy = A[1] + (f.y - A[1]) * k; const dx = cx - A[0], dy = cy - A[1];
    cx = A[0] + dx * Math.cos(th) - dy * Math.sin(th); cy = A[1] + dx * Math.sin(th) + dy * Math.cos(th);
    Object.assign(f, { esc: f.esc * k, x: Math.round(cx), y: Math.round(cy), rot: (f.rot || 0) + th });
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
  else if (acao === "fundoremover") { if (!confirm("Tirar a planta de fundo deste desenho?")) return; const antes = levDesSnap(); delete a.fundo; ed.fundoImg = null; ed.fundoVet = null; ed.fundoCal = null; levFotoApagarLocalFundo(); levDesMudou(antes); }
}
function levFundoRemoverChave() { return levFundoChave(); }
async function levFotoApagarLocalFundo() { try { const db = await levFotosDb(); const os = db.transaction("f", "readwrite").objectStore("f"); os.delete(levFundoRemoverChave()); os.delete(levFundoRemoverChave() + ":vetor"); } catch (e) { /* sem IndexedDB: nada a limpar */ } }
function levFundoBotoes() {
  const b = (acao, rot, dica) => `<button class="btn o peq" data-levd="${acao}" title="${dica}">${rot}</button>`;
  return b("fundooficial", "Planta oficial", "Pede ao Dudoo a planta oficial do projeto, recortada neste ambiente e já na escala real (o Dudoo do computador precisa estar aberto)")
    + (ed.amb.fundo && ed.amb.fundo.contorno && !ed.amb.cantos.length ? b("fundocontorno", "Desenhar pelo contorno", "Traça as paredes seguindo o contorno do ambiente na planta oficial; as medidas você digita depois") : "")
    + b("fundoescolher", ed.amb.fundo ? "Trocar imagem" : "Escolher imagem", "Foto ou captura da planta do cliente") + b("fundocal", "Calibrar (2 pontos)", "Marque dois pontos de uma medida conhecida da planta e digite a distância real")
    + (ed.amb.fundo && ed.fundoVet && ed.fundoVet.length ? b("fundomodo", ed.fundoModo === "imagem" ? "Ver paredes (vetor)" : "Ver imagem", "Alterna entre as paredes da planta oficial em vetor (nítidas) e a imagem inteira da planta") : "")
    + (ed.amb.fundo ? b("fundovis", ed.amb.fundo.visivel === false ? "Mostrar" : "Ocultar", "Liga/desliga a planta de fundo") + b("fundogiro", "Girar", "Gira a planta de fundo") + b("fundoremover", "Remover", "Tira a planta de fundo deste desenho") : "");
}


// ------------------------------------------------------------------ Planta oficial como fundo (05/12/2026): o Dudoo do computador corta a planta oficial do pavimento em volta do ambiente e manda já na escala real
const levFundoChavePend = () => "dudoo_lev_fundo_pend";
function levFundoPedirOficial() {
  const f = levAchar(ed.orig.id); if (!f) return;
  if (!navigator.onLine) { avisar("Sem internet agora: peça a planta quando estiver online."); return; }
  comando("pedir_fundo", { projeto: lev.proj.codigo, pavimento: f.pav.nome, ambiente: ed.orig.id, amb_id: ed.orig.amb_id || "" });
  avisar("Pedi a planta ao Dudoo (o computador precisa estar aberto). Ela aparece aqui sozinha em instantes.");
  clearInterval(lev.fundoRelogio); let n = 0;
  lev.fundoRelogio = setInterval(async () => { if (++n > 30 || !document.getElementById("levd")) { clearInterval(lev.fundoRelogio); return; } try { await carregar(true); } catch (e) { /* tenta de novo */ } }, 8000);
}
// Chamado a cada foto nova do Dudoo: guarda a imagem recebida e a calibração; se o ambiente está aberto, já aplica.
async function levFundoReceber(d) {
  for (const p of (d && d.fundos_pedidos) || []) {
    if (!p || !p.imagem) continue;
    const proj = ((estado.dados && estado.dados.projetos) || []).find((x) => x.codigo === p.projeto); if (!proj) continue;
    await levFotoGuardar("fundo:" + proj.id + ":" + p.ambiente, p.imagem);
    await levFotoGuardar("fundo:" + proj.id + ":" + p.ambiente + ":vetor", p.vetor && p.vetor.length ? JSON.stringify(p.vetor) : "");
    const pend = ler(levFundoChavePend(), {}); pend[proj.id + ":" + p.ambiente] = { larg: p.largura, alt: p.altura, esc: p.cm_por_px, contorno: p.contorno || null, inteira: !!p.inteira }; gravar(levFundoChavePend(), pend);
    comando("fundo_recebido", { projeto: p.projeto, pavimento: p.pavimento, ambiente: p.ambiente });
    if (document.getElementById("levd")) levFundoAplicarPendente();
  }
}
function levFundoAplicarPendente() {
  if (!ed.orig || !ed.amb || !lev.proj || !document.getElementById("levd")) return;
  const pend = ler(levFundoChavePend(), {}), chave = lev.proj.id + ":" + ed.orig.id, r = pend[chave]; if (!r) return;
  delete pend[chave]; gravar(levFundoChavePend(), pend);
  levFotoLer("fundo:" + chave).then((url) => {
    if (!url) return;
    const im = new Image(); im.onload = () => {
      const antes = levDesSnap(), c = r.contorno && r.contorno.length ? r.contorno : null;
      const cx = c ? c.reduce((s, p) => s + p[0], 0) / c.length : r.larg / 2, cy = c ? c.reduce((s, p) => s + p[1], 0) / c.length : r.alt / 2;
      let tx = 0, ty = 0; const g = ed.amb.cantos.length >= 3 ? levDesPontosGeo() : null;
      if (g) { tx = g.reduce((s, p) => s + p[0], 0) / g.length; ty = g.reduce((s, p) => s + p[1], 0) / g.length; }              // com o contorno já desenhado: o centro da planta cai no centro do ambiente
      ed.fundoImg = im; ed.fundoModo = ""; levFotoLer("fundo:" + chave + ":vetor").then((txt) => { try { ed.fundoVet = txt ? JSON.parse(txt) : null; } catch (e) { ed.fundoVet = null; } levDesPintar(); levDesFerramentas(); });
      ed.amb.fundo = { x: Math.round(tx - (cx - r.larg / 2) * r.esc), y: Math.round(ty - (cy - r.alt / 2) * r.esc), esc: r.esc, rot: 0, larg: r.larg, alt: r.alt, visivel: true, nome: r.inteira ? "Planta oficial (inteira)" : "Planta oficial", contorno: c };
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
