/* NÚCLEO PADRÃO WEB — SELETOR EM RODA (04/12/2026, Eduardo). Roda de rolagem vertical igual à do relógio/alarme do iPhone: valor central destacado, vizinhos esmaecidos,
   faixa de seleção, encaixe (snap) em cada valor e vibração leve quando disponível. Serve para qualquer número curto (espessura de parede, largura/altura de vão,
   pé-direito, quantidade...). FONTE ÚNICA: edite aqui e rode `sincronizar_nucleo_padrao.py` (NUNCA editar a cópia no app).
   Funciona com dedo, Apple Pencil (rolagem nativa do iPad), mouse (arrastar e roda) e teclado (setas). Não rouba a rolagem da folha: a roda é o próprio rolador e
   `overscroll-behavior: contain` impede que o fim da roda arraste a página. Tocar no valor central chama `aoDigitar` (o app mostra o campo para digitar o valor exato);
   tocar num vizinho rola até ele. Cores FIXAS claras (não herdam o modo escuro do aparelho), como o resto do desenho do levantamento.
   Uso: const r = DudooRoda.criar(elemento, { min: 5, max: 60, passo: 0.5, valor: 14, unidade: "cm", aoMudar: (v) => ..., aoDigitar: () => ... }); r.valor(); r.definir(20); r.destruir().
   MEDIDAS (mesmo layout em todos os apps): altura de cada item e quantos aparecem — o app escolhe só o intervalo, o passo e a unidade. */
