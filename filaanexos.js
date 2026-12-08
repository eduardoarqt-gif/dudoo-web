/* Dudoo Web — IMAGENS DA FILA DE ENVIO (08/12/2026). O armazenamento comum do aparelho (localStorage) é pequeno (cerca de 5 MB) e algumas fotos ainda não enviadas
   já o enchiam. Agora a fila guarda ali só o texto do envio e as imagens vão para o IndexedDB, que comporta centenas de MB. A imagem só sai do envio gravado
   DEPOIS de guardada no IndexedDB; sem IndexedDB (ou se ele recusar) continua junto, como antes. `loja` = {guardar, ler, apagar}: o teste passa uma falsa. */
const DudooAnexos = (() => {
  const BANCO = "dudoo_web_anexos", MINIMO = 20000;
  const abrir = () => new Promise((ok, erro) => {
    if (typeof indexedDB === "undefined") { erro(new Error("sem IndexedDB")); return; }
    const q = indexedDB.open(BANCO, 1);
    q.onupgradeneeded = () => q.result.createObjectStore("a");
    q.onsuccess = () => ok(q.result);
    q.onerror = () => erro(q.error);
  });
  async function transacao(modo, fazer) {
    const bd = await abrir();
    return new Promise((ok, erro) => {
      const t = bd.transaction("a", modo), pedido = fazer(t.objectStore("a"));
      t.oncomplete = () => { bd.close(); ok(pedido && pedido.result); };
      t.onerror = t.onabort = () => { bd.close(); erro(t.error || new Error("não gravou")); };        // aparelho cheio cai aqui
    });
  }
  const banco = {
    guardar: (k, v) => transacao("readwrite", (s) => s.put(v, k)),
    ler: (k) => transacao("readonly", (s) => s.get(k)),
    apagar: (k) => transacao("readwrite", (s) => s.delete(k)),
  };

  const pesados = (payload) => Object.keys(payload || {}).filter((k) => typeof payload[k] === "string" && payload[k].length > MINIMO && payload[k].startsWith("data:"));
  async function tirar(item, loja = banco) {                 // guarda as imagens do envio fora; só então o envio gravado passa a ir sem elas
    const chaves = pesados(item.payload);
    if (!chaves.length) return false;
    try { for (const k of chaves) await loja.guardar(item.id + ":" + k, item.payload[k]); } catch (e) { return false; }
    item.fora = [...new Set([...(item.fora || []), ...chaves])];
    return true;
  }
  const soltar = (item) => (item.fora || []).forEach((k) => { if (item.payload) delete item.payload[k]; });          // tira da memória o que já está guardado
  const enxuta = (fila) => fila.map((i) => { if (!i.fora || !i.payload) return i; const payload = { ...i.payload }; i.fora.forEach((k) => delete payload[k]); return { ...i, payload }; });
  async function repor(item, loja = banco) {                 // "ok" | "sumiu" (não está mais no aparelho) | "falhou" (não consegui ler agora: tenta depois)
    for (const k of item.fora || []) {
      if (item.payload[k]) continue;
      let valor;
      try { valor = await loja.ler(item.id + ":" + k); } catch (e) { return "falhou"; }
      if (!valor) return "sumiu";
      item.payload[k] = valor;
    }
    return "ok";
  }
  async function apagar(item, loja = banco) {
    const chaves = item.fora || [];
    delete item.fora;
    for (const k of chaves) { try { await loja.apagar(item.id + ":" + k); } catch (e) { /* fica um resto no aparelho: não atrapalha */ } }
  }
  return { BANCO, pesados, tirar, soltar, enxuta, repor, apagar };
})();

if (typeof module !== "undefined" && module.exports) module.exports = DudooAnexos;
