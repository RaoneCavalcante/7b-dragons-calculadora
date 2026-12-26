# Paridade visual com a v4: mesmas telas, mesmo estado, comparação pixel a pixel entre
# o HTML único da v4 (file://, CALC9D_V4) e o site modular (dist/ por HTTP). Sai com 1 se alguma tela diferir.
# Uso: python3 qa/parity/pw_parity.py [--atualizar-alteradas]   (precisa do HTML da v4; sem ele, pula)
# Telas MUDADAS DE PROPÓSITO depois da v4 (ALTERADAS) não são comparadas com a v4, e sim com a linha de base aprovada
# em qa/parity/base/<largura>-<idioma>-<tela>.png; --atualizar-alteradas regrava só essas linhas de base.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import common
from common import sync_playwright, OUT
from PIL import Image, ImageChops
V4 = os.environ.get("CALC9D_V4", "/home/claude/calc9d/calculadora-9dragons-v4.html")
if not os.path.exists(V4): print("(v4 não encontrada: paridade pulada)"); sys.exit(0)
Z = "[0,0,0,0,0,0,0,0,0,0]"
SIM = '{"v":3,"nome":"QA","nivel":252,"chi":{"Str":8,"Ess":60,"Wis":295,"Con":345,"Dex":390},"slots":{"arma":"spear","Hat":"hat","Jacket":"jacket","R1":"dd_emblem","Belonging1":"hohyang"},"orn":{},"epithet":"","elixir":{"Str":%s,"Ess":%s,"Wis":%s,"Con":%s,"Dex":%s},"band":{},"guardian":{"pet":"none","skills":[]},"comrade":{"Res":[0,0,0,0]},"refino":{},"scroll":{}}' % ((Z,) * 5)
LS = {"calc9d_nivelOk": "true", "calc9d_sim": SIM, "calc9d_atual": SIM}
# menu: ganhou "Send items" (contribuições) e, quando o navegador oferece, "Install app" (PWA).
ALTERADAS = {"menu"}
BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "base"); os.makedirs(BASE, exist_ok=True)
ATUALIZAR = "--atualizar-alteradas" in sys.argv
TELAS = [
    ("inicio", "() => 0"),
    ("bag-arma", "() => document.querySelector('#bau [data-aba=arma]')?.click()"),
    ("painel-chi", "() => document.querySelector('#rail [data-pn=elx]')?.click()"),
    ("painel-ref", "() => document.querySelector('#rail [data-pn=ref]')?.click()"),
    ("menu", "() => menuMais()"),
    ("modal-pacotes", "() => modalPacotes()"),
]
def tirar(p, url, w, h, lang, touch):
    common.URL = url
    br, pg, err = common.abrir(p, w, h, ls=LS, touch=touch, lang=lang)
    pg.add_style_tag(content="*{caret-color:transparent!important;transition:none!important;animation:none!important}")
    out = []
    for nome, js in TELAS:
        pg.evaluate(js); pg.wait_for_timeout(250)
        try: pg.wait_for_function("() => [...document.images].every(i => i.complete)", timeout=4000)
        except Exception: pass
        pg.mouse.move(1, 1); pg.wait_for_timeout(80)
        f = f"{OUT}parity-{'v4' if url.startswith('file') else 'web'}-{w}-{lang}-{nome}.png"; pg.screenshot(path=f, full_page=True); out.append((nome, f))
        pg.evaluate("() => { try { fechar(); } catch (e) {} }")
    br.close(); return out, err
falhas = 0
WEB = common.URL
with sync_playwright() as p:
    for (w, h, touch) in [(1600, 1000, False), (390, 844, True)]:
        for lang in ["en", "pt"]:
            a, ea = tirar(p, "file://" + V4, w, h, lang, touch)
            b, eb = tirar(p, WEB, w, h, lang, touch)
            for (n, fa), (_, fb) in zip(a, b):
                if n in ALTERADAS:
                    fbase = os.path.join(BASE, f"{w}-{lang}-{n}.png")
                    if ATUALIZAR or not os.path.exists(fbase): Image.open(fb).save(fbase); print(f"  ↻ {w}-{lang} {n}: alterada de propósito — linha de base gravada ({os.path.relpath(fbase)})"); continue
                    fa = fbase
                ia, ib = Image.open(fa).convert("RGB"), Image.open(fb).convert("RGB")
                if ia.size != ib.size: print(f"  ✖ {w}-{lang} {n}: tamanho {ia.size} ≠ {ib.size}"); falhas += 1; continue
                bb = ImageChops.difference(ia, ib).getbbox()
                if bb:
                    d = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 24 else 0); px = sum(1 for v in d.tobytes() if v)
                    print(f"  {'✖' if px > 50 else '≈'} {w}-{lang} {n}: {px} px diferentes em {bb}"); falhas += px > 50
                else: print(f"  ✔ {w}-{lang} {n}: idêntica" + (" (à linha de base aprovada)" if n in ALTERADAS else ""))
            if ea or eb: print("  ✖ erros de página", ea, eb); falhas += 1
print("\nPARIDADE: " + ("nenhuma diferença relevante" if not falhas else f"{falhas} tela(s) diferente(s)")); sys.exit(1 if falhas else 0)
