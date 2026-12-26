// Grade igual à do jogo
const GRADE = ["arma", null, "Hat", "Deco", "arma2", null, "Jacket", "Wristbands", "Bag1", "Bag2", "Pants", "Belonging1", "Bag3", "Bag4", "Boots", "Belonging2"];
const RELICS = Array.from({ length:16 }, (_, i) => "R" + (i + 1));
const NOME_SLOT = { arma:"Weapon", arma2:"Weapon 2 (buff)", Hat:"Hat", Jacket:"Jacket", Pants:"Pants", Wristbands:"Wristbands", Boots:"Boots", Deco:"Deco", Bag1:"Bag 1", Bag2:"Bag 2", Bag3:"Bag 3", Bag4:"Bag 4", Belonging1:"Belonging 1", Belonging2:"Belonging 2", ...Object.fromEntries(RELICS.map((r, i) => [r, "Relic " + (i + 1)])) };
const COR = { arma:"#ff5a1f", Hat:"#4ea8ff", Jacket:"#4ea8ff", Pants:"#4ea8ff", Wristbands:"#4ea8ff", Boots:"#4ea8ff", Deco:"#ff7ab6", Bag:"#3ddc84", Belonging:"#c38bff", Relic:"#f2c14e" };
const ABAS = [
  { id:"arma", nome:"Weapons" }, { id:"roupa", nome:"Wardrobe" }, { id:"deco", nome:"Deco" }, { id:"belonging", nome:"Belonging" },
  { id:"relic", nome:"Relics" }, { id:"bag12", nome:"Bags 1/2" }, { id:"bag34", nome:"Bags 3/4" }, { id:"orn", nome:"Ornaments" },
];
const abaDoSlot = s => { const t = Catalogo.SLOT[s]?.tipo; if (!t) return null; if (t === "arma") return "arma"; if (Catalogo.ORDEM_ROUPAS.includes(t)) return "roupa"; if (t === "Belonging") return "belonging"; if (t === "Relic") return "relic"; if (t === "Deco") return "deco"; return Catalogo.SLOT[s].par === "34" ? "bag34" : "bag12"; };
const nomeCurto = n => String(n || "").replace(/\s*\+\d+(\s*\+\d+)?$/, "");
const SIGLA = it => { const p = nomeCurto(it.nome).replace(/\[.*?\]\s*/g, "").replace(/\(.*?\)/g, "").trim().split(/\s+/); return (p[0]?.[0] || "?").toUpperCase() + (p[1]?.[0] || p[0]?.[1] || "").toUpperCase(); };
const corItem = it => COR[it.tipo] || "#9a9ea8";
// ---------- Idioma: textos que dependem do idioma fora dos templates ----------
const nomeBuild = () => { const n = estado.sim.nome; return !n || n === BUILD_INICIAL.nome ? t("build.minha") : n; };
const nomePacote = p => { const k = "pk.nome." + p.id; return I18n.D.en[k] !== undefined && (p.id !== "custom" || p.nome === "Meus itens") ? t(k) : (p.nome || p.id); };
// Erros de pacote/importação: cabeçalho traduzido; o detalhe técnico do validador (formato calc9d-pacote) fica como o catálogo escreve.
const errosTxt = (r, cab) => (I18n.lang() === "pt" ? "" : t(cab) + "\n") + Catalogo.formatarErros(r, 6);
const origemTxt = f => { const r = f.rot; if (!r) return nomeD(f.origem);
  if (r.k === "ref") return t("src.ref", { slot:r.slot, ref:r.ref ?? "?", nivel:r.nivel ?? "?", sc:r.scroll !== null && r.scroll !== undefined ? `, scroll +${r.scroll}` : "" });
  if (r.k === "set") return t("src.set", { nome:nomeD(r.nome), n:r.n, a:r.a, t:r.t });
  if (r.k === "orn") return t("src.orn", { nome:r.nome, slot:r.slot, i:r.i });
  if (r.k === "sealed") return t("src.sealed", { nome:r.nome });
  return f.origem; };
function aplicarIdiomaFixo() {
  NOME_SLOT.arma = t("slot.arma"); NOME_SLOT.arma2 = t("slot.arma2");
  document.documentElement.lang = I18n.info().html; document.title = t("doc.title");
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
  const lb = $("#lang"); if (lb) { const li = I18n.info(); lb.querySelector("b").textContent = li.code; lb.setAttribute("aria-label", t("hdr.langCur", { nome:li.nome })); lb.title = t("hdr.lang"); }
  const lm = $("#langm"); if (lm) { lm.setAttribute("aria-label", t("hdr.lang")); lm.innerHTML = I18n.LANGS.map(l => `<button role="menuitemradio" aria-checked="${l.id === I18n.lang()}" data-lang="${l.id}" lang="${l.html}"><b>${l.code}</b><span>${esc(l.nome)}</span></button>`).join(""); }
}
// Troca de idioma: na hora, sem perder nada (a build, a seleção e o painel aberto ficam; só um modal aberto é fechado).
function trocarIdioma(l) {
  if (!I18n.definir(l)) return;
  if (!$("#veu").hidden) fechar();
  $("#modal").innerHTML = ""; if (!pin) $("#tip").innerHTML = "";   // nada de texto velho escondido no idioma anterior
  $("#toast").hidden = true; fecharMenuIdioma();
  aplicarIdiomaFixo(); render(); anuncia(I18n.info().nome);
}
function abrirMenuIdioma() { const m = $("#langm"); m.hidden = false; $("#lang").setAttribute("aria-expanded", "true"); (m.querySelector('[aria-checked="true"]') || m.querySelector("button"))?.focus(); }
function fecharMenuIdioma(foco) { const m = $("#langm"); if (!m || m.hidden) return; m.hidden = true; $("#lang").setAttribute("aria-expanded", "false"); if (foco) $("#lang").focus(); }
const thumb = (it, cls = "ic") => it.thumb ? `<span class="${cls} img" style="--c:${corItem(it)}"><img src="${esc(it.thumb)}" alt=""></span>` : `<span class="${cls}" style="--c:${corItem(it)}">${esc(SIGLA(it))}</span>`;
const descEf = ef => Object.entries(ef || {}).map(([k, v]) => `${efNome(k)} ${v > 0 ? "+" : ""}${fmt(v, 2)}`).join(" · ");
const delta = (a, b, suf = "") => { const d = (b || 0) - (a || 0); if (Math.abs(d) < 0.005) return ""; return `<span class="dl ${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d), suf ? 2 : 0)}${suf}</span>`; };

