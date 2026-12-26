import sys; sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import *
with sync_playwright() as p:
    br, pg, err = abrir(p)
    painel(pg); print("aba inicial:", pg.evaluate("()=>document.querySelector('[data-cxtab][aria-selected=true]').dataset.cxtab"))
    pg.screenshot(path="/tmp/s1.png")
    aba(pg,"elx"); pg.click("[data-cxchip][data-a=Str][data-i='8']"); pg.wait_for_timeout(100)
    pg.screenshot(path="/tmp/s2.png")
    aba(pg,"telac"); pg.screenshot(path="/tmp/s3.png")
    print("erros", err); br.close()
