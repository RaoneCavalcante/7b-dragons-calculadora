# Cartão flutuante do item equipado (hover/clique/toque/teclado, modo fixo na inclusão de ornamentos e no refino),
# 4 slots de ornamento (Deco inclusive), lista de atributos sem vão, botão Ornaments removido, lote de prints + Enviar ao projeto.
# Gera /home/claude/calc9d/modal-*.png.
import sys, json, glob
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import abrir
from playwright.sync_api import sync_playwright
from common import OUT
Z = "[0,0,0,0,0,0,0,0,0,0]"
SIM = '{"v":3,"nome":"t","nivel":252,"chi":{"Str":8,"Ess":60,"Wis":295,"Con":345,"Dex":390},"slots":{"arma":"spear","Jacket":"ds_jacket","Deco":"xmas_deco","Bag3":"azure3","R1":"dd_emblem","Belonging1":"hohyang"},"orn":{},"epithet":"","elixir":{"Str":%s,"Ess":%s,"Wis":%s,"Con":%s,"Dex":%s},"band":{},"guardian":{"pet":"none","skills":[]},"comrade":{"Res":[0,0,0,0]},"refino":{},"scroll":{}}' % ((Z,)*5)
LS = {"calc9d_nivelOk":"true", "calc9d_sim":SIM, "calc9d_atual":SIM}
# Simula as capacidades do claude.ai: "sample" lê o print (resposta fixa) e "downloads" grava o arquivo.
MOCK = """window.__lidos = 0; window.claude = { use: n => Promise.resolve(n === 'sample' ? { json: async (p, o) => { window.__lidos++; await new Promise(r => setTimeout(r, 60));
  return { categoria:'item', nome:'QA Ring ' + window.__lidos, tipo:'Relic', ef:{ Crit:10, Life:500 }, set:null, icone:[0.02,0.02,0.1,0.1] }; } }
  : n === 'downloads' ? { save: async r => { window.__dl = { filename:r.filename, n:String(r.data).length }; return { status:'saved' }; } } : null) };"""
