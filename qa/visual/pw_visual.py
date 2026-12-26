# Checador visual automático: para cada estado × tamanho × idioma confere
#  (1) sem rolagem horizontal da página, (2) texto não vaza da própria caixa, (3) filhos visíveis não saem do
#  cartão/painel/modal, (4) caixas irmãs não se sobrepõem, (5) imagens carregadas e sem distorção, (6) sem erros na página.
# Uso: python3 pw_visual.py [--shots] [--only 1600] [--lang en]
import sys, json, re
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.dirname(__import__("os").path.abspath(__file__))))
from common import abrir
from playwright.sync_api import sync_playwright

SHOTS = "--shots" in sys.argv
def arg(n, d=None):
    return sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
SIZES = [(1920, 1080), (1600, 1000), (1366, 768), (1024, 768), (390, 844)]
if arg("--only"): SIZES = [s for s in SIZES if str(s[0]) == arg("--only")]
LANGS = [arg("--lang")] if arg("--lang") else ["en", "vi"]
from common import OUT
Z = "[0,0,0,0,0,0,0,0,0,0]"
SIM = '{"v":3,"nome":"QA","nivel":252,"chi":{"Str":8,"Ess":60,"Wis":295,"Con":345,"Dex":390},"slots":{},"orn":{},"epithet":"","elixir":{"Str":%s,"Ess":%s,"Wis":%s,"Con":%s,"Dex":%s},"band":{},"guardian":{"pet":"none","skills":[]},"comrade":{"Res":[0,0,0,0]},"refino":{},"scroll":{}}' % ((Z,) * 5)
LS = {"calc9d_nivelOk": "true", "calc9d_sim": SIM, "calc9d_atual": SIM}

# Equipa um item em cada slot (preferindo os de miniatura e nome longo), 4 ornamentos por peça e refino.
FILL = r"""() => { const { cat, Catalogo, Motor3, estado, salvar, render } = window.__qa;
  let b = estado.sim;
  for (const s of Catalogo.SLOTS) { if (s.secundaria) continue;
    const ok = cat.itens.filter(i => cat.slotAceita(s.id, i)).sort((a, z) => (!!z.thumb - !!a.thumb) || (z.nome.length - a.nome.length));
    for (const it of ok) { const r = Motor3.equipar(b, cat, s.id, it.id); if (r.ok) { b = r.build; break; } } }
  for (const s of Object.keys(b.slots)) { const os = cat.ornamentosPara(s); if (os.length) b.orn[s] = [0, 1, 2, 3].map(i => os[i % os.length].id); }
  const ops = Object.entries(Motor3.SELADO).sort((x, y) => y[1].en.length - x[1].en.length).slice(0, 4);
  b.sealed = b.sealed || {}; for (const s of ["Belonging1", "R1", "R2"]) if (b.slots[s]) b.sealed[s] = { max:4, lines:ops.slice(0, 3).map(([k, o]) => ({ opt:k, grade:"highest", val:o.max || 7 })) };
  estado.sim = b; estado.atual = JSON.parse(JSON.stringify(b)); estado.atual.slots = {}; salvar(); render(); return Object.keys(b.slots).length; }"""

