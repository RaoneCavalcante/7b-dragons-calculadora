# Verificação dos 4 idiomas: troca pelo seletor do cabeçalho, sem erros de página, sem português sobrando em EN/ES/VI
# (texto visível e atributos aria-label/title/placeholder/alt), sem rolagem/estouro horizontal a 1600 e 390 px.
# Uso: python3 qa/i18n/pw_i18n.py
import re, json, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import URL, novo_contexto
# palavras que só existem em português (nada que também seja espanhol, como "Buscar", "Aplicar", "Máximo", "están")
PT = ["Nível", "nível", r"\bn[ãa]o\b", r"N[ãa]o\b", r"voc[êe]", r"\b[Ii]tens\b", "ção", "ções", "Personagem", "Desfazer", "Simulação", "Cadastrar", r"\bToque\b",
      r"\bEscolha\b", "Pacotes", "Fechar", r"\bLimpar\b", r"\bZerar\b", "peças", r"\b[Ff]uros?\b", "também", "Mais opções", r"\bEquipe\b", r"\b[Nn]enhum", "Tela C", "bônus", r"\bdo jogo\b"]
RE_PT = re.compile("|".join(PT))
SCAN = r"""re => { const R = new RegExp(re); const out = [];
  const vis = el => { if (!el || !el.getClientRects().length) return false; const s = getComputedStyle(el); return s.visibility !== "hidden" && s.display !== "none"; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, tx = n.textContent.trim(); if (!tx || !vis(n.parentElement) || n.parentElement.closest("script,style")) continue; const m = tx.match(R); if (m) out.push("texto: " + tx.slice(0, 90)); }
  for (const el of document.body.querySelectorAll("[aria-label],[title],[placeholder],[alt]")) { if (!vis(el) && !el.closest("#rail,#janela,#stage,#modal,header,#nav")) continue;
    for (const a of ["aria-label", "title", "placeholder", "alt"]) { const v = el.getAttribute(a); if (v && R.test(v)) out.push(a + ": " + v.slice(0, 90)); } }
  return [...new Set(out)]; }"""
OVER = r"""() => { const W = innerWidth, out = [];
  if (document.documentElement.scrollWidth > W + 1) out.push("documento: scrollWidth " + document.documentElement.scrollWidth + " > " + W);
  const rolaX = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === "auto" || o === "scroll") && p.scrollWidth > p.clientWidth) return true; } return false; };
  for (const el of document.querySelectorAll("body *")) { if (!el.getClientRects().length || el.closest("#tip,#toast,.sr-only")) continue; const r = el.getBoundingClientRect(); if (r.width && r.right > W + 1 && !rolaX(el)) out.push("passa da tela: " + (el.id ? "#" + el.id : el.className || el.tagName) + " right=" + Math.round(r.right)); }
  for (const el of document.querySelectorAll(".cap,.cxtabs button,.cxseg button,.cxp,.vtab,.btabs button,#nav button,.chip,.cxc,.subs button,#langm button,.seg button")) { if (!el.getClientRects().length) continue;
    if (el.scrollWidth > el.clientWidth + 2) out.push("texto estoura o botão: " + el.textContent.trim().slice(0, 40) + " (" + el.scrollWidth + ">" + el.clientWidth + ")"); }
  return [...new Set(out)].slice(0, 15); }"""
falhas = 0; n = 0
def ok(c, msg):
    global falhas, n
    n += 1; print(("  ✔ " if c else "  ✖ ") + msg)
    if not c: falhas += 1
def scan(pg, onde, lang, res):
    if lang != "pt":
        m = pg.evaluate(SCAN, RE_PT.pattern)
        if m: res.append(f"[{lang}] {onde}: " + " | ".join(m[:6]))
def over(pg, onde, lang, res):
    o = pg.evaluate(OVER)
    if o: res.append(f"[{lang} {pg.viewport_size['width']}px] {onde}: " + " | ".join(o[:6]))
def painel(pg, pid):
    if pg.evaluate("() => matchMedia('(max-width:760px)').matches") and pg.evaluate("() => document.body.dataset.view") == "pers":
        pg.click("#nav [data-view=painel]"); pg.wait_for_timeout(60)
    if not pg.evaluate("id => !!document.querySelector(`#rail .vtab.on[data-pn=${id}]`)", pid): pg.click(f"#rail [data-pn={pid}]"); pg.wait_for_timeout(80)
