# Vassourinha: menu do cabeçalho, botões dos painéis/baú/Relics, Desfazer, desktop 1600 e celular 390, 4 idiomas.
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
falhas = []
def ok(c, msg): print(("  ✔ " if c else "  ✖ ") + msg); (None if c else falhas.append(msg))
BUILD = """({ nome:'QA', nivel:252, chi:{ Str:60, Ess:60, Wis:295, Con:345, Dex:390 },
  slots:{ arma:'spear', Hat:'ds_hat', Jacket:'ds_jacket', Pants:'ds_pants', Wristbands:'ds_wrist', Boots:'ds_boots', Deco:'xmas_deco', Bag1:'red_bag1', R1:'dd_gold', R2:'dd_iron' },
  orn:{ arma:['orn_arma','orn_arma','orn_arma','orn_arma'], Hat:['orn_res','orn_res','orn_res','orn_res'], Jacket:['orn_res','orn_res','orn_res','orn_res'] },
  refino:{ arma:18, Hat:15 }, scroll:{ arma:2 }, epithet:'abyssal',
  elixir:{ Str:[2,3,4,5,6,6,6,6,7,10], Ess:Array(10).fill(0), Wis:Array(10).fill(0), Con:Array(10).fill(0), Dex:Array(10).fill(0) },
  comrade:{ Res:[1000,2000,3000,4000] } })"""
def cheia(pg):
    pg.evaluate("b => { const v = JSON.stringify(b); localStorage.setItem('calc9d_sim', v); localStorage.setItem('calc9d_atual', v); }", pg.evaluate("() => " + BUILD))
    pg.reload(); pg.wait_for_timeout(150)
S = "() => { const sim = JSON.parse(localStorage.getItem('calc9d_sim')); return ({ slots:Object.keys(sim.slots).length, orn:Object.values(sim.orn).flat().filter(Boolean).length, ref:Object.keys(sim.refino).length, ep:sim.epithet, wis:sim.chi.Wis, elx:sim.elixir.Str.reduce((a,b)=>a+b,0), yy:sim.comrade.Res.reduce((a,b)=>a+b,0), nivel:sim.nivel }); }"
def vazamentos(pg, sel):
    return pg.evaluate("""s => { const r = []; document.querySelectorAll(s).forEach(el => { const b = el.getBoundingClientRect(); if (!b.width) return;
      if (b.right > innerWidth + 1 || b.left < -1) r.push('fora da tela: ' + (el.id || el.className));
      el.querySelectorAll('*').forEach(c => { const cb = c.getBoundingClientRect(); if (cb.width && (cb.right > b.right + 1 || cb.left < b.left - 1) && getComputedStyle(c).position !== 'fixed') r.push('vaza: ' + (c.className || c.tagName) + ' em ' + (el.id || el.className)); }); }); return r.slice(0, 5); }""", sel)