CHECK = r"""(lim) => {
  const out = []; const vis = e => e.checkVisibility ? e.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true }) : !!e.offsetParent;
  const R = e => e.getBoundingClientRect(); const T = 1.5;
  const path = e => { const p = []; for (let x = e; x && x !== document.body && p.length < 4; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.id ? "#" + x.id : "") + (typeof x.className === "string" && x.className.trim() ? "." + x.className.trim().split(/\s+/).slice(0, 2).join(".") : "")); return p.join(" > "); };
  const txt = e => (e.innerText || e.getAttribute?.("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40);
  const add = (k, e, extra) => out.push(k + " | " + path(e) + " | '" + txt(e) + "'" + (extra ? " | " + extra : ""));
  const skip = e => e.closest(".sr-only, [data-vchk=skip], script, style, svg, option");
  // (1) rolagem horizontal
  const sx = document.documentElement.scrollWidth - innerWidth; if (sx > 1) out.push("HSCROLL | page | +" + sx + "px");
  const all = [...document.body.querySelectorAll("*")].filter(e => !skip(e) && vis(e));
  const cs = new Map(all.map(e => [e, getComputedStyle(e)]));
  for (const e of all) { const c = cs.get(e), r = R(e); if (r.width < 1 || r.height < 1) continue;
    // fora da tela na horizontal (algo estourando a viewport)
    if (c.position !== "fixed" && !e.closest("[data-hscroll]") && (r.right > innerWidth + T || r.left < -T) && !hasScrollAncestorX(e)) add("OFFSCREEN", e, `${Math.round(r.left)}..${Math.round(r.right)} / ${innerWidth}`);
    // (2a) texto cortado sem reticências
    const ovx = c.overflowX, ovy = c.overflowY;
    if ((ovx === "hidden" || ovx === "clip") && c.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1 && hasOwnText(e)) add("CLIPX", e, `${e.scrollWidth}>${e.clientWidth}`);
    if ((ovy === "hidden" || ovy === "clip") && e.scrollHeight > e.clientHeight + 2 && hasOwnText(e) && c.webkitLineClamp === "none" && !lineClamped(e)) add("CLIPY", e, `${e.scrollHeight}>${e.clientHeight}`);
    // rolagem horizontal interna não intencional
    if ((ovx === "auto" || ovx === "scroll") && e.scrollWidth > e.clientWidth + 1 && !e.matches(lim.hscrollOk)) add("INNER_HSCROLL", e, `${e.scrollWidth}>${e.clientWidth}`);
    // texto com valor quebrado (null/undefined/NaN)
    if (hasOwnText(e)) { const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" "); if (/(^|[^\w])(null|undefined|NaN)([^\w]|$)|\[object/.test(own)) add("BADTEXT", e); }
    // (2b) texto próprio fora da caixa
    if (hasOwnText(e) && c.overflowX === "visible") { const tr = textRect(e); const box = boxAnc(e);
      if (tr && box) { const br = R(box); if (tr.right > br.right + T || tr.left < br.left - T || (tr.bottom > br.bottom + T && !scrollsY(box)) || (tr.top < br.top - T && !scrollsY(box))) add("TEXT_OUT", e, "box=" + path(box) + ` t[${Math.round(tr.left)},${Math.round(tr.right)}] b[${Math.round(br.left)},${Math.round(br.right)}] tv[${Math.round(tr.top)},${Math.round(tr.bottom)}] bv[${Math.round(br.top)},${Math.round(br.bottom)}]`); } }
    // (5) imagens
    if (e.tagName === "IMG") { if (e.loading === "lazy" && !e.complete) {} else if (!e.complete || !e.naturalWidth) add("IMG_BROKEN", e, e.src.slice(0, 40));
      else if ((c.objectFit === "fill" || !c.objectFit) && r.height > 4) { const a = r.width / r.height, n = e.naturalWidth / e.naturalHeight; if (Math.abs(a / n - 1) > 0.04) add("IMG_DISTORT", e, `${a.toFixed(2)} vs ${n.toFixed(2)}`); } }
  }
  // (3) filhos fora do contêiner (cartões, painéis, modais)
  for (const box of all.filter(e => e.matches(lim.boxes))) { const br = R(box); const sY = scrollsY(box), sX = scrollsX(box);
    for (const d of box.querySelectorAll("*")) { if (!cs.has(d) || d.matches(lim.childOk)) continue; const c = cs.get(d); if (c.position === "fixed") continue;
      const r = R(d); if (r.width < 1 || r.height < 1) continue;
      if (clipBetween(d, box)) continue;
      const out1 = (!sX && (r.right > br.right + T || r.left < br.left - T)) || (!sY && (r.bottom > br.bottom + T || r.top < br.top - T));
      if (out1) { add("CHILD_OUT", d, "of " + path(box) + ` d[${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}] box[${Math.round(br.left)},${Math.round(br.top)},${Math.round(br.right)},${Math.round(br.bottom)}]`); break; } } }
  // (4) irmãos sobrepostos (só os que estão no fluxo)
  for (const p of all) { const ks = [...p.children].filter(k => cs.has(k) && ["static", "relative"].includes(cs.get(k).position) && cs.get(k).float === "none" && !k.matches(lim.overlapOk));
    if (ks.length < 2 || ks.length > 80) continue; const rs = ks.map(R);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = rs[i], b = rs[j]; if (a.width < 2 || a.height < 2 || b.width < 2 || b.height < 2) continue;
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ix > 1.5 && iy > 1.5) { add("OVERLAP", ks[i], "with " + path(ks[j]) + ` (${Math.round(ix)}×${Math.round(iy)})`); } } }
  return [...new Set(out)];
  function hasOwnText(e) { for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) return true; return false; }
  function textRect(e) { let u = null; for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) { if (q.width < 1) continue; u = u ? { left:Math.min(u.left, q.left), right:Math.max(u.right, q.right), top:Math.min(u.top, q.top), bottom:Math.max(u.bottom, q.bottom) } : { left:q.left, right:q.right, top:q.top, bottom:q.bottom }; } } return u; }
  function boxed(x) { const c = cs.get(x) || getComputedStyle(x); return parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== "none" || (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent") || c.backgroundImage !== "none" || c.overflowX !== "visible"; }
  function boxAnc(e) { for (let x = e; x && x !== document.body; x = x.parentElement) { if (boxed(x) && R(x).width > 0) { if (x === e && (cs.get(x)?.display || "").startsWith("inline")) continue; return x; } } return null; }
  function scrollsY(x) { const o = (cs.get(x) || getComputedStyle(x)).overflowY; return o === "auto" || o === "scroll"; }
  function scrollsX(x) { const o = (cs.get(x) || getComputedStyle(x)).overflowX; return o === "auto" || o === "scroll"; }
  function hasScrollAncestorX(e) { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const o = (cs.get(x) || getComputedStyle(x)).overflowX; if (o !== "visible") return true; } return false; }
  function clipBetween(d, box) { for (let x = d.parentElement; x && x !== box; x = x.parentElement) { const c = cs.get(x) || getComputedStyle(x); if (c.overflowX !== "visible" || c.overflowY !== "visible") return true; } return false; }
  function lineClamped(e) { return (cs.get(e)?.display || "") === "-webkit-box"; }
}"""
LIM = {
    "boxes": ".pane, .card, .stg, #modal, #eqpop, #tip, .bagw, .jan, .sub, .side, .opt, .prow, .menu button, .sets .pill, .vtab, .cap, .util span, #toast, .epban, .btabs button, .fur, .band label, .checks label, .gc, .cxcard, .dragghost",
    "childOk": ".dragghost, .sr-only, .ck, .nw, .rq, .mud, .x",
    "overlapOk": ".sr-only, #veu, #tip, #eqpop, #toast, #live, .jan::before",
    "hscrollOk": "#rail, .btabs, #stage, .fdet .fon, textarea, pre, [data-hscroll]",
}

