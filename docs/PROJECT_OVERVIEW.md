# Blynt IA — Visão Geral

## O que é
Plataforma de inteligência de mercado cripto que combina IA, dados da CoinGecko e a infraestrutura Solana, transformando dados complexos em informações compreensíveis, análises personalizadas e alertas relevantes.

## Problema
Dados do mercado cripto são abundantes, fragmentados e difíceis de interpretar, especialmente para quem quer entender o próprio portfólio. Dashboards mostram números; chatbots genéricos inventam respostas.

## Público-alvo
Investidores e entusiastas de cripto, em especial usuários da Solana com carteira Phantom, que querem entender mercado, risco e composição do portfólio sem análise manual.

## Proposta de valor
Um agente de IA que consulta **dados reais** por meio de ferramentas (CoinGecko e Solana), explica o que encontrou e admite quando não há dados suficientes. Não inventa cotações nem movimentações.

## Os cinco módulos
| # | Módulo | Prioridade |
|---|--------|-----------|
| 01 | AI Market Intelligence: preços, variação, volume, market cap, histórico, comparação, relatórios | Alta |
| 02 | Solana Wallet Intelligence: conexão Phantom, SOL e tokens SPL, valor e concentração do portfólio (somente leitura) | Alta |
| 03 | AI Risk Detection: quedas, volume incomum, volatilidade, concentração, com indicador, valor, período e critério | Alta |
| 04 | Personal AI Agent: chat com ferramentas CoinGecko, carteira e risco | Alta |
| 05 | Smart Alerts: monitoramento simples e histórico de alertas | Secundária |

## Tecnologias
React, Vite, Tailwind CSS, Lucide Icons, Node.js, Express, CoinGecko API, Solana (Web3.js / Wallet Adapter), Phantom, API de LLM (a definir), Supabase (opcional), Vercel.

## Diferenciais
- Agente baseado em ferramentas e dados reais, não chatbot genérico.
- Análise de carteira Solana combinada com dados de mercado.
- Riscos explicados com indicador, valor, período e critério.
- Sem previsões garantidas; sem operações financeiras (modo leitura).
