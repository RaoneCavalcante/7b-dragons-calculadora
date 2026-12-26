# Calculadora 9Dragons v3 — Modelo de dados e API do motor

Arquivos (em `src/v3/`):

| Arquivo | Global no navegador | Papel |
|---|---|---|
| `catalog.js` | `Catalogo` | pacotes de dados: validação, mescla, consultas, miniaturas, migração do localStorage |
| `engine3.js` | `Motor3` | motor de cálculo (as mesmas regras da v2) + refino/scroll + utilidades da interface |
| `data3.js` | `PACOTE_BASE` | pacote `"base"` com os dados atuais (gerado por `tools/gerar_data3.js`) |
| `test3.js` | — | `node src/v3/test3.js` |

**Montagem da página única:** a ordem é `catalog.js`, `engine3.js`, `data3.js`, depois o app. Remova as linhas `if (typeof module ...) module.exports = ...`. Cada arquivo declara só um nome global (`Catalogo`, `Motor3`, `PACOTE_BASE`), então os três podem ficar no mesmo `<script>` junto com o app. A linha `require("./catalog.js")` do `engine3.js` só é usada no Node e pode ficar.

Arranque típico do app:

```js
const LS = { get(k, d) { try { const v = localStorage.getItem("calc9d_" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
             set(k, v) { try { localStorage.setItem("calc9d_" + k, JSON.stringify(v)); } catch {} } };
let estado = Catalogo.carregarEstado(LS, PACOTE_BASE.calibracao.build);   // { atual, sim, pacotes }
let cat = Catalogo.criarCatalogo([PACOTE_BASE, ...estado.pacotes]);       // a base sempre primeiro
const BASE = Motor3.calibrarCatalogo(cat);                                 // calibra só com o pacote base é o ideal:
// const BASE = Motor3.calibrarCatalogo(Catalogo.criarCatalogo([PACOTE_BASE]));
const res = Motor3.calcular(estado.sim, cat, BASE);                        // res.r = tela, res.avisos, res.fontes
```

> Calibre com o catálogo **só da base**. Se um pacote do usuário mudar um item da build de referência, a base calculada não deve mudar junto.

---

## 1. Formato do pacote (JSON)

```
{
  "formato": "calc9d-pacote",     // obrigatório
  "versao_formato": 3,            // opcional; avisa se for maior que a suportada
  "id": "evento-natal-2026",      // obrigatório, único  [A-Za-z0-9_.:-]
  "nome": "Natal 2026",
  "versao": "2026.12.24",         // obrigatório (texto livre, sugestão AAAA.MM.DD)
  "data": "2026-12-24", "evento": "Natal", "descricao": "...",
  "depende": ["base"],            // avisa se carregado sem o pacote do qual depende
  "tipos_arma": ["Glaive"],       // amplia a lista de subtipos de arma
  "classes":    [ {id, nome, armas:[subtipos]} ],
  "sets":       { "<idSet>": Set },
  "itens":      [ Item ],
  "ornamentos": [ Ornamento ],
  "epithets":   [ {id, nome, ef|null, thumb?} ],
  "pets":       [ {id, nome, rank, propria:{nome, ef}, semComuns?, thumb?} ],
  "pet_comuns": [ {id, nome, ef} ],   // skills comuns de pet (rank ≥ 4)
  "band":       [ {id, nome, ef} ],   // ef por ponto
  "refino":     { "<grupo>": TabelaRefino },
  "remover":    { "itens":[ids], "sets":[ids], "ornamentos":[ids], ... },
  "calibracao": { "build": Build, "tela": {...} }   // só o pacote base costuma ter
}
```

**Efeitos (`ef`)** são objetos `{ Chave: número }` com as chaves de `Motor3.EFEITOS` (Life, Vital, PCKDmg, YYSB, Res, ResPct, Crit, CritDmg, WD...). Uma chave desconhecida gera **aviso** e não erro: ela é somada, mas não entra em nenhum total da tela.