def run_checks(pg, label, errs, res):
    pg.wait_for_timeout(120)
    # site: miniaturas são arquivos (na v4 eram data URLs, já prontas) — espera as visíveis terminarem de carregar
    try: pg.wait_for_function("() => [...document.images].every(i => i.complete || i.loading === 'lazy')", timeout=4000)
    except Exception: pass
    v = pg.evaluate(CHECK, LIM)
    if errs:
        v = v + ["PAGEERROR | " + e for e in errs]; errs.clear()
    res[label] = v
    print(("  ✔ " if not v else "  ✖ ") + label + ("" if not v else f"  ({len(v)})"))
    for x in v[:12]: print("      - " + x)

def shot(pg, name):
    if not SHOTS: return
    W = pg.viewport_size["width"]
    if W not in (1600, 390): return
    over = pg.evaluate("() => !document.getElementById('veu').hidden || !document.getElementById('eqpop').hidden || !document.getElementById('tip').hidden")
    pg.screenshot(path=OUT + name + ".png", full_page=(W < 760 and not over))

def mobile(pg): return pg.evaluate("() => matchMedia('(max-width:760px)').matches")
def view(pg, v):
    if mobile(pg): pg.evaluate("v => document.querySelector(`#nav [data-view=${v}]`)?.click()", v); pg.wait_for_timeout(120)