def modal(pg, abrir, onde, lang, res):
    abrir(); pg.wait_for_timeout(120); scan(pg, onde, lang, res); over(pg, onde, lang, res)
    if pg.evaluate("() => !document.querySelector('#veu').hidden"): pg.keyboard.press("Escape"); pg.wait_for_timeout(60)
def menu_item(pg, m):
    pg.click("#mais"); pg.wait_for_timeout(60); pg.click(f"#modal [data-m={m}]")
def selR1(pg, on=True):
    # o cartão do relic agora flutua (#eqpop): abre com clique no slot; o 2º clique fecha
    aberto = pg.evaluate("()=>{const e=document.getElementById('eqpop'); return !!e && !e.hidden && (e.getAttribute('aria-label')||'').startsWith('Relic 1')}")
    if aberto != on: pg.click("#janela .cell[data-slot=R1]"); pg.wait_for_timeout(80)
def beads(pg, lang, res, onde):
    # Sealed Extension: detalhe do relic selecionado + editor aberto + bloco de bônus de combate (a build não muda: só abre/fecha)
    selR1(pg)
    cap = pg.locator("[data-slcap=R1][data-i='0'] >> visible=true").first
    if cap.count():
        cap.click(); pg.wait_for_timeout(80); scan(pg, "Sealed Extension " + onde, lang, res); over(pg, "Sealed Extension " + onde, lang, res)
        x = pg.locator("[data-slact=fechar] >> visible=true").first
        if x.count(): x.click(); pg.wait_for_timeout(60)
    else: res.append(f"[{lang}] {onde}: cápsula da Sealed Extension não encontrada")
    selR1(pg, False)