### Item
| campo | obrig. | descrição |
|---|---|---|
| `id`, `nome` | sim | |
| `tipo` | sim | `arma`, `Hat`, `Jacket`, `Pants`, `Wristbands`, `Boots`, `Deco`, `Bag`, `Belonging`, `Relic` |
| `subtipo` | arma | `Spear`, `Axe`, `Sword`, `Saber`, `Staff`, `Polearm`, `Bracer`, `Wheel`, `Dagger`, `Fan`, `Bow`, `Outro` (+ `tipos_arma`) |
| `classes` | não | ids de classe que usam a arma (vazio ou ausente = qualquer classe) |
| `set` | não | id do conjunto (os conjuntos são agrupados por este campo) |
| `par` | Bag | `"12"` (Bag 1/2) ou `"34"` (Bag 3/4); sem `par` = cabe nos dois |
| `refino_ref` | arma/roupa | **nível de refino em que os números de `ef` foram lidos** (0..18; `null` = desconhecido) |
| `scroll_ref` | arma | scroll já incluído em `ef` (0 ou 2) |
| `refino_tabela`, `scroll_tabela` | não | tabela própria do item (tem prioridade sobre a geral) |
| `orn` | não | `arma`, `roupa`, `deco`, `nenhum` (só uma dica para a interface) |
| `ef` | sim | efeitos do item no nível de referência |
| `thumb` | não | miniatura `data:image/(png|jpeg|webp|gif);base64,...`, no máximo 200 KB. Links externos e `blob:` são recusados |
| `nota`, `temporario`, … | não | campos livres, mantidos como vieram |

**Mesclar em vez de substituir:** `{ "id":"spear", "_mesclar":true, "thumb":"data:..." }` muda só os campos enviados de um item que já existe (vale para todas as listas). Sem `_mesclar`, um registro com o mesmo `id` substitui o anterior inteiro.

### Set (conjunto)
```
{ "nome": "...", "categoria": "roupa|arma|deco|bag|belonging|relic",
  "ativacao": { "2": 3, "3": 5 },   // nº de peças -> nº de linhas verdes acesas (progressivo)
  "linhas":  [ {ef}, {ef}, ... ],    // na ordem em que acendem
  "ciano":   { "PvpDef": { "2":1, "3":2 } } }   // total por nº de peças (não soma entre peças)
```
Se a quantidade de peças não estiver em `ativacao`, vale a maior chave menor que ela. O par de bags é um conjunto comum com `ativacao {"2":N}`.

### Ornamento
`{ id, nome, alvo:"arma"|"roupa"|"ambos", ef_arma, ef_roupa }`. Nos slots de roupa e na Deco vale `ef_roupa`; no slot `arma` vale `ef_arma`. Os de `"ambos"` aparecem nas duas listas.

### TabelaRefino
```
{ "modo": "acumulado" | "incremental", "niveis": { "16": {ef}, "18": {ef} } }
```
- **acumulado**: `niveis[N]` é o efeito total de +0 até +N. Só os níveis usados precisam existir.
- **incremental**: `niveis[N]` é o que o nível N acrescenta. Precisa de todos os níveis de 1 até N.
- Grupos em `refino`, em ordem de prioridade: `item.refino_tabela` → `"arma.<Subtipo>"` (ex. `"arma.Spear"`) → `"<Tipo>"` de roupa (ex. `"Hat"`) → `"arma"` / `"roupa"`. Para o scroll: `item.scroll_tabela` → `"scroll.<Subtipo>"` → `"scroll"` (níveis 0..2).
- Os pacotes se mesclam por nível: um evento pode acrescentar só `"17"` a uma tabela que já existe.

**Regra do motor:** os números do item já trazem o refino `refino_ref`/`scroll_ref`. O motor soma apenas a **diferença** `tabela[nível escolhido] − tabela[nível de referência]`. Sem tabela, sem os níveis necessários ou com `refino_ref:null`, nada muda e sai um aviso em `res.avisos`. Hoje a base não tem tabelas, então as telas são idênticas às da v2.

### Build (v3)
```
{ "v":3, "nome":"...", "slots":{ "arma":"spear", "arma2":"sword", "Hat":"ds_hat", ..., "Bag1":..,"Bag4":.., "Belonging1":.., "R1".."R16":.. },
  "refino":{ "arma":18, "Hat":15, ... },   // ausente = nível de referência do item
  "scroll":{ "arma":2 },                   // ausente = scroll_ref do item
  "orn":{ "arma":["id","id","id","id"], "Hat":[...], "Deco":["",""] },
  "epithet":"abyssal", "elixir":{ "Str":[10 níveis], ... }, "band":{ "b_yysb":2 },
  "guardian":{ "pet":"redlegend", "skills":["propria","duel"] },   // 1 pet, até 2 skills
  "comrade":{ "Res":[yin,yang,soul,body], ... } }
```
`arma2` (arma secundária) é guardada, mas seus atributos não contam.

