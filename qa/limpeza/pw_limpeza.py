"""Limpeza geral única (versão de dados 10): quem já usava abre zerado, com cópia para recuperar; quem é novo não vê aviso."""
import os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from playwright.sync_api import sync_playwright
from common import abrir
falhas = []
def ok(c, m): print(("✔ " if c else "✖ ") + m); c or falhas.append(m)
build = {"v":3, "nome":"Teste antigo", "nivel":252, "chi":{"Str":8,"Ess":8,"Wis":8,"Con":8,"Dex":8}, "slots":{}, "orn":{}, "epithet":""}
ls = lambda pg, k: pg.evaluate(f"localStorage.getItem('calc9d_{k}')")
with sync_playwright() as p:
    br, pg, err = abrir(p, 1440, 900, ls={"calc9d_versao_dados":"9", "calc9d_atual":json.dumps(build), "calc9d_sim":json.dumps(build), "calc9d_pacotes":json.dumps([{"id":"custom","nome":"Meus itens","itens":[{"id":"c_x"}]}])})
    ok(ls(pg, "versao_dados") == "10", "versão de dados passa para 10")
    ok(ls(pg, "atual") is None or "Teste antigo" not in (ls(pg, "atual") or ""), "build antiga saiu da página")
    ok("Teste antigo" in (ls(pg, "copia_2027") or ""), "cópia da build antiga guardada")
    ok("c_x" in (ls(pg, "pacotes") or ""), "itens do usuário mantidos")
    ok(pg.is_visible("#toast [data-lpundo]"), "aviso com botão Recuperar aparece")
    pg.click("#toast [data-lpundo]"); pg.wait_for_timeout(1500)
    ok("Teste antigo" in (ls(pg, "atual") or ""), "Recuperar devolve a build")
    pg.reload(); pg.wait_for_timeout(800)
    ok(not pg.is_visible("#toast [data-lpundo]"), "aviso não volta depois")
    br.close()
    br, pg, err = abrir(p, 1440, 900)
    ok(not pg.is_visible("#toast [data-lpundo]") and ls(pg, "copia_2027") is None, "visitante novo: sem aviso e sem cópia")
    br.close()
print("OK" if not falhas else f"FALHAS: {len(falhas)}"); sys.exit(1 if falhas else 0)