def painel(pg, id):
    view(pg, "painel")
    if pg.evaluate("id => !document.querySelector(`#rail .vtab.on[data-pn=${id}]`)", id): pg.click(f"#rail [data-pn={id}]"); pg.wait_for_timeout(160)
def esc(pg):
    pg.evaluate("() => { fechar(); fecharPop && fecharPop(); esconderTip && esconderTip(true); const t = document.getElementById('toast'); if (t) t.hidden = true; }"); pg.wait_for_timeout(60)

def states(pg, W, lang, errs, res):
    tag = f"{W}-{lang}"
    def C(n): run_checks(pg, f"{tag} {n}", errs, res)
    pg.mouse.move(2, 2)
    # janela do personagem
    view(pg, "pers"); pg.evaluate("() => scrollTo(0,0)"); C("janela"); shot(pg, f"{W}_{lang}_janela") if lang == "en" else None
    # números grandes na caixa Str..Dex / Yin..Body e na lista
    pg.evaluate("""() => { document.querySelectorAll('#janela .ar>b').forEach(b => { b.innerHTML = '<span class="av">11,422<i>+921</i></span><span class="d up">▲11,753</span>'; });
      document.querySelectorAll('#janela .yr>b').forEach(b => { b.innerHTML = '381,837<span class="d up">▲37,500</span>'; });
      document.querySelectorAll('#janela .stats .sr>b').forEach(b => { b.textContent = '1,381,837'; }); }""")
    C("janela numeros grandes"); shot(pg, f"{W}_{lang}_janela_grandes") if lang == "en" else None
    pg.evaluate("() => render()")
    if mobile(pg): view(pg, "pers")
    # cartão flutuante do equipado
    cell = "#janela .cell[data-slot=arma]"
    if mobile(pg): pg.click(cell)
    else: pg.hover(cell)
    pg.wait_for_timeout(250); C("eqpop arma"); shot(pg, f"{W}_{lang}_eqpop") if lang == "en" else None
    if pg.locator("#eqpop button.gof").count():
        pg.click("#eqpop button.gof >> nth=0"); pg.wait_for_timeout(200); C("eqpop ornamentos"); shot(pg, f"{W}_{lang}_eqpop_orn") if lang == "en" else None
        esc(pg)
    if mobile(pg): pg.click(cell)
    else: pg.hover(cell)
    pg.wait_for_timeout(200)
    if pg.locator("#eqpop [data-rfopen]").count():
        pg.click("#eqpop [data-rfopen]"); pg.wait_for_timeout(200); C("eqpop refino"); esc(pg)
    for s in ["Belonging1", "R1"]:
        c = f"#janela .cell[data-slot={s}]"
        if mobile(pg): view(pg, "pers"); pg.click(c)
        else: pg.mouse.move(2, 2); pg.hover(c)
        pg.wait_for_timeout(220)
        if pg.locator("#eqpop [data-slcap]").count():
            pg.click("#eqpop [data-slcap] >> nth=0"); pg.wait_for_timeout(220); C(f"eqpop sealed {s}"); shot(pg, f"{W}_{lang}_eqpop_sealed") if lang == "en" else None
            esc(pg); break
        esc(pg)
    # pacote orn_extra: o ornamento novo aparece na busca de ornamentos de uma roupa equipada
    if W >= 1240 or True:
        view(pg, "pers"); c = "#janela .cell[data-slot=Jacket]"
        if mobile(pg): pg.click(c)
        else: pg.mouse.move(2, 2); pg.hover(c)
        pg.wait_for_timeout(220)
        if pg.locator("#eqpop button.gof").count():
            pg.click("#eqpop button.gof >> nth=0"); pg.wait_for_timeout(200)
            has = pg.locator('#eqpop [data-oaplic="orn_absve4_crit20"]').count() > 0
            res[f"{tag} orn_extra no seletor (Jacket)"] = [] if has else ["MISSING | orn_absve4_crit20 não aparece no seletor de ornamentos da roupa"]
            print(("  ✔ " if has else "  ✖ ") + f"{tag} orn_extra no seletor (Jacket)")
        esc(pg)
    # bags
    painel(pg, "eq")
    nb = pg.locator("#bau .btabs button").count()
    for i in range(nb):
        pg.click(f"#bau .btabs button >> nth={i}"); pg.wait_for_timeout(150); C(f"bag {i}")
        if i == 0 and lang == "en": shot(pg, f"{W}_{lang}_bag")
    pg.click("#bau .btabs button >> nth=0"); pg.wait_for_timeout(120)
    # tooltip da bag
    sq = pg.locator("#bau .sq:not(.vz)").first
    if sq.count():
        sq.scroll_into_view_if_needed()
        if mobile(pg): sq.click()
        else: sq.hover()
        pg.wait_for_timeout(250); C("tip"); shot(pg, f"{W}_{lang}_tip") if lang == "en" else None
        # arrasto (fantasma)
        if not mobile(pg):
            b = sq.bounding_box(); pg.mouse.move(b["x"] + 10, b["y"] + 10); pg.mouse.down(); pg.mouse.move(b["x"] + 60, b["y"] + 60, steps=4); pg.wait_for_timeout(80)
            C("arrasto"); pg.keyboard.press("Escape"); pg.mouse.up(); pg.wait_for_timeout(100); pg.evaluate("() => arrLimpa && arrLimpa()")
        esc(pg)
    # painéis do rail
    for pn in ["ref", "orn", "yy"]:
        painel(pg, pn); pg.evaluate("() => document.querySelectorAll('#stage details').forEach(d => d.open = true)"); C(f"painel {pn}"); shot(pg, f"{W}_{lang}_painel_{pn}") if lang == "en" else None
    painel(pg, "elx")
    for ab in ["base", "elx", "telac"]:
        if pg.locator(f"[data-cxtab={ab}]").count():
            pg.click(f"[data-cxtab={ab}]"); pg.wait_for_timeout(150); C(f"chi {ab}"); shot(pg, f"{W}_{lang}_chi_{ab}") if lang == "en" else None
    pg.click("[data-cxtab=elx]"); pg.wait_for_timeout(120)
    ch = pg.locator("#stage [data-cxchip]").first
    if ch.count():
        try: ch.click(timeout=1500); pg.wait_for_timeout(150); C("chi editor"); shot(pg, f"{W}_{lang}_chi_editor") if lang == "en" else None
        except Exception: pass
    tm = pg.locator("#stage [data-cxmodo=total], #stage [data-cxtotal]").first
    if tm.count():
        try: tm.click(timeout=1500); pg.wait_for_timeout(150); C("chi total")
        except Exception: pass
    # modais
    for nm, js in [("epithet", "modalEpithet()"), ("editor", "editor()"), ("lote", "modalLote()"), ("envio", "modalEnvio()"), ("pacotes", "modalPacotes()"), ("menu", "menuMais()"), ("orn", "modalOrn()")]:
        try: pg.evaluate("() => { " + js + " }")
        except Exception as e: print("      (sem " + nm + ": " + str(e)[:60] + ")"); continue
        pg.wait_for_timeout(200); C("modal " + nm); shot(pg, f"{W}_{lang}_modal_{nm}") if lang == "en" else None
        esc(pg)
    # toast longo
    pg.evaluate("() => __qa.toast(__qa.t('tip.naoCabeX', { nome:'[2026] Blessed Christmas Costume of the Snow Dragon', slot:'Belonging 2' }))"); pg.wait_for_timeout(100); C("toast")
    esc(pg)

res = {}
with sync_playwright() as p:
    for (W, H) in SIZES:
        for lang in LANGS:
            print(f"== {W}×{H} {lang}")
            br, pg, errs = abrir(p, W, H, ls=LS, lang=lang)
            n = pg.evaluate(FILL); pg.wait_for_timeout(200)
            if W >= 1240: pass
            states(pg, W, lang, errs, res)
            br.close()
bad = {k: v for k, v in res.items() if v}
print(f"\nESTADOS: {len(res)}  com falha: {len(bad)}  violações: {sum(len(v) for v in bad.values())}")
json.dump(res, open(OUT + "visual-last.json", "w"), indent=1, ensure_ascii=False)
sys.exit(1 if bad else 0)