---

## 2. `Catalogo`

**Constantes:** `TIPOS`, `ORDEM_ROUPAS` (`Hat, Jacket, Pants, Wristbands, Boots`), `GRUPO_DO_TIPO`, `GRUPOS`, `TIPOS_ARMA_PADRAO`, `PARES_BAG`, `REFINO_MAX` (18), `SCROLL_VALORES` ([0,2]), `THUMB_MAX`, `SLOTS` (grade: `{id, tipo, par?, refino?, scroll?, orn?, secundaria?}`), `SLOT[id]`.

**Pacotes**
- `validarPacote(p, {efeitos?, tiposArma?}) → {ok, erros:[{caminho,msg}], avisos:[...]}`. Exemplo de mensagem: `itens[0].ef.Crit: Valor não numérico ("10").`
- `lerPacoteTexto(txt) → {ok, pacote|null, erros, avisos}`: faz o parse do texto colado e valida. Se o JSON estiver quebrado, diz a linha e mostra um trecho.
- `formatarErros(resultado, max=20) → string` (linhas `✖ caminho: msg` / `⚠ ...`).
- `criarCatalogo([pacotes]) → cat`: mescla na ordem dada (o último vence). Um pacote inválido é ignorado e entra em `cat.erros`. Os demais avisos (dependência que falta, conjunto inexistente...) vão para `cat.avisos`.
- `novoPacote(id, nome, extras)`, `upsert(pacote, colecao, registro)`, `exportarPacote(p)`.
- `validarThumb(dataUrl)`, `definirThumb(pacoteUsuario, id, dataUrl, colecao="itens") → {ok, msg?}`: grava `{id, _mesclar:true, thumb}` no pacote do usuário. A base não é alterada.

**Objeto `cat`**
- Dados mesclados: `itens, sets, ornamentos, epithets, pets, pet_comuns, band, classes, refino, tipos_arma, calibracao, pacotes` (lista `{id,nome,versao,...}`), `erros`, `avisos`. Cada registro tem `_pacote` (de onde veio) e, se foi mesclado, `_alterado`.
- `item(id)`, `set(id)`, `ornamento(id)`, `epithet(id)`, `pet(id)`.
- `filtrar({tipo, tipos, grupo, subtipo, classe, par, pacote, busca})`.
- `porTipo(tipo)`, `porGrupo("roupa"|"arma"|"relic"...)`, `porSubtipo("Spear")`.
- `armasPorSubtipo() → {Spear:[...], Axe:[...], ...}` (para a aba Armas).
- `roupasPorPeca() → {Hat:[...], Jacket:[...], Pants:[...], Wristbands:[...], Boots:[...]}`.
- `agrupadoPorSet(filtro) → [{set, itens}]`: grupos em ordem alfabética, peças de roupa na ordem do set, e um último grupo `set:null` com os itens sem conjunto.
- `relicsBelonging()`, `relicsDemais()`, `bagsPorPar() → {"12":[grupos], "34":[grupos]}`.
- `itensParaSlot(slotId)`, `slotAceita(slotId, itemOuId)`, `ornamentosPara(slotId)`.

**Estado e compatibilidade com o localStorage**
- `carregarEstado(ls, buildPadrao) → {atual, sim, pacotes}`: lê `calc9d_atual`, `calc9d_sim` e `calc9d_pacotes`. Se ainda não existir `calc9d_pacotes`, converte o `calc9d_custom` antigo (`{itens,sets,ornamentos,epithets}`) num pacote `"custom"`, trocando `tipo:"arma2"` por `"arma"`.
- `salvarEstado(ls, estado)`: grava `atual`, `sim` (builds v3, que a v2 ainda consegue ler) e `pacotes`. **Não sobrescreve** o `calc9d_custom`.
- `migrarBuild(b)` (v1/v2 → v3, acrescenta `v`, `refino`, `scroll`), `migrarCustom(c)`.
- `importarTexto(txt) → {tipo:"pacote"|"estado"|"build", ok, erros, avisos, pacote|estado|build}`: reconhece pacote, exportação v3, exportação v2 (`{versao:2, atual, sim, custom}`) e build solta.
- `exportarEstado(estado) → string` (`{formato:"calc9d-estado", versao:3, atual, sim, pacotes}`).

---

## 3. `Motor3`

