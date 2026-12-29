# QA — escolha de slot no duplo clique (Belonging/Relic/Bag) e arrastar-e-soltar com tooltip escondido.
# Uso: python3 qa/slot/pw_slot.py
import sys, json
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import abrir
from playwright.sync_api import sync_playwright
from common import OUT
Z = "[0,0,0,0,0,0,0,0,0,0]"
def build(slots): return json.dumps({"v":3,"nome":"t","nivel":252,"chi":{"Str":8,"Ess":60,"Wis":295,"Con":345,"Dex":390},"slots":slots,"orn":{},"epithet":"","elixir":{k:[0]*10 for k in ["Str","Ess","Wis","Con","Dex"]},"band":{},"guardian":{"pet":"none","skills":[]},"comrade":{"Res":[0,0,0,0]},"refino":{},"scroll":{}})
def LS(slots): s = build(slots); return {"calc9d_nivelOk":"true", "calc9d_sim":s, "calc9d_atual":s}
falhas = []
def ok(c, m): print(("  ✔ " if c else "  ✖ ") + m); (None if c else falhas.append(m))
def vis(pg, s): return pg.locator(s + " >> visible=true").first
def sim(pg): return json.loads(pg.evaluate("()=>localStorage.getItem('calc9d_sim')")).get("slots", {})
def toast(pg): return pg.inner_text("#toast") if pg.is_visible("#toast") else ""
def scrollx(pg): return pg.evaluate("()=>document.documentElement.scrollWidth - innerWidth")
def ids(pg, aba):
    vis(pg, f"[data-aba={aba}]").click(); pg.wait_for_timeout(150)
    return pg.evaluate("()=>[...document.querySelectorAll('#bau [data-sq]')].filter(e=>e.offsetParent).map(e=>e.dataset.sq)")
def arrasta(pg, de, para, steps=12):
    a = vis(pg, de); a.scroll_into_view_if_needed(); alvo = vis(pg, para); b = a.bounding_box(); tb = alvo.bounding_box()
    pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); pg.wait_for_timeout(350)   # como uma pessoa: o cartão do slot anterior fecha
    pg.mouse.down()
    pg.mouse.move(tb["x"] + tb["width"] / 2, tb["y"] + tb["height"] / 2, steps=steps); pg.mouse.up(); pg.wait_for_timeout(200)
def dbl(pg, iid):
    vis(pg, f'#bau [data-sq="{iid}"]').dblclick(); pg.wait_for_timeout(180)

