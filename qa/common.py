# Base dos roteiros Playwright do site (adaptado de calc9d/qa/v14/common.py da v4).
# Diferenças: abre o build em dist/ servido por HTTP (como no GitHub Pages) em vez do HTML único em file://,
# deixa passar só o próprio servidor local (o resto da rede é bloqueado, como antes) e espera a carga assíncrona
# dos dados (manifest → pacotes → interface) e das miniaturas, que agora são arquivos.
# CALC9D_URL=... aponta para outro endereço (ex.: o deploy de preview); CALC9D_DIST=... outra pasta de build.
import os, re, threading, functools, http.server, socket
from playwright.sync_api import sync_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.environ.get("CALC9D_DIST", os.path.join(RAIZ, "dist"))
PORTA = int(os.environ.get("CALC9D_PORTA", "8765"))
URL = os.environ.get("CALC9D_URL", f"http://127.0.0.1:{PORTA}/index.html")
OUT = os.path.join(RAIZ, "qa", "out") + "/"
os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get("CALC9D_CHROME", "/usr/bin/google-chrome")

def _servidor():
    if "CALC9D_URL" in os.environ or not URL.startswith(f"http://127.0.0.1:{PORTA}/"): return
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", PORTA)) == 0: return   # já tem um servidor (outro roteiro)
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    try: srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), functools.partial(H, directory=DIST))
    except OSError: return   # outro roteiro abriu a porta ao mesmo tempo
    threading.Thread(target=srv.serve_forever, daemon=True).start()
LOCAL = re.compile(r"^https?://(?!127\.0\.0\.1[:/]|localhost[:/])")
PRONTO = "() => !!window.CALC9D_DADOS && !!document.querySelector('#janela .sr') && [...document.images].every(i => i.loading === 'lazy' || i.complete)"
def pronto(pg, timeout=8000):
    try: pg.wait_for_function(PRONTO, timeout=timeout)
    except Exception: pass

def _envolver(pg):
    """goto/reload esperam a interface ficar pronta (a v4 era síncrona; o site carrega os dados depois do HTML)."""
    g0, r0 = pg.goto, pg.reload
    def goto(*a, **k): r = g0(*a, **k); pronto(pg); return r
    def reload(*a, **k): r = r0(*a, **k); pronto(pg); return r
    pg.goto, pg.reload = goto, reload
    return pg

def stat(pg, nome):
    return pg.evaluate("""n => { for (const r of document.querySelectorAll('#janela .sr')) { const s=r.querySelector('span'); if (s && s.textContent.replace('MÁX','').trim()===n) return r.querySelector('b').textContent; } return null }""", nome)
def num(txt):
    if txt is None: return None
    t = re.sub(r"[^\d,~\-−]", "", txt).split("~")[0].replace("−","-")
    return int(t.replace(".","").replace(",","")) if t else None
LANG = "pt"   # estes roteiros conferem textos em português: a página abre em PT (o site abre em inglês por padrão)
def novo_contexto(p, w=1600, h=1000, touch=False, lang=None):
    _servidor()   # a cada abertura: se o servidor de outro roteiro já fechou, sobe um aqui
    br = p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
    ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, device_scale_factor=1)
    lg = lang or LANG
    if lang is not False: ctx.add_init_script(f"try {{ if (!localStorage.getItem('calc9d_lang')) localStorage.setItem('calc9d_lang', '\"{lg}\"'); }} catch (e) {{}}")
    pg = _envolver(ctx.new_page()); erros = []; pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.route(LOCAL, lambda r: r.abort())
    return br, pg, erros
def abrir(p, w=1600, h=1000, ls=None, touch=False, lang=None):
    br, pg, erros = novo_contexto(p, w, h, touch, lang)
    dados = {**(ls or {}), "calc9d__qa": "1"}
    for _ in range(4):
        pg.goto(URL); pg.evaluate("ls => { localStorage.clear(); for (const k in ls) localStorage.setItem(k, ls[k]); }", dados)
        pg.wait_for_timeout(60)
        pg.goto(URL); pg.wait_for_timeout(150)
        if pg.evaluate("() => localStorage.getItem('calc9d__qa')") == "1": break
    return br, pg, erros
def painel(pg, id="elx"):
    if pg.evaluate("() => document.body.dataset.view") == "pers" and pg.evaluate("() => matchMedia('(max-width:760px)').matches"):
        pg.click("#nav [data-view=painel]"); pg.wait_for_timeout(80)
    on = pg.evaluate("id => !!document.querySelector(`#rail .vtab.on[data-pn=${id}]`)", id)
    if not on: pg.click(f"#rail [data-pn={id}]"); pg.wait_for_timeout(120)
def aba(pg, id):
    pg.click(f"[data-cxtab={id}]"); pg.wait_for_timeout(80)
def digita(pg, sel, v):
    pg.click(sel); pg.keyboard.press("Control+A"); pg.keyboard.type(str(v)); pg.keyboard.press("Tab"); pg.wait_for_timeout(120)
