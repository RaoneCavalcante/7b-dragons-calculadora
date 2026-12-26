// Camada de idiomas da v4: inglês por padrão; Português (Brasil), Español e Tiếng Việt opcionais.
// Dicionários em ../locales/<lang>.json (gerados de i18n4_dict.js, ver scripts/). ES module; no navegador vira o global `I18n`.
import en from "../locales/en.json" with { type: "json" };
import pt from "../locales/pt.json" with { type: "json" };
import es from "../locales/es.json" with { type: "json" };
import vi from "../locales/vi.json" with { type: "json" };
const I18N = { en, pt, es, vi };
const I18n = (() => {
  const D = I18N;
  const LANGS = [
    { id:"en", code:"EN", nome:"English", html:"en", num:"en-US" },
    { id:"pt", code:"PT", nome:"Português (Brasil)", html:"pt-BR", num:"pt-BR" },
    { id:"es", code:"ES", nome:"Español", html:"es-419", num:"es-AR" },   // es-AR: 1.234.567 (como pedido) e espanhol neutro no texto
    { id:"vi", code:"VI", nome:"Tiếng Việt", html:"vi", num:"vi-VN" },
  ];
  const CHAVE_LS = "calc9d_lang";
  const valido = l => LANGS.some(x => x.id === l);
  let atual = "en";
  try { const v = JSON.parse(localStorage.getItem(CHAVE_LS) || "null"); if (valido(v)) atual = v; } catch {}
  const info = () => LANGS.find(x => x.id === atual);
  const loc = () => info().num;
  const fmt = (n, d = 0) => (Math.round((+n || 0) * 10 ** d) / 10 ** d).toLocaleString(loc(), { maximumFractionDigits:d });
  // Percentuais como no jogo (3690%, 43%): sem separador de milhar, decimal no padrão do idioma.
  const fmtP = n => (Math.round((+n || 0) * 100) / 100).toLocaleString(loc(), { maximumFractionDigits:2, useGrouping:false });
  const data = d => (d || new Date()).toLocaleDateString(loc());
  // Número para um campo editável: nunca fica ambíguo para lerNumero (1,125 em pt / 1.125 em en ganham um 0: "1,1250").
  const fmtCampo = n => { n = +n; if (!Number.isFinite(n)) return ""; let s = n.toLocaleString(loc(), { maximumFractionDigits:6 });
    if (!Number.isInteger(n) && /^-?[1-9]\d{0,2}[.,]\d{3}$/.test(s)) s = n.toLocaleString(loc(), { minimumFractionDigits:4, maximumFractionDigits:6 }); return s; };
  function t(k, v) {
    let s = D[atual]?.[k]; if (s === undefined || s === null) s = D.en[k]; if (s === undefined) return k;
    if (!v) return s;
    s = s.replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (m, n, um, varios) => (Math.abs(+v[n]) === 1 ? um : varios).replace(/#/g, typeof v[n] === "number" ? fmt(v[n]) : v[n]));
    return s.replace(/\{(\w+)\}/g, (m, n) => v[n] !== undefined && v[n] !== null ? String(v[n]) : m);
  }
  // Nome de efeito: português usa os nomes do motor (EFEITOS); os outros idiomas usam o nome do jogo em inglês (ef.*),
  // com a explicação traduzida quando houver (ex.: "(not calculated)").
  const efNome = (k, EF) => { if (atual === "pt") return EF?.[k] ?? k; const s = D[atual]?.["ef." + k] ?? D.en["ef." + k]; return s ?? EF?.[k] ?? k; };
  // Anotações em português nos nomes dos dados ("(bônus)", "(5 peças)") só na exibição; o dado não muda.
  const nomeDados = s => { s = String(s ?? ""); if (atual === "pt") return s;
    return s.replace(/\(bônus próprio\)/g, "(" + t("dados.bonusProprio") + ")").replace(/\(bônus\)/g, "(" + t("dados.bonus") + ")").replace(/(\d+) peças\)/g, (m, n) => t("dados.pecas", { n:+n }) + ")"); };
  function definir(l) { if (!valido(l)) return false; atual = l; try { localStorage.setItem(CHAVE_LS, JSON.stringify(l)); } catch {} return true; }
  // Só para testes: troca o idioma sem gravar.
  const usar = l => { if (valido(l)) atual = l; };
  return { LANGS, t, fmt, fmtP, fmtCampo, data, efNome, nomeDados, definir, usar, lang:() => atual, info, loc, D };
})();

export { I18n };
export default I18n;