with sync_playwright() as p:
    br, pg, err = abrir(p, 1600, 1000, ls=LS({}), lang="pt")
    rel = ids(pg, "relic")
    ok(len(rel) >= 17, f"bag Relic tem ≥ 17 itens para o teste ({len(rel)})")
    dbl(pg, rel[0]); dbl(pg, rel[1])
    s = sim(pg); ok(s.get("R1") == rel[0] and s.get("R2") == rel[1], f"duplo clique em 2 relics diferentes → R1 e R2 ({s.get('R1')}, {s.get('R2')})")
    ok(pg.locator("#janela .cell.sel[data-slot=R3] >> visible=true").count() == 1, "alvo 'escolhendo' passou para R3")
    dbl(pg, rel[0]); s = sim(pg)
    ok(s.get("R3") is None and list(s.values()).count(rel[0]) == 1 and "já está equipado" in toast(pg), "relic repetida → recusada com aviso (não duplica)")
    for i in range(2, 16): dbl(pg, rel[i])
    s = sim(pg); ok(all(s.get(f"R{i+1}") == rel[i] for i in range(16)), "16 duplos cliques preenchem R1…R16 em sequência")
    antes = dict(s); dbl(pg, rel[16]); s = sim(pg)
    ok(s == antes and "ocupados" in toast(pg), "17ª relic com tudo cheio → aviso, nada sobrescrito")
    vis(pg, f'#bau [data-sq="{rel[16]}"]').click(); pg.wait_for_timeout(150)
    ok(pg.is_visible("#tip") and pg.locator("#tip .tcmp").count() == 2 and pg.locator("#tip [data-eq][data-slot]").count() == 2 and "substituir" in pg.inner_text("#tip").lower(), "tooltip da 17ª mostra a prévia de trocar com as 2 mais fracas, cada uma com 'Equipar em'")
    vis(pg, "#janela .cell[data-slot=R5]").click(); pg.wait_for_timeout(200)
    pg.mouse.move(5, 5); pg.wait_for_timeout(300)
    dbl(pg, rel[16]); s = sim(pg)
    ok(s.get("R5") == rel[16] and s.get("R1") == rel[0], "com R5 escolhido (clique no slot) a 17ª substitui R5, não R1")
    # Belongings: par → B1 e B2
    bel = ids(pg, "belonging")
    dbl(pg, bel[0]); dbl(pg, bel[1]); s = sim(pg)
    ok(s.get("Belonging1") == bel[0] and s.get("Belonging2") == bel[1], "par de Belongings → Belonging 1 e Belonging 2")
    # Bags 3–4
    br.close()

    # ===== arrastar =====
    br, pg, err2 = abrir(p, 1600, 1000, ls=LS({}), lang="pt")
    rel = ids(pg, "relic")
    sq = vis(pg, f'#bau [data-sq="{rel[3]}"]'); sq.hover(); pg.wait_for_timeout(250)
    ok(pg.is_visible("#tip"), "hover num item da bag mostra o tooltip")
    b = sq.bounding_box(); pg.mouse.move(b["x"] + 20, b["y"] + 20); pg.mouse.down()
    pg.mouse.move(b["x"] + 40, b["y"] + 30, steps=4); pg.wait_for_timeout(80)
    ok(not pg.is_visible("#tip") and not pg.is_visible("#eqpop"), "ao começar a arrastar o tooltip some na hora")
    ok(pg.locator(".dragghost").count() == 1 and pg.locator("#janela .cell.dropok[data-slot=R7] >> visible=true").count() == 1, "fantasma do item segue o mouse e R7 acende como compatível")
    t7 = vis(pg, "#janela .cell[data-slot=R7]").bounding_box()
    pg.mouse.move(t7["x"] + t7["width"] / 2, t7["y"] + t7["height"] / 2, steps=12); pg.wait_for_timeout(120)
    ok(not pg.is_visible("#tip") and not pg.is_visible("#eqpop"), "durante o arrasto (passando por itens e slots) tooltip/cartão continuam escondidos")
    pg.mouse.up(); pg.wait_for_timeout(250)
    s = sim(pg); ok(s.get("R7") == rel[3] and len(s) == 1, f"soltar em R7 equipa em R7 ({s})")
    ok(pg.locator(".dragghost").count() == 0 and pg.locator(".dropok").count() == 0, "fantasma e destaques removidos ao soltar")
    pg.screenshot(path=OUT + "slot-drag-1600.png")
    # incompatível: relic → Belonging1
    arrasta(pg, f'#bau [data-sq="{rel[4]}"]', "#janela .cell[data-slot=Belonging1]")
    s = sim(pg); tt = toast(pg); ok("Belonging1" not in s and "não cabe" in tt, f"soltar relic no Belonging → aviso 'não cabe', nada muda ({s} / {tt})")
    # equipado → outro slot (move)
    c7 = vis(pg, "#janela .cell[data-slot=R7]").bounding_box(); t2 = vis(pg, "#janela .cell[data-slot=R2]").bounding_box()
    pg.mouse.move(c7["x"] + 20, c7["y"] + 20); pg.mouse.down(); pg.mouse.move(t2["x"] + t2["width"] / 2, t2["y"] + t2["height"] / 2, steps=12); pg.mouse.up(); pg.wait_for_timeout(250)
    s = sim(pg); ok(s.get("R2") == rel[3] and "R7" not in s, "arrastar o slot R7 para R2 move a relic")
    pg.mouse.move(5, 990); pg.wait_for_timeout(400)
    ok(not pg.is_visible("#eqpop"), "cartão do slot não fica preso depois de mover")
    # clique simples ainda funciona (pin do tooltip) e duplo clique depois de arrastar segue a regra
    vis(pg, f'#bau [data-sq="{rel[5]}"]').click(); pg.wait_for_timeout(150)
    ok(pg.is_visible("#tip"), "clique simples (sem arrastar) continua abrindo o tooltip")
    # todos os 16 relic slots, belongings e bags aceitam soltar
    alvos = pg.evaluate("""()=>{ const r={}; for (const c of document.querySelectorAll('#janela .cell[data-slot]')) if (c.offsetParent) r[c.dataset.slot]=1; return Object.keys(r); }""")
    ok(all(f"R{i}" in alvos for i in range(1, 17)) and all(x in alvos for x in ["Belonging1", "Belonging2", "Bag1", "Bag2", "Bag3", "Bag4"]), "R1–R16, Belonging 1–2 e Bag 1–4 visíveis como alvos de soltar")
    bel = ids(pg, "belonging"); sq = vis(pg, f'#bau [data-sq="{bel[0]}"]'); b = sq.bounding_box(); tb = vis(pg, "#janela .cell[data-slot=Belonging2]").bounding_box()
    pg.mouse.move(b["x"] + 20, b["y"] + 20); pg.mouse.down(); pg.mouse.move(tb["x"] + tb["width"] / 2, tb["y"] + tb["height"] / 2, steps=12); pg.mouse.up(); pg.wait_for_timeout(200)
    ok(sim(pg).get("Belonging2") == bel[0], "arrastar Belonging → Belonging 2")
    for aba, alvo in [("bag34", "Bag4"), ("bag12", "Bag2")]:
        bg = ids(pg, aba); sq = vis(pg, f'#bau [data-sq="{bg[0]}"]'); b = sq.bounding_box(); tb = vis(pg, f"#janela .cell[data-slot={alvo}]").bounding_box()
        pg.mouse.move(b["x"] + 20, b["y"] + 20); pg.mouse.down(); pg.mouse.move(tb["x"] + tb["width"] / 2, tb["y"] + tb["height"] / 2, steps=12); pg.mouse.up(); pg.wait_for_timeout(200)
        ok(sim(pg).get(alvo) == bg[0], f"arrastar bag → {alvo}")
    # todos os 16 slots de relic aceitam soltar
    rel = ids(pg, "relic"); okall = True
    for i in range(1, 17):
        iid = rel[20 + i]; arrasta(pg, f'#bau [data-sq="{iid}"]', f"#janela .cell[data-slot=R{i}]", 8)
        if sim(pg).get(f"R{i}") != iid: okall = False; print("    falhou R%d" % i, sim(pg))
    ok(okall, "soltar funciona em cada um dos 16 slots de Relic")
    ok(scrollx(pg) <= 0, "1600: sem rolagem horizontal")
    ok(not err and not err2, f"sem erros de página (1600) {err + err2}")
    br.close()

    # ===== celular 390 (toque): sem arrasto, toque duplo segue a regra =====
    br, pg, err = abrir(p, 390, 844, ls=LS({}), touch=True, lang="pt")
    pg.click("#nav [data-view=painel]") if pg.is_visible("#nav [data-view=painel]") else None; pg.wait_for_timeout(150)
    rel = ids(pg, "relic")
    for i in range(2):   # no toque: tocar abre a folha do item; o botão Equipar segue a mesma regra do duplo clique
        vis(pg, f'#bau [data-sq="{rel[i]}"]').tap(); pg.wait_for_timeout(200); vis(pg, "#tip [data-eq]").tap(); pg.wait_for_timeout(250)
        if pg.is_visible("#tip"): vis(pg, "#tip [data-act=tipx]").tap(); pg.wait_for_timeout(150)
    s = sim(pg); ok(s.get("R1") == rel[0] and s.get("R2") == rel[1], "390: tocar + Equipar em 2 relics → R1 e R2")
    sq = vis(pg, f'#bau [data-sq="{rel[2]}"]'); b = sq.bounding_box()
    pg.mouse.move(b["x"] + 10, b["y"] + 10); pg.mouse.down(); pg.mouse.move(b["x"] + 80, b["y"] + 120, steps=6); pg.wait_for_timeout(60)
    ok(pg.locator(".dragghost").count() == 0, "390 (toque): nada de arrasto acidental")
    pg.mouse.up()
    ok(scrollx(pg) <= 0, "390: sem rolagem horizontal")
    ok(not err, f"sem erros de página (celular) {err}")
    br.close()

print("\nFALHAS:", falhas if falhas else "nenhuma")
sys.exit(1 if falhas else 0)
