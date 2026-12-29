# Prévia de troca com os slots cheios: passar o mouse num 3º Belonging mostra quanto ganha/perde trocando cada um.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from common import abrir, OUT
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    br, pg, erros = abrir(p, 1600, 1000, {"calc9d_nivelOk": "true"}, lang="en")
    ids = pg.evaluate("""() => { const { cat, Motor3, estado, salvar, render } = window.__qa;
      const bs = cat.itens.filter(i => cat.slotAceita("Belonging1", i)).slice(0, 3);
      let b = estado.sim; b.slots ||= {};
      b = Motor3.equipar(b, cat, "Belonging1", bs[0].id).build; b = Motor3.equipar(b, cat, "Belonging2", bs[1].id).build;
      estado.sim = b; salvar(); render(); return bs.map(x => x.id); }""")
    pg.wait_for_timeout(300)
    pg.click(".btabs [data-aba=belonging]"); pg.wait_for_timeout(300)
    pg.evaluate("id => { const el = document.querySelector(`[data-sq='${CSS.escape(id)}']`); el && el.scrollIntoView({block:'center'}); }", ids[2])
    pg.hover(f"[data-sq='{ids[2]}']"); pg.wait_for_timeout(600)
    txt = pg.evaluate("() => { const t = document.querySelector('#tip'); return t && !t.hidden ? t.innerText : ''; }")
    n_cmp = pg.evaluate("() => document.querySelectorAll('#tip .tcmp').length")
    n_btn = pg.evaluate("() => document.querySelectorAll('#tip [data-eq][data-slot]').length")
    vaza = pg.evaluate("""() => { const t = document.querySelector('#tip'); if (!t || t.hidden) return 'sem tip';
      const r = t.getBoundingClientRect(); const ruins = [...t.querySelectorAll('*')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.children.length === 0); });
      return r.bottom > innerHeight + 1 ? 'tip passa da tela' : ruins.length ? 'vaza: ' + ruins.slice(0, 3).map(e => e.className || e.tagName).join(',') : 'ok'; }""")
    pg.screenshot(path=OUT + "troca.png")
    print("comparações:", n_cmp, "botões:", n_btn, "layout:", vaza, "erros:", erros)
    print(txt[-600:])
    ok = n_cmp == 2 and n_btn == 2 and vaza == "ok" and not erros
    br.close(); print("OK" if ok else "FALHOU"); sys.exit(0 if ok else 1)
