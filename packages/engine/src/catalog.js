// Calculadora 9Dragons v3 — Catálogo de dados em pacotes versionados.
// Sem dependências. ES module: `import Catalogo from "@calc9d/engine/catalog"` (no navegador também vira o global `Catalogo`).
// Um pacote é um JSON { formato:"calc9d-pacote", id, versao, ... } (veja API.md).
const Catalogo = (() => {
  const FORMATO = "calc9d-pacote";
  const VERSAO_FORMATO = 3;

  // ---------- Vocabulário ----------
  const TIPOS = ["arma", "Hat", "Jacket", "Pants", "Wristbands", "Boots", "Deco", "Bag", "Belonging", "Relic"];
  const ORDEM_ROUPAS = ["Hat", "Jacket", "Pants", "Wristbands", "Boots"];
  const GRUPO_DO_TIPO = { arma:"arma", Hat:"roupa", Jacket:"roupa", Pants:"roupa", Wristbands:"roupa", Boots:"roupa", Deco:"deco", Bag:"bag", Belonging:"belonging", Relic:"relic" };
  const GRUPOS = ["arma", "roupa", "deco", "bag", "belonging", "relic"];
  const TIPOS_ARMA_PADRAO = ["Spear", "Axe", "Sword", "Saber", "Staff", "Polearm", "Bracer", "Wheel", "Dagger", "Fan", "Bow", "Outro"];
  const PARES_BAG = ["12", "34"];
  const REFINO_MAX = 18, REFINO_MAX_ROUPA = 15, SCROLL_VALORES = [0, 1, 2];   // arma +18 (+ Scroll +1/+2); roupas +15
  const THUMB_MAX = 200000; // caracteres de data URL (~150 KB de imagem)
  const RE_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
  const RE_THUMB = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  // Miniatura publicada no pacote de dados do site: arquivo com hash (packages/data/thumbs/<hash>.webp), caminho relativo.
  // Só caminhos relativos "…/thumbs/<hex>.<ext>": nada de link externo (privacidade) nem caracteres que escapem do atributo src.
  const RE_THUMB_ARQ = /^(?:[a-z0-9_-]+\/)*thumbs\/[a-f0-9]{8,64}\.(png|jpe?g|webp|gif)$/;

  // Slots do personagem (grade do jogo). aceita = tipo de item; par = par de bag.
  const SLOTS = [
    { id:"arma", tipo:"arma", refino:true, scroll:true, orn:4 },
    { id:"arma2", tipo:"arma", secundaria:true },              // atributos não contam
    ...ORDEM_ROUPAS.map(t => ({ id:t, tipo:t, refino:true, orn:4 })),
    { id:"Deco", tipo:"Deco", orn:4 },
    { id:"Bag1", tipo:"Bag", par:"12" }, { id:"Bag2", tipo:"Bag", par:"12" },
    { id:"Bag3", tipo:"Bag", par:"34" }, { id:"Bag4", tipo:"Bag", par:"34" },
    { id:"Belonging1", tipo:"Belonging" }, { id:"Belonging2", tipo:"Belonging" },
    ...Array.from({ length:16 }, (_, i) => ({ id:"R" + (i + 1), tipo:"Relic" })),
  ];
  const SLOT = Object.fromEntries(SLOTS.map(s => [s.id, s]));
  const COLECOES = ["itens", "ornamentos", "epithets", "pets", "pet_comuns", "band", "classes"];

  const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const ehObj = o => o && typeof o === "object" && !Array.isArray(o);
  const num = v => typeof v === "number" && isFinite(v);

  // ---------- Validação ----------
  // Retorna { ok, erros:[{caminho,msg}], avisos:[{caminho,msg}] }. Não altera o pacote.
  function validarPacote(p, opcoes = {}) {
    const erros = [], avisos = [];
    const E = (c, m) => erros.push({ caminho:c, msg:m }), A = (c, m) => avisos.push({ caminho:c, msg:m });
    const efConhecidos = opcoes.efeitos || (typeof Motor3 !== "undefined" && Motor3.EFEITOS) || null;
    const tiposArma = new Set([...TIPOS_ARMA_PADRAO, ...((p && p.tipos_arma) || []), ...(opcoes.tiposArma || [])]);

    if (!ehObj(p)) { E("(raiz)", "O pacote precisa ser um objeto JSON { ... }."); return { ok:false, erros, avisos }; }
    if (p.formato !== FORMATO) E("formato", `Deve ser "${FORMATO}" (veio ${JSON.stringify(p.formato)}).`);
    if (p.versao_formato !== undefined && p.versao_formato > VERSAO_FORMATO) A("versao_formato", `Pacote feito para versão ${p.versao_formato} do formato; esta calculadora entende até ${VERSAO_FORMATO}.`);
    if (typeof p.id !== "string" || !RE_ID.test(p.id)) E("id", "Identificador obrigatório: letras, números, _ - . : (até 64).");
    if (typeof p.versao !== "string" || !p.versao.trim()) E("versao", 'Versão obrigatória, ex.: "2026.12.22".');
    if (p.depende !== undefined && !(Array.isArray(p.depende) && p.depende.every(x => typeof x === "string"))) E("depende", "Deve ser uma lista de ids de pacotes.");

    const efeito = (c, ef, opcional) => {
      if (ef === null && opcional) return;
      if (!ehObj(ef)) return E(c, "Efeitos devem ser um objeto { Chave: número }.");
      for (const k in ef) {
        if (!num(ef[k])) E(`${c}.${k}`, `Valor não numérico (${JSON.stringify(ef[k])}).`);
        else if (efConhecidos && !(k in efConhecidos)) A(`${c}.${k}`, `Chave de efeito desconhecida "${k}" (será somada, mas não aparece em nenhum total da tela).`);
      }
    };
    const lista = (nome, fn) => {
      const v = p[nome]; if (v === undefined) return;
      if (!Array.isArray(v)) return E(nome, "Deve ser uma lista [ ... ].");
      const vistos = new Set();
      v.forEach((x, i) => {
        const c = `${nome}[${i}]`;
        if (!ehObj(x)) return E(c, "Cada entrada deve ser um objeto.");
        if (typeof x.id !== "string" || !RE_ID.test(x.id)) return E(c + ".id", "id obrigatório (letras, números, _ - . :).");
        if (vistos.has(x.id)) E(c + ".id", `id "${x.id}" repetido neste pacote.`); vistos.add(x.id);
        if (x._mesclar) { if (x.ef !== undefined) efeito(c + ".ef", x.ef, true); if (x.thumb !== undefined) thumb(c + ".thumb", x.thumb); return; }
        if (typeof x.nome !== "string" || !x.nome.trim()) E(c + ".nome", "nome obrigatório.");
        fn(x, c);
      });
    };
    const thumb = (c, t) => {
      if (t === null || t === "") return;
      if (typeof t !== "string" || !(RE_THUMB.test(t) || RE_THUMB_ARQ.test(t))) E(c, "Miniatura deve ser data URL de imagem (data:image/png;base64,...). Links externos e blob: não são aceitos.");
      else if (t.length > THUMB_MAX) E(c, `Miniatura grande demais (${Math.round(t.length / 1024)} KB). Recorte/reduza para até ${Math.round(THUMB_MAX / 1024)} KB.`);
    };
    const refN = (c, v, max) => { if (v !== undefined && v !== null && !(Number.isInteger(v) && v >= 0 && v <= max)) E(c, `Deve ser inteiro de 0 a ${max} (ou null se desconhecido).`); };

    lista("itens", (x, c) => {
      if (!TIPOS.includes(x.tipo)) return E(c + ".tipo", `Tipo inválido "${x.tipo}". Use: ${TIPOS.join(", ")}.`);
      efeito(c + ".ef", x.ef === undefined ? {} : x.ef);
      if (x.tipo === "arma") {
        if (x.subtipo === undefined) A(c + ".subtipo", "Arma sem subtipo (Spear, Sword...).");
        else if (!tiposArma.has(x.subtipo)) A(c + ".subtipo", `Subtipo de arma "${x.subtipo}" fora da lista (${[...tiposArma].join(", ")}). Declare-o em "tipos_arma" do pacote.`);
        refN(c + ".scroll_ref", x.scroll_ref, 2);
        if (x.scroll_ref !== undefined && x.scroll_ref !== null && !SCROLL_VALORES.includes(x.scroll_ref)) E(c + ".scroll_ref", "Scroll só pode ser 0, 1 ou 2.");
      } else if (x.subtipo !== undefined && typeof x.subtipo !== "string") E(c + ".subtipo", "Deve ser texto.");
      if (x.aceita_scroll !== undefined && typeof x.aceita_scroll !== "boolean") E(c + ".aceita_scroll", "Deve ser true ou false.");
      if (x.tipo !== "arma" && x.scroll_ref !== undefined && x.scroll_ref !== null) {
        if (!x.aceita_scroll) A(c + ".scroll_ref", "Roupa sem aceita_scroll: scroll ignorado.");
        else if (!SCROLL_VALORES.includes(x.scroll_ref)) E(c + ".scroll_ref", "Scroll só pode ser 0, 1 ou 2.");
      }
      if (x.tipo === "arma" || GRUPO_DO_TIPO[x.tipo] === "roupa") refN(c + ".refino_ref", x.refino_ref, x.tipo === "arma" ? REFINO_MAX : REFINO_MAX_ROUPA);
      else if (x.refino_ref !== undefined) A(c + ".refino_ref", "Só arma e roupas têm refino; campo ignorado.");
      if (x.tipo === "Bag" && x.par !== undefined && !PARES_BAG.includes(x.par)) E(c + ".par", 'Par de bag deve ser "12" (Bag 1/2) ou "34" (Bag 3/4).');
      if (x.set !== undefined && (typeof x.set !== "string" || !x.set)) E(c + ".set", "Deve ser o id de um conjunto.");
      if (x.classes !== undefined && !(Array.isArray(x.classes) && x.classes.every(s => typeof s === "string"))) E(c + ".classes", "Deve ser uma lista de ids de classe.");
      if (x.orn !== undefined && !["arma", "roupa", "deco", "nenhum"].includes(x.orn)) E(c + ".orn", 'orn deve ser "arma", "roupa", "deco" ou "nenhum".');
      if (x.thumb !== undefined) thumb(c + ".thumb", x.thumb);
      if (x.refino_tabela !== undefined) tabelaRefino(c + ".refino_tabela", x.refino_tabela, REFINO_MAX);
      // Sealed Extension: nº máximo de opções seladas do item (0–6). Ausente/null = desconhecido (o jogador informa na build).
      if (x.sealed_max !== undefined && x.sealed_max !== null && !(Number.isInteger(x.sealed_max) && x.sealed_max >= 0 && x.sealed_max <= 6)) E(c + ".sealed_max", "Deve ser inteiro de 0 a 6 (ou null se desconhecido).");
    });
    lista("ornamentos", (x, c) => {
      if (!["roupa", "arma", "ambos"].includes(x.alvo)) E(c + ".alvo", 'alvo deve ser "roupa", "arma" ou "ambos".');
      if (x.alvo !== "roupa") efeito(c + ".ef_arma", x.ef_arma || {}); if (x.alvo !== "arma") efeito(c + ".ef_roupa", x.ef_roupa || {});
      if (x.alvo === "ambos" && (!x.ef_arma || !x.ef_roupa)) A(c, 'Ornamento "ambos" sem ef_arma ou ef_roupa.');
      if (x.thumb !== undefined) thumb(c + ".thumb", x.thumb);
    });
    lista("epithets", (x, c) => { efeito(c + ".ef", x.ef === undefined ? null : x.ef, true); if (x.thumb !== undefined) thumb(c + ".thumb", x.thumb); });
    lista("pets", (x, c) => {
      if (!(Number.isInteger(x.rank) && x.rank >= 0 && x.rank <= 10)) E(c + ".rank", "rank deve ser inteiro (0 a 10).");
      if (x.propria !== undefined && x.propria !== null) { if (!ehObj(x.propria)) E(c + ".propria", "Deve ser { nome, ef }."); else efeito(c + ".propria.ef", x.propria.ef); }
      if (x.thumb !== undefined) thumb(c + ".thumb", x.thumb);
    });
    lista("pet_comuns", (x, c) => efeito(c + ".ef", x.ef));
    lista("band", (x, c) => efeito(c + ".ef", x.ef));
    lista("classes", (x, c) => { if (x.armas !== undefined && !(Array.isArray(x.armas))) E(c + ".armas", "Deve ser lista de subtipos de arma."); });

    if (p.sets !== undefined) {
      if (!ehObj(p.sets)) E("sets", "Deve ser um objeto { idDoConjunto: {...} }.");
      else for (const sid in p.sets) {
        const s = p.sets[sid], c = `sets.${sid}`;
        if (!RE_ID.test(sid)) E(c, "id de conjunto inválido.");
        if (!ehObj(s)) { E(c, "Deve ser objeto."); continue; }
        if (s._mesclar) { if (s.linhas !== undefined) E(c + ".linhas", "_mesclar não troca as linhas; declare o conjunto inteiro."); continue; }   // só muda campos simples (ativacao, ciano, nota, ativacao_pendente)
        if (typeof s.nome !== "string" || !s.nome) E(c + ".nome", "nome obrigatório.");
        if (!Array.isArray(s.linhas)) { E(c + ".linhas", "Deve ser lista de efeitos (uma por linha verde)."); continue; }
        s.linhas.forEach((l, i) => efeito(`${c}.linhas[${i}]`, l));
        if (!ehObj(s.ativacao) || !Object.keys(s.ativacao).length) E(c + ".ativacao", 'Deve ser { "nºPeças": nºLinhasAtivas }, ex.: { "2": 6 }.');
        else for (const k in s.ativacao) {
          const v = s.ativacao[k];
          if (!(+k >= 1 && Number.isInteger(+k))) E(`${c}.ativacao.${k}`, "A chave é o número de peças (inteiro ≥ 1).");
          if (!(Number.isInteger(v) && v >= 0 && v <= s.linhas.length)) E(`${c}.ativacao.${k}`, `Linhas ativas deve ser inteiro de 0 a ${s.linhas.length}.`);
        }
        if (s.ciano !== undefined) { if (!ehObj(s.ciano)) E(c + ".ciano", "Deve ser { Chave: { nºPeças: total } }."); else for (const k in s.ciano) for (const n in s.ciano[k]) if (!num(s.ciano[k][n])) E(`${c}.ciano.${k}.${n}`, "Valor não numérico."); }
        if (s.categoria !== undefined && !GRUPOS.includes(s.categoria)) A(c + ".categoria", `Categoria "${s.categoria}" fora de ${GRUPOS.join(", ")}.`);
      }
    }
    function tabelaRefino(c, t, max) {
      if (!ehObj(t)) return E(c, "Tabela de refino deve ser { modo, niveis }.");
      if (t.modo !== undefined && !["acumulado", "incremental"].includes(t.modo)) E(c + ".modo", 'modo deve ser "acumulado" ou "incremental".');
      if (!ehObj(t.niveis)) return E(c + ".niveis", 'niveis deve ser { "nível": { efeitos } }.');
      for (const n in t.niveis) { if (!(Number.isInteger(+n) && +n >= 0 && +n <= max)) E(`${c}.niveis.${n}`, `Nível deve ser inteiro de 0 a ${max}.`); efeito(`${c}.niveis.${n}`, t.niveis[n]); }
    }
    if (p.refino !== undefined) {
      if (!ehObj(p.refino)) E("refino", "Deve ser { arma:{...}, roupa:{...}, Hat:{...}, \"arma.Spear\":{...}, scroll:{...} }.");
      else for (const g in p.refino) tabelaRefino(`refino.${g}`, p.refino[g], /^scroll/.test(g) ? 2 : REFINO_MAX);
    }
    if (p.remover !== undefined) {
      if (!ehObj(p.remover)) E("remover", "Deve ser { itens:[ids], sets:[ids], ... }.");
      else for (const k in p.remover) if (!Array.isArray(p.remover[k])) E(`remover.${k}`, "Deve ser lista de ids.");
    }
    if (p.calibracao !== undefined && !(ehObj(p.calibracao) && ehObj(p.calibracao.build) && ehObj(p.calibracao.tela))) E("calibracao", "Deve ser { build:{...}, tela:{...} }.");
    return { ok:erros.length === 0, erros, avisos };
  }

  // Texto colado -> pacote validado.
  function lerPacoteTexto(txt, opcoes) {
    let p;
    try { p = JSON.parse(String(txt || "").trim()); }
    catch (e) {
      const m = /position (\d+)/.exec(e.message); let onde = "";
      if (m) { const pos = +m[1], antes = String(txt).slice(0, pos); onde = ` (linha ${antes.split("\n").length}, perto de: "${String(txt).slice(Math.max(0, pos - 20), pos + 20).replace(/\s+/g, " ")}")`; }
      return { ok:false, pacote:null, erros:[{ caminho:"(texto)", msg:"Não é um JSON válido" + onde + ". Confira vírgulas, aspas duplas e chaves." }], avisos:[] };
    }
    const v = validarPacote(p, opcoes);
    return { ...v, pacote:v.ok ? p : null };
  }

  const formatarErros = (r, max = 20) => [...r.erros.slice(0, max).map(e => `✖ ${e.caminho}: ${e.msg}`), ...(r.erros.length > max ? [`… e mais ${r.erros.length - max} erro(s).`] : []), ...r.avisos.slice(0, max).map(a => `⚠ ${a.caminho}: ${a.msg}`)].join("\n");

  // ---------- Mescla ----------
  // pacotes: lista na ordem de aplicação (o primeiro costuma ser "base"). Mais tarde = vence.
  function criarCatalogo(pacotes, opcoes = {}) {
    const cat = { pacotes:[], itens:[], sets:{}, ornamentos:[], epithets:[], pets:[], pet_comuns:[], band:[], classes:[],
      refino:{}, tipos_arma:[...TIPOS_ARMA_PADRAO], calibracao:null, avisos:[], erros:[] };
    const mapas = Object.fromEntries(COLECOES.map(k => [k, new Map()]));
    const aplicados = new Set();
    for (const p0 of (pacotes || [])) {
      if (!p0) continue;
      const v = validarPacote(p0, opcoes);
      const rot = `pacote "${p0.id || "?"}"`;
      if (!v.ok) { cat.erros.push(...v.erros.map(e => ({ pacote:p0.id, ...e }))); cat.avisos.push({ pacote:p0.id, caminho:"(pacote)", msg:`${rot} ignorado: ${v.erros.length} erro(s).` }); continue; }
      cat.avisos.push(...v.avisos.map(a => ({ pacote:p0.id, ...a })));
      for (const d of (p0.depende || [])) if (!aplicados.has(d)) cat.avisos.push({ pacote:p0.id, caminho:"depende", msg:`${rot} depende de "${d}", que não foi carregado antes dele.` });
      if (aplicados.has(p0.id)) cat.avisos.push({ pacote:p0.id, caminho:"id", msg:`${rot} aparece mais de uma vez; a última cópia vence.` });
      const p = clone(p0);
      for (const k in (p.remover || {})) {
        if (k === "sets") p.remover.sets.forEach(id => delete cat.sets[id]);
        else if (mapas[k]) p.remover[k].forEach(id => mapas[k].delete(id));
      }
      for (const k of COLECOES) for (const x of (p[k] || [])) {
        const ant = mapas[k].get(x.id);
        if (x._mesclar) {
          if (!ant) { cat.avisos.push({ pacote:p.id, caminho:`${k}.${x.id}`, msg:`_mesclar em "${x.id}", que não existe; ignorado.` }); continue; }
          const novo = { ...ant, ...x, _pacote:ant._pacote, _alterado:p.id }; delete novo._mesclar; mapas[k].set(x.id, novo);
        } else mapas[k].set(x.id, { ...x, _pacote:p.id });
      }
      for (const sid in (p.sets || {})) {
        const x = p.sets[sid], ant = cat.sets[sid];
        if (x._mesclar) {
          if (!ant) { cat.avisos.push({ pacote:p.id, caminho:`sets.${sid}`, msg:`_mesclar em "${sid}", que não existe; ignorado.` }); continue; }
          const novo = { ...ant, ...x, id:sid, _pacote:ant._pacote, _alterado:p.id }; delete novo._mesclar;
          if (novo.ativacao && Object.values(novo.ativacao).some(v => !(Number.isInteger(v) && v >= 0 && v <= novo.linhas.length))) { cat.avisos.push({ pacote:p.id, caminho:`sets.${sid}.ativacao`, msg:"ativação fora do nº de linhas; ignorado." }); continue; }
          cat.sets[sid] = novo;
        } else cat.sets[sid] = { ...x, id:sid, _pacote:p.id };
      }
      for (const g in (p.refino || {})) {
        const t = p.refino[g], ant = cat.refino[g];
        cat.refino[g] = ant && (ant.modo || "acumulado") === (t.modo || "acumulado") ? { ...ant, ...t, niveis:{ ...ant.niveis, ...t.niveis } } : clone(t);
      }
      for (const s of (p.tipos_arma || [])) if (!cat.tipos_arma.includes(s)) cat.tipos_arma.push(s);
      if (p.calibracao) cat.calibracao = clone(p.calibracao);
      cat.pacotes.push({ id:p.id, nome:p.nome || p.id, versao:p.versao, data:p.data || null, evento:p.evento || null });
      aplicados.add(p.id);
    }
    for (const k of COLECOES) cat[k] = [...mapas[k].values()];
    // integridade: conjuntos referenciados
    for (const it of cat.itens) if (it.set && !cat.sets[it.set]) cat.avisos.push({ pacote:it._pacote, caminho:`itens.${it.id}.set`, msg:`Conjunto "${it.set}" não existe; o item conta sem bônus de conjunto.` });
    return anexarConsultas(cat);
  }

  // ---------- Consultas ----------
  function anexarConsultas(cat) {
    const idx = new Map(cat.itens.map(i => [i.id, i]));
    const ordemTipo = t => TIPOS.indexOf(t);
    const ordemItem = (a, b) => ordemTipo(a.tipo) - ordemTipo(b.tipo) || String(a.set || "~").localeCompare(String(b.set || "~")) || a.nome.localeCompare(b.nome);
    const filtrar = (f = {}) => cat.itens.filter(it =>
      (!f.tipo || it.tipo === f.tipo) && (!f.tipos || f.tipos.includes(it.tipo)) &&
      (!f.grupo || GRUPO_DO_TIPO[it.tipo] === f.grupo) && (!f.subtipo || it.subtipo === f.subtipo) &&
      (!f.classe || !it.classes || !it.classes.length || it.classes.includes(f.classe)) &&
      (!f.par || !it.par || it.par === f.par) && (!f.pacote || it._pacote === f.pacote || it._alterado === f.pacote) &&
      (!f.busca || (it.nome + " " + (it.subtipo || "") + " " + ((it.set && cat.sets[it.set] && cat.sets[it.set].nome) || "")).toLowerCase().includes(String(f.busca).toLowerCase())));
    Object.assign(cat, {
      item: id => idx.get(id) || null,
      set: id => cat.sets[id] || null,
      ornamento: id => cat.ornamentos.find(o => o.id === id) || null,
      epithet: id => cat.epithets.find(o => o.id === id) || null,
      pet: id => cat.pets.find(o => o.id === id) || null,
      filtrar: f => filtrar(f).sort(ordemItem),
      porTipo: tipo => filtrar({ tipo }).sort(ordemItem),
      porGrupo: grupo => filtrar({ grupo }).sort(ordemItem),          // "roupa" já sai Hat, Jacket, Pants, Wristbands, Boots
      porSubtipo: subtipo => filtrar({ tipo:"arma", subtipo }).sort(ordemItem),
      armasPorSubtipo: () => { const o = {}; for (const st of cat.tipos_arma) o[st] = []; for (const it of filtrar({ tipo:"arma" }).sort(ordemItem)) (o[it.subtipo || "Outro"] ||= []).push(it); return o; },
      roupasPorPeca: () => Object.fromEntries(ORDEM_ROUPAS.map(t => [t, filtrar({ tipo:t }).sort(ordemItem)])),
      itensParaSlot: slotId => { const s = SLOT[slotId]; return s ? filtrar({ tipo:s.tipo, par:s.par }).sort(ordemItem) : []; },
      // Grupos por conjunto: [{ set:{id,nome,...}|null, itens:[...] }]; itens sem conjunto ficam num grupo com set:null no fim.
      agrupadoPorSet: (f = {}) => {
        const g = new Map();
        for (const it of filtrar(f).sort(ordemItem)) { const k = it.set && cat.sets[it.set] ? it.set : ""; if (!g.has(k)) g.set(k, []); g.get(k).push(it); }
        const out = [...g.entries()].filter(([k]) => k).map(([k, itens]) => ({ set:cat.sets[k], itens:ordenarDentroDoSet(itens) }))
          .sort((a, b) => a.set.nome.localeCompare(b.set.nome));
        if (g.has("")) out.push({ set:null, itens:g.get("") });
        return out;
      },
      // Relics: Belonging (Cash) e demais, já agrupadas
      relicsBelonging: () => cat.agrupadoPorSet({ tipo:"Belonging" }),
      relicsDemais: () => cat.agrupadoPorSet({ tipo:"Relic" }),
      bagsPorPar: () => ({ "12":cat.agrupadoPorSet({ tipo:"Bag", par:"12" }), "34":cat.agrupadoPorSet({ tipo:"Bag", par:"34" }) }),
      ornamentosPara: slotId => { const alvo = slotId === "arma" ? "arma" : "roupa"; return cat.ornamentos.filter(o => o.alvo === "ambos" || o.alvo === alvo); },
      slotAceita: (slotId, itemOuId) => slotAceita(slotId, typeof itemOuId === "string" ? idx.get(itemOuId) : itemOuId),
    });
    return cat;
  }
  function ordenarDentroDoSet(itens) {
    const o = it => { const r = ORDEM_ROUPAS.indexOf(it.tipo); return r < 0 ? TIPOS.indexOf(it.tipo) + 10 : r; };
    return itens.slice().sort((a, b) => o(a) - o(b) || String(a.par || "").localeCompare(String(b.par || "")) || a.nome.localeCompare(b.nome));
  }
  function slotAceita(slotId, it) {
    const s = SLOT[slotId]; if (!s || !it) return false;
    if (it.tipo !== s.tipo) return false;
    if (s.par && it.par && it.par !== s.par) return false;
    return true;
  }

  // ---------- Pacote do usuário / miniaturas ----------
  function novoPacote(id, nome, extras = {}) { return { formato:FORMATO, versao_formato:VERSAO_FORMATO, id, nome:nome || id, versao:extras.versao || new Date().toISOString().slice(0, 10), ...extras }; }

  // Coloca/atualiza um registro no pacote (por id). Para mudar só alguns campos de algo que já existe noutro pacote use {id, _mesclar:true, ...}.
  function upsert(pacote, colecao, registro) {
    if (colecao === "sets") { pacote.sets ||= {}; const { id, ...resto } = registro; pacote.sets[id] = resto; return pacote; }
    pacote[colecao] ||= []; const i = pacote[colecao].findIndex(x => x.id === registro.id);
    if (i < 0) pacote[colecao].push(registro);
    else if (registro._mesclar) { const ant = pacote[colecao][i]; pacote[colecao][i] = { ...ant, ...registro }; if (!ant._mesclar) delete pacote[colecao][i]._mesclar; }
    else pacote[colecao][i] = registro;
    return pacote;
  }
  function validarThumb(dataUrl) {
    if (dataUrl === null || dataUrl === "") return { ok:true };
    if (typeof dataUrl !== "string" || !RE_THUMB.test(dataUrl)) return { ok:false, msg:"A miniatura precisa ser uma imagem em data URL (data:image/png;base64,...)." };
    if (dataUrl.length > THUMB_MAX) return { ok:false, msg:`Imagem grande demais (${Math.round(dataUrl.length / 1024)} KB). Reduza para até ${Math.round(THUMB_MAX / 1024)} KB (ex.: 64×64 px).` };
    return { ok:true };
  }
  // Grava a miniatura no pacote do usuário (não altera o pacote base). colecao padrão "itens".
  function definirThumb(pacoteUsuario, id, dataUrl, colecao = "itens") {
    const v = validarThumb(dataUrl); if (!v.ok) return v;
    upsert(pacoteUsuario, colecao, { id, _mesclar:true, thumb:dataUrl || null });
    return { ok:true };
  }

  // ---------- Compatibilidade com v2 (localStorage) ----------
  // calc9d_custom antigo = { itens, sets, ornamentos, epithets } -> pacote "custom"
  function migrarCustom(c) {
    if (!c) return novoPacote("custom", "Meus itens");
    if (c.formato === FORMATO) return c;
    const p = novoPacote("custom", "Meus itens", { depende:["base"] });
    p.itens = (c.itens || []).map(it => { const n = { ...it }; if (n.tipo === "arma2") n.tipo = "arma"; if (n.ef == null) n.ef = {}; return n; });
    p.sets = clone(c.sets || {});
    p.ornamentos = clone(c.ornamentos || []);
    p.epithets = clone(c.epithets || []);
    return p;
  }
  // Build v1/v2 -> v3 (acrescenta v, refino e scroll; o resto é igual).
  function migrarBuild(b) {
    if (!ehObj(b)) return null;
    const n = clone(b);
    n.v = 3; n.slots ||= {}; n.orn ||= {}; n.refino ||= {}; n.scroll ||= {};
    n.band ||= {}; n.guardian ||= { pet:"none", skills:[] }; n.comrade ||= { Res:[0, 0, 0, 0] };
    if (n.pet && !b.guardian) { n.guardian = n.pet; delete n.pet; }
    return n;
  }
  // Lê o estado salvo. ls = { get(chave, padrão) } — chaves sem o prefixo "calc9d_".
  function carregarEstado(ls, padrao) {
    const ler = (k, d) => { try { return ls.get(k, d); } catch { return d; } };
    const pacotes = ler("pacotes", null);
    let custom = Array.isArray(pacotes) ? pacotes.find(p => p && p.id === "custom") : null;
    if (!custom) custom = migrarCustom(ler("custom", null));
    const extras = Array.isArray(pacotes) ? pacotes.filter(p => p && p.id !== "custom" && p.id !== "base") : [];
    return {
      atual:migrarBuild(ler("atual", null)) || migrarBuild(padrao),
      sim:migrarBuild(ler("sim", null)) || migrarBuild(padrao),
      pacotes:[...extras, custom],               // pacotes do usuário (eventos importados + "custom")
    };
  }
  // Grava. Não sobrescreve calc9d_custom (formato antigo fica intacto para a v2).
  function salvarEstado(ls, estado) {
    try { ls.set("atual", estado.atual); ls.set("sim", estado.sim); ls.set("pacotes", estado.pacotes || []); return true; } catch { return false; }
  }
  // Texto colado: detecta pacote, estado v3, estado v2 (exportação antiga) ou build solta.
  function importarTexto(txt, opcoes) {
    let d; try { d = JSON.parse(String(txt || "").trim()); } catch { return lerPacoteTexto(txt, opcoes); }
    if (d && d.formato === FORMATO) { const r = validarPacote(d, opcoes); return { tipo:"pacote", ...r, pacote:r.ok ? d : null }; }
    if (d && d.formato === "calc9d-estado") {
      const erros = [];
      const pacs = (d.pacotes || []).filter(p => { const r = validarPacote(p, opcoes); if (!r.ok) erros.push(...r.erros.map(e => ({ caminho:`pacotes(${p && p.id}).${e.caminho}`, msg:e.msg }))); return r.ok; });
      return { tipo:"estado", ok:erros.length === 0, erros, avisos:[], estado:{ atual:migrarBuild(d.atual), sim:migrarBuild(d.sim), pacotes:pacs, ...(ehObj(d.telaC) ? { telaC:clone(d.telaC) } : {}) } };
    }
    if (d && (d.atual || d.sim)) return { tipo:"estado", ok:true, erros:[], avisos:[{ caminho:"versao", msg:"Exportação da versão 2 convertida." }],
      estado:{ atual:migrarBuild(d.atual || d.sim), sim:migrarBuild(d.sim || d.atual), pacotes:d.custom ? [migrarCustom(d.custom)] : [] } };
    if (d && d.slots) return { tipo:"build", ok:true, erros:[], avisos:[], build:migrarBuild(d) };
    return { tipo:"?", ok:false, erros:[{ caminho:"(raiz)", msg:"Não reconheci o texto: esperado um pacote de dados, uma exportação da calculadora ou uma build." }], avisos:[] };
  }
  // telaC (opcional): Tela C sem nada equipado + a foto dos pontos em que foi copiada.
  const exportarEstado = estado => JSON.stringify({ formato:"calc9d-estado", versao:VERSAO_FORMATO, atual:estado.atual, sim:estado.sim, pacotes:estado.pacotes || [], ...(estado.telaC ? { telaC:estado.telaC } : {}) });
  const exportarPacote = (p, bonito = true) => JSON.stringify(p, null, bonito ? 2 : 0);

  return { FORMATO, VERSAO_FORMATO, TIPOS, ORDEM_ROUPAS, GRUPO_DO_TIPO, GRUPOS, TIPOS_ARMA_PADRAO, PARES_BAG, REFINO_MAX, REFINO_MAX_ROUPA, SCROLL_VALORES, THUMB_MAX, SLOTS, SLOT,
    validarPacote, lerPacoteTexto, formatarErros, criarCatalogo, slotAceita, novoPacote, upsert, validarThumb, definirThumb,
    migrarCustom, migrarBuild, carregarEstado, salvarEstado, importarTexto, exportarEstado, exportarPacote };
})();

export { Catalogo };
export default Catalogo;
