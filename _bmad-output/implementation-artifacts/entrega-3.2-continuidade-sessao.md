# Entrega 3.2 — Continuidade de sessão e integração local

Status: review. Story compartilhada `ENTREGA-3.2` com o backend. Escopo aprovado em 23/12/2026. Baselines backend `316216f2eceb82eab1aa9cbf7d447b571a636994`, frontend `daa44dd3fb3dc0ef337aa7c9fd99b45750fe3b85`. Branch local `integration/entrega-3.2` nos dois repositórios.

## Critérios de aceitação

1. Preservar as pontas e o histórico por integração com dois pais. Recuperação de senha bloqueada em build de produção, inclusive quando a flag for true; fixtures dev/mock podem testar as proteções existentes.
2. Revalidação 200 válida revela conteúdo; 401 atual encerra sessão; 403, 429, 5xx, timeout, rede, resposta inválida e cancelamento têm estados explícitos. Falhas não comprovadamente 401 impedem acesso protegido e oferecem retry limitado sem perda de cookie, sem loops.
3. Preservar coordenador de geração, observação dos headers com Set-Cookie, logout e transições. Deduplicar revalidação, cancelar intenção obsoleta, evitar repetição de mutações. Retry respeita disponibilidade e Retry-After. Preservar destino, calendário e role. Sem redesign.
4. Instrumentar revalidação/proxy e redirecionamento com evento e duração, usando correlação validada e sem dados sensíveis. Backend conserva códigos/JSON e autenticação; compatibilidade com versão anterior pela aceitação de ausência de metadados.
5. Testes determinísticos 200/401/403/429/502/503/504, timeout/rede/inválida/cancelamento, corrida/login/logout/troca de conta. Gates E2E, build/lint/typecheck, recuperação desabilitada e fluxo integrado com PG descartável, benchmark de overhead. Nenhuma publicação.

Ordem: integrar reserva e candidata, executar gates, corrigir sessão, instrumentar junto com backend e validar. API/chamadas/Cookie e comportamento de plano/histórico preservados. Causa histórica da Entrega 2 não demonstrada.

## 3.2.1

Integração incorpora proteções de links de recuperação e recursos candidatos. A regra da reserva (`development` + flag explícita) permanece; build de produção bloqueia recuperação. Typecheck, lint, build padrão e 188 E2E do fixture + 1 E2E recovery false aprovados. A próxima subetapa altera estado de sessão sem exigir mudança de contrato backend.

## 3.2.2

A revalidação possui estado indeterminado e causa tipada. GET `/auth/me` valida perfil (incluindo roles), 401 não HTML confirma invalidez; 403, 429, 502/503/504, rede, timeout local, resposta inválida e cancelamento mantêm cookie e bloqueiam filhos do AuthGate. Um retry automático de leitura após 750 ms, respeitando Retry-After até 2 s, e manual com cooldown. Deadline cliente 100 s; intenção/espera cancelável, headers de requisições enviadas continuam acompanhados pelo coordenador para evitar renovação tardia de cookie. Deduplicação e descarte por geração; recuperação não exige POST login. Typecheck e lint (três avisos prévios de img), 108 E2E focados e seis revalidações após revisão aprovados. Gate de regressão integral de 3.2.4 pendente. Sem mudança funcional no backend.

## 3.2.3

Proxy gera correlação aleatória (substitui IDs de origem não confiável), mantém assinatura/headers e retorna ID compatível com a API anterior. GET `/auth/me` possui deadline upstream 90 s, separando timeout 504, cancelamento e erro de transporte; nenhum deadline novo para mutações e nenhuma repetição automática de escrita. Logs do proxy contêm evento fixo, status, correlação e duração até headers. Console local da sessão registra resultado da tentativa, duração e ID verificado quando recebido, e motivo genérico do redirect; sem URLs, dados pessoais ou credenciais. Typecheck, lint, build e 202 E2E + 1 recovery false aprovados; teste de cookie real verifica substituição do ID injetado e teste de indisponibilidade verifica eventos sanitizados. Overhead e continuidade entre versões no gate 3.2.4.

## 3.2.4

Reforço de revisão: 401 HTML de intermediário não confirma logout nem invalida sessão em leitura comum. Gate final 203 E2E + 1 recovery false, typecheck/lint/build e auditorias npm com zero vulnerabilidades. Chromium → proxy TLS/HMAC → API real → PG descartável aprovou contas, autorização, CSRF, 429, cookie HttpOnly, cold start simulado e GET /me 503 duas vezes, retry para 200 na mesma rota, sem novo login. Overhead isolado do proxy n=50 por perfil, p50 0,85→0,87 ms, p95 1,22→1,61 ms. Timeout real 90.010 ms, HTTP 504; rede 503. Sem alteração visual fora do estado de verificação. Status review até aprovação; publicação e entrega 3.3 seguem autorizações próprias.
