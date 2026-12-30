// ---------- Build no link e atributos em texto ----------
// O link leva a simulação inteira no endereço (#b=…), comprimida, sem servidor e sem conta. A Tela C sem equipamento
// (calibração pessoal) não vai junto: quem abre usa a dele. Abrir um link carrega a build na simulação; a "Minha build"
// de quem abre fica como estava (dá para comparar e desfazer).
const LINK_PREFIXO = "#b=";
const b64url = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const deB64url = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function compactar(txt) {
  const bytes = new TextEncoder().encode(txt);
  if (typeof CompressionStream === "undefined") return "j" + b64url(bytes);   // navegador antigo: sem compressão
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return "z" + b64url(new Uint8Array(await new Response(s).arrayBuffer()));
}
async function descompactar(cod) {
  const tipo = cod[0], u8 = deB64url(cod.slice(1));
  if (tipo === "j") return new TextDecoder().decode(u8);
  if (tipo !== "z" || typeof DecompressionStream === "undefined") throw new Error("formato");
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new TextDecoder().decode(await new Response(s).arrayBuffer());
}
async function linkDaBuild() {
  const b = sanear(estado.sim); delete b.telac;
  return location.origin + location.pathname + LINK_PREFIXO + await compactar(JSON.stringify(b));
}
async function copiarLinkBuild() { try { await copiar(await linkDaBuild()); } catch { toast(t("lk.falhou")); } }
// Abre a build do link (se houver) na simulação e limpa o endereço, para um recarregar não repetir a importação.
async function abrirLinkBuild() {
  const h = location.hash; if (!h.startsWith(LINK_PREFIXO)) return false;
  try {
    const b = Motor3.sanearBuild(Catalogo.migrarBuild(JSON.parse(await descompactar(h.slice(LINK_PREFIXO.length)))) || BUILD_INICIAL, cat);
    estado.sim = b.build; salvar(); render();
    toast(b.avisos.length ? t("lk.abertoAjustes", { n:b.avisos.length }) : t("lk.aberto"), 6000);
  } catch { toast(t("lk.invalido"), 6000); }
  try { history.replaceState(null, "", location.pathname + location.search); } catch {}
  return true;
}
// Atributos da simulação em texto simples (para colar no chat do jogo, Discord, fórum).
function statsEmTexto() {
  const B = calcAtual?.sim || Motor3.calcular(estado.sim, cat, baseAtual()), r = B.r, s = estado.sim;
  const ep = cat.epithet(s.epithet), lin = [];
  lin.push(`7B SevenB | Dragons — ${nomeBuild()}${nivelOk() ? ` · Level ${fmt(+(s.nivel ?? 0))}` : ""}${ep ? ` · Epithet: ${ep.nome}` : ""}`);
  const vals = LINHAS_JOGO.filter(l => l !== "|" && l[0] && r[l[0]] !== undefined).map(([k, nm, suf = ""]) =>
    k === "Dmg" ? `${nm} ${fmt(r.Dmg)}${Math.round(r.Dmg) !== Math.round(r.DmgMax) ? "~" + fmt(r.DmgMax) : ""}` : `${nm} ${suf ? fmtP(r[k]) + "%" : fmt(r[k])}`);
  for (let i = 0; i < vals.length; i += 4) lin.push(vals.slice(i, i + 4).join(" · "));
  lin.push(`Str ${fmt(B.tot.Str)} · Ess ${fmt(B.tot.Ess)} · Wis ${fmt(B.tot.Wis)} · Con ${fmt(B.tot.Con)} · Dex ${fmt(B.tot.Dex)}`);
  const eq = Catalogo.SLOTS.map(sl => { const it = cat.item(s.slots?.[sl.id]); if (!it) return null; const er = Motor3.estadoRefino(s, cat).find(x => x.slot === sl.id);
    return `${NOME_SLOT[sl.id] || sl.id}: ${it.nome}${er && er.total ? ` +${er.total}` : ""}`; }).filter(Boolean);
  if (eq.length) lin.push("", ...eq);
  lin.push("", location.origin + location.pathname);
  return lin.join("\n");
}
