import sys, json
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import abrir
from playwright.sync_api import sync_playwright
from common import OUT
Z = "[0,0,0,0,0,0,0,0,0,0]"
SIM = '{"v":3,"nome":"t","nivel":252,"chi":{"Str":8,"Ess":60,"Wis":295,"Con":345,"Dex":390},"slots":{"arma":"spear","Jacket":"ds_jacket","Deco":"xmas_deco","Bag3":"azure3","R1":"dd_emblem","Belonging1":"hohyang"},"orn":{},"epithet":"","elixir":{"Str":%s,"Ess":%s,"Wis":%s,"Con":%s,"Dex":%s},"band":{}}' % (Z, Z, Z, Z, Z)
LS = {"calc9d_nivelOk":"true", "calc9d_sim":SIM, "calc9d_atual":SIM}
falhas = []
def ok(c, m): print(("  ✔ " if c else "  ✖ ") + m); (None if c else falhas.append(m))
def vis(pg, s): return pg.locator(s + " >> visible=true").first
with sync_playwright() as p:
    br, pg, err = abrir(p, 1600, 1000, ls=LS, lang="pt")
    pg.wait_for_timeout(300)
    cell = vis(pg, "#janela .cell[data-slot=arma]")
    cell.hover(); pg.wait_for_timeout(250)
    ok(pg.is_visible("#eqpop"), "1600: hover no slot da arma abre #eqpop")
    pg.screenshot(path=OUT + "rev-1600-hover.png")
    pg.mouse.move(800, 990); pg.wait_for_timeout(450)
    ok(not pg.is_visible("#eqpop"), "1600: tirar o mouse fecha o cartão")
    cell.hover(); pg.wait_for_timeout(250)
    bb = pg.locator("#eqpop").bounding_box()
    pg.mouse.move(bb["x"] + 30, bb["y"] + 30, steps=8); pg.wait_for_timeout(300)
    ok(pg.is_visible("#eqpop") and "Deco" not in pg.get_attribute("#eqpop","aria-label"), "1600: levar o mouse do slot ao cartão (passando pela Deco) mantém o cartão da arma")
    vis(pg, "#janela .cell[data-slot=Deco]").hover(); pg.wait_for_timeout(400)
    ok("Deco" in pg.get_attribute("#eqpop","aria-label"), "1600: parar sobre a Deco troca o cartão")
    cell.hover(); pg.wait_for_timeout(400); bb = pg.locator("#eqpop").bounding_box(); pg.mouse.move(bb["x"] + 30, bb["y"] + 30, steps=8); pg.wait_for_timeout(300)
    vis(pg, "#eqpop [data-ofu=arma][data-i='0']").click(); pg.wait_for_timeout(200)
    ok(pg.locator("#eqpop .opick").count() == 1, "1600: busca de ornamento aberta no cartão")
    pg.mouse.move(800, 990); pg.wait_for_timeout(500)
    ok(pg.is_visible("#eqpop .opick"), "1600: com a busca aberta o cartão fica fixo ao tirar o mouse")
    pg.screenshot(path=OUT + "rev-1600-orn.png")
    oid = vis(pg, "#eqpop [data-oaplic]").get_attribute("data-oaplic")
    vis(pg, "#eqpop [data-oaplic]").click(); pg.wait_for_timeout(200)
    s = json.loads(pg.evaluate("()=>localStorage.getItem('calc9d_sim')"))
    ok((s.get("orn", {}).get("arma") or [""])[0] == oid, "1600: ornamento salvo em estado.sim.orn.arma[0]")
    pg.keyboard.press("Escape"); pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    ok(not pg.is_visible("#eqpop"), "1600: Esc fecha")
    # Lote: corrida de dois Ctrl+V seguidos não passa de 10
    n = pg.evaluate("""async () => {
      const mk = () => new Promise(r => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0,0,50,50); c.toBlob(b => r(new File([b], 'a.png', { type:'image/png' })), 'image/png'); });
      const fs = []; for (let i = 0; i < 7; i++) fs.push(await mk());
      const ev = l => { const dt = new DataTransfer(); l.forEach(f => dt.items.add(f)); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData:dt, bubbles:true, cancelable:true })); };
      ev(fs); ev(fs.slice(0, 6)); await new Promise(r => setTimeout(r, 2500));
      return document.querySelectorAll('#lotel .lrow').length; }""")
    ok(n == 10, f"lote: dois colar simultâneos ficam em 10 ({n})")
    ok("10" in pg.inner_text("#lav"), "lote: aviso de lote cheio")
    # Leitura falsa com nome malicioso + abrir outro modal durante a leitura
    pg.evaluate("""() => { window.__x = 0; const fake = { json: async () => { await new Promise(r => setTimeout(r, 150)); return { categoria:'item', nome:'<img src=x onerror="window.__x=1">', tipo:'Relic', ef:{ constructor:5, Crit:2 } }; } }; window.claude = { use: n => Promise.resolve(n === 'sample' ? fake : null) }; }""")
    pg.click("#ller"); pg.wait_for_timeout(200)
    vis(pg, "#modal [data-lrev]").click(); pg.wait_for_timeout(2500)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100); vis(pg, "[data-act=print]").click(); pg.wait_for_timeout(200)
    ok(pg.evaluate("()=>{ return !document.querySelector('#ller').disabled || document.querySelectorAll('#lotel .st-lido').length===10}") is True, "lote: leitura termina mesmo com o editor aberto por cima")
    ok(pg.evaluate("()=>window.__x") == 0, "XSS: nome lido não vira HTML")
    ok("<img" in pg.inner_text("#lotel"), "lote: nome aparece como texto")
    pg.screenshot(path=OUT + "rev-1600-lote.png")
    pg.click("#lsalvar"); pg.wait_for_timeout(300)
    bad = pg.evaluate("()=>JSON.stringify(localStorage).includes('constructor') ? 1 : 0")
    ok(bad == 0, "salvar lidos: chave 'constructor' não entra no pacote")
    ok(pg.evaluate("()=>window.__x") == 0, "XSS: após salvar e renderizar a bag, nada executou")
    pg.click("#lenv"); pg.wait_for_timeout(300)
    ok(pg.is_visible("#ptxt") and "contrib-" in pg.input_value("#ptxt"), "Enviar ao projeto: texto do pacote gerado")
    ok(not pg.is_visible("#edl"), "Enviar: sem downloads (null) o botão Baixar fica escondido")
    pg.screenshot(path=OUT + "rev-1600-envio.png")
    ok(not err, f"sem erros de página {err}")
    br.close()
    br, pg, err = abrir(p, 390, 844, ls=LS, lang="pt", touch=True)
    pg.wait_for_timeout(300)
    vis(pg, "#janela .cell[data-slot=arma]").tap(); pg.wait_for_timeout(250)
    ok(pg.is_visible("#eqpop") and "sheet" in pg.get_attribute("#eqpop", "class"), "390: toque abre o cartão como folha")
    pg.screenshot(path=OUT + "rev-390-pop.png")
    vis(pg, "#eqpop [data-ofu=arma][data-i='0']").tap(); pg.wait_for_timeout(250)
    ok(pg.locator("#eqpop .opick").count() == 1, "390: busca de ornamento no cartão")
    pg.screenshot(path=OUT + "rev-390-orn.png")
    ok(pg.evaluate("()=>document.documentElement.scrollWidth") <= 390, "390: sem rolagem horizontal")
    ok(not err, f"sem erros de página (celular) {err}")
    br.close()
print("FALHAS:", falhas if falhas else "nenhuma")
