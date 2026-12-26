# 7B SevenB | Dragons for 9Dragons — regras para agentes Claude

Calculadora e simulador de atributos do 9Dragons Awaken, sem fins lucrativos. Visão geral em `ARQUITETURA.md`; colocar no ar em `ENTREGA.md`.

## Regras fixas

- Nunca enviar cliques, teclas ou macros para a janela do jogo (GameGuard; a Redfox bane automação). Os dados vêm só de prints enviados por pessoas.
- Nenhum dado pessoal de jogador no repositório ou no site. A calibração usa o "personagem de referência".
- Chaves de serviço (Supabase service role, tokens do GitHub) só em secrets. O build recusa chave de serviço.
- Termos do jogo ficam em inglês em todos os idiomas (EN padrão; PT, ES, VI).
- Tela nenhuma pode ter texto vazando, caixas estourando ou espaços desalinhados: rodar `qa/visual/pw_visual.py` antes de entregar mudança visual.
- Qualquer mudança no motor de cálculo precisa passar em `npm test` e `npm run check:dist`.

## Skills instaladas (`.claude/skills/`) e quem usa cada uma

| Skill | Origem | Agentes que usam | Para quê |
|---|---|---|---|
| `frontend-design` | anthropics/skills | UX/UI, Design gráfico/gamer, Front-end | Direção visual, tipografia e layout das telas e modais |
| `grill-me` + `grilling` | mattpocock/skills | Engenharia de software, Análise de sistemas, Engenharia de jogos | Interrogar o plano com o dono antes de mudanças grandes (rodar só quando chamado com `/grill-me`) |
| `agent-browser` | vercel-labs/agent-browser | QA, Front-end, Fullstack | Testar o site publicado em navegador real (smoke, cliques, prints). Precisa do CLI: `npm i -g agent-browser && agent-browser install` |
| `find-skills` | vercel-labs/skills | Engenharia de software (coordenação) | Procurar outras skills quando surgir uma necessidade nova; propor ao dono antes de instalar |
| `hyperframes` + `hyperframes-cli` | heygen-com/hyperframes | Design gráfico/gamer, Pesquisa/Divulgação | Vídeos curtos em HTML (tutorial da ferramenta, novidades). Recursos de voz/mídia exigem conta HeyGen |

Fora desta tabela, seguir a divisão de papéis:

- **Engenharia de software / Análise de sistemas:** arquitetura modular (`packages/`, `apps/web`, `services/`), contratos entre módulos, plano antes de codar (usar `grill-me` quando o pedido for amplo ou ambíguo).
- **Engenharia de jogos:** fórmulas em `packages/engine` (Chi por nível, conversões, refino, sets, Sealed Extension). Nunca inventar valor: só o que um print prova; dúvida vai para a lista de pendências.
- **UX/UI e Design:** `frontend-design`; seguir o visual do jogo e do modal de equipamento.
- **Front-end / Fullstack:** `apps/web`; testar com `agent-browser` e com a suíte `qa/`.
- **Back-end:** `services/supabase` (migrations, RLS, testes pgTAP em `services/supabase/tests`).
- **QA:** `npm test`, `npm run check:dist`, `qa/` e `agent-browser` no site publicado.
- **Pipeline de contribuições (tarefa agendada):** seguir `services/pipeline/AGENT_PROMPT.md`.

Skills de terceiros são texto copiado das origens acima (licenças nas pastas). Atualizar só copiando de novo da origem e revisando o conteúdo; nunca rodar instalador de skill por conta própria sem o dono pedir.