(function (global) {
  "use strict";

  const MEDIDAS_RODA = { alturaItem: 38, visiveis: 5, larguraMax: 220 };

  const arred = (v) => Math.round(v * 1000) / 1000;
  const formatar = (v) => String(arred(v)).replace(".", ",");
  /** Valores da roda: de `min` a `max` (inclusive) de `passo` em `passo`. */
  function lista(min, max, passo) {
    const n = Math.floor((max - min) / passo + 1e-9) + 1, r = [];
    for (let i = 0; i < n; i++) r.push(arred(min + i * passo));
    return r;
  }
  /** Índice do valor mais próximo (valor fora do intervalo gruda na ponta). */
  function indiceDe(valores, v) {
    let melhor = 0, d0 = Infinity;
    valores.forEach((x, i) => { const d = Math.abs(x - v); if (d < d0) { d0 = d; melhor = i; } });
    return melhor;
  }

  const CSS = `
.dr-roda{position:relative;margin:8px auto;max-width:${MEDIDAS_RODA.larguraMax}px;height:${MEDIDAS_RODA.alturaItem * MEDIDAS_RODA.visiveis}px;background:#FFFFFF;border:1px solid #D8D4CA;border-radius:14px;overflow:hidden;color:#1F1E1B;user-select:none;-webkit-user-select:none}
.dr-faixa{position:absolute;left:6px;right:6px;top:50%;height:${MEDIDAS_RODA.alturaItem}px;margin-top:-${MEDIDAS_RODA.alturaItem / 2}px;background:#F1EFE8;border-radius:9px;pointer-events:none}
.dr-rol{position:absolute;inset:0;overflow-y:scroll;overscroll-behavior:contain;scroll-snap-type:y mandatory;touch-action:pan-y;scrollbar-width:none;-webkit-overflow-scrolling:touch;outline:none}
.dr-rol::-webkit-scrollbar{display:none}.dr-rol.arrasto{scroll-snap-type:none;cursor:grabbing}
.dr-esp{height:${MEDIDAS_RODA.alturaItem * ((MEDIDAS_RODA.visiveis - 1) / 2)}px}
.dr-it{height:${MEDIDAS_RODA.alturaItem}px;line-height:${MEDIDAS_RODA.alturaItem}px;text-align:center;font-size:20px;font-variant-numeric:tabular-nums;scroll-snap-align:center;opacity:.22;cursor:pointer;position:relative}
.dr-it.sel{color:#B24F39;font-weight:700}
.dr-un{position:absolute;left:50%;top:50%;margin-top:-9px;margin-left:34px;font-size:13px;color:#5B5953;pointer-events:none;z-index:2}
.dr-topo,.dr-base{position:absolute;left:0;right:0;height:${MEDIDAS_RODA.alturaItem * 1.3}px;pointer-events:none;z-index:1}
.dr-topo{top:0;background:linear-gradient(#FFFFFF,rgba(255,255,255,0))}.dr-base{bottom:0;background:linear-gradient(rgba(255,255,255,0),#FFFFFF)}`;

  function injetarCss() {
    if (typeof document === "undefined" || document.getElementById("dudoo-roda-css")) return;
    const s = document.createElement("style"); s.id = "dudoo-roda-css"; s.textContent = CSS; document.head.appendChild(s);
  }

  function criar(el, opts) {
    injetarCss();
    const h = MEDIDAS_RODA.alturaItem, valores = lista(opts.min, opts.max, opts.passo);
    el.classList.add("dr-roda");
    el.innerHTML = `<div class="dr-faixa"></div><div class="dr-rol" tabindex="0" role="spinbutton" aria-valuemin="${opts.min}" aria-valuemax="${opts.max}"><div class="dr-esp"></div>${valores.map((v) => `<div class="dr-it">${formatar(v)}</div>`).join("")}<div class="dr-esp"></div></div>${opts.unidade ? `<div class="dr-un">${opts.unidade}</div>` : ""}<div class="dr-topo"></div><div class="dr-base"></div>`;
    const rol = el.querySelector(".dr-rol"), itens = Array.from(el.querySelectorAll(".dr-it"));
    let idx = indiceDe(valores, opts.valor ?? opts.min), pintados = [], drag = null, moveu = false;

    function pintar(pos) {                                           // esmaece pelo afastamento do centro (posição contínua, não só o item selecionado)
      pintados.forEach((i) => { itens[i].style.opacity = ""; itens[i].style.transform = ""; });
      pintados = [];
      for (let i = Math.max(0, Math.floor(pos) - 2); i <= Math.min(itens.length - 1, Math.ceil(pos) + 2); i++) {
        const d = Math.abs(i - pos), it = itens[i];
        it.style.opacity = String(Math.max(0.22, 1 - d * 0.38)); it.style.transform = `scale(${Math.max(0.78, 1 - d * 0.09).toFixed(3)})`; pintados.push(i);
      }
      itens.forEach((it, i) => it.classList.toggle("sel", i === idx));
      rol.setAttribute("aria-valuenow", String(valores[idx]));
    }
    function aoRolar() {
      const pos = rol.scrollTop / h, novo = Math.max(0, Math.min(valores.length - 1, Math.round(pos)));      // direto no evento (barato: só mexe nos itens vizinhos)
      if (novo !== idx) { idx = novo; try { if (navigator.vibrate) navigator.vibrate(4); } catch (e) { /* sem vibração neste aparelho */ } if (opts.aoMudar) opts.aoMudar(valores[idx]); }
      pintar(pos);
    }
    function irPara(i, suave) { rol.scrollTo({ top: i * h, behavior: suave ? "smooth" : "auto" }); }
    rol.addEventListener("scroll", aoRolar, { passive: true });
    rol.addEventListener("click", (e) => {
      if (moveu) { moveu = false; return; }
      const it = e.target.closest(".dr-it"); if (!it) return;
      const i = itens.indexOf(it);
      if (i === idx) { if (opts.aoDigitar) opts.aoDigitar(); } else { idx = i; irPara(i, true); if (opts.aoMudar) opts.aoMudar(valores[i]); pintar(i); }
    });
    rol.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!d) return;
      e.preventDefault(); const i = Math.max(0, Math.min(valores.length - 1, idx + d)); irPara(i, true);
    });
    // mouse: arrastar (dedo e Pencil já rolam nativamente no iPad)
    rol.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; drag = { y: e.clientY, top: rol.scrollTop }; moveu = false; });
    rol.addEventListener("pointermove", (e) => {
      if (!drag) return; const dy = e.clientY - drag.y;
      if (!moveu && Math.abs(dy) < 4) return; moveu = true; rol.classList.add("arrasto"); rol.scrollTop = drag.top - dy;
    });
    const solta = () => { if (!drag) return; drag = null; rol.classList.remove("arrasto"); irPara(Math.max(0, Math.min(valores.length - 1, Math.round(rol.scrollTop / h))), true); };
    rol.addEventListener("pointerup", solta); rol.addEventListener("pointercancel", solta); rol.addEventListener("pointerleave", solta);

    irPara(idx, false); pintar(idx);
    return {
      valor: () => valores[idx],
      definir(v) { idx = indiceDe(valores, v); irPara(idx, false); pintar(idx); },
      valores,
      destruir() { el.innerHTML = ""; el.classList.remove("dr-roda"); },
    };
  }

  const api = { criar, lista, indiceDe, formatar, MEDIDAS_RODA, CSS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DudooRoda = api;
})(typeof window !== "undefined" ? window : globalThis);
