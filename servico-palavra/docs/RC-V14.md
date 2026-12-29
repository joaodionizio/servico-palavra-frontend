# Etapa 4.10 · RC V14 · Frontend

> [Estado publicado da V14 e operação](V14.md) · 4.10.6 e 4.11. As condições de pré-publicação documentam a janela anterior. Para o estado atual, consulte a referência vinculada.

Story compartilhada `etapa-4.10-rc-v14`. Consolidar as entregas 3 e 4 sem mudar o contrato da API. A versão integra temas e fotografia aprovados, carregamento da sessão por documento protegido, cronograma pastoral, retorno de Formações e Favoritos e estados administrativos. Recuperação desabilitada. Nenhum preload de dados privados além da consulta de sessão já validada. O HTML não transporta identidade. Não compartilhar cache de dados pessoais.

## Construção e aceite

Usar o lockfile de apps/web. Em checkout limpo, executar npm ci, auditorias de produção e desenvolvimento, npm run typecheck, npm run lint, npm run test:unit e npm run build. Para o build integrado usar NEXT_PUBLIC_API_URL=/api/backend e NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false. API_BACKEND_URL deve apontar para a API isolada nos testes. Nunca reutilizar .env de produção. No teste otimizado com mocks compilar separadamente com /mock-api e compilar a fixture tests/fixtures/session-app com /api/backend. O Playwright com TEST_USE_BUILD=true reutiliza esses builds. Separar casos exclusivos de desenvolvimento dos testes de recuperação suspensa.

Aceite local exige jornadas responsivas, teclado e foco, autenticação, falhas transitórias, CSRF, troca de identidade, 401/403/429/503, login sem recuperação, 425 dias e histórico. A classificação por grupo preserva os limites de palavra, ordem e fallback. A pré-RC registrou LCP abaixo de 2 s em 11/27 combinações frias e 27/27 quentes. O perfil em 1996 ms está no limite. Não atribuir esses números à hospedagem. Conferir os testes nos SHAs finais e a homologação física antes de decidir.

## Compatibilidade e retorno

Depende do backend com a mesma story. Cruzar frontend anterior e RC com backend anterior e RC, inclusive abas abertas. Backend compatível primeiro e frontend depois. Preservar cookie, CSRF, HMAC e respostas de erro. Sem repetição automática de escrita. O retorno independente exige artefato anterior seguro, sessão preexistente, alias e assets conferidos. Ver no repositório backend docs/RC-V14-operacao.md e docs/RC-V14.md. Nenhum merge, promoção ou acesso à infraestrutura faz parte da preparação local.

## Edição administrativa concorrente · proposta sem implementação

A trava do conteúdo serializa a atualização e a substituição de materiais, mas duas pessoas podem abrir a mesma revisão e salvar em sequência. Propor uma revisão opaca por conteúdo e categoria, associada ao agregado completo. Expor ETag forte na leitura administrativa individual e na resposta de gravação. Quando a tela usa lista, incluir a revisão por item ou consultar o detalhe antes da edição. Nunca substituir a revisão original por uma leitura silenciosa ao salvar.

Enviar If-Match na edição, exclusão e alterações de estado. Conferir a revisão dentro da transação depois do bloqueio, ou usar UPDATE condicional por ID e revisão. Incrementar a revisão também ao alterar somente materiais. Preservar a diferença entre omitir, esvaziar e substituir materiais. Autenticação, permissão e CSRF precedem o teste da revisão. Responder 412 à revisão divergente e 428 à precondição ausente após a transição. Preservar o rascunho local, oferecer recarga e comparação e exigir nova decisão. Sem sobrescrita ou reenvio automático.

Uma coluna bigint por agregado com valor inicial e incremento atômico requer migration aditiva, avaliação de locks e backup. Um hash da representação canônica dispensa coluna, mas exige cálculo consistente de todos os campos e materiais e não distingue mudança seguida de retorno ao estado anterior. Preferir revisão persistida. Proteger todas as rotas de escrita, inclusive clientes antigos e rotinas administrativas. A Vercel deve encaminhar If-Match e devolver ETag sem cache compartilhado. Revisar CORS quando aplicável.

Ativação futura sob autorização separada. Primeiro aceitar leitura de versão e atualizar todos os escritores, depois exigir a precondição ao encerrar a compatibilidade legada. Escritores sem revisão ainda permitem perda de atualização nessa janela. Bloquear edição durante incompatibilidade ou retorno a binário antigo. Provar com dois editores, revisão obsoleta, exclusão, alteração exclusiva de materiais, falha no último vínculo e transações concorrentes. Uma gravação vence, a outra preserva o rascunho e nenhum filho parcial é persistido. Nenhum desses contratos ou campos existe por efeito desta RC.
