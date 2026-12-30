# Build no link: copiar o link da simulação e abrir em outro navegador limpo traz a mesma build; texto dos atributos sai.
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import abrir, OUT, URL
from playwright.sync_api import sync_playwright
falhas = []
def ok(c, m): print(("  ✔ " if c else "  ✖ ") + m); c or falhas.append(m)
with sync_playwright() as p:
    br, pg, erros = abrir(p, 1440, 900, {"calc9d_nivelOk": "true"}, lang="en")
    pg.evaluate("""() => { const { cat, Motor3, estado, salvar, render } = window.__qa; let b = estado.sim;
      for (const s of ["arma", "Hat", "Belonging1", "R1"]) { const it = cat.itens.find(i => cat.slotAceita(s, i) && Motor3.equipar(b, cat, s, i.id).ok); if (it) b = Motor3.equipar(b, cat, s, it.id).build; }
      b.nivel = 200; estado.sim = b; salvar(); render(); }""")
    link = pg.evaluate("() => window.__qa.linkDaBuild()")
    sim = pg.evaluate("() => JSON.stringify(window.__qa.estado.sim.slots)")
    txt = pg.evaluate("() => window.__qa.statsEmTexto()")
    ok("#b=z" in link or "#b=j" in link, f"link gerado ({len(link)} caracteres)")
    ok(len(link) < 8000, "link cabe em navegadores e chats (< 8.000 caracteres)")
    ok("Life" in txt and "Weapon:" in txt, "texto dos atributos tem Life e a arma equipada")
    br.close()
    br, pg, erros2 = abrir(p, 1440, 900, {"calc9d_nivelOk": "true"}, lang="en")
    pg.goto(URL + link[link.index("#"):]); pg.wait_for_timeout(1200)
    sim2 = pg.evaluate("() => JSON.stringify(window.__qa.estado.sim.slots)")
    ok(sim2 == sim, "abrir o link em navegador limpo traz os mesmos itens na simulação")
    ok("#" not in pg.url, "o endereço fica limpo depois de abrir")
    pg.screenshot(path=OUT + "link.png")
    ok(not erros and not erros2, "sem erros no console")
    br.close()
print("OK" if not falhas else "FALHOU"); sys.exit(1 if falhas else 0)