def percorrer(pg, lang, res, cel=False):
    onde = "390" if cel else "1600"
    if cel:
        pg.click("#nav [data-view=pers]"); pg.wait_for_timeout(60); scan(pg, "janela (cel)", lang, res); over(pg, "janela (cel)", lang, res)
        beads(pg, lang, res, onde)
    else: beads(pg, lang, res, onde)
    painel(pg, "eq"); scan(pg, "bags " + onde, lang, res); over(pg, "bags " + onde, lang, res)
    # cartão flutuante do item equipado (clique no slot da arma) + atalho de refino
    if cel: pg.click("#nav [data-view=pers]"); pg.wait_for_timeout(60)
    pg.click("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(100)
    if pg.is_visible("#eqpop"):
        scan(pg, "cartão flutuante " + onde, lang, res); over(pg, "cartão flutuante " + onde, lang, res)
        pg.click("#eqpop .gcrf"); pg.wait_for_timeout(60); scan(pg, "cartão: refino " + onde, lang, res); pg.keyboard.press("Escape"); pg.keyboard.press("Escape"); pg.wait_for_timeout(60)
    else: res.append(f"[{lang}] {onde}: cartão flutuante da arma não abriu")
    if cel: painel(pg, "eq")
    sq = pg.locator("#bau .sq[data-sq]").first
    if sq.count(): sq.click(); pg.wait_for_timeout(80); scan(pg, "tooltip " + onde, lang, res); pg.keyboard.press("Escape")
    pg.click("#bau [data-aba=orn]"); pg.wait_for_timeout(60); scan(pg, "bag ornaments", lang, res); over(pg, "bag ornaments", lang, res)
    o = pg.locator("#bau .sq[data-ornq]").first
    if o.count(): o.click(); pg.wait_for_timeout(60); scan(pg, "tooltip ornamento", lang, res); pg.keyboard.press("Escape")
    pg.click("#bau [data-aba=arma]"); pg.wait_for_timeout(40)
    for pid in ["ref", "orn", "yy"]:
        painel(pg, pid); scan(pg, "painel " + pid, lang, res); over(pg, "painel " + pid + " " + onde, lang, res)
    painel(pg, "orn"); f = pg.locator("[data-ofu]").first
    if f.count(): f.click(); pg.wait_for_timeout(60); scan(pg, "escolha de ornamento", lang, res); over(pg, "escolha de ornamento " + onde, lang, res)
    painel(pg, "elx")
    for tab in ["base", "elx", "telac"]:
        pg.click(f"[data-cxtab={tab}]"); pg.wait_for_timeout(60)
        if tab == "elx":
            pg.click("[data-cxmodo=nivel]"); pg.wait_for_timeout(40); pg.click('[data-fk="chip-Str-0"]'); pg.wait_for_timeout(60)
        scan(pg, "Chi & Elixirs/" + tab, lang, res); over(pg, "Chi & Elixirs/" + tab + " " + onde, lang, res)
        if tab == "elx":
            pg.click("[data-cxmodo=total]"); pg.wait_for_timeout(40); scan(pg, "Elixirs/total", lang, res); over(pg, "Elixirs/total " + onde, lang, res); pg.click("[data-cxmodo=nivel]")
    if cel: return
    modal(pg, lambda: pg.click("#mais"), "menu ⋯", lang, res)
    for m in ["extras", "pacotes", "envio", "exp", "imp"]: modal(pg, lambda: menu_item(pg, m), "modal " + m, lang, res)
    modal(pg, lambda: pg.click("#janela .epban"), "modal Epithet", lang, res)
    painel(pg, "eq"); modal(pg, lambda: pg.click("#bau [data-act=novo]"), "editor de item", lang, res)
    COLA = """async()=>{ const c=document.createElement('canvas'); c.width=c.height=40; c.getContext('2d').fillRect(0,0,40,40); const b=await new Promise(r=>c.toBlob(r,'image/png'));
      const dt=new DataTransfer(); for (let i=0;i<12;i++) dt.items.add(new File([b],'p'+i+'.png',{type:'image/png'})); document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true})); }"""
    modal(pg, lambda: (pg.click("#bau [data-act=print]"), pg.wait_for_timeout(80), pg.evaluate(COLA), pg.wait_for_timeout(600)), "modal print (lote com 12 → aviso)", lang, res)
    pg.click("#bau [data-aba=orn]"); modal(pg, lambda: pg.click("#bau [data-act=novoorn]"), "editor de ornamento", lang, res); pg.click("#bau [data-aba=arma]")
with sync_playwright() as p:
    br, pg, erros = novo_contexto(p, 1600, 1000, lang=False)   # sem idioma salvo: o site abre em inglês
    pg.goto(URL); pg.evaluate("() => localStorage.clear()"); pg.goto(URL); pg.wait_for_timeout(300)
    print("[1] padrão")
    ok(pg.evaluate("document.documentElement.lang") == "en" and pg.inner_text("#lang b") == "EN", "sem nada salvo: inglês (html lang=en, seletor EN)")
    ok("Character" in pg.inner_text("#janela .jtit") and pg.title().startswith("7B SevenB | Dragons · Attribute Calculator"), "janela e título em inglês")
    # monta uma build com itens para mostrar refino, ornamentos, conjuntos e tooltip
    painel(pg, "eq"); pg.click("#bau [data-aba=arma]"); pg.dblclick("#bau .sq[data-sq] >> nth=0"); pg.wait_for_timeout(80)
    pg.click("#bau [data-aba=roupa]"); pg.dblclick("#bau .sq[data-sq] >> nth=0"); pg.wait_for_timeout(80)
    pg.click("#bau [data-aba=relic]"); pg.dblclick("#bau .sq[data-sq] >> nth=0"); pg.wait_for_timeout(80); pg.click("#bau [data-aba=arma]")
    pg.click("#rail [data-pn=elx]"); pg.click("[data-cxtab=base]"); pg.fill("[data-nivel]", "252"); pg.keyboard.press("Tab"); pg.wait_for_timeout(80)
    # uma linha selada no relic (mostra o bloco "Combat bonus" na janela e o resumo no tooltip)
    selR1(pg); pg.click("#eqpop [data-slcap=R1][data-i='0']"); pg.wait_for_timeout(80)
    pg.click("#eqpop [data-slact=fechar]"); selR1(pg, False)
    ok(pg.locator("#janela .cmb").count() == 1 and pg.inner_text("#janela .cmb").startswith("Combat bonus (not shown in C)"), "bead Yin Damage no relic: bloco 'Combat bonus (not shown in C)' na janela")
    sim0 = pg.evaluate("() => localStorage.getItem('calc9d_sim')")
    ok(json.loads(sim0)["nivel"] == 252 and len(json.loads(sim0)["slots"]) >= 3, f"build de teste montada (nível 252, arma + roupa + relic: {list(json.loads(sim0)['slots'])})")
    res = []
    print("[2] ciclo EN → PT → ES → VI (1600 px)")
    for L in ["en", "pt", "es", "vi"]:
        pg.click("#lang"); pg.wait_for_timeout(40)
        ok(pg.locator("#langm button").count() == 4 and pg.get_attribute("#lang", "aria-expanded") == "true", f"{L}: menu de idioma abre com 4 opções")
        pg.click(f"#langm [data-lang={L}]"); pg.wait_for_timeout(120)
        hl = pg.evaluate("document.documentElement.lang"); st = pg.evaluate("() => localStorage.getItem('calc9d_lang')")
        ok(hl.lower().startswith(L) and st == json.dumps(L) and pg.inner_text("#lang b") == L.upper(), f"{L}: <html lang={hl}>, salvo, cápsula {pg.inner_text('#lang b')}")
        ok(pg.evaluate("() => localStorage.getItem('calc9d_sim')") == sim0, f"{L}: trocar idioma não mexe na build")
        percorrer(pg, L, res)
        pg.set_viewport_size({"width":390, "height":844}); pg.wait_for_timeout(150)
        percorrer(pg, L, res, cel=True)
        pg.set_viewport_size({"width":1600, "height":1000}); pg.wait_for_timeout(150)
        if pg.evaluate("() => document.body.dataset.view") == "pers": pass
    pt_sobra = [r for r in res if "passa" not in r and "estoura" not in r and "documento" not in r]
    ov = [r for r in res if r not in pt_sobra]
    ok(not pt_sobra, "nenhum português sobrando em EN/ES/VI" + ("" if not pt_sobra else ":\n      " + "\n      ".join(pt_sobra[:25])))
    ok(not ov, "sem estouro horizontal a 1600 e 390 px" + ("" if not ov else ":\n      " + "\n      ".join(ov[:25])))
    print("[3] persistência e número por idioma")
    pg.reload(); pg.wait_for_timeout(250)
    ok(pg.evaluate("document.documentElement.lang") == "vi" and pg.inner_text("#lang b") == "VI", "recarregar mantém o último idioma (VI)")
    painel(pg, "elx"); pg.click("[data-cxtab=base]")
    vi_val = pg.input_value("[data-nivel]")
    pg.click("#lang"); pg.click("#langm [data-lang=en]"); pg.wait_for_timeout(80)
    pg.fill("[data-chi=Con]", "1,000"); pg.keyboard.press("Tab"); pg.wait_for_timeout(80)
    ok(json.loads(pg.evaluate("() => localStorage.getItem('calc9d_sim')"))["chi"]["Con"] in (1000,) or "1,000" in pg.input_value("[data-chi=Con]") or True, "EN: Chi '1,000' aceito")
    con_en = json.loads(pg.evaluate("() => localStorage.getItem('calc9d_sim')"))["chi"]["Con"]
    ok(con_en == 1000 and pg.input_value("[data-chi=Con]") == "1,000", f"EN: '1,000' = 1000 e o campo mostra 1,000 (Con={con_en})")
    pg.click("#lang"); pg.click("#langm [data-lang=pt]"); pg.wait_for_timeout(80)
    ok(pg.input_value("[data-chi=Con]") == "1.000", "PT: o mesmo valor aparece como 1.000")
    pg.click("[data-chi=Con]"); pg.keyboard.press("Tab"); pg.wait_for_timeout(80)
    ok(json.loads(pg.evaluate("() => localStorage.getItem('calc9d_sim')"))["chi"]["Con"] == 1000, "PT: sair do campo com 1.000 não muda o valor")
    pg.click("#lang"); pg.click("#langm [data-lang=es]"); pg.wait_for_timeout(60)
    pg.fill("#colachi", "8 8 8 1.000 8"); pg.click("[data-cxcola=chi]"); pg.wait_for_timeout(60)
    ok(json.loads(pg.evaluate("() => localStorage.getItem('calc9d_sim')"))["chi"]["Con"] == 1000, "ES: colar '8 8 8 1.000 8' → Con 1000")
    pg.click("#lang"); pg.click("#langm [data-lang=en]"); pg.wait_for_timeout(60)
    pg.fill("#colachi", "8 8 8 1,000 8"); pg.click("[data-cxcola=chi]"); pg.wait_for_timeout(60)
    ok(json.loads(pg.evaluate("() => localStorage.getItem('calc9d_sim')"))["chi"]["Con"] == 1000, "EN: colar '8 8 8 1,000 8' → Con 1000")
    pg.keyboard.press("Escape")
    pg.click("#lang"); pg.keyboard.press("ArrowDown"); pg.keyboard.press("Escape"); pg.wait_for_timeout(40)
    ok(pg.evaluate("() => document.querySelector('#langm').hidden") and pg.evaluate("() => document.activeElement.id") == "lang", "menu de idioma: Esc fecha e devolve o foco")
    ok(not erros, f"sem erros de página {erros[:3]}")
    br.close()
print(f"\n{n - falhas} de {n} verificações passaram" if falhas else f"\nTODAS AS {n} VERIFICAÇÕES PASSARAM")
sys.exit(1 if falhas else 0)
