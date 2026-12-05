/* NÚCLEO PADRÃO WEB — DESENHO LIVRE (04/12/2026, Eduardo). Motor de desenho + barra de ferramentas reaproveitáveis em qualquer tela de canvas dos apps web
   (Quadro do Dudoo Web, desenho do Levantamento de obra, e o que vier). FONTE ÚNICA: edite aqui e rode `sincronizar_nucleo_padrao.py` (NUNCA editar a cópia no app).
   O que o módulo faz: lápis, marcador, borracha (apaga o traço inteiro), linha, seta, retângulo, elipse, texto; 3 espessuras; paleta; desfazer/refazer; ponteiro com
   Apple Pencil/dedo/mouse (rejeição de palma, "só Pencil", gesto de 2 dedos avisado ao app); barra vertical padrão (MESMO layout em todos os apps) que abre visível e
   lembra se a pessoa a recolheu. O que NÃO faz: guardar nada nem enviar — a lista de itens é do app (formato do Quadro do Dudoo: lapis/marcador {pontos}, linha/seta {x1,y1,x2,y2},
   retangulo/elipse {x,y,w,h}, texto {x,y,w,h,texto,tamanho}; todos com cor e espessura) em unidades lógicas escolhidas pelo app.
   Uso: const d = DudooDesenho.criar({ itens: () => lista, definirItens: (nova) => ..., paraLogico: (cx, cy) => [x, y], zoom: () => pixelsPorUnidade, repintar: () => ..., aoMudar: () => salvar() });
   O app chama d.ponteiroBaixo/Move/Cima(e) nos eventos do canvas, d.pintar(g) dentro da transformação lógica e d.montarBarra(elemento, extras). */
