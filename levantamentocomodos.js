/* Cômodos dentro de um ambiente (05/12/2026, pedido do Eduardo: quarto + banheiro, lavabo + área de serviço... no MESMO desenho).
   As divisórias que vão de parede a parede (ou terminam em outra divisória) dividem o contorno fechado em cômodos; cada cômodo ganha nome e área exata, calculada pela geometria.
   Modelo: a.comodos = [{ id, x, y, nome }]: (x, y) é o ponto tocado, dentro do cômodo (é onde o rótulo aparece). A área nunca é guardada: sai sempre das divisórias atuais.
   Módulo à parte do editor (levantamentodesenho.js) de propósito: o editor já é grande. Usa de lá só ed, levDesPontosGeo, levDivSeg, levDesTela, levDesMundo, levDesPintar. */

const LEV_COM_TOL = 1.5;                                                  // cm: ponta da divisória "na" borda do cômodo

function levComArea(poly) { let s = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; }
function levComDentro(poly, w) {                                          // ponto dentro do polígono (raio horizontal)
  let dentro = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > w[1]) !== (b[1] > w[1]) && w[0] < (b[0] - a[0]) * (w[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
  }
  return dentro;
}
function levComTBorda(poly, p) {                                          // { i, d } = aresta mais próxima de p, ou null se p não está na borda
  let melhor = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)), d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d <= LEV_COM_TOL && (!melhor || d < melhor.d)) melhor = { i, d };
  }
  return melhor;
}
function levComCortar(poly, A, B) {                                       // corta o polígono pela corda A-B (pontas na borda); devolve [p1, p2] ou null
  const ea = levComTBorda(poly, A), eb = levComTBorda(poly, B); if (!ea || !eb) return null;
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; if (!levComDentro(poly, mid)) return null;
  const P = []; let ia = -1, ib = -1;
  for (let i = 0; i < poly.length; i++) {
    const v = poly[i]; P.push(v);
    if (Math.hypot(v[0] - A[0], v[1] - A[1]) <= LEV_COM_TOL) ia = P.length - 1;
    if (Math.hypot(v[0] - B[0], v[1] - B[1]) <= LEV_COM_TOL) ib = P.length - 1;
    const ins = [];
    if (ea.i === i && Math.hypot(v[0] - A[0], v[1] - A[1]) > LEV_COM_TOL && Math.hypot(poly[(i + 1) % poly.length][0] - A[0], poly[(i + 1) % poly.length][1] - A[1]) > LEV_COM_TOL) ins.push({ k: "a", p: A });
    if (eb.i === i && Math.hypot(v[0] - B[0], v[1] - B[1]) > LEV_COM_TOL && Math.hypot(poly[(i + 1) % poly.length][0] - B[0], poly[(i + 1) % poly.length][1] - B[1]) > LEV_COM_TOL) ins.push({ k: "b", p: B });
    ins.sort((u, w) => Math.hypot(u.p[0] - v[0], u.p[1] - v[1]) - Math.hypot(w.p[0] - v[0], w.p[1] - v[1]));
    ins.forEach((x) => { P.push(x.p); if (x.k === "a") ia = P.length - 1; else ib = P.length - 1; });
  }
  if (ia < 0 || ib < 0 || ia === ib) return null;
  const n = P.length, ciclo = (de, ate) => { const r = []; for (let k = de; ; k = (k + 1) % n) { r.push(P[k]); if (k === ate) break; } return r; };
  const p1 = ciclo(ia, ib), p2 = ciclo(ib, ia);
  return p1.length >= 3 && p2.length >= 3 ? [p1, p2] : null;
}
function levComodosFaces() {                                              // polígonos (cm) em que as divisórias dividem o contorno fechado
  const a = ed.amb; if (!a.fechado) return [];
  const base = levDesPontosGeo(); if (!base || base.length < 3) return [];
  let faces = [base.map((p) => [p[0], p[1]])], pend = (a.divisorias || []).map(levDivSeg).filter(Boolean), mudou = true;
  while (mudou && pend.length) {
    mudou = false;
    for (let k = 0; k < pend.length && !mudou; k++) {
      for (let f = 0; f < faces.length; f++) {
        const r = levComCortar(faces[f], pend[k][0], pend[k][1]);
        if (r) { faces.splice(f, 1, r[0], r[1]); pend.splice(k, 1); mudou = true; break; }
      }
    }
  }
  return faces.filter((p) => levComArea(p) > 100);
}
function levComodoDe(face, a) { return (a.comodos || []).find((c) => levComDentro(face, [c.x, c.y])); }
const levComM2 = (poly) => (levComArea(poly) / 10000).toFixed(2).replace(".", ",");

const LEV_COM_CORES = ["rgba(79,140,196,.13)", "rgba(196,150,79,.15)", "rgba(110,170,110,.14)", "rgba(180,100,140,.13)", "rgba(120,120,190,.14)"];
function levComodosPintar(ctx) {
  const a = ed.amb, ativo = ed.tool === "comodo"; if (!a.fechado || !(a.divisorias || []).length && !(a.comodos || []).length && !ativo) return;
  const faces = levComodosFaces(); if (!faces.length) return;
  ctx.save(); ctx.textAlign = "center";
  faces.forEach((f, k) => {
    const c = levComodoDe(f, a); if (!c && !ativo) return;
    ctx.beginPath(); f.forEach((p, i) => { const [x, y] = levDesTela(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath();
    ctx.fillStyle = c ? LEV_COM_CORES[k % LEV_COM_CORES.length] : "rgba(0,0,0,.04)"; ctx.fill();
    const [tx, ty] = c ? levDesTela(c.x, c.y) : levDesTela(...f.reduce((s, p) => [s[0] + p[0] / f.length, s[1] + p[1] / f.length], [0, 0]));
    ctx.fillStyle = c ? "#1B1B1B" : "#8a867c";
    if (c && c.nome) { ctx.font = "600 14px Jost, sans-serif"; ctx.fillText(c.nome, tx, ty - 2); }
    ctx.font = "12px Jost, sans-serif"; ctx.fillText(`A=${levComM2(f)} m²`, tx, ty + (c && c.nome ? 14 : 4));
  });
  ctx.restore();
}
function levComodoToque(w) {                                              // ferramenta Cômodo: toque dentro de um cômodo dá nome / edita
  const a = ed.amb;
  if (!a.fechado) { avisar("Feche o contorno antes: os cômodos nascem das divisórias dentro dele."); return; }
  const f = levComodosFaces().find((p) => levComDentro(p, w));
  if (!f) { avisar("Toque dentro de um cômodo."); return; }
  const ex = levComodoDe(f, a), m2 = levComM2(f);
  levForm("Cômodo", [{ k: "n", rot: `Nome (ex.: Lavabo, Quarto, Banho) · área ${m2} m²`, v: ex ? ex.nome || "" : "" }, ...(ex ? [{ html: levBotaoExcluir("Tirar o nome deste cômodo") }] : [])], "Salvar", (r) => {
    const antes = levDesSnap(), nome = (r.n || "").trim(); a.comodos = a.comodos || [];
    if (ex) { if (nome) ex.nome = nome; else a.comodos = a.comodos.filter((q) => q.id !== ex.id); }
    else if (nome) a.comodos.push({ id: "c" + levId(), x: Math.round(w[0]), y: Math.round(w[1]), nome });
    levDesMudou(antes);
  });
  if (ex) levLigarExcluir("Tirar o nome deste cômodo?", () => levExcluirItem(ed.amb, "comodos", ex.id));
}
