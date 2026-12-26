# "Enviar itens" (contribuições) + PWA, com o adaptador MOCK (sem Supabase configurado; mesmas regras do backend):
#  login local → 3 prints (1 repetido) → recibo com previsão (= estimarETA) → Meus envios → repetida já enviada →
#  cancelar (estado "cancelado") → moderador (fila com abertos, simular análise, aprovar → "aprovado", pedir ajustes com
#  nota visível ao autor, recusar com motivo + "enviar de novo", simular pós-deploy → "publicado" + abrir na calculadora)
#  → VI → aviso offline / dados novos → sem estouro (checador do pw_visual) a 1600/390/360/412 e alvos de toque ≥ 44 px.
# Capturas em shots/contrib-*.png. Uso: python3 qa/contrib/pw_contrib.py [--sem-shots]
import sys, os, re, ast, json, base64
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import common
from common import abrir, sync_playwright, RAIZ
SHOTS = "--sem-shots" not in sys.argv
SH = os.path.join(RAIZ, "shots"); os.makedirs(SH, exist_ok=True)
PR = os.path.join(RAIZ, "qa", "fixtures", "prints")
A, B, C, D = [os.path.join(PR, f) for f in ("azure3.png", "book.png", "chulmok.png", "bs_ring.png")]
# mesmo checador de estouro/sobreposição do pw_visual (lido do arquivo, para não divergir)
_src = open(os.path.join(RAIZ, "qa", "visual", "pw_visual.py"), encoding="utf8").read()
CHECK = re.search(r'CHECK = r"""(.*?)"""', _src, re.S).group(1)
LIM = ast.literal_eval(re.search(r"LIM = (\{.*?\n\})", _src, re.S).group(1))
LIM = {**LIM, "boxes": LIM["boxes"] + ", .ctcard, .ctrow, .ctmod, .ctimg, .ctuser, .ctrec, .ctmform, #avisoApp, .lenv"}
TOQUE = r"""() => [...document.querySelectorAll('#modal button, #modal label.cap, #modal select, #modal input:not([type=file]), #modal textarea, #avisoApp button')]
  .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
  .map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), (e.textContent || e.getAttribute('aria-label') || e.id || e.tagName).trim().slice(0, 30)]; })
  .filter(([w, h]) => w < 44 || h < 44)"""
PT = re.compile(r"Nível|nível|\bn[ãa]o\b|voc[êe]|\b[Ii]tens\b|ção|ções|Meus envios|Fila de revisão|Recebido|Aguardando")
MOD = {"calc9d_contrib_mock_papel": "moderator"}

falhas = 0; n = 0
def ok(c, msg):
    global falhas, n
    n += 1; print(("  ✔ " if c else "  ✖ ") + msg, flush=True)
    if not c: falhas += 1
def shot(pg, nome, full=False):
    if SHOTS: pg.screenshot(path=os.path.join(SH, f"contrib-{nome}.png"), full_page=full)
def checar(pg, onde, erros):
    pg.wait_for_timeout(150)
    v = pg.evaluate(CHECK, LIM) + ["PAGEERROR | " + e for e in erros]; erros.clear()
    ok(not v, f"sem estouro/sobreposição: {onde}" + ("" if not v else " — " + " || ".join(v[:5])))
def toque(pg, onde):
    v = pg.evaluate(TOQUE)
    ok(not v, f"alvos de toque ≥ 44 px: {onde}" + ("" if not v else " — " + str(v[:6])))
def menu_contrib(pg):
    pg.click("#mais"); pg.wait_for_timeout(80); pg.click("#modal [data-m=contrib]"); pg.wait_for_timeout(250)
def entrar(pg):
    pg.click("[data-ctentrar=discord]"); pg.wait_for_selector(".ctuser", timeout=3000)
def anexar(pg, arqs, esperado):
    pg.set_input_files("#ctfile", arqs)
    pg.wait_for_function(f"() => document.querySelectorAll('.ctimg').length === {esperado} && !ctQa().ctb.proc", timeout=8000)
    pg.wait_for_timeout(150)
def mais(pg):
    if pg.locator("[data-ct=mais]").count(): pg.click("[data-ct=mais]")
def texto(pg, sel): return pg.eval_on_selector(sel, "e => e.innerText")