with sync_playwright() as p:
    for w, h, touch in [(1600, 1000, False), (390, 844, True)]:
        tag = f"{w}"
        br, pg, erros = abrir(p, w, h, touch=touch, lang="en")
        cheia(pg); pg.wait_for_timeout(100)
        s0 = pg.evaluate(S); ok(s0["slots"] == 10 and s0["orn"] == 12, f"{tag}: build cheia montada ({s0})")
        # menu do cabeçalho
        pg.click("#vass"); pg.wait_for_timeout(120)
        ok(pg.is_visible("#vassm"), f"{tag}: menu da vassourinha abre")
        n = pg.evaluate("() => document.querySelectorAll('#vassm [data-limpar]').length"); ok(n == 16, f"{tag}: menu tem as 16 opções ({n})")
        pg.screenshot(path=OUT + f"limpar_menu_{tag}.png")
        ok(not vazamentos(pg, "#vassm"), f"{tag}: menu sem texto vazando {vazamentos(pg, '#vassm')}")
        pg.click('#vassm [data-limpar="roupas"]'); pg.wait_for_timeout(600)
        s = pg.evaluate(S); ok(s["slots"] == 5 and s["orn"] == 4 and s["ref"] == 1, f"{tag}: Wardrobe limpo, arma e relics ficam ({s})")
        ok(pg.is_visible("#toast [data-lpundo]"), f"{tag}: aviso com Desfazer")
        pg.screenshot(path=OUT + f"limpar_toast_{tag}.png")
        pg.click("#toast [data-lpundo]"); pg.wait_for_timeout(200)
        ok(pg.evaluate(S) == s0, f"{tag}: Desfazer volta exatamente ao que era")
        # relics pela vassourinha da janela
        pg.click('.sepd [data-limpar="relics"]'); pg.wait_for_timeout(600)
        ok(pg.evaluate(S)["slots"] == 8, f"{tag}: vassourinha das Relics")
        # painel Chi & Elixirs
        painel(pg, "elx"); pg.click('.stgh [data-limpar="chi,elixir"]'); pg.wait_for_timeout(600)
        s = pg.evaluate(S); ok(s["wis"] == 8 and s["elx"] == 0 and s["slots"] == 8, f"{tag}: painel Chi & Elixirs limpa os dois ({s})")
        pg.screenshot(path=OUT + f"limpar_painel_{tag}.png")
        ok(pg.evaluate("() => document.querySelector('.stgh [data-limpar]').disabled"), f"{tag}: vassourinha desliga quando não há o que limpar")
        painel(pg, "yy"); pg.click('.stgh [data-limpar="yysb"]'); pg.wait_for_timeout(600); ok(pg.evaluate(S)["yy"] == 0, f"{tag}: YYSB Comrade")
        painel(pg, "ref"); pg.click('.stgh [data-limpar="ref"]'); pg.wait_for_timeout(600); ok(pg.evaluate(S)["ref"] == 0, f"{tag}: Refinements")
        painel(pg, "orn"); pg.click('.stgh [data-limpar="orn"]'); pg.wait_for_timeout(600); ok(pg.evaluate(S)["orn"] == 0, f"{tag}: Ornaments")
        # aba Weapons do baú
        painel(pg, "eq"); pg.click('#bau [data-aba="arma"], #bau [role=tab]:has-text("Weapons")'); pg.wait_for_timeout(150)
        b = pg.query_selector('.bagt [data-limpar]'); ok(b is not None, f"{tag}: vassourinha no topo do baú")
        if b: b.click(); pg.wait_for_timeout(600); ok(pg.evaluate(S)["slots"] == 7, f"{tag}: baú Weapons limpa a arma")
        pg.screenshot(path=OUT + f"limpar_bau_{tag}.png")
        # limpar tudo
        cheia(pg); pg.click("#vass"); pg.wait_for_timeout(100); pg.click('#vassm [data-limpar="tudo"]'); pg.wait_for_timeout(600)
        s = pg.evaluate(S); ok(s["slots"] == 0 and s["ep"] == "" and s["wis"] == 8 and s["yy"] == 0 and s["nivel"] == 252, f"{tag}: Clear all mantém só nível e nome ({s})")
        ok(not vazamentos(pg, "header.top"), f"{tag}: cabeçalho sem estouro {vazamentos(pg, 'header.top')}")
        pg.keyboard.press("Escape")
        ok(not erros, f"{tag}: sem erro de JavaScript {erros[:2]}")
        br.close()
    # idiomas: rótulos do menu traduzidos e termos do jogo em inglês
    for lg, esperado in [("pt", "Limpar tudo"), ("es", "Limpiar todo"), ("vi", "Dọn tất cả")]:
        br, pg, erros = abrir(p, 1600, 1000, lang=lg); cheia(pg)
        pg.click("#vass"); pg.wait_for_timeout(100)
        txt = pg.inner_text("#vassm"); ok(esperado in txt and "Wardrobe" in txt and "Relics" in txt, f"{lg}: menu traduzido, termos do jogo em inglês")
        pg.screenshot(path=OUT + f"limpar_menu_{lg}.png"); br.close()
print(f"\nLIMPAR: {'TODAS AS VERIFICAÇÕES PASSARAM' if not falhas else str(len(falhas)) + ' FALHA(S)'}")
sys.exit(1 if falhas else 0)