falhas = []; total = [0]
def ok(c, m): total[0] += 1; print(("  ✔ " if c else "  ✖ ") + m); (None if c else falhas.append(m))
def sim(pg): return json.loads(pg.evaluate("()=>localStorage.getItem('calc9d_sim')"))
def popvis(pg): return pg.evaluate("()=>{const e=document.getElementById('eqpop'); return !!e && !e.hidden}")
def popcls(pg): return pg.evaluate("()=>document.getElementById('eqpop').className")
def scrollx(pg): return pg.evaluate("()=>document.documentElement.scrollWidth - innerWidth")
def esconde_toast(pg): pg.evaluate("()=>{const t=document.getElementById('toast'); if (t) t.hidden=true;}")
import os
IMGS = sorted(glob.glob(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "fixtures/prints/*.png")))[:12]
_EXTRA = "/mnt/user-data/uploads/f4ae20ea-image.png"   # print real usado na v4 (só existe na máquina original)
IMGS += [_EXTRA] if os.path.exists(_EXTRA) else IMGS[:1]
with sync_playwright() as p:
    # ===== PC 1600 =====
    br, pg, err = abrir(p, 1600, 1000, ls=LS, lang="en")
    pg.add_init_script(MOCK); pg.reload(); pg.wait_for_timeout(300)
    if pg.evaluate("()=>!document.querySelector('#rail .vtab.on[data-pn=eq]')"): pg.click("#rail [data-pn=eq]"); pg.wait_for_timeout(120)
    ok(pg.locator(".ornbar, [data-act=ornpainel]").count() == 0 and pg.locator("#rail [data-pn=orn]").count() == 1, "botão 'Ornaments Weapon · Wardrobe' removido; o Ornaments do rail continua")
    ok(pg.locator("#equip .gdet, .detm .gdet").count() == 0, "o cartão do equipado não aparece mais nos painéis")
    # hover abre / sair fecha
    pg.hover("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(200)
    ok(popvis(pg) and "m-hover" in popcls(pg), "passar o mouse na arma equipada abre o cartão flutuante")
    bb = pg.locator("#eqpop").bounding_box(); cb = pg.locator("#janela .cell[data-slot=arma]").bounding_box()
    ok(bb["x"] >= cb["x"] + cb["width"] or bb["x"] + bb["width"] <= cb["x"], f"cartão ao lado do slot, sem cobrir ({round(bb['x'])} vs slot {round(cb['x'])}–{round(cb['x']+cb['width'])})")
    ok(bb["y"] >= 0 and bb["y"] + bb["height"] <= 1000 and bb["x"] + bb["width"] <= 1600, "cartão inteiro dentro da tela")
    ok(pg.locator("#eqpop .gc").count() == 1 and pg.locator("#eqpop button.gof").count() == 4 and "Refine +18 +2" in pg.inner_text("#eqpop .gcrf"), "mesmo cartão do tooltip: 4 slots de ornamento e Refine +18 +2")
    ok(pg.locator("#eqpop [data-tirar=arma]").count() == 1 and pg.locator("#eqpop [data-thumb]").count() == 1, "Unequip e Thumbnail no rodapé do cartão")
    esconde_toast(pg); pb = pg.locator("#eqpop").bounding_box(); pg.screenshot(path=OUT + "modal-hover-arma.png", clip={"x":cb["x"] - 10, "y":max(0, pb["y"] - 10), "width":pb["x"] + pb["width"] - cb["x"] + 20, "height":pb["height"] + 20})
    pg.mouse.move(cb["x"] + cb["width"] + 4, cb["y"] + 20); pg.wait_for_timeout(60)   # atravessa o vão até o cartão
    pg.hover("#eqpop .gcn"); pg.wait_for_timeout(350)
    ok(popvis(pg), "levar o mouse do slot até o cartão não fecha")
    pg.mouse.move(20, 600); pg.wait_for_timeout(400)
    ok(not popvis(pg), "tirar o mouse do slot e do cartão fecha")
    # Deco: 4 slots + modo fixo na inclusão de ornamentos
    pg.hover("#janela .cell[data-slot=Deco]"); pg.wait_for_timeout(200)
    ok(pg.locator("#eqpop button.gof").count() == 4, "Deco equipada: 4 slots de ornamento")
    pg.click("#eqpop button.gof >> nth=0"); pg.wait_for_timeout(200)
    ok("fixo" in popcls(pg) and pg.locator("#eqpop .opick").count() == 1, "tocar num slot de ornamento abre a busca e fixa o cartão")
    pg.mouse.move(20, 600); pg.wait_for_timeout(450)
    ok(popvis(pg), "fixo: tirar o mouse NÃO fecha")
    esconde_toast(pg); bb = pg.locator("#eqpop").bounding_box(); pg.screenshot(path=OUT + "modal-ornamento-fixo.png", clip={"x":max(0, bb["x"] - 250), "y":max(0, bb["y"] - 10), "width":bb["width"] + 270, "height":min(1000 - max(0, bb["y"] - 10), bb["height"] + 20)})
    oid = pg.get_attribute("#eqpop [data-oaplic] >> nth=0", "data-oaplic")
    for i in range(4):
        pg.click("#eqpop [data-oaplic] >> nth=0"); pg.wait_for_timeout(120)
        if i < 3: ok(popvis(pg) and "fixo" in popcls(pg), f"aplicar no slot {i + 1}: continua aberto e fixo") if i == 0 else None
    o = sim(pg)["orn"].get("Deco") or []
    ok(len([x for x in o if x]) == 4 and o[3] == oid, f"4 ornamentos aplicados na Deco ({o})")
    ok(pg.locator("#eqpop .opick").count() == 0 and "fixo" not in popcls(pg), "terminou a inclusão: a busca fecha e o cartão deixa de ser fixo")
    pg.mouse.move(20, 600); pg.wait_for_timeout(450)
    ok(not popvis(pg), "depois de terminar, sair com o mouse fecha")
    # fixo: clique fora fecha; × fecha; Esc fecha
    pg.hover("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(150); pg.click("#eqpop .gcrf"); pg.wait_for_timeout(150)
    ok("fixo" in popcls(pg) and pg.locator("#eqpop .gre").count() == 1, "atalho de refino abre e fixa o cartão")
    pg.click("#eqpop [data-rfset=arma][data-v='15']"); pg.wait_for_timeout(120)
    ok(sim(pg)["refino"].get("arma") == 15 and popvis(pg), "escolher +15 no atalho aplica e o cartão continua aberto")
    pg.mouse.click(1500, 950); pg.wait_for_timeout(200)
    ok(not popvis(pg), "fixo: clique fora fecha")
    pg.hover("#janela .cell[data-slot=Jacket]"); pg.wait_for_timeout(150); pg.click("#eqpop .gcrf"); pg.wait_for_timeout(120)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(120)
    ok(popvis(pg) and pg.locator("#eqpop .gre").count() == 0, "Esc com o foco no atalho fecha só o atalho")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(120)
    ok(not popvis(pg), "Esc de novo fecha o cartão")
    pg.click("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(150)
    ok(popvis(pg) and "m-click" in popcls(pg), "clicar no slot abre (modo clique)")
    pg.click("#eqpop .gx"); pg.wait_for_timeout(150)
    ok(not popvis(pg), "× fecha o cartão")
    # teclado
    pg.mouse.move(20, 600); pg.focus("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(120)
    ok(popvis(pg), "foco (Tab) no slot abre o cartão")
    pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    ok(pg.evaluate("()=>!!document.activeElement.closest('#eqpop')") and "m-teclado" in popcls(pg), "Enter leva o foco para dentro do cartão")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
    ok(not popvis(pg) and pg.evaluate("()=>document.activeElement.dataset.slot") == "arma", "Esc fecha e devolve o foco ao slot")
    # lista de atributos sem vão
    for w in (1366, 1600, 1920):
        pg.set_viewport_size({"width":w, "height":1000}); pg.wait_for_timeout(200)
        g = pg.evaluate("""()=>{ const st=document.querySelector('#janela .stats').getBoundingClientRect(); let mx=0, ov=false, al=new Set();
          for (const r of document.querySelectorAll('#janela .stats .sr')) { const s=r.children[0].getBoundingClientRect(), b=r.children[2].getBoundingClientRect(); mx=Math.max(mx,b.right-st.left); if (b.left < s.right-1) ov=true; al.add(Math.round(b.right)); }
          return { mx:Math.round(mx), w:Math.round(st.width), ov, al:al.size }; }""")
        # visual: a lista ocupa a caixa inteira (valores encostados à direita da caixa, sem coluna vazia), alinhada e sem sobrepor
        ok(g["w"] - g["mx"] <= 24 and not g["ov"] and g["al"] == 1, f"{w} px: lista preenche a caixa (valores terminam em {g['mx']} px de {g['w']}), alinhados e sem sobrepor")
        ok(scrollx(pg) <= 0, f"{w} px: sem rolagem horizontal")
    pg.set_viewport_size({"width":1600, "height":1000}); pg.wait_for_timeout(150)
    pg.screenshot(path=OUT + "modal-atributos-1600.png", clip={"x":20, "y":160, "width":720, "height":760})
    # ===== Lote de prints =====
    pg.click("#bau [data-act=print]"); pg.wait_for_timeout(200)
    ok(pg.locator("#modal #pfile[multiple]").count() == 1, "modal do print aceita várias imagens (multiple)")
    pg.set_input_files("#modal #pfile", IMGS); pg.wait_for_timeout(1500)
    for _ in range(20):   # reduzir 13 imagens leva tempo variável: espera a lista e o aviso chegarem (corrida do roteiro)
        if pg.locator("#modal .lrow").count() >= 10 and "maximum" in pg.inner_text("#modal #lav"): break
        pg.wait_for_timeout(250)
    n = pg.locator("#modal .lrow").count(); av = pg.inner_text("#modal #lav")
    ok(n == 10 and "maximum 10" in av, f"teto de 10 por lote: {n} na lista e aviso claro ('{av[:60]}…')")
    tams = pg.evaluate("()=>[...document.querySelectorAll('#modal .linf small')].map(s=>s.textContent)")
    ok(all("KB" in x for x in tams), "cada imagem mostra o tamanho já reduzido")
    big = pg.evaluate("async()=>{ const c=document.createElement('canvas'); c.width=3000; c.height=2000; const g=c.getContext('2d'); for(let i=0;i<4000;i++){g.fillStyle=`hsl(${i*37%360},80%,50%)`; g.fillRect(Math.random()*3000,Math.random()*2000,40,40);} return await new Promise(r=>c.toBlob(b=>r(b.size),'image/png')); }")
    pg.click("#modal [data-lrm] >> nth=0"); pg.wait_for_timeout(100)
    # imagem grande (3000×2000) colada: reduzida para ≤1600 px e ≤2 MB
    pg.evaluate("""async()=>{ const c=document.createElement('canvas'); c.width=3000; c.height=2000; const g=c.getContext('2d'); for(let i=0;i<4000;i++){g.fillStyle=`hsl(${i*37%360},80%,50%)`; g.fillRect(Math.random()*3000,Math.random()*2000,40,40);}
       const b=await new Promise(r=>c.toBlob(r,'image/png')); const dt=new DataTransfer(); dt.items.add(new File([b],'big.png',{type:'image/png'}));
       document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt, bubbles:true})); }"""); pg.wait_for_timeout(1500)
    info = pg.evaluate("async()=>{ const i=[...document.querySelectorAll('#modal .lrow img')].pop(); const im=new Image(); im.src=i.src; await im.decode(); return [im.width, im.height]; }")
    ok(pg.locator("#modal .lrow").count() == 10 and max(info) <= 1600, f"Ctrl+V de imagem grande ({round(big/1024)} KB, 3000×2000) entra reduzida: {info}")
    esconde_toast(pg); pg.screenshot(path=OUT + "modal-lote.png")
    pg.click("#modal #ller"); pg.wait_for_timeout(2500)
    ok(pg.evaluate("()=>window.__lidos") == 10 and pg.locator("#modal .lrow.st-lido").count() == 10, "Ler todos: lê um por vez e mostra os 10 resultados")
    pg.click("#modal [data-lrev] >> nth=0"); pg.wait_for_timeout(200)
    ok(pg.input_value("#e_nome").startswith("QA Ring"), "Conferir e salvar abre o editor já preenchido")
    pg.fill("#e_nome", "QA Ring revisado"); pg.click("#e_ok"); pg.wait_for_timeout(250)
    ok(pg.locator("#modal .lrow.st-salvo").count() == 1 and pg.locator("#modal #lotel").count() == 1, "salvar no editor volta para o lote com o item marcado como salvo")
    pg.click("#modal #lsalvar"); pg.wait_for_timeout(300)
    ok(pg.locator("#modal .lrow.st-salvo").count() == 10, "Salvar os lidos grava os outros 9")
    nomes = pg.evaluate("()=>JSON.parse(localStorage.getItem('calc9d_pacotes')||'[]').flatMap(p=>p.id==='custom'?(p.itens||[]).map(i=>i.nome):[])")
    ok(len([x for x in nomes if x.startswith("QA Ring")]) == 10 and "QA Ring revisado" in nomes, f"10 itens nos itens locais do ajudante")
    # Enviar ao projeto
    pg.click("#modal #lenv"); pg.wait_for_timeout(400)
    txt = pg.input_value("#modal #ptxt"); pk = json.loads(txt)
    ok(pk["formato"] == "calc9d-pacote" and pk["id"].startswith("contrib-") and len(pk["itens"]) == 10 and "sim" not in pk and "atual" not in pk, "Enviar ao projeto: pacote calc9d só com os 10 itens do ajudante (sem build)")
    ok(all(len(i.get("thumb", "")) <= 200 * 1024 for i in pk["itens"]) and len(txt) <= 3 * 1024 * 1024, "miniaturas ≤ 200 KB cada e total ≤ 3 MB")
    ok("project owner" in pg.inner_text("#modal") and "10 items" in pg.inner_text("#modal .lres"), "explica 'Send this file/text to the project owner' e mostra a contagem")
    ok(pg.is_visible("#modal #edl"), "Download (.json) aparece quando downloads está disponível")
    pg.click("#modal #edl"); pg.wait_for_timeout(200)
    dl = pg.evaluate("()=>window.__dl")
    ok(dl and dl["filename"].endswith(".json") and dl["n"] == len(txt), f"Download grava {dl and dl['filename']}")
    esconde_toast(pg); pg.screenshot(path=OUT + "modal-enviar.png")
    pg.click("#modal #evolta"); pg.wait_for_timeout(150)
    ok(pg.locator("#modal .lrow").count() == 10, "Voltar aos prints mantém o lote")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    ok(not err, f"sem erros de página {err}")
    br.close()
    # ===== sem downloads: só Copiar =====
    br, pg, err = abrir(p, 1366, 900, ls=LS, lang="en")
    pg.add_init_script("window.claude={use:n=>Promise.resolve(null)}"); pg.reload(); pg.wait_for_timeout(300)
    pg.evaluate("()=>{const P=JSON.parse(localStorage.getItem('calc9d_pacotes')||'[]');}")
    pg.click("#mais"); pg.wait_for_timeout(100); pg.click("#modal [data-m=envio]"); pg.wait_for_timeout(300)
    ok("haven't registered" in pg.inner_text("#modal") and pg.locator("#modal #edl").count() == 0, "sem itens: avisa e não oferece arquivo")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(120)
    pg.mouse.move(5, 5); pg.wait_for_timeout(150); pg.hover("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(400)
    bb = pg.locator("#eqpop").bounding_box() if popvis(pg) else None
    ok(bb and bb["x"] + bb["width"] <= 1366 and bb["y"] + bb["height"] <= 900 and scrollx(pg) <= 0, f"1366: cartão dentro da tela e sem rolagem horizontal {bb} {scrollx(pg)}")
    ok(not err, f"sem erros de página (1366) {err}")
    br.close()
    # ===== celular 390 (toque) =====
    br, pg, err = abrir(p, 390, 844, ls=LS, touch=True, lang="en")
    pg.tap("#janela .cell[data-slot=arma]"); pg.wait_for_timeout(250)
    ok(popvis(pg) and "m-toque" in popcls(pg) and "sheet" in popcls(pg), "390: tocar no slot abre o cartão (folha de baixo) com ×")
    alvos = pg.evaluate("""()=>[...document.querySelectorAll('#eqpop button, #eqpop .file')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect(); return [e.className||e.tagName, Math.round(r.width), Math.round(r.height)]}).filter(x=>x[1]<44||x[2]<44)""")
    ok(not alvos, f"390: alvos de toque do cartão ≥ 44 px {alvos}")
    ok(scrollx(pg) <= 0, "390: sem rolagem horizontal")
    esconde_toast(pg); pg.screenshot(path=OUT + "modal-celular-toque.png")
    pg.tap("#eqpop button.gof >> nth=0"); pg.wait_for_timeout(200)
    ok(pg.locator("#eqpop .opick").count() == 1, "390: tocar no slot de ornamento abre a busca no cartão")
    pg.tap("#eqpop [data-oaplic] >> nth=0"); pg.wait_for_timeout(200)
    ok(popvis(pg), "390: aplicar não fecha o cartão")
    pg.tap("#eqpop .gx"); pg.wait_for_timeout(200)
    ok(not popvis(pg), "390: × fecha")
    g = pg.evaluate("""()=>{ const st=document.querySelector('#janela .stats').getBoundingClientRect(); let ov=false; for (const r of document.querySelectorAll('#janela .stats .sr')) { const s=r.children[0].getBoundingClientRect(), b=r.children[2].getBoundingClientRect(); if (b.left < s.right-1 || b.right > st.right+1) ov=true; } return ov; }""")
    ok(not g, "390: lista de atributos cabe sem sobrepor")
    ok(not err, f"sem erros de página (celular) {err}")
    br.close()
print(f"\n{'TODAS AS ' + str(total[0]) + ' VERIFICAÇÕES PASSARAM' if not falhas else str(len(falhas)) + ' de ' + str(total[0]) + ' FALHARAM'}")
sys.exit(1 if falhas else 0)
