// Objetos, pilares e vigas no levantamento (05/12/2026): retângulo com centro x,y, L x P x A e giro. Ferramenta "Objeto": tocar no vazio cria, tocar num objeto edita, arrastar move.
// Vai para o DXF (camada ES-ARQ-OBJETOS; viga tracejada, pilar com X) e fica no ambiente (`objetos`). Arquivo à parte para o editor principal não engordar.
const LEV_OBJ_TIPOS = { movel: "Móvel", equip: "Equipamento", pilar: "Pilar", viga: "Viga" };
const LEV_OBJ_COR = { movel: "#8a5a2b", equip: "#2f6f9f", pilar: "#333", viga: "#B35C00" };
function levObjCantos(o) {
  const r = (o.giro || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), l = o.larg / 2, p = o.prof / 2;
  return [[-l, -p], [l, -p], [l, p], [-l, p]].map(([dx, dy]) => [o.x + dx * c - dy * s, o.y + dx * s + dy * c]);
}
function levObjDentro(o, w) {                                            // ponto no retângulo girado (com folga mínima de 12 px para dedo)
  const r = -(o.giro || 0) * Math.PI / 180, dx = w[0] - o.x, dy = w[1] - o.y, lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r), f = 12 / ed.esc;
  return Math.abs(lx) <= o.larg / 2 + f && Math.abs(ly) <= o.prof / 2 + f;
}
function levObjEm(w) { const l = ed.amb.objetos || []; for (let i = l.length - 1; i >= 0; i--) if (levObjDentro(l[i], w)) return l[i]; return null; }
function levObjPadrao(tipo) {                                            // L x P x A (cm) de partida
  const pd = ed.amb.pe_direito || 260;
  return { movel: { larg: 60, prof: 60, alt: 90, base: 0 }, equip: { larg: 60, prof: 60, alt: 90, base: 0 }, pilar: { larg: 20, prof: 20, alt: pd, base: 0 }, viga: { larg: 300, prof: 15, alt: 40, base: Math.max(0, pd - 40) } }[tipo];
}
function levObjDown(w) {                                                 // true se começou arrasto de um objeto existente
  const o = levObjEm(w); if (!o) return false;
  ed.arrasto = { tipo: "objmover", id: o.id, dx: o.x - w[0], dy: o.y - w[1], antes: levDesSnap(), mexeu: false }; return true;
}
function levObjMover(g, w) {
  const o = (ed.amb.objetos || []).find((q) => q.id === g.id); if (!o) return;
  o.x = Math.round(w[0] + g.dx); o.y = Math.round(w[1] + g.dy); levDesPintar();
}
function levObjToque(w) {
  const o = levObjEm(w); if (o) { levObjEditar(o.id); return; }
  levObjEditar(null, [Math.round(w[0]), Math.round(w[1])]);
}
function levObjEditar(id, onde) {
  const a = ed.amb; let o = (a.objetos || []).find((q) => q.id === id); const novo = !o;
  if (novo) o = Object.assign({ id: "ob" + levId(), tipo: ed.objTipo || "movel", nome: "", x: onde[0], y: onde[1], giro: 0 }, levObjPadrao(ed.objTipo || "movel"));
  const num = (k, rot, v) => ({ k, rot, v, num: true });
  levForm(novo ? "Novo objeto" : "Objeto", [
    { k: "t", rot: "Tipo", v: o.tipo, op: Object.entries(LEV_OBJ_TIPOS) },
    { k: "n", rot: "Nome (opcional: sofá, geladeira, P1, V1...)", v: o.nome || "" },
    num("l", "Largura (cm)", o.larg), num("p", "Profundidade (cm)", o.prof), num("h", "Altura (cm)", o.alt || 0), num("b", "Altura da face de baixo, do piso (cm; viga)", o.base || 0),
    num("g", "Giro (graus)", o.giro || 0),
    ...(novo ? [] : [{ html: levBotaoExcluir("Excluir este objeto") }]),
  ], "Salvar", (r) => {
    const antes = levDesSnap();
    Object.assign(o, { tipo: r.t, nome: r.n || "", larg: r.l || o.larg, prof: r.p || o.prof, alt: r.h || null, base: r.b || 0, giro: ((r.g || 0) % 360 + 360) % 360 });
    if (novo) { a.objetos = a.objetos || []; a.objetos.push(o); ed.objTipo = o.tipo; }
    levDesMudou(antes);
  });
  if (!novo) levLigarExcluir("Excluir este objeto?", () => levExcluirItem(ed.amb, "objetos", id));
}
function levObjPintar(ctx) {
  (ed.amb.objetos || []).forEach((o) => {
    const cs = levObjCantos(o).map((p) => levDesTela(p[0], p[1]));
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = LEV_OBJ_COR[o.tipo] || "#333"; ctx.fillStyle = (LEV_OBJ_COR[o.tipo] || "#333") + (o.tipo === "pilar" ? "55" : "18");
    if (o.tipo === "viga") ctx.setLineDash([9, 5]);
    ctx.beginPath(); cs.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    if (o.tipo === "pilar") { ctx.beginPath(); ctx.moveTo(cs[0][0], cs[0][1]); ctx.lineTo(cs[2][0], cs[2][1]); ctx.moveTo(cs[1][0], cs[1][1]); ctx.lineTo(cs[3][0], cs[3][1]); ctx.stroke(); }
    const [cx, cy] = levDesTela(o.x, o.y), t = (o.nome || LEV_OBJ_TIPOS[o.tipo]) + " " + levFmt(o.larg) + "×" + levFmt(o.prof);
    ctx.fillStyle = "#222"; ctx.font = "600 12px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t, cx, cy); ctx.restore();
  });
}
// Norte do pavimento (05/12/2026): ângulo, em graus no sentido horário, da seta N em relação ao "para cima" do desenho (0 = norte para cima). Sai no DXF como seta + N.
function levNorteEditar(pav) {
  if (!pav) return;
  levForm("Norte do pavimento", [{ k: "g", rot: "Ângulo do norte (graus, sentido horário; 0 = para cima do desenho)", v: pav.norte || 0, num: true }], "Salvar", (r) => {
    pav.norte = ((r.g || 0) % 360 + 360) % 360; if (!pav.norte) delete pav.norte; levMarcarSujo(); levDesenhar();
  });
}
