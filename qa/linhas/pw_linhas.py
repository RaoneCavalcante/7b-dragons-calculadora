# Cartão da peça no padrão do jogo: runas da arma, [Addition] das roupas, [High End] no +15. Desktop 1600 e celular 390.
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import *
falhas = []
def ok(c, msg): print(("  ✔ " if c else "  ✖ ") + msg); (None if c else falhas.append(msg))
BUILD = """({ nome:'QA', nivel:252, chi:{ Str:60, Ess:60, Wis:295, Con:345, Dex:390 },
  slots:{ arma:'spear', Hat:'ds_hat', Jacket:'ds_jacket', Pants:'ds_pants', Wristbands:'ds_wrist', Boots:'ds_boots' },
  orn:{ arma:['orn_arma','orn_arma','orn_arma','orn_arma'], Jacket:['orn_res','orn_res','orn_res','orn_res'] },
  refino:{ arma:18, Jacket:15, Hat:14 }, scroll:{ arma:2 },
  runas:{ arma:{ lines:[{opt:'crit_dmg',grade:'medium',val:30},{opt:'drop',grade:'highest',val:16},{opt:'crit_def',grade:'medium',val:20},{opt:'max_wd',grade:'low',val:25},{opt:'phys_pct',grade:'lowest',val:20}] } },
  adicao:{ Jacket:{ lines:[{opt:'ar_pct',val:10},{opt:'res_body',val:70}] } } })"""
def montar(pg):
    pg.evaluate("b => { const v = JSON.stringify(b); localStorage.setItem('calc9d_sim', v); localStorage.setItem('calc9d_atual', v); }", pg.evaluate("() => " + BUILD))
    pg.reload(); pg.wait_for_timeout(150)
def vaza(pg):
    return pg.evaluate("""() => { const r = [], p = document.getElementById('eqpop'); if (!p || p.hidden) return ['fechado']; const b = p.getBoundingClientRect();
      if (b.right > innerWidth + 1 || b.left < -1) r.push('cartão fora da tela');
      p.querySelectorAll('li,button,p,label,select,input').forEach(c => { const cb = c.getBoundingClientRect(); if (cb.width && (cb.right > b.right + 1 || cb.left < b.left - 1)) r.push('vaza: ' + (c.className || c.tagName) + ' ' + (c.textContent||'').slice(0,30));
        if (c.scrollWidth > c.clientWidth + 2 && getComputedStyle(c).overflow !== 'visible' && c.tagName !== 'SELECT' && c.type !== 'file') r.push('texto cortado: ' + (c.className||c.tagName)); });
      return r; }""")
def abrir_slot(pg, s):
    pg.click(f"#janela .cell[data-slot={s}]"); pg.wait_for_timeout(120)
