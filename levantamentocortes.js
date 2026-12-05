// Detalhes cotados em corte (05/12/2026): perfil desenhado por passos (direção + cm), ex.: soleira "C 3, D 15, B 3". Cada passo vira um trecho cotado no DXF ("Detalhes em corte").
// Guardado em `amb.cortes = [{ id, titulo, passos: [{ dir: "d"|"e"|"c"|"b", cm }] }]`; o Dudoo do PC gera o DXF (modo "Detalhes em corte (ambiente)").
const LEV_CORTE_DIR = { d: [1, 0, "→"], e: [-1, 0, "←"], c: [0, -1, "↑"], b: [0, 1, "↓"] };
function levCorteLer(texto) {                                            // "C 3, D 15, ↓3" -> passos
  const mapa = { "→": "d", "←": "e", "↑": "c", "↓": "b" }, passos = [];
  String(texto || "").replace(/([A-Za-zÀ-ÿ]+|[→←↑↓])\s*(\d+(?:[.,]\d+)?)/g, (_m, d, n) => { const k = mapa[d] || d[0].toLowerCase(), cm = parseFloat(n.replace(",", ".")); if (LEV_CORTE_DIR[k] && cm > 0) passos.push({ dir: k, cm }); return ""; });
  return passos;
}
const levCorteTexto = (c) => c.passos.map((p) => LEV_CORTE_DIR[p.dir][2] + " " + levFmt(p.cm)).join(", ");
function levCorteSvg(c) {
  let x = 0, y = 0; const pts = [[0, 0]]; c.passos.forEach((p) => { x += LEV_CORTE_DIR[p.dir][0] * p.cm; y += LEV_CORTE_DIR[p.dir][1] * p.cm; pts.push([x, y]); });
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0), k = Math.min(200 / w, 90 / h), m = 8;
  const d = pts.map((p, i) => (i ? "L" : "M") + ((p[0] - x0) * k + m).toFixed(1) + " " + ((p[1] - y0) * k + m).toFixed(1)).join(" ");
  return `<svg viewBox="0 0 ${(w * k + 2 * m).toFixed(0)} ${(h * k + 2 * m).toFixed(0)}" width="${Math.min(220, w * k + 2 * m).toFixed(0)}" style="max-width:100%"><path d="${d}" fill="none" stroke="#222" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
function levCortesAbrir() {
  const a = levAmb(); if (!a) return;
  abrirFolha("Detalhes em corte · " + a.nome, `${(a.cortes || []).map((c) => `<div class="card lev-card toque" data-lev="corte-edita" data-id="${c.id}"><b>${esc(c.titulo || "Detalhe em corte")}</b><div class="mini">${esc(levCorteTexto(c))}</div>${levCorteSvg(c)}</div>`).join("") || '<div class="mini">Nenhum ainda.</div>'}
    <button class="btn peq" data-lev="corte-novo">Novo detalhe em corte</button>
    <div class="mini">Descreva o perfil por passos: direção (D direita, E esquerda, C cima, B baixo) e a medida em cm. Ex.: soleira = C 3, D 15, B 3. Cada trecho sai cotado no DXF.</div>`, "Fechar", () => true);
}
function levCorteEditar(id) {
  const a = levAmb(); if (!a) return; let c = (a.cortes || []).find((x) => x.id === id); const novo = !c;
  if (novo) c = { id: "ct" + levId(), titulo: "", passos: [] };
  levForm(novo ? "Novo detalhe em corte" : "Detalhe em corte", [
    { k: "t", rot: "Título (ex.: Soleira da porta, Degrau do box)", v: c.titulo || "" },
    { k: "p", rot: "Passos (ex.: C 3, D 15, B 3)", v: levCorteTexto(c).replace(/[→←↑↓]/g, (s) => ({ "→": "D", "←": "E", "↑": "C", "↓": "B" }[s])), area: true },
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir este detalhe") }]),
  ], "Salvar", (r) => {
    const passos = levCorteLer(r.p); if (!passos.length) { avisar("Escreva ao menos um passo, ex.: C 3, D 15."); return false; }
    c.titulo = r.t || ""; c.passos = passos; if (novo) { a.cortes = a.cortes || []; a.cortes.push(c); } levTocar(); setTimeout(levCortesAbrir, 0);
  });
  if (!novo) levLigarExcluir("Excluir este detalhe em corte?", () => { levExcluirItem(a, "cortes", id); setTimeout(levCortesAbrir, 0); });
}
