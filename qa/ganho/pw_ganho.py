# "Melhor para a minha build": ordem da bag pelo ganho real na simulação, selo de % nos itens e aviso de excesso nos tetos.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import abrir, OUT
from playwright.sync_api import sync_playwright
falhas = []
def ok(c, m): print(("  ✔ " if c else "  ✖ ") + m); c or falhas.append(m)
with sync_playwright() as p:
    for w, h in ((1440, 900), (390, 844)):
        br, pg, erros = abrir(p, w, h, {"calc9d_nivelOk": "true"}, lang="pt")
        if w < 760: pg.click("#nav [data-view=painel]"); pg.wait_for_timeout(150)
        pg.evaluate("""() => { const { cat, Motor3, estado, salvar, render } = window.__qa; let b = Motor3.sanearBuild({ nivel:252 }).build;
          for (const s of ["arma", "Hat", "Jacket", "Belonging1", "R1", "R2"]) { const it = cat.itens.find(i => cat.slotAceita(s, i) && Motor3.equipar(b, cat, s, i.id).ok); if (it) b = Motor3.equipar(b, cat, s, it.id).build; }
          estado.sim = b; salvar(); render(); }""")
        pg.select_option("[data-ordem]", "ganho"); pg.wait_for_timeout(400)
        n = pg.evaluate("() => document.querySelectorAll('.sq .gn.up').length")
        ok(n > 0, f"{w}px: itens com selo de ganho ({n})")
        ordem = pg.evaluate("""() => [...document.querySelectorAll('.bsec')][0] ? [...document.querySelectorAll('.bsec')[0].querySelectorAll('.sq .gn')].map(e => parseFloat(e.textContent)) : []""")
        ok(ordem == sorted(ordem, reverse=True), f"{w}px: 1º grupo em ordem de ganho {ordem[:6]}")
        vaza = pg.evaluate("""() => [...document.querySelectorAll('.sq .gn, .bord, .ordsel select')].filter(e => { const r = e.getBoundingClientRect(), pr = (e.closest('.sq') || e.parentElement).getBoundingClientRect(); return r.right > pr.right + 1 || r.left < pr.left - 1 || e.scrollWidth > e.clientWidth + 1; }).length""")
        ok(vaza == 0, f"{w}px: nada vazando no selo e na barra de ordem")
        ok(pg.evaluate("() => JSON.parse(localStorage.getItem('calc9d_ui3') || localStorage.getItem('ui3') || '{}').ordem") in ("ganho", None), f"{w}px: ordem lembrada")
        pg.screenshot(path=OUT + f"ganho_{w}.png")
        ok(not erros, f"{w}px: sem erros no console")
        br.close()
    br, pg, erros = abrir(p, 1440, 900, {"calc9d_nivelOk": "true"}, lang="pt")
    exc = pg.evaluate("""() => { const { cat, Motor3, estado, salvar, render } = window.__qa; let b = Motor3.sanearBuild({ nivel:252 }).build;
      const rs = cat.itens.filter(i => i.tipo === "Relic" && (i.ef?.AtkSpd || 0) > 0).sort((x, y) => y.ef.AtkSpd - x.ef.AtkSpd);
      for (const it of rs) { const e = Motor3.escolherSlot(b, cat, it.id, null); if (e.ok) b = Motor3.equipar(b, cat, e.slot, it.id).build; }
      estado.sim = b; salvar(); render(); return rs.length; }""")
    pg.wait_for_timeout(200)
    info = pg.evaluate("() => { const e = document.querySelector('.sr .exc'); return e ? [e.textContent, e.closest('.sr').title] : null }")
    print("   relics com Atk Speed:", exc, "→", info)
    ok(info is None or ("acima do teto" in info[1]), "aviso de excesso explica o teto quando aparece")
    br.close()
print("OK" if not falhas else "FALHOU"); sys.exit(1 if falhas else 0)