(function (global) {
  "use strict";

  const CORES = ["#1F1E1B", "#5B5953", "#B24F39", "#E2572B", "#C9A24A", "#4C7A45", "#1F6FB5", "#76668A", "#FFFFFF", "#F5D547"];
  const CORES_MARCADOR = ["#F5D547", "#9BE56B", "#6FD3F5", "#F59BC5", "#F5A74B"];
  const ESPESSURAS = { lapis: [2, 4, 8], marcador: [18, 26, 40], forma: [3, 5, 9] };
  const LIMITE_HISTORICO = 60;
  const CHAVE_BARRA = "dudoo_web_desenho_barra_recolhida";
  const FERRAMENTAS = ["lapis", "marcador", "borracha", "linha", "seta", "retangulo", "elipse", "texto"];
  const NOMES = { lapis: "Lápis", marcador: "Marcador", borracha: "Borracha", linha: "Linha", seta: "Seta", retangulo: "Retângulo", elipse: "Círculo", texto: "Texto" };
  // Ícones em SVG (traço = cor do texto da barra): emoji e símbolos mudam de cor/tamanho conforme o aparelho e o modo escuro; o SVG não.
  const SVG = (corpo) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
  const ICONES = {
    lapis: SVG('<path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z"/><path d="M14 7l3 3"/>'),
    marcador: SVG('<path d="M5 19h6"/><path d="M8 16l-1 3"/><path d="M9 15L18 6l2 2-9 9z" fill="currentColor" fill-opacity=".25"/>'),
    borracha: SVG('<path d="M4 16l8-9 7 6-5 6H8z"/><path d="M9 11l6 6"/><path d="M14 19h6"/>'),
    linha: SVG('<path d="M5 19L19 5"/>'),
    seta: SVG('<path d="M5 19L19 5"/><path d="M10 5h9v9"/>'),
    retangulo: SVG('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
    elipse: SVG('<ellipse cx="12" cy="12" rx="8" ry="6"/>'),
    texto: SVG('<path d="M5 6h14"/><path d="M12 6v13"/><path d="M9 19h6"/>'),
    soPencil: SVG('<path d="M12 3v4"/><path d="M8.5 7h7l-1.2 11L12 21l-2.3-3z"/><path d="M10 12h4"/>'),                // "só Apple Pencil" (caneta)
  };

  // ------------------------------------------------------------ CSS (injetado uma vez; cores próprias: a barra tem fundo claro FIXO e legível no modo escuro)
  const CSS = `
.dd-raiz{--dd-fundo:rgba(255,255,255,.97);--dd-texto:#141412;--dd-texto2:#4A4843;--dd-borda:#B9B4A8;--dd-sel:#E6DFCF;--dd-bronze:#8A6D3B;--dd-ok:#2F7D3B;--dd-topo:calc(env(safe-area-inset-top) + 54px);
  position:absolute;inset:0;pointer-events:none;z-index:6}
.dd-menu{position:absolute;left:calc(env(safe-area-inset-left) + 8px);top:calc(var(--dd-topo) - 46px);width:38px;height:38px;border-radius:50%;pointer-events:auto;padding:0;
  border:1px solid var(--dd-borda);background:var(--dd-fundo);color:var(--dd-texto);display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.dd-menu.on{background:var(--dd-bronze);color:#fff;border-color:var(--dd-bronze)}
.dd-barra{position:absolute;left:calc(env(safe-area-inset-left) + 8px);top:var(--dd-topo);bottom:calc(env(safe-area-inset-bottom) + 10px);width:50px;pointer-events:auto;
  background:var(--dd-fundo);color:var(--dd-texto);border:1px solid var(--dd-borda);border-radius:14px;padding:6px 4px;display:flex;flex-direction:column;align-items:center;
  gap:4px;overflow-y:auto;scrollbar-width:none;box-shadow:0 2px 8px rgba(0,0,0,.18);-webkit-user-select:none;user-select:none}
.dd-barra::-webkit-scrollbar{display:none}
.dd-barra[hidden]{display:none}
.dd-barra hr{width:70%;border:0;border-top:1px solid var(--dd-borda);margin:2px 0;flex:none}
.dd-b{width:40px;height:36px;flex:none;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dd-texto);font-size:17px;line-height:1;padding:0;display:flex;align-items:center;justify-content:center}
.dd-b.on{background:var(--dd-sel);border-color:var(--dd-bronze)}
.dd-b.ok{color:var(--dd-ok);font-weight:700}
.dd-b i{display:block;width:22px;background:var(--dd-texto);border-radius:3px}
.dd-cores{display:grid;grid-template-columns:1fr 1fr;gap:5px}
.dd-cor{width:18px;height:18px;border-radius:50%;border:1px solid var(--dd-borda);padding:0}
.dd-cor.on{outline:2px solid var(--dd-bronze);outline-offset:1px}
.dd-pag{display:flex;flex-direction:column;align-items:center;font-size:11px;color:var(--dd-texto2)}
.dd-pag .dd-b{height:26px;font-size:20px}`;
  function injetarCss() {
    if (global.document.getElementById("dd-css")) return;
    const s = global.document.createElement("style"); s.id = "dd-css"; s.textContent = CSS; global.document.head.appendChild(s);
  }

  // ------------------------------------------------------------ geometria
  function distSeg2(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], c2 = dx * dx + dy * dy;
    const t = c2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / c2));
    const x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1];
    return x * x + y * y;
  }
  // Douglas-Peucker: tira os pontos que não mudam o traço (o comando enviado ao Dudoo tem tamanho máximo).
  function simplificarTraco(pts, tolerancia) {
    if (pts.length < 3) return pts.slice();
    const t2 = tolerancia * tolerancia, manter = new Array(pts.length).fill(false);
    manter[0] = manter[pts.length - 1] = true;
    const pilha = [[0, pts.length - 1]];
    while (pilha.length) {
      const [a, b] = pilha.pop();
      let maior = 0, indice = -1;
      for (let i = a + 1; i < b; i++) { const d = distSeg2(pts[i], pts[a], pts[b]); if (d > maior) { maior = d; indice = i; } }
      if (maior > t2 && indice > 0) { manter[indice] = true; pilha.push([a, indice], [indice, b]); }
    }
    return pts.filter((_p, i) => manter[i]);
  }
  const arred = (n) => Math.round(n * 10) / 10;

  function distanciaAoItem(it, x, y) {
    if (it.tipo === "lapis" || it.tipo === "marcador") {
      let m = Infinity;
      for (let i = 0; i < it.pontos.length; i++) {
        const a = it.pontos[i], b = it.pontos[Math.min(i + 1, it.pontos.length - 1)];
        m = Math.min(m, Math.sqrt(distSeg2([x, y], a, b)) - (it.espessura || 3) / 2);
      }
      return m;
    }
    if (it.tipo === "linha" || it.tipo === "seta") return Math.sqrt(distSeg2([x, y], [it.x1, it.y1], [it.x2, it.y2])) - (it.espessura || 4) / 2;
    if (it.tipo === "retangulo" || it.tipo === "elipse") {
      const dx = Math.max(it.x - x, 0, x - (it.x + it.w)), dy = Math.max(it.y - y, 0, y - (it.y + it.h)), fora = Math.hypot(dx, dy);
      if (fora > 0) return fora;
      return Math.min(x - it.x, it.x + it.w - x, y - it.y, it.y + it.h - y);          // dentro: distância à borda
    }
    if (it.tipo === "texto") { const w = it.w || 300, h = (it.tamanho || 28) * 1.25 * String(it.texto || "").split("\n").length; return (x >= it.x && x <= it.x + w && y >= it.y && y <= it.y + h) ? 0 : 1e9; }
    return 1e9;
  }

  // ------------------------------------------------------------ pintura de um item (o contexto já está na transformação lógica)
  function pintarItem(g, it) {
    g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = it.cor; g.fillStyle = it.cor; g.lineWidth = it.espessura || 3; g.globalAlpha = it.tipo === "marcador" ? 0.45 : (it.opacidade || 1);
    if (it.tipo === "lapis" || it.tipo === "marcador") {
      const p = it.pontos; if (!p.length) return;
      g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      if (p.length === 1) g.lineTo(p[0][0] + 0.01, p[0][1]);
      for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; g.quadraticCurveTo(p[i][0], p[i][1], mx, my); }
      if (p.length > 1) g.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
      g.stroke();
    } else if (it.tipo === "linha" || it.tipo === "seta") {
      g.beginPath(); g.moveTo(it.x1, it.y1); g.lineTo(it.x2, it.y2); g.stroke();
      if (it.tipo === "seta") {
        const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), t = 10 + (it.espessura || 4) * 2.2;
        g.beginPath(); g.moveTo(it.x2, it.y2); g.lineTo(it.x2 - t * Math.cos(a - 0.45), it.y2 - t * Math.sin(a - 0.45));
        g.moveTo(it.x2, it.y2); g.lineTo(it.x2 - t * Math.cos(a + 0.45), it.y2 - t * Math.sin(a + 0.45)); g.stroke();
      }
    } else if (it.tipo === "retangulo") { g.strokeRect(it.x, it.y, it.w, it.h); }
    else if (it.tipo === "elipse") { g.beginPath(); g.ellipse(it.x + it.w / 2, it.y + it.h / 2, Math.abs(it.w / 2), Math.abs(it.h / 2), 0, 0, Math.PI * 2); g.stroke(); }
    else if (it.tipo === "texto") {
      g.globalAlpha = 1; g.font = `${it.tamanho || 28}px Jost, -apple-system, sans-serif`; g.textBaseline = "top";
      String(it.texto || "").split("\n").forEach((linha, i) => g.fillText(linha, it.x, it.y + i * (it.tamanho || 28) * 1.25));
    }
    g.globalAlpha = 1;
  }

  function lerPref() { try { return global.localStorage.getItem(CHAVE_BARRA) === "1"; } catch (e) { return false; } }
  function gravarPref(v) { try { global.localStorage.setItem(CHAVE_BARRA, v ? "1" : "0"); } catch (e) { /* sem armazenamento: vale só nesta abertura */ } }

  // ------------------------------------------------------------ o motor
  function criar(opts) {
    const o = Object.assign({ fatorEspessura: () => 1, zoomBase: () => 1, aoMudar() {}, repintar() {}, gesto() {}, soPencil: false, aoMudarSoPencil() {}, ativo: () => true }, opts || {});
    const d = {
      ferramenta: "lapis", cor: CORES[0], corMarcador: CORES_MARCADOR[0], largura: 1, soPencil: !!o.soPencil, recolhida: lerPref(),
      historico: [], refazerPilha: [], ponteiros: new Map(), traco: null, forma: null, gestoAtivo: false, ultimoPencil: 0, apagou: false, raiz: null, extras: {},
    };
    const itens = () => o.itens();
    const espessuraAtual = () => (ESPESSURAS[d.ferramenta === "lapis" ? "lapis" : d.ferramenta === "marcador" ? "marcador" : "forma"][d.largura]) * o.fatorEspessura();
    const corAtual = () => (d.ferramenta === "marcador" ? d.corMarcador : d.cor);

    d.empurrarHistorico = function () {
      d.historico.push(JSON.stringify(itens()));
      if (d.historico.length > LIMITE_HISTORICO) d.historico.shift();
      d.refazerPilha = [];
    };
    d.reiniciarHistorico = function () { d.historico = []; d.refazerPilha = []; d.renderizarBarra(); };
    d.desfazer = function () {
      if (!d.historico.length) return;
      d.refazerPilha.push(JSON.stringify(itens())); o.definirItens(JSON.parse(d.historico.pop())); o.aoMudar(); o.repintar();
    };
    d.refazer = function () {
      if (!d.refazerPilha.length) return;
      d.historico.push(JSON.stringify(itens())); o.definirItens(JSON.parse(d.refazerPilha.pop())); o.aoMudar(); o.repintar();
    };
    d.cancelarEmCurso = function () { d.traco = null; d.forma = null; d.ponteiros.clear(); d.gestoAtivo = false; };
    d.pintar = function (g) {                                   // dentro da transformação lógica, depois dos itens do app
      for (const it of itens()) pintarItem(g, it);
      if (d.traco) pintarItem(g, d.traco);
      if (d.forma) pintarItem(g, d.forma);
    };

    // ---- ponteiros
    function dois() { return [...d.ponteiros.values()].slice(0, 2); }
    d.ponteiroBaixo = function (e) {
      if (e.target && e.target.setPointerCapture) { try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* ponteiro já solto */ } }
      if (e.pointerType === "pen") d.ultimoPencil = Date.now();
      if (e.pointerType === "touch" && (d.soPencil || Date.now() - d.ultimoPencil < 1500) && d.ponteiros.size === 0 && e.isPrimary) {
        d.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, tipo: "ignorado" });      // palma / dedo com o Pencil em uso: só conta pra gesto de 2 dedos
        return;
      }
      d.ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY, tipo: e.pointerType });
      const validos = [...d.ponteiros.values()].filter((p) => p.tipo === "touch" || p.tipo === "ignorado");
      if (validos.length >= 2) {                                                            // 2 dedos: o app move/amplia a vista (cancela o traço em curso)
        d.traco = null; d.forma = null; d.gestoAtivo = true; o.gesto("inicio", dois()); o.repintar(); return;
      }
      const [x, y] = o.paraLogico(e.clientX, e.clientY), f = d.ferramenta;
      if (f === "lapis" || f === "marcador") d.traco = { tipo: f, pontos: [[x, y]], cor: corAtual(), espessura: espessuraAtual(), opacidade: 1 };
      else if (f === "borracha") { d.empurrarHistorico(); d.apagou = false; d.apagarEm(x, y); }
      else if (f === "texto") { d.ponteiros.delete(e.pointerId); d.pedirTexto(x, y); }
      else d.forma = { tipo: f, x1: x, y1: y, x2: x, y2: y, cor: corAtual(), espessura: espessuraAtual() };
      o.repintar();
    };
    d.ponteiroMove = function (e) {
      const p = d.ponteiros.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (d.gestoAtivo) { const par = dois(); if (par.length < 2) return; o.gesto("move", par); return; }
      if (p.tipo === "ignorado") return;
      const eventos = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], zoom = o.zoom();
      for (const ev of (eventos.length ? eventos : [e])) {
        const [x, y] = o.paraLogico(ev.clientX, ev.clientY);
        if (d.traco) {
          const ult = d.traco.pontos[d.traco.pontos.length - 1];
          if (Math.hypot(x - ult[0], y - ult[1]) * zoom >= 1.5) d.traco.pontos.push([x, y]);
        } else if (d.forma) { d.forma.x2 = x; d.forma.y2 = y; if (ev.shiftKey && (d.forma.tipo === "linha" || d.forma.tipo === "seta")) alinharReta(d.forma); }
        else if (d.ferramenta === "borracha") d.apagarEm(x, y);
      }
      o.repintar();
    };
    function alinharReta(f) {
      const dx = f.x2 - f.x1, dy = f.y2 - f.y1, a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(dx, dy);
      f.x2 = f.x1 + l * Math.cos(a); f.y2 = f.y1 + l * Math.sin(a);
    }
    d.ponteiroCima = function (e) {
      if (!d.ponteiros.has(e.pointerId)) return;
      d.ponteiros.delete(e.pointerId);
      if (d.gestoAtivo) { if (d.ponteiros.size < 2) { d.gestoAtivo = false; o.gesto("fim", []); } if (d.ponteiros.size === 0) o.repintar(); return; }
      const lista = itens();
      if (d.traco) {
        const t = d.traco; d.traco = null; d.empurrarHistorico();
        t.pontos = simplificarTraco(t.pontos, 0.5 / Math.max(0.2, o.zoom() / (o.zoomBase() || 1))).map((p) => [arred(p[0]), arred(p[1])]);
        lista.push(t);
      } else if (d.forma) {
        const f = d.forma; d.forma = null;
        if (Math.hypot(f.x2 - f.x1, f.y2 - f.y1) > 4 * o.fatorEspessura()) {
          d.empurrarHistorico();
          if (f.tipo === "retangulo" || f.tipo === "elipse") lista.push({ tipo: f.tipo, x: Math.min(f.x1, f.x2), y: Math.min(f.y1, f.y2), w: Math.abs(f.x2 - f.x1), h: Math.abs(f.y2 - f.y1), cor: f.cor, espessura: f.espessura });
          else lista.push({ tipo: f.tipo, x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, cor: f.cor, espessura: f.espessura });
        }
      }
      o.aoMudar(); o.repintar();
    };
    d.apagarEm = function (x, y) {
      const raio = 14 / o.zoom() * (o.zoomBase() || 1) + 4, lista = itens(), antes = lista.length;
      const resto = lista.filter((it) => distanciaAoItem(it, x, y) > raio);
      if (resto.length !== antes) { o.definirItens(resto); d.apagou = true; }
    };
    d.pedirTexto = function (x, y) {
      const colocar = (texto) => {
        texto = String(texto || "").trim(); if (!texto) return false;
        const f = o.fatorEspessura();
        d.empurrarHistorico();
        itens().push({ tipo: "texto", x, y, w: 360 * f, h: 80 * f, texto, tamanho: 28 * f, cor: d.cor });
        o.aoMudar(); o.repintar(); d.renderizarBarra();
      };
      if (o.pedirTexto) { o.pedirTexto(x, y, colocar); return; }
      const t = global.prompt ? global.prompt("Texto") : ""; if (t) colocar(t);
    };
    d.definirSoPencil = function (v) { d.soPencil = !!v; o.aoMudarSoPencil(d.soPencil); d.renderizarBarra(); };

    // ---- barra (MESMO layout em todos os apps: ferramentas, espessuras, cores, desfazer/refazer + o que o app acrescentar)
    d.montarBarra = function (pai, extras) {
      injetarCss();
      if (d.raiz) d.desmontarBarra();
      d.extras = extras || {};
      pai.classList.add("dd-raiz");
      pai.innerHTML = `<button class="dd-menu" data-dd-menu aria-label="Ferramentas do desenho" title="Mostrar ou recolher as ferramentas">${ICONES.lapis}</button><div class="dd-barra" data-dd-barra></div>`;
      d.raiz = pai;
      pai.addEventListener("click", aoClicar);
      d.renderizarBarra();
    };
    d.desmontarBarra = function () {
      if (!d.raiz) return;
      d.raiz.removeEventListener("click", aoClicar); d.raiz.classList.remove("dd-raiz"); d.raiz.innerHTML = ""; d.raiz = null; d.cancelarEmCurso();
    };
    d.alternarBarra = function () { d.recolhida = !d.recolhida; gravarPref(d.recolhida); d.renderizarBarra(); };
    d.renderizarBarra = function () {
      if (!d.raiz) return;
      const b = d.raiz.querySelector("[data-dd-barra]"), m = d.raiz.querySelector("[data-dd-menu]");
      if (!b || !m) return;
      b.hidden = d.recolhida; m.classList.toggle("on", d.recolhida);
      if (d.recolhida) return;
      const ferr = FERRAMENTAS.map((k) => `<button class="dd-b${d.ferramenta === k ? " on" : ""}" data-dd-ferr="${k}" aria-label="${NOMES[k]}" title="${NOMES[k]}">${ICONES[k]}</button>`).join("");
      const cores = d.ferramenta === "marcador" ? CORES_MARCADOR : CORES, sel = d.ferramenta === "marcador" ? d.corMarcador : d.cor;
      const paleta = `<div class="dd-cores">${cores.map((c) => `<button class="dd-cor${c === sel ? " on" : ""}" style="background:${c}" data-dd-cor="${c}" aria-label="cor ${c}"></button>`).join("")}</div>`;
      const larg = [0, 1, 2].map((i) => `<button class="dd-b${d.largura === i ? " on" : ""}" data-dd-larg="${i}" aria-label="espessura ${i + 1}"><i style="height:${2 + i * 3}px"></i></button>`).join("");
      const ex = d.extras, acoes = ex.acoes ? ex.acoes() : "", depois = ex.depois ? ex.depois() : "";
      b.innerHTML = `${ferr}<hr>${larg}<hr>${paleta}<hr>
        ${ex.semDesfazer ? "" : '<button class="dd-b" data-dd-acao="desfazer" aria-label="Desfazer" title="Desfazer">↶</button><button class="dd-b" data-dd-acao="refazer" aria-label="Refazer" title="Refazer">↷</button>'}${acoes}${depois ? "<hr>" + depois : ""}`;
    };
    function aoClicar(e) {
      const t = e.target.closest ? e.target : null; if (!t) return;
      const f = t.closest("[data-dd-ferr]"), c = t.closest("[data-dd-cor]"), l = t.closest("[data-dd-larg]"), a = t.closest("[data-dd-acao]"), m = t.closest("[data-dd-menu]");
      if (m) { d.alternarBarra(); return; }
      if (f) { d.ferramenta = f.dataset.ddFerr; d.renderizarBarra(); if (o.aoEscolher) o.aoEscolher(d.ferramenta); return; }
      if (c) { if (d.ferramenta === "marcador") d.corMarcador = c.dataset.ddCor; else d.cor = c.dataset.ddCor; d.renderizarBarra(); return; }
      if (l) { d.largura = +l.dataset.ddLarg; d.renderizarBarra(); return; }
      if (a) { if (a.dataset.ddAcao === "desfazer") d.desfazer(); else if (a.dataset.ddAcao === "refazer") d.refazer(); }
    }
    return d;
  }

  const api = { criar, pintarItem, simplificarTraco, distanciaAoItem, distSeg2, arred, CORES, CORES_MARCADOR, ESPESSURAS, FERRAMENTAS, ICONES, CSS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DudooDesenho = api;
})(typeof window !== "undefined" ? window : globalThis);