SIM = "() => JSON.parse(localStorage.getItem('calc9d_sim'))"
with sync_playwright() as p:
    for w, h, touch in [(1600, 1000, False), (390, 844, True)]:
        tag = str(w)
        br, pg, erros = abrir(p, w, h, touch=touch, lang="en")
        montar(pg)
        abrir_slot(pg, "Jacket")
        txt = pg.inner_text("#eqpop")
        ok("[Addition] Attack Rating increases by 10%" in txt and "[Addition] Body Resistance increases by 70" in txt, f"{tag}: Jacket mostra as 2 linhas [Addition]")
        ok("[High End] (PVP) 150/10000 dmg decrease" in txt, f"{tag}: Jacket +15 mostra [High End]")
        cls = pg.evaluate("() => [...document.querySelectorAll('#eqpop .gcl li')].find(l => l.textContent.startsWith('[High End]'))?.className")
        ok(cls == "gh", f"{tag}: [High End] ativo (amarelo) no +15 ({cls})")
        ordem = pg.evaluate("""() => { const t = document.getElementById('eqpop').innerText; return ['[Chi Kung]','[Addition]','[High End]','[Set]'].map(k => t.indexOf(k)); }""")
        ok(all(x >= 0 for x in ordem) and ordem == sorted(ordem), f"{tag}: ordem do jogo [Chi Kung] → [Addition] → [High End] → [Set] ({ordem})")
        ok(not vaza(pg), f"{tag}: cartão do Jacket sem vazamento {vaza(pg)}")
        pg.screenshot(path=OUT + f"linhas_jacket_{tag}.png")
        # editar [Addition]
        pg.click("#eqpop [data-lncap=adicao][data-i='0']"); pg.wait_for_timeout(120)
        ok(pg.is_visible("#eqpop .lned"), f"{tag}: tocar na linha abre o editor")
        pg.select_option("#eqpop [data-lnopt]", "life_pct"); pg.wait_for_timeout(150)
        l0 = pg.evaluate(SIM)["adicao"]["Jacket"]["lines"][0]
        ok(l0 == {"opt": "life_pct", "val": 10}, f"{tag}: trocar a opção usa o valor visto no jogo ({l0})")
        ok(not vaza(pg), f"{tag}: editor sem vazamento {vaza(pg)}")
        outra = pg.evaluate(SIM)["adicao"]["Jacket"]["lines"][1]["opt"]
        ok(pg.locator(f"#eqpop [data-lnopt] option[value={outra}]").count() == 0, f"{tag}: [Addition] não oferece a opção da outra linha ({outra})")
        pg.screenshot(path=OUT + f"linhas_editor_{tag}.png")
        pg.click("#eqpop [data-lnact=remover]"); pg.wait_for_timeout(150)
        ok(len(pg.evaluate(SIM)["adicao"]["Jacket"]["lines"]) == 1, f"{tag}: Remover tira a linha")
        ok(pg.is_visible("#eqpop [data-lncap=adicao].vz"), f"{tag}: aparece o botão para adicionar de novo")
        pg.keyboard.press("Escape"); pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
        # Hat +14: High End cinza
        if pg.is_visible("#eqpop"): abrir_slot(pg, "Jacket")
        abrir_slot(pg, "Hat")
        cls = pg.evaluate("() => [...document.querySelectorAll('#eqpop .gcl li')].find(l => l.textContent.startsWith('[High End]'))?.className")
        ok(cls == "gi", f"{tag}: Hat +14: [High End] apagado (cinza) ({cls})")
        abrir_slot(pg, "Hat")
        # arma
        abrir_slot(pg, "arma")
        txt = pg.inner_text("#eqpop")
        ok("[Medium][0 grade] Damage increases by 30% on Critical Hit" in txt and "Option Switch Runes (5/6)" in txt, f"{tag}: lança mostra as runas no texto do jogo")
        t = pg.evaluate("() => document.getElementById('eqpop').innerText"); ok(t.index("[Medium][0 grade]") < t.index("Refine +18"), f"{tag}: runas antes da linha do tipo/Refine")
        ok(not vaza(pg), f"{tag}: cartão da arma sem vazamento {vaza(pg)}")
        pg.screenshot(path=OUT + f"linhas_arma_{tag}.png")
        pg.click("#eqpop [data-lncap=runas].vz"); pg.wait_for_timeout(120)
        pg.click("#eqpop [data-lngrau=high]"); pg.wait_for_timeout(100)
        ok(pg.locator("#eqpop [data-lnopt] option").count() == 14, "runa: só as 14 opções vistas nos prints")
        pg.select_option("#eqpop [data-lnopt]", "phys_pct"); pg.wait_for_timeout(150)
        l5 = pg.evaluate(SIM)["runas"]["arma"]["lines"][5]
        ok(l5 == {"opt": "phys_pct", "grade": "high", "nivel": 0, "val": 35}, f"{tag}: 6ª runa High Physical Damage = 35 (visto no jogo) ({l5})")
        pg.select_option("#eqpop [data-lnnivel]", "3"); pg.wait_for_timeout(150)
        ok(pg.evaluate(SIM)["runas"]["arma"]["lines"][5]["nivel"] == 3 and "[High][3 grade]" in pg.inner_text("#eqpop"), f"{tag}: nível da runa muda o rótulo para [High][3 grade]")
        ok(not pg.is_visible("#eqpop [data-lncap=runas].vz"), f"{tag}: com 6 runas não aparece mais '+'")
        ok(not vaza(pg), f"{tag}: editor de runa sem vazamento {vaza(pg)}")
        pg.screenshot(path=OUT + f"linhas_runa_{tag}.png")
        ok(not erros, f"{tag}: sem erros no console {erros[:3]}")
        br.close()
print("\nFALHAS: " + str(len(falhas)) if falhas else "\nTUDO OK"); sys.exit(1 if falhas else 0)
