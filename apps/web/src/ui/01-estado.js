const LS = {
  get(k, d) { try { const v = localStorage.getItem("calc9d_" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("calc9d_" + k, JSON.stringify(v)); } catch {} },
};
// Tamanho da grade das bags: colunas (múltiplo de 5, como no jogo) e linhas mínimas de cada bag.
// Migração por versão: nunca apaga pacotes, itens personalizados (calc9d_pacotes / calc9d_custom) nem miniaturas.
// Builds antigas não precisam ser apagadas: passam por Motor3.sanearBuild ao carregar.
const VERSAO_DADOS = 10;
(function migrarDadosAntigos() { try {
  const v = +localStorage.getItem("calc9d_versao_dados") || 0;
  localStorage.removeItem("calc9d_elixmax3");                       // coluna Max editável removida (máximos fixos do jogo)
  if (v < 9) {
    const p = localStorage.getItem("calc9d_pelado");                 // Tela C antiga (só valores) → formato com foto (feita ao carregar)
    if (p && !localStorage.getItem("calc9d_telac")) localStorage.setItem("calc9d_telac_antiga", p);
    localStorage.removeItem("calc9d_pelado");
  }
  if (v > 0 && v < 10) {                                            // jan/2027: página zerada uma vez para quem já usava o site.
    const chaves = ["atual", "sim", "telac"], copia = {};            // Cópia guardada no próprio navegador para "Recuperar".
    for (const k of chaves) { const x = localStorage.getItem("calc9d_" + k); if (x) copia[k] = x; }
    if (Object.keys(copia).length) { localStorage.setItem("calc9d_copia_2027", JSON.stringify({ ...copia, quando:Date.now() })); localStorage.setItem("calc9d_aviso_limpo", "1"); }
    for (const k of chaves) localStorage.removeItem("calc9d_" + k);
  }
  localStorage.setItem("calc9d_versao_dados", String(VERSAO_DADOS));
} catch {} })();
const BAG_COLS = 10, BAG_COLS_CELULAR = 5, BAG_LINHAS_MIN = 6;
const clone = o => JSON.parse(JSON.stringify(o));
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const { t, fmt, fmtP } = I18n;   // textos e números no idioma escolhido (i18n4.js)
const efNome = k => I18n.efNome(k, EFEITOS), nomeD = s => I18n.nomeDados(s);
const semAcento = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const { EFEITOS, LIMITES, ATRIBUTOS, RES } = Motor3;
// Dano de refino da arma = floor(fator × dano máximo base + fixo). Fonte: jscalc.io/calc/RzZI9fjJErlLYE0S (modo "Korean"),
// conferido com a Dark Soul Spear: máx. 15.122 no +18+2 = +101.450, igual ao tooltip. Nível 14 usa o valor do modo RedFox (o Korean parece ter erro de digitação).
const REF_ARMA = [[0,0],[0.10,10],[0.20,20],[0.31,40],[0.42,60],[0.63,85],[0.74,115],[0.85,155],[1.11,205],[1.28,265],[1.45,335],[1.77,427],[2.09,512],[2.36,607],[2.69,712],[3.07,822],[3.60,965],[4.20,1110],[4.80,1280],[5.60,1455],[6.60,1645]];
const danoRefino = (max, nivel) => { const t = REF_ARMA[Math.max(0, Math.min(20, nivel))]; return Math.floor(t[0] * max + t[1] + 1e-6); };

// Build inicial: personagem vazio. Cada player preenche Chi, elixires, itens e Comrade.
const ZERO5 = () => ({ Str:8, Ess:8, Wis:8, Con:8, Dex:8 }); // 8 pontos fixos de cada atributo (personagem recém-criado)
const ELIX0 = () => ({ Str:Array(10).fill(0), Ess:Array(10).fill(0), Wis:Array(10).fill(0), Con:Array(10).fill(0), Dex:Array(10).fill(0) });
const BUILD_INICIAL = { v:3, nome:"Minha build", nivel:0, chi:ZERO5(), slots:{}, orn:{}, epithet:"", elixir:ELIX0(), band:{}, guardian:{ pet:"none", skills:[] }, comrade:{ Res:[0, 0, 0, 0] }, refino:{}, scroll:{} };
let estado = Catalogo.carregarEstado(LS, BUILD_INICIAL);
const sanear = b => Motor3.sanearBuild(Catalogo.migrarBuild(b) || BUILD_INICIAL).build;
estado.atual = sanear(estado.atual); estado.sim = sanear(estado.sim);
// Base genérica: só o que vale para todo personagem. O resto vem dos pontos (Chi + elixir) e dos itens.
// Personagem nível 0 sem nada (THEOO recém-criado, sem buff de evento): com 8 em cada atributo, as conversões
// medidas dão exatamente Life 160, Vital 120, Atk Rate 120, Def 48, Dodge 80, CK Dmg 24, CK Def 48. Crit e Absorb: 0.
const BASE_PADRAO = { attr:{ Str:0, Ess:0, Wis:0, Con:0, Dex:0 }, Life:0, Vital:-12, CKDmg:0, Def:0, CKDef:0, AR:0, CKAR:0, Dodge:0, CKDodge:0, Crit:0, CritDmg:0, CritDef:0, WD:0, AbsHP:0, AbsVE:0, PvpDef:0, BlockC:0, CKReflDown:0 };
// Valores opcionais da tela C sem nada equipado: acertam o que o jogo dá fora dos pontos (nível, Mastery, títulos…).
const PELADO = [["Life","Life"],["Vital","Vital"],["AR","Attack Rate"],["Def","Defense"],["Dodge","Dodge"],["CKDmg","CK Dmg"],["CKAR","CK Atk Rate"],["CKDef","CK Defense"],["CKDodge","CK Dodge"],["Crit","Crit Rate"],["CritDmg","Crit Damage"]];
// Tela C = { valores, foto:{ nivel, chi, elixir, elixirP, band, guardian, comrade }, quando }. A base é calculada contra a foto
// (pontos do momento em que a tela foi copiada) e vale igual para a build atual e a simulação (Motor3.baseComTelaC).
const telaC = () => Motor3.sanearTelaC(LS.get("telac", null));
function gravarTelaC(t, comFoto) {
  if (!t || !Object.keys(t.valores || {}).length) { LS.set("telac", null); return; }
  if (comFoto && !t.foto) { t.foto = Motor3.fotoDe(estado.sim); t.quando = I18n.data(); }
  LS.set("telac", t);
}
(function migrarTelaCAntiga() { const a = LS.get("telac_antiga", null); if (!a) return; try { localStorage.removeItem("calc9d_telac_antiga"); } catch {} const t = Motor3.sanearTelaC(a); if (t) gravarTelaC(t, true); })();
let baseCache = null;
const baseAtual = () => baseCache || Motor3.baseComTelaC(BASE_PADRAO, telaC(), cat);
let cat;
const meuPacote = () => { let p = estado.pacotes.find(x => x.id === "custom"); if (!p) { p = Catalogo.novoPacote("custom", "Meus itens", { depende:["base"] }); estado.pacotes.push(p); } return p; };
// Site: o boot (src/boot/boot.js) publica CALC9D_PACOTES com todos os pacotes do manifest além do base, na ordem dele;
// sem ele (v4 de arquivo único) vale a lista fixa.
const PACOTES_FIXOS = () => typeof CALC9D_PACOTES !== "undefined" ? CALC9D_PACOTES : [PACOTE_PESQUISA, PACOTE_MINIATURAS, PACOTE_HIST_A, PACOTE_HIST_B, ...(typeof PACOTE_NOVOS_DEZ2026 !== "undefined" ? [PACOTE_NOVOS_DEZ2026] : []), ...(typeof PACOTE_ORN_EXTRA !== "undefined" ? [PACOTE_ORN_EXTRA] : []), ...(typeof PACOTE_ENKU !== "undefined" ? [PACOTE_ENKU] : [])];
function recarregarCatalogo() { const FIXOS = PACOTES_FIXOS(); cat = Catalogo.criarCatalogo([PACOTE_BASE, ...FIXOS, ...estado.pacotes.filter(p => !FIXOS.some(f => f.id === p.id))]); }
recarregarCatalogo();

const ui = LS.get("ui3", { aba:"roupa", filtro:"todas", abertos:{}, view:"pers" });
if (!("ativo" in ui)) ui.ativo = "eq"; delete ui.painel; if (ui.view !== "pers") ui.view = ui.view ? "painel" : "pers";
let sel = null, busca = "";
const salvar = () => { Catalogo.salvarEstado(LS, estado); LS.set("ui3", ui); };