with sync_playwright() as p:
    # ---------------- 1600 px, inglês ----------------
    br, pg, erros = abrir(p, 1600, 1000, lang="en")
    menu_contrib(pg)
    ok(pg.locator(".ctlogin").count() == 1 and pg.locator('[data-ctentrar="discord"]').count() == 1 and pg.locator('[data-ctentrar="google"]').count() == 0, "sem login: cartão só com Discord (Google aparece quando entrar em config.contrib.provedores)")
    ok(pg.locator(".ctdemo").count() == 1, "modo demonstração sinalizado (sem Supabase configurado)")
    shot(pg, "1600-login"); checar(pg, "1600 login", erros)
    entrar(pg)
    ok(pg.eval_on_selector_all(".cttipos [data-cttipo]", "es => es.map(e => e.dataset.cttipo).join()") == "item,set,ornament,epithet,pet,correction", "6 tipos (kind do backend)")
    pg.click("[data-cttipo=set]"); ok(pg.locator("[data-cttipo=set][aria-checked=true]").count() == 1, "escolher o tipo marca o radio")
    pg.click("[data-cttipo=item]")
    anexar(pg, [A, B, A], 3)
    ok(pg.locator(".ctimg.dup").count() == 1 and "twice" in texto(pg, ".ctimg.dup .ctdup"), "a imagem repetida (mesmo sha256) é marcada")
    ok(texto(pg, "#ctenv") == "Send 2 screenshots", f"botão conta só as válidas ({texto(pg, '#ctenv')!r})")
    info = pg.evaluate("() => ctQa().ctb.imgs.map(x => ({ w:x.w, h:x.h, b:x.bytes, t:x.blob.type, s:x.sha256.length }))")
    ok(all(max(i["w"], i["h"]) <= 1600 and i["b"] <= 2 * 1024 * 1024 and i["t"] in ("image/webp", "image/jpeg") and i["s"] == 64 for i in info), f"reduzidas ≤1600 px e ≤2 MiB, webp/jpeg, sha256 ({info[0]})")
    pg.fill("#ctnome", "[Legendary] Azure Dragon Ring"); pg.fill("#ctnotas", "+3 refinement; drops in Tiger Cave")
    shot(pg, "1600-enviar"); checar(pg, "1600 formulário com 3 prints", erros)
    pg.click("#ctenv"); pg.wait_for_selector("#ctrec", timeout=5000)
    rec = texto(pg, "#ctrec")
    esperado = pg.evaluate("() => { const c = ctQa().ctb.recibo.c; return ctData(Calc9dContrib.estimarETA({ estado:'recebido', agora:new Date(c.created_at), posicao:c.queue_position }).toISOString()); }")
    ok("Expected in the calculator by" in rec and esperado in rec, f"recibo com a previsão do mock = estimarETA ({esperado})")
    ok("1 repeated image was skipped" in rec, "recibo informa a repetida ignorada")
    ok("Position 1 in the queue" in rec, "recibo mostra a posição na fila")
    sub = pg.evaluate("() => JSON.parse(localStorage.calc9d_contrib_mock).subs[0]")
    ok(sub["kind"] == "item" and sub["status"] == "recebido" and sub["lang"] == "en" and len(sub["images"]) == 2 and all(i["mime_type"] in ("image/webp", "image/jpeg") for i in sub["images"]), "mock grava no formato do backend (kind, status, lang, imagens com mime_type)")
    shot(pg, "1600-recibo"); checar(pg, "1600 recibo", erros)
    pg.click("#ctbody [data-ctaba=minhas]"); pg.wait_for_selector(".ctrow", timeout=3000)
    ok(pg.locator(".ctrow").count() == 1 and "Received" in texto(pg, ".ctrow .ctst") and "Expected by" in texto(pg, ".ctrow"), "Meus envios: 1 envio, status Received e previsão")
    ok(pg.eval_on_selector(".ctrow .ctmini img", "i => i.complete && i.naturalWidth > 0"), "Meus envios: miniatura carregada")
    # repetida já enviada antes + cancelar
    pg.click("[data-ctaba=enviar]"); mais(pg)
    anexar(pg, [A, C], 2)
    ok(pg.locator(".ctimg.dup").count() == 1 and "Already sent" in texto(pg, ".ctimg.dup .ctdup"), "imagem já enviada antes é marcada (por sha256)")
    pg.click("#ctenv"); pg.wait_for_selector("#ctrec", timeout=5000)
    ok("Position 2 in the queue" in texto(pg, "#ctrec"), "segunda contribuição: posição 2")
    pg.click("#ctbody [data-ctaba=minhas]"); pg.wait_for_function("() => document.querySelectorAll('.ctrow').length === 2", timeout=3000)
    shot(pg, "1600-meus-envios"); checar(pg, "1600 meus envios", erros)
    pg.click(".ctrow >> nth=0 >> [data-ctcancel]"); ok("Confirm" in texto(pg, ".ctrow >> nth=0 >> [data-ctcancel]"), "cancelar pede confirmação")
    pg.click(".ctrow >> nth=0 >> [data-ctcancel]"); pg.wait_for_selector(".ctrow.st-cancelado", timeout=3000)
    ok("Cancelled" in texto(pg, ".ctrow.st-cancelado") and pg.locator(".ctrow.st-cancelado [data-ctcancel]").count() == 0, "cancelado: estado “Cancelled” (cancel_submission, sem DELETE)")
    ok(pg.evaluate("() => JSON.parse(localStorage.calc9d_contrib_mock).subs.find(s => s.status === 'recebido').queue_position") == 1, "a fila anda depois do cancelamento")
    # entrada pela bag: "Can't find it?" → lote → Enviar prints (leva as imagens)
    pg.keyboard.press("Escape"); common.painel(pg, "eq"); pg.click("#bau [data-act=print]"); pg.wait_for_timeout(200)
    pg.set_input_files("#pfile", [D]); pg.wait_for_function("() => document.querySelectorAll('#lotel .lrow').length === 1", timeout=5000)
    checar(pg, "1600 lote com o bloco Enviar prints", erros)
    shot(pg, "1600-lote-entrada")
    pg.click("#lctb"); pg.wait_for_function("() => document.querySelectorAll('.ctimg').length === 1 && !ctQa().ctb.proc", timeout=8000)
    ok(pg.evaluate("() => document.getElementById('modal').dataset.m") == "contrib", "bag → lote → “Send screenshots” abre o envio com o print")
    pg.evaluate("() => { ctLimparImgs(); drawCtb(); }"); pg.keyboard.press("Escape")
    # colar (Ctrl+V) com o envio aberto vai para o envio
    menu_contrib(pg)
    pg.evaluate("""async f => { const b = await (await fetch('data:image/png;base64,' + f)).blob(); const dt = new DataTransfer(); dt.items.add(new File([b], 'c.png', { type:'image/png' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData:dt, bubbles:true })); }""", base64.b64encode(open(B, "rb").read()).decode())
    try: pg.wait_for_function("() => document.querySelectorAll('.ctimg').length >= 1", timeout=5000); colou = True
    except Exception: colou = False
    ok(colou, "Ctrl+V com o envio aberto adiciona o print ao envio")
    pg.evaluate("() => { ctLimparImgs(); drawCtb(); }"); pg.keyboard.press("Escape")
    checar(pg, "1600 página sem erros", erros)
    br.close()

    # ---------------- moderador ----------------
    br, pg, erros = abrir(p, 1600, 1000, lang="en", ls=MOD)
    menu_contrib(pg); entrar(pg)
    ok(pg.locator("[data-ctaba=fila]").count() == 1 and pg.locator(".ctrole").count() == 1, "moderador vê a aba Review queue")
    for arqs, nome in [([A, B], "Azure Dragon Ring"), ([C], "Chulmok Pendant"), ([D], "Bs Ring")]:
        mais(pg); anexar(pg, arqs, len(arqs)); pg.fill("#ctnome", nome); pg.click("#ctenv"); pg.wait_for_selector("#ctrec", timeout=5000)
    pg.click("#cttabs [data-ctaba=fila]"); pg.wait_for_function("() => document.querySelectorAll('.ctmod').length === 3", timeout=3000)
    ok(pg.locator(".ctmod [data-ctm=aprovar]").count() == 0 and pg.locator(".ctmod [data-ctm=recusar]").count() == 3, "em “recebido” o moderador só pode recusar (QUEM_PODE)")
    pg.click("[data-ct=simular]"); pg.wait_for_function("() => document.querySelectorAll('.ctmod [data-ctm=aprovar]').length === 3", timeout=3000)
    ok(pg.locator(".ctmod").first.locator(".ctframe img").count() == 1 and pg.locator(".ctmod").first.locator(".ctdl").count() == 1, "cartão: print ao lado dos campos lidos")
    pg.click(".ctmod >> nth=0 >> .ctths button >> nth=1"); ok(pg.locator(".ctmod >> nth=0 >> .ctths button.on").get_attribute("data-i") == "1", "troca o print exibido")
    shot(pg, "1600-moderacao"); checar(pg, "1600 fila do moderador", erros)
    pg.click(".ctmod >> nth=0 >> [data-ctm=aprovar]"); pg.wait_for_selector(".ctmod .ctst.st-aprovado", timeout=3000)
    apr = ".ctmod:has(.ctst.st-aprovado)"
    ok(pg.locator(".ctmod").count() == 3 and pg.locator(apr + " [data-ctm=aprovar]").count() == 0 and pg.locator(apr + " [data-ctm=recusar]").count() == 1 and "published after merge" in texto(pg, apr),
       "aprovar → “Approved” (fica na fila até o deploy; só o pós-deploy publica)")
    shot(pg, "1600-moderacao-aprovado"); checar(pg, "1600 fila com aprovado", erros)
    pg.click(".ctmod >> nth=0 >> [data-ctm=recusar]"); pg.wait_for_selector(".ctmform select")
    pg.select_option(".ctmform select", "ilegivel"); pg.fill(".ctmform textarea", "Tooltip cut off")
    shot(pg, "1600-moderacao-recusa"); checar(pg, "1600 formulário de recusa", erros)
    pg.click(".ctmod >> nth=0 >> [data-ctmconf]"); pg.wait_for_function("() => document.querySelectorAll('.ctmod').length === 2", timeout=3000)
    pg.click(".ctmod:has(.ctst.st-aguardando_revisao) [data-ctm=pedir]"); pg.fill(".ctmform textarea", "Read the set bonus again"); pg.click(".ctmform [data-ctmconf]")
    pg.wait_for_function("() => [...document.querySelectorAll('.ctmod .ctst')].some(e => e.textContent === 'Analyzing')", timeout=3000)
    ok("Read the set bonus again" in texto(pg, ".ctmod:has(.ctst.st-em_analise)"), "pedir ajustes devolve para “Analyzing” e a nota aparece no cartão")
    pg.click("#cttabs [data-ctaba=minhas]"); pg.wait_for_function("() => document.querySelectorAll('.ctrow').length === 3", timeout=3000)
    sts = pg.eval_on_selector_all(".ctrow .ctst", "es => es.map(e => e.textContent)")
    ok(sorted(sts) == sorted(["Approved", "Declined", "Analyzing"]), f"Meus envios reflete a moderação: {sts}")
    ok("Note: Read the set bonus again" in texto(pg, ".ctrow.st-em_analise"), "quem enviou vê a nota do pedido de ajustes (status_note)")
    ok("goes live with the next deploy" in texto(pg, ".ctrow.st-aprovado") and pg.locator(".ctrow.st-aprovado [data-ctabrir]").count() == 0, "aprovado: “entra no próximo deploy”, ainda sem “Open in calculator”")
    ok("Reason: Unreadable" in texto(pg, ".ctrow.st-recusado") and "Tooltip cut off" in texto(pg, ".ctrow.st-recusado"), "recusado mostra motivo e nota")
    pg.click(".ctrow.st-recusado [data-ctreenviar]"); pg.wait_for_selector("#ctdrop")
    ok(pg.input_value("#ctnome") == "Chulmok Pendant" and pg.locator("[data-cttipo=item][aria-checked=true]").count() == 1, "ilegível → “Send again” abre o envio com tipo e nome preenchidos")
    pg.fill("#ctnome", ""); pg.evaluate("() => { ctQa().ctb.nome = ''; }")
    pg.click("#cttabs [data-ctaba=fila]"); pg.wait_for_selector(".ctmod")
    pg.click("[data-ct=simular]"); pg.wait_for_function("() => document.querySelectorAll('.ctmod').length === 1", timeout=3000)
    ok(True, "simular análise e deploy: o aprovado é publicado (sai da fila)")
    pg.click("#cttabs [data-ctaba=minhas]"); pg.wait_for_function("() => document.querySelectorAll('.ctrow.st-publicado').length === 1", timeout=3000)
    ok(pg.locator(".ctrow.st-publicado [data-ctabrir]").count() == 1 and "Live since" in texto(pg, ".ctrow.st-publicado"), "publicado: data, versão dos dados e “Open in calculator”")
    shot(pg, "1600-meus-envios-status"); checar(pg, "1600 meus envios com todos os status", erros)
    pg.click(".ctrow.st-publicado [data-ctabrir]"); pg.wait_for_timeout(300)
    ok(pg.evaluate("() => document.getElementById('veu').hidden && ctQa().busca === 'Azure Dragon Ring'"), "“Open in calculator” fecha e busca o item nas bags")
    pg.evaluate("() => { localStorage.removeItem('calc9d_contrib_mock_papel'); }"); pg.reload(); pg.wait_for_timeout(300)
    menu_contrib(pg); pg.wait_for_selector(".ctuser")
    ok(pg.locator("[data-ctaba=fila]").count() == 0, "usuário comum não vê a fila de revisão")
    ok(pg.evaluate("async () => { try { await Calc9dContrib.api().moderar('x', 'aprovar'); return false; } catch (e) { return e.codigo === 'permissao'; } }"), "usuário comum não consegue moderar (permissao)")
    pg.click("[data-ct=sair]"); ok(pg.locator(".ctlogin").count() == 1, "sair volta ao login")
    checar(pg, "1600 moderador sem erros de página", erros)
    br.close()

    # ---------------- XSS: texto enviado/lido nunca vira HTML (nome, notas, payload do pipeline, notas da moderação) ----------------
    X = '<img src=x onerror="window.__xss=1">'
    sub = lambda i, st, **kw: {"id": f"x{i}", "user_id": "demo-discord", "author": X, "created_at": f"2026-12-2{i}T10:00:00.000Z", "status": st, "kind": "item",
        "game_name_guess": X, "notes": "<script>window.__xss=2</script>" + X, "lang": "en", "images": [], **kw}
    mock = {"sessao": {"user": {"id": "demo-discord", "nome": X, "provedor": "discord"}}, "subs": [
        sub(1, "aguardando_revisao", status_note=X, pr_url="javascript:alert(1)", extracted={"nome": X, "tipo": X, "subtipo": X, "ef": {X: 5, "Crit": X}, "acao": "conflito",
            "diferencas": [{"chave": X, "lido": X, "catalogo": X}], "set": {"nome": X, "ef": {X: 1}}}),
        sub(2, "recusado", rejection_reason="ilegivel", rejection_note=X),
        sub(3, "publicado", published_item_name=X, published_at="2026-12-24T10:00:00.000Z", result_pack_version=X)]}
    br, pg, erros = abrir(p, 1600, 1000, lang="en", ls={**MOD, "calc9d_contrib_mock": json.dumps(mock)})
    menu_contrib(pg); pg.wait_for_selector(".ctuser")
    pg.click("#cttabs [data-ctaba=minhas]"); pg.wait_for_function("() => document.querySelectorAll('.ctrow').length === 3", timeout=3000)
    pg.click("#cttabs [data-ctaba=fila]"); pg.wait_for_selector(".ctmod")
    pg.wait_for_timeout(300)
    ok(pg.evaluate("() => window.__xss === undefined && !document.querySelector('#modal img[src=x], #modal script') && !document.querySelector('#modal a[href^=javascript]')")
       and X in texto(pg, ".ctmod"), "XSS: nome/notas/payload/status_note/pr_url maliciosos aparecem como texto (fila e Meus envios)")
    checar(pg, "1600 fila com textos maliciosos (sem estouro)", erros)
    br.close()

    # ---------------- offline / dados novos ----------------
    br, pg, erros = abrir(p, 1600, 1000, lang="en")
    menu_contrib(pg); entrar(pg); anexar(pg, [B], 1)
    pg.context.set_offline(True); pg.evaluate("() => dispatchEvent(new Event('offline'))"); pg.wait_for_timeout(200)
    ok(pg.locator("#avisoApp[data-tipo=offline]").is_visible() and "Offline" in texto(pg, "#avisoApp"), "aviso offline com a data/versão dos dados")
    ok(pg.locator(".ctoff").count() == 1 and pg.is_disabled("#ctenv"), "offline: envio desabilitado e explicado")
    shot(pg, "1600-offline"); checar(pg, "1600 offline", erros)
    pg.context.set_offline(False); pg.evaluate("() => dispatchEvent(new Event('online'))"); pg.wait_for_timeout(300)
    ok(not pg.is_disabled("#ctenv") and not pg.locator("#avisoApp").is_visible(), "de volta online: aviso some e o envio volta")
    pg.keyboard.press("Escape")
    pg.route("**/data/manifest.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"versao_dados": "1.1.0", "pacotes": [{"id": "base", "hash": "zzz"}]})))
    pg.evaluate("() => pwaChecarDados()"); pg.wait_for_timeout(400)
    ok(pg.locator("#avisoApp[data-tipo=dados]").is_visible() and "1.1.0" in texto(pg, "#avisoApp") and pg.locator("#avisoApp [data-pwa=recarregar]").count() == 1, "dados novos no manifest → aviso “New data available — Reload”")
    shot(pg, "1600-dados-novos"); checar(pg, "1600 aviso de dados novos", erros)
    pg.unroute("**/data/manifest.json"); pg.evaluate("() => { pwaEsconder(); pwaChecarDados(); }"); pg.wait_for_timeout(400)
    ok(not pg.locator("#avisoApp").is_visible(), "manifest igual ao carregado → sem aviso")
    br.close()

    # ---------------- celular (390 / 360 / 412), toque ----------------
    for W, lang in [(390, "en"), (360, "en"), (412, "en"), (390, "vi")]:
        br, pg, erros = abrir(p, W, 844, touch=True, lang=lang, ls=MOD)
        tag = f"{W} {lang}"
        menu_contrib(pg); checar(pg, f"{tag} login", erros); toque(pg, f"{tag} login")
        if W == 390: shot(pg, f"390-{lang}-login")
        entrar(pg)
        ok(pg.locator("label[for=ctcam]").count() == 1 and pg.get_attribute("#ctcam", "capture") == "environment", f"{tag}: botão de câmera (input capture)")
        anexar(pg, [A, B, A], 3)
        checar(pg, f"{tag} formulário", erros); toque(pg, f"{tag} formulário")
        if W == 390: shot(pg, f"390-{lang}-enviar")
        pg.click("#ctenv"); pg.wait_for_selector("#ctrec", timeout=5000); checar(pg, f"{tag} recibo", erros); toque(pg, f"{tag} recibo")
        if W == 390: shot(pg, f"390-{lang}-recibo")
        pg.click("#ctbody [data-ctaba=minhas]"); pg.wait_for_selector(".ctrow"); checar(pg, f"{tag} meus envios", erros); toque(pg, f"{tag} meus envios")
        if W == 390: shot(pg, f"390-{lang}-meus-envios")
        pg.click("#cttabs [data-ctaba=fila]"); pg.wait_for_selector(".ctmod"); pg.click("[data-ct=simular]"); pg.wait_for_selector(".ctmod [data-ctm=aprovar]")
        checar(pg, f"{tag} fila do moderador", erros); toque(pg, f"{tag} fila do moderador")
        if W == 390: shot(pg, f"390-{lang}-moderacao")
        pg.click(".ctmod >> nth=0 >> [data-ctm=recusar]"); checar(pg, f"{tag} recusa", erros); toque(pg, f"{tag} recusa")
        if lang == "vi":
            body = pg.evaluate("() => document.getElementById('modal').innerText")
            ok("Bài gửi của tôi" in body and "Hàng chờ duyệt" in body and not PT.search(body), "VI: textos em vietnamita, sem português")
            ok(not re.search(r"\b(Send|Received|Approve|Reject|Screenshots|Sign out)\b", body), "VI: sem inglês sobrando (fora termos do jogo)")
        if W == 390 and lang == "en":
            pg.keyboard.press("Escape"); pg.context.set_offline(True); pg.evaluate("() => dispatchEvent(new Event('offline'))"); pg.wait_for_timeout(200)
            checar(pg, "390 aviso offline", erros); toque(pg, "390 aviso offline"); shot(pg, "390-offline")
            pg.context.set_offline(False)
        br.close()

print(f"\nCONTRIB: {n - falhas}/{n} ok" + ("" if not falhas else f" — {falhas} FALHA(S)")); sys.exit(1 if falhas else 0)