- `calibrar(buildRef, tela, cat) → base` e `calibrarCatalogo(cat)` (usa `cat.calibracao`).
- `calcular(build, cat, base) → { r, verde, elix, tot, setsAtivos, S, fontes, avisos }`
  - `r`: a tela (Life, Vital, CKDmg, Def, CKDef, AR, CKAR, Dodge, CKDodge, Crit, CritDmg, CritDef, WD, AbsHP, AbsVE, AtkSpd, CastTime, Cooldown, PhysRefl, CKRefl, CKReflDown, CC, MoveSpd, PvpDef, BlockC, WDflat, Yin/Yang/Soul/Body, ResPct, `util{Drop,Exp,Gold,Refine,Create,KFExp,YYSB,YinDmgPct}`).
  - `setsAtivos`: `[{id, nome, pecas, ativas, total, categoria}]`.
  - `fontes`: `[{origem, slot?, ef}]`, uma por item, refino, conjunto, ornamento, epithet, band e pet.
  - `avisos`: textos (refino sem tabela, item inexistente, item no slot errado...).
- `contribuicoes(res, "Crit") → [{origem, slot, valor}]`: para o tooltip "de onde vem".
- `estadoRefino(build, cat) → [{slot, item, ref, nivel, temTabela, scroll?, scrollRef?, temTabelaScroll?, total, delta, avisos}]` (arma: `total = refino + scroll`, até +20).
- `equipar(build, cat, slot, itemId|null) → {ok, build, msg?}`: valida o slot. Ao trocar de item, limpa os ornamentos e o refino daquele slot.
- `definirRefino(build, slot, nivel, scroll?) → build`: limita a 0..18 e o scroll a 0/2.
- `normalizarBuild(build, cat) → {build, avisos}`, `simularTroca(build, cat, base, slot, itemId) → {ok, r, diff, build}`, `diferenca(rA, rB)`.
- Constantes: `ATRIBUTOS`, `RES`, `LIMITES`, `REFINAVEIS`, `ORN_QTD`, `EFEITOS`, `CONV`.

Todas as funções devolvem cópias: nenhuma altera a build recebida.

---

## 4. Exemplo de pacote de evento

```json
{
  "formato": "calc9d-pacote",
  "versao_formato": 3,
  "id": "evento-natal-2026",
  "nome": "Evento de Natal 2026",
  "versao": "2026.12.24",
  "data": "2026-12-24",
  "evento": "Natal",
  "depende": ["base"],
  "sets": {
    "snow_relic": {
      "nome": "Snow Spirit (par)",
      "categoria": "relic",
      "ativacao": { "1": 1, "2": 3 },
      "linhas": [ { "Life": 10000 }, { "CritDmg": 100 }, { "YYSB": 5000 } ]
    }
  },
  "itens": [
    { "id": "snow_spear", "nome": "Snow Spirit Spear", "tipo": "arma", "subtipo": "Spear",
      "classes": ["chikung"], "refino_ref": 0, "scroll_ref": 0,
      "ef": { "WD": 120, "Crit": 100, "Life": 10000 }, "nota": "Arma pura (+0, 4 slots vazios)." },
    { "id": "snow_bell", "nome": "Snow Spirit Bell", "tipo": "Relic", "set": "snow_relic",
      "ef": { "Life": 30000, "Crit": 150, "PCKDmg": 20000 } },
    { "id": "snow_orb", "nome": "Snow Spirit Orb", "tipo": "Relic", "set": "snow_relic",
      "ef": { "Attr": 500, "CritDef": 200, "Res": 10000 } },
    { "id": "xmas_deco", "_mesclar": true, "nota": "Prazo estendido até 10/01." }
  ],
  "ornamentos": [
    { "id": "snow_bead_2026", "nome": "Snow Bead 2026", "alvo": "ambos",
      "ef_arma": { "YYSB": 4000 }, "ef_roupa": { "Res": 3000, "Life": 3000 } }
  ],
  "epithets": [
    { "id": "ep_xmas_2026", "nome": "[2026] Christmas Epithet", "ef": { "YYSB": 3000, "Crit": 100 } }
  ],
  "refino": {
    "arma": { "modo": "acumulado", "niveis": { "18": { "WD": 200 } } }
  }
}
```

Os valores do exemplo são fictícios e servem só para mostrar o formato.

Para publicar um pacote de evento: cole o JSON → `Catalogo.lerPacoteTexto` (mostre `formatarErros` se der erro) → acrescente-o a `estado.pacotes` → `Catalogo.salvarEstado` → recrie o `cat`.
