#!/usr/bin/env bash
# Suítes Playwright principais contra dist/ (servido em http://127.0.0.1:8765 pelos próprios roteiros).
# Uso: bash qa/run.sh [--rapido]   (--rapido: checador visual só em 1600/en e 390/en)
set -u
cd "$(dirname "$0")/.."
[ -f dist/index.html ] || node scripts/build.mjs
falhas=0
roda() { echo "▶ $*"; if python3 "$@" > "qa/out/$(basename "$1" .py).log" 2>&1; then tail -n 1 "qa/out/$(basename "$1" .py).log"; else echo "✖ falhou: $1 (veja qa/out/$(basename "$1" .py).log)"; tail -n 15 "qa/out/$(basename "$1" .py).log"; falhas=$((falhas+1)); fi; }
mkdir -p qa/out
roda qa/slot/pw_slot.py
roda qa/tip/pw_tip.py
roda qa/i18n/pw_i18n.py
roda qa/contrib/pw_contrib.py --sem-shots
roda qa/limpar/pw_limpar.py
roda qa/linhas/pw_linhas.py
roda qa/troca/pw_troca.py
roda qa/link/pw_link.py
roda qa/ganho/pw_ganho.py
roda qa/limpeza/pw_limpeza.py
if [ "${1:-}" = "--rapido" ]; then roda qa/visual/pw_visual.py --only 1600 --lang en; roda qa/visual/pw_visual.py --only 390 --lang en
else roda qa/visual/pw_visual.py; roda qa/v14/pw_v14.py; roda qa/modal/pw_modal.py; roda qa/rev/pw_rev.py; roda qa/parity/pw_parity.py; fi
[ $falhas -eq 0 ] && echo "QA: tudo verde" || echo "QA: $falhas suíte(s) com falha"
exit $falhas
