/* Dudoo Web — LEVANTAMENTO: MEDIR DIRETO NA COTA (07/12/2026, Eduardo). Tocar no número/nome da parede (ou divisória) abre um campo sobre a própria planta, focado e selecionado:
   digita (ou a trena a laser em modo teclado Bluetooth "digita" e manda Enter) e grava com um passo de desfazer. A leitura do texto é a mesma de `app/core/nucleo_arq/medidatrena.py`. */
"use strict";

// Texto digitado -> cm. Sem unidade = cm; aceita m, cm, mm, vírgula ou ponto. Decimal pequeno demais sem unidade (2,345) NÃO vira medida: devolve a pergunta.
function levMedidaLer(texto) {
  const t = String(texto ?? "").replace(/\s+/g, "").toLowerCase();
  if (!t) return { vazio: true };
  const m = t.match(/^(\d+(?:[.,]\d*)?|[.,]\d+)(mm|cm|m)?$/); if (!m) return { erro: true };
  const bruto = m[1].replace(",", "."), n = parseFloat(bruto), un = m[2] || "", casas = (bruto.split(".")[1] || "").length;
  const arred = (v) => Math.round(v * 10) / 10, cm = arred(un === "m" ? n * 100 : un === "mm" ? n / 10 : n);
  if (!(cm >= 0.1) || cm > 100000) return { erro: true };
  if (!un && casas && (n < 30 || casas >= 3)) { const emMetros = arred(n * 100); return emMetros <= 100000 ? { perguntar: true, cm, metros: emMetros } : { erro: true }; }
  return { cm };
}

// Campo de medida (o mesmo na planta e sobre a foto): Enter/Tab confirmam (trena a laser em modo teclado), Esc cancela e decimal sem unidade pergunta se são metros.
// `box` tem o 1º <input> (medida), um .levd-cota-aviso e botões data-cota-ac="ok|fechar|mais".
function levCotaCampo(box, op) {
  const campo = box.querySelector("input"), aviso = box.querySelector(".levd-cota-aviso");
  let digitou = false, pergunta = null;
  campo.value = op.atual == null ? "" : levFmt(op.atual);
  const focar = () => { campo.focus(); if (campo.setSelectionRange) campo.setSelectionRange(0, campo.value.length); };
  const avisarCampo = (html, erro) => { aviso.innerHTML = html; aviso.classList.toggle("erro", !!erro); };
  const confirmar = () => {
    if (pergunta) return;                                              // Enter repetido da trena não responde a pergunta
    if (!digitou && !op.aceitaSemDigitar) { if (op.semMudar) op.semMudar(); op.fechar(); return; }      // nada mudou na medida
    const r = levMedidaLer(campo.value);
    if (r.vazio) { op.gravar(null, digitou); return; }
    if (r.erro && op.zero && /^\s*0+([.,]0*)?\s*$/.test(campo.value)) { op.gravar(0, digitou); return; }      // distância zero = encostado
    if (r.erro) { avisarCampo("Não entendi a medida. Digite em cm, ou com m, cm ou mm.", true); focar(); return; }
    if (r.perguntar) {
      pergunta = r;
      avisarCampo(`${esc(campo.value.trim())} sem unidade: são metros?<div class="levd-cota-l"><button type="button" class="btn peq" data-cota-ac="metros">Sim, ${levFmt(r.metros)} cm</button><button type="button" class="btn o peq" data-cota-ac="cm">Não, ${levFmt(r.cm)} cm</button></div>`, true);
      return;
    }
    op.gravar(r.cm, digitou);
  };
  campo.addEventListener("input", () => { digitou = true; pergunta = null; avisarCampo(""); });
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); confirmar(); } else if (e.key === "Escape") { e.preventDefault(); op.fechar(); }
  });
  box.addEventListener("pointerdown", (e) => { if (e.target.tagName !== "INPUT") e.preventDefault(); });      // tocar nos botões não tira o foco (nem o teclado)
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cota-ac]"); if (!b) return;
    const ac = b.dataset.cotaAc;
    if (ac === "ok") confirmar();
    else if (ac === "fechar") op.fechar();
    else if (ac === "metros" && pergunta) op.gravar(pergunta.metros, true);
    else if (ac === "cm" && pergunta) op.gravar(pergunta.cm, true);
    else if (ac === "mais" && op.mais) op.mais();
  });
  return { campo, focar };
}

