/* Dudoo Web — LEVANTAMENTO: LISTA DE OBJETOS pré-cadastrados (07/12/2026, Eduardo). Espelho de `app/core/nucleo_arq/levantamentocatalogo.py`.
   LEV_CATALOGO_FABRICA é a CÓPIA de `app/assets/levantamento/objetos.json` (a fonte; o teste reprova se divergir). O escritório guarda só as diferenças, item a item, com a hora:
   vão ao computador pelo comando "objetos_lista" e voltam na foto; vale a mudança mais recente de cada item. Objeto já inserido não muda quando a lista muda. */
"use strict";

const LEV_CATALOGO_CHAVE = "dudoo_lev_objetos";
const LEV_CATALOGO_FABRICA = [
 {"id": "sofa2", "nome": "Sofá 2 lugares", "tipo": "movel", "l": 160, "p": 95, "a": 85, "base": 0},
 {"id": "sofa3", "nome": "Sofá 3 lugares", "tipo": "movel", "l": 210, "p": 95, "a": 85, "base": 0},
 {"id": "poltrona", "nome": "Poltrona", "tipo": "movel", "l": 80, "p": 80, "a": 80, "base": 0},
 {"id": "mesajantar", "nome": "Mesa de jantar", "tipo": "movel", "l": 160, "p": 90, "a": 75, "base": 0},
 {"id": "mesacentro", "nome": "Mesa de centro", "tipo": "movel", "l": 100, "p": 60, "a": 40, "base": 0},
 {"id": "cadeira", "nome": "Cadeira", "tipo": "movel", "l": 48, "p": 50, "a": 85, "base": 0},
 {"id": "camasolteiro", "nome": "Cama de solteiro", "tipo": "movel", "l": 88, "p": 188, "a": 55, "base": 0},
 {"id": "camacasal", "nome": "Cama de casal", "tipo": "movel", "l": 138, "p": 188, "a": 55, "base": 0},
 {"id": "camaqueen", "nome": "Cama queen", "tipo": "movel", "l": 158, "p": 198, "a": 55, "base": 0},
 {"id": "camaking", "nome": "Cama king", "tipo": "movel", "l": 193, "p": 203, "a": 55, "base": 0},
 {"id": "criado", "nome": "Criado-mudo", "tipo": "movel", "l": 50, "p": 40, "a": 55, "base": 0},
 {"id": "guardaroupa", "nome": "Guarda-roupa", "tipo": "movel", "l": 180, "p": 60, "a": 220, "base": 0},
 {"id": "armario", "nome": "Armário", "tipo": "movel", "l": 120, "p": 55, "a": 220, "base": 0},
 {"id": "bancada", "nome": "Bancada", "tipo": "movel", "l": 180, "p": 60, "a": 90, "base": 0},
 {"id": "rack", "nome": "Rack", "tipo": "movel", "l": 180, "p": 45, "a": 50, "base": 0},
 {"id": "escrivaninha", "nome": "Escrivaninha", "tipo": "movel", "l": 120, "p": 60, "a": 75, "base": 0},
 {"id": "aparador", "nome": "Aparador", "tipo": "movel", "l": 120, "p": 40, "a": 80, "base": 0},
 {"id": "estante", "nome": "Estante", "tipo": "movel", "l": 100, "p": 35, "a": 200, "base": 0},
 {"id": "geladeira", "nome": "Geladeira", "tipo": "equip", "l": 75, "p": 75, "a": 185, "base": 0},
 {"id": "fogao", "nome": "Fogão", "tipo": "equip", "l": 60, "p": 60, "a": 90, "base": 0},
 {"id": "cooktop", "nome": "Cooktop", "tipo": "equip", "l": 60, "p": 52, "a": 8, "base": 90},
 {"id": "forno", "nome": "Forno de embutir", "tipo": "equip", "l": 60, "p": 55, "a": 60, "base": 90},
 {"id": "microondas", "nome": "Micro-ondas", "tipo": "equip", "l": 50, "p": 40, "a": 30, "base": 120},
 {"id": "lavaloucas", "nome": "Lava-louças", "tipo": "equip", "l": 60, "p": 60, "a": 85, "base": 0},
 {"id": "coifa", "nome": "Coifa", "tipo": "equip", "l": 90, "p": 50, "a": 60, "base": 160},
 {"id": "lavadora", "nome": "Lavadora de roupas", "tipo": "equip", "l": 65, "p": 70, "a": 105, "base": 0},
 {"id": "secadora", "nome": "Secadora", "tipo": "equip", "l": 60, "p": 65, "a": 85, "base": 0},
 {"id": "tanque", "nome": "Tanque", "tipo": "equip", "l": 55, "p": 45, "a": 90, "base": 0},
 {"id": "vaso", "nome": "Vaso sanitário", "tipo": "equip", "l": 40, "p": 65, "a": 42, "base": 0},
 {"id": "cuba", "nome": "Cuba", "tipo": "equip", "l": 50, "p": 40, "a": 15, "base": 75},
 {"id": "arcondicionado", "nome": "Ar-condicionado (split)", "tipo": "equip", "l": 90, "p": 22, "a": 30, "base": 220},
 {"id": "tv", "nome": "TV", "tipo": "equip", "l": 140, "p": 6, "a": 80, "base": 90},
 {"id": "aquecedor", "nome": "Aquecedor", "tipo": "equip", "l": 40, "p": 25, "a": 65, "base": 120}
];
const levCatalogoDif = () => ler(LEV_CATALOGO_CHAVE, {}) || {};
function levCatalogoMesclar(daqui, deLa) {                               // por id, vale a mudança mais recente
  const r = Object.assign({}, daqui);
  Object.entries(deLa || {}).forEach(([id, d]) => { if (d && d.em && (!r[id] || d.em > (r[id].em || ""))) r[id] = d; });
  return r;
}
function levCatalogoEfetiva(dif, comOcultos) {
  const base = new Map(LEV_CATALOGO_FABRICA.map((i) => [i.id, Object.assign({}, i)])), deFabrica = new Set(base.keys());
  Object.entries(dif || {}).forEach(([id, d]) => {
    if (d.excluido) base.delete(id);
    else if (!d.restaurado && d.nome) { const i = Object.assign({ id }, d); delete i.em; base.set(id, i); }
  });
  const l = [...base.values()].map((i) => Object.assign(i, { proprio: !deFabrica.has(i.id) }));
  return comOcultos ? l : l.filter((i) => !i.oculto);
}
const levCatalogo = (comOcultos) => levCatalogoEfetiva(levCatalogoDif(), comOcultos);
const levCatalogoItem = (id) => (id ? levCatalogo(true).find((i) => i.id === id) || null : null);
function levCatalogoReceber(foto) {                                      // o que veio do computador (outro aparelho ou o PC) entra sem apagar o que foi mudado aqui
  const l = foto && foto.objetos_lista; if (l && l.itens) gravar(LEV_CATALOGO_CHAVE, levCatalogoMesclar(levCatalogoDif(), l.itens));
}
function levCatalogoGravar(mudancas) {
  const agora = new Date().toISOString(), antes = levCatalogoDif(), itens = {};
  Object.entries(mudancas).forEach(([id, d]) => {                       // nunca atrás da mudança anterior do item (relógios diferem)
    const a = (antes[id] || {}).em || "";
    itens[id] = Object.assign({}, d, { em: agora > a ? agora : new Date(Date.parse(a) + 1).toISOString() });
  });
  gravar(LEV_CATALOGO_CHAVE, Object.assign(levCatalogoDif(), itens));
  comando("objetos_lista", { itens });
}
const levCatalogoDados = (i, extra) => Object.assign({ nome: i.nome, tipo: i.tipo, l: i.l, p: i.p, a: i.a, base: i.base || 0 }, i.oculto ? { oculto: true } : {}, extra);
const levCatalogoOpcoes = (tipo, atual) => {                             // [id, nome] do tipo, com o do objeto mesmo se estiver oculto
  const l = levCatalogo(true).filter((i) => i.tipo === tipo && (!i.oculto || i.id === atual)).map((i) => [i.id, i.nome]);
  return l.concat([["", "Outro (nome livre)"]]);
};
// ------------------------------------------------------------------ editar a lista (mesma folha das outras listas do levantamento)
function levCatalogoAbrir(voltar) {
  const tipos = LEV_OBJ_TIPOS, itens = levCatalogo(true);
  const linha = (i) => `<div class="lev-cat-lin${i.oculto ? " oculto" : ""}" data-cat="${esc(i.id)}"><div><b>${esc(i.nome)}</b><div class="mini">${levFmt(i.l)} × ${levFmt(i.p)} × ${levFmt(i.a)} cm${i.base ? " · a " + levFmt(i.base) + " do piso" : ""}${i.oculto ? " · oculto" : ""}${i.proprio ? " · do escritório" : ""}</div></div>
    <div class="lev-cat-bt"><button type="button" class="btn o peq" data-cat-ac="editar">Editar</button><button type="button" class="btn o peq" data-cat-ac="ocultar">${i.oculto ? "Mostrar" : "Ocultar"}</button><button type="button" class="btn o peq" data-cat-ac="excluir">Excluir</button></div></div>`;
  abrirFolha("Medidas padrão dos objetos", `<div class="mini">Vale para o escritório inteiro (todos os aparelhos). Mudar a lista não muda objetos já colocados nas plantas.</div>
    <div class="lev-cat-topo"><button type="button" class="btn peq" data-cat-ac="novo">+ Novo item</button><button type="button" class="btn o peq" data-cat-ac="fabrica">Restaurar os de fábrica</button></div>
    ${Object.entries(tipos).map(([t, nome]) => `<div class="lev-padrao-tit">${nome}</div>${itens.filter((i) => i.tipo === t).map(linha).join("")}`).join("")}`, "Fechar", () => { if (voltar) setTimeout(voltar, 50); return true; });
  levFolhaArrumar();
  const folha = document.querySelector("#folha .folha-caixa"); if (!folha) return;
  folha.querySelectorAll("[data-cat-ac]").forEach((b) => b.addEventListener("click", () => {
    const ac = b.dataset.catAc, lin = b.closest("[data-cat]"), i = lin && levCatalogoItem(lin.dataset.cat);
    if (ac === "novo") { levCatalogoEditar(null, voltar); return; }
    if (ac === "editar") { levCatalogoEditar(i, voltar); return; }
    if (ac === "ocultar") levCatalogoGravar({ [i.id]: levCatalogoDados(i, { oculto: !i.oculto }) });
    else if (ac === "excluir") { if (!confirm(`Excluir "${i.nome}" da lista do escritório? Objetos já colocados nas plantas não mudam.`)) return; levCatalogoGravar({ [i.id]: { excluido: true } }); }
    else if (ac === "fabrica") {
      if (!confirm("Restaurar os itens de fábrica? Nomes, medidas, ocultos e excluídos de fábrica voltam ao original. Os itens criados pelo escritório ficam.")) return;
      const ids = new Set(LEV_CATALOGO_FABRICA.map((x) => x.id)), m = {};
      Object.keys(levCatalogoDif()).forEach((id) => { if (ids.has(id)) m[id] = { restaurado: true }; });
      if (Object.keys(m).length) levCatalogoGravar(m);
    }
    levCatalogoAbrir(voltar);
  }));
}
function levCatalogoEditar(item, voltar) {
  const i = item || { tipo: ed.objTipo || "movel", nome: "", l: 60, p: 60, a: 90, base: 0 };
  const roda = (k, rot, v, min, max) => ({ k, rot, v, zero: true, roda: { min, max, passo: 1, passos: [1, 5, 10], padrao: v } });
  levForm(item ? "Editar item da lista" : "Novo item da lista", [
    { k: "t", rot: "Tipo", v: i.tipo, op: Object.entries(LEV_OBJ_TIPOS) }, { k: "n", rot: "Nome", v: i.nome },
    roda("l", "Largura (cm)", i.l, 1, 1000), roda("p", "Profundidade (cm)", i.p, 1, 600), roda("h", "Altura (cm)", i.a, 0, 400), roda("b", "Altura do piso (cm)", i.base || 0, 0, 400),
  ], "Salvar", (r) => {
    if (!r.n) { avisar("Dê um nome ao item."); return false; }
    levCatalogoGravar({ [item ? item.id : "u" + levId()]: levCatalogoDados({ nome: r.n, tipo: r.t, l: r.l || i.l, p: r.p || i.p, a: r.h ?? i.a, base: r.b || 0, oculto: i.oculto }) });
    setTimeout(() => levCatalogoAbrir(voltar), 50);
  });
}
