# Blynt IA — Plano de Desenvolvimento

Período: 2 a 15 de dezembro de 2026. Cronograma flexível; prioridade é um produto funcional. Se algo secundário ameaçar o principal, reduzir escopo.

## Cronograma
| Dia | Etapa |
|-----|-------|
| 1 | Definição e estrutura do projeto (Tarefa 01) |
| 2 | Configuração de frontend e backend |
| 3 | Integração inicial com CoinGecko |
| 4 | Motor de coleta e organização dos dados |
| 5 | Integração com Solana e Phantom |
| 6 | Consulta e análise de carteiras |
| 7 | Detecção de riscos |
| 8 | Integração com IA |
| 9 | Agente conversacional |
| 10 | Smart Alerts |
| 11 | Integração dos módulos |
| 12 | Refinamento da interface |
| 13 | Testes e correções |
| 14 | Documentação e apresentação |
| 15 | Revisão e submissão |

## Prioridades
Alta: módulos 01, 02, 03, 04. Secundária: módulo 05.

## Dependências entre tarefas
- Módulo 01 (CoinGecko) é base para 02 (valor do portfólio), 03 (riscos) e 04 (ferramentas do agente).
- Módulo 02 depende de Phantom + Solana RPC.
- Módulo 04 depende de 01, 02, 03 e da escolha do provedor de IA.
- Módulo 05 depende de 01 e 03.

## Entrega final
App funcional, UI profissional, CoinGecko e Solana reais, agente de IA, análise de carteira, detecção de riscos, alertas básicos (se der tempo), README, repositório público, vídeo de até 3 min, documentação técnica.

## Protocolo
Uma tarefa por vez. Ao final: testar, atualizar `CURRENT_PROGRESS.md`, sugerir commit. O usuário faz os commits.

## Ajuste de plano (2026-12-02)
Provedor de IA mantido em aberto. O agente (módulo 04) fica em espera até instrução específica. Ordem das próximas tarefas, uma por vez:

1. Tarefa 03 — CoinGecko: preços e indicadores (concluída).
2. Tarefa 04 — Solana: leitura de saldos SOL e tokens SPL de um endereço (backend) (concluída).
3. Tarefa 05 — Análise de portfólio: valor, distribuição e concentração (concluída).
4. Tarefa 06 — Detecção de riscos baseada em regras (concluída).
5. Tarefa 07 — Interface do frontend: Mercado, Carteira e Riscos (concluída).
6. Tarefa 08 — Alertas inteligentes (módulo 05): monitoramento e histórico no frontend (concluída).
7. Tarefa 09 — Refinamento da interface: gráficos, copiar endereço, mais tokens reconhecidos (concluída).
8. Agente de IA (módulo 04), em partes e commits separados. Provedor: Gemini.
   - Parte 1 — Camada de provedor de IA no backend + `/api/ai/status` e `/api/ai/ping` (concluída).
   - Parte 2 — Ferramentas do agente (preços, carteira, riscos) com função de execução e validação de argumentos (concluída).
   - Parte 3 — Rota do agente (loop de ferramentas, limites de passos e de tokens) (implementada; teste real pendente).
   - Parte 4 — Interface do chat (página Agente).
5. Depois: interface dos módulos, alertas e, só com instrução, o agente de IA.