function levCotaAberta() { return document.getElementById("levd-cota"); }
function levCotaFechar() {
  const box = levCotaAberta(); if (!box) return;
  const campo = box.querySelector("input"); if (campo && campo.blur) campo.blur();      // recolhe o teclado do iPad
  box.remove(); ed.cotaNova = false; ed.destaque = null; levDesPintar();
}
// alvo = { i } (parede) ou { div: id }; rot = etiqueta tocada (posição no canvas). Chamar DENTRO do próprio toque: o iPad só abre o teclado assim.
function levCotaAbrir(alvo, rot) {
  const a = ed.amb, raiz = document.getElementById("levd"), cv = document.getElementById("levd-cv"); if (!a || !raiz || !cv) return;
  const d = alvo.div ? (a.divisorias || []).find((q) => q.id === alvo.div) : null, p = alvo.div ? null : a.paredes[alvo.i];
  if (!d && !p) return;
  if (p && p.angular && p.angular.metodo === "catetos") { levDesCota(alvo.i); return; }      // duas medidas: segue pela lista de cotas, como antes
  const sug = p && !p.medida ? levSugestoes(a)[alvo.i] : null, atual = d ? d.medida : p.medida || (sug ? sug.valor : null);
  const titulo = d ? `Divisória DV${a.divisorias.indexOf(d) + 1}` : `Parede ${LEV_PAR}${alvo.i + 1}`;
  const nota = !sug ? "" : `Sugestão pelo fechamento: OK confirma.${sug.destoa ? ` Difere ${Math.round(Math.abs(sug.valor - sug.croqui) / sug.croqui * 100)}% do desenho: confira.` : ""}`;
  levCotaFechar(); fecharFolha();
  const box = document.createElement("div"); box.id = "levd-cota";
  box.innerHTML = `<div class="levd-cota-l"><b>${esc(titulo)}</b><button type="button" class="btn o peq" data-cota-ac="mais">${d ? "Ficha" : "Roda"}</button><button type="button" class="btn o peq" data-cota-ac="fechar" aria-label="Cancelar">×</button></div>
    <div class="levd-cota-l"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="${esc(titulo)}: medida em cm" placeholder="cm"><button type="button" class="btn peq" data-cota-ac="ok">OK</button></div>
    <div class="levd-cota-aviso">${esc(nota)}</div>`;
  raiz.appendChild(box);
  const f = levCotaCampo(box, {
    atual, aceitaSemDigitar: !!sug, fechar: levCotaFechar,
    gravar: (cm, digitou) => {
      if (ed.amb !== a) { levCotaFechar(); return; }
      levCotaFechar();
      if (sug && !digitou && cm === sug.valor) { levSugAceitar(["parede:" + alvo.i]); return; }      // sugestão confirmada continua marcada como calculada
      const antes = levDesSnap();
      if (d) { d.medida = cm; if (cm && a.estimadas) delete a.estimadas["div:" + d.id]; }
      else if (cm == null) p.medida = null; else levAplicarCota(a, "parede:" + alvo.i, cm);
      levDesMudou(antes);
    },
    mais: () => { levCotaFechar(); if (d) levDivisoriaEditar(d.id); else levDesCota(alvo.i, sug ? sug.valor : undefined); },
  });
  ed.destaque = d ? { k: "d", id: d.id, t0: 0 } : { k: "p", i: alvo.i, t0: 0 }; levDesPintar();
  levCotaPosicionar(box, cv, rot);
  ed.cotaNova = true;                                                  // o touchend do mesmo toque reforça o foco (levCotaToqueFim)
  f.focar();
}
// Cota ao lado da abertura (08/12/2026): digitar a distância do canto daquele lado ("antes" = canto inicial, "depois" = canto final) loca a porta/janela.
function levCotaVao(id, lado, rot) {
  const a = ed.amb, raiz = document.getElementById("levd"), cv = document.getElementById("levd-cv"), v = a && a.vaos.find((q) => q.id === id); if (!v || !raiz || !cv) return;
  const medidaP = levParedeMedida(a, v.parede), total = medidaP ? null : (levSugestoes(a)[v.parede] || {}).valor;
  let real = levCotasDoVao(v, medidaP)[lado], deduzida = false;
  if (real == null && total && (v.distancia != null || /^(true|s)/i.test(String(v.centralizado)))) { const d = levCotasDoVao(v, total)[lado]; if (d != null && d >= 0) { real = d; deduzida = true; } }
  levCotaFechar(); fecharFolha();
  const box = document.createElement("div"); box.id = "levd-cota";
  box.innerHTML = `<div class="levd-cota-l"><b>Distância até o canto</b><button type="button" class="btn o peq" data-cota-ac="mais">Ficha</button><button type="button" class="btn o peq" data-cota-ac="fechar" aria-label="Cancelar">×</button></div>
    <div class="levd-cota-l"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Distância até o canto em cm" placeholder="cm"><button type="button" class="btn peq" data-cota-ac="ok">OK</button></div>
    <div class="levd-cota-aviso">Do canto até o vão, por dentro.</div>`;
  raiz.appendChild(box);
  const f = levCotaCampo(box, {
    atual: real == null ? null : Math.round(real * 10) / 10, aceitaSemDigitar: deduzida, zero: true, fechar: levCotaFechar,
    gravar: (cm) => {
      levCotaFechar();
      if (cm == null || ed.amb !== a) return;
      const antes = levDesSnap(), medida = levParedeMedida(a, v.parede);
      v.distancia = Math.max(0, medida ? Math.min(cm, Math.max(0, medida - v.largura)) : cm); v.ref = lado === "depois" ? "fim" : "inicio"; v.centralizado = false; levVaoAprox(v, false);
      levDesMudou(antes);
    },
    mais: () => { levCotaFechar(); levVaoEditar(a, id); },
  });
  levCotaPosicionar(box, cv, rot);
  ed.cotaNova = true;
  f.focar();
}
// sobre a planta, perto da etiqueta, mas sempre na metade de cima: o teclado do iPad cobre a de baixo
function levCotaPosicionar(box, cv, rot) {
  const w = box.offsetWidth || 270, h = box.offsetHeight || 110, tela = { w: window.innerWidth, h: window.innerHeight };
  const x = cv.offsetLeft + (rot ? rot.x : cv.clientWidth / 2), y = cv.offsetTop + (rot ? rot.y : cv.clientHeight / 3);
  let topo = y - h - 28; if (topo < 8) topo = y + 28;
  box.style.left = Math.max(8, Math.min(tela.w - w - 8, x - w / 2)) + "px";
  box.style.top = Math.max(8, Math.min(topo, Math.round(tela.h * 0.46) - h)) + "px";
}
// iPad: o teclado só aparece se o foco nascer do toque; e sem preventDefault o "clique de compatibilidade" tira o foco logo em seguida
function levCotaToqueFim(e) {
  if (!ed.cotaNova) return;
  ed.cotaNova = false;
  const box = levCotaAberta(); if (!box) return;
  if (e.cancelable) e.preventDefault();
  const campo = box.querySelector("input"); campo.blur(); campo.focus(); if (campo.setSelectionRange) campo.setSelectionRange(0, campo.value.length);
}
// toque no papel com o campo aberto: cancela. Se foi noutra medida, o toque segue e abre a dela; senão ele só fecha (não cria canto nem move nada). Devolve true se o toque acaba aqui.
function levCotaToqueFora(e) {
  if (!levCotaAberta()) return false;
  const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  const outra = ed.tool !== "apagar" && (ed.rotulos || []).some((l) => (l.i != null || l.div) && Math.abs(px - l.x) < Math.max(l.w / 2 + 4, 22) && Math.abs(py - l.y) < (l.div ? 14 : 22));
  levCotaFechar();
  return !outra;
}
document.addEventListener("pointerdown", (e) => {                       // botões da barra, painel etc.: fecham o campo e seguem valendo
  const box = levCotaAberta(); if (!box || box.contains(e.target) || (e.target && e.target.id === "levd-cv") || levCanetaMao(e)) return;
  levCotaFechar();
}, true);
