# Entrega 3.6 — Contratos, transferência de dados e navegação

Story: `entrega-3.6-contratos-transferencia-dados`. Branch local: `feat/entrega-3.6-contratos-transferencia-dados`.

## Escopo e contrato

A tela do plano passa a buscar um resumo com os sete dias exibidos, a próxima leitura e os totais. O cronograma completo recebe plano e dias numa chamada. Os dois GETs são aditivos e autenticados:

- `/api/planos-biblicos/me/ativo/resumo`: `plano`, `totalDias`, `diasConcluidos`, `sequencia`, `proximaLeitura`, `primeirosDias`.
- `/api/planos-biblicos/me/ativo/cronograma`: `plano`, `dias`.

O envelope sem plano tem `data: null`. O cliente antigo continua funcionando. Para 404 de rota desconhecida, o cliente novo usa o plano ativo e os dias pelos endpoints antigos. Erros de autenticação, limite e indisponibilidade continuam sendo propagados. O backend lê plano e progresso no mesmo snapshot. Após mutações, a tela reconcilia os dados com a API. Nenhum dado personalizado é guardado em cache compartilhado.

Integrar o backend primeiro permite usar os contratos novos desde a primeira chamada. A ordem inversa usa o caminho antigo até a atualização do backend. Reverter qualquer lado mantém a compatibilidade. Não há migração nem índice novo. O contrato e os critérios correspondentes estão em `docs/ENTREGA-3.6.md` do backend.

Critérios de aceitação do frontend: exibir os primeiros sete dias e a próxima leitura correta mesmo quando ela estiver fora desse intervalo; preservar contagens e reconciliação após concluir ou desmarcar; carregar o cronograma completo em uma chamada; recuperar pelo contrato antigo quando a rota nova não existir; manter a navegação acessível e sem antecipação de dados pessoais.

## Diagnóstico dos dados

| Jornada | Dependências e consumo | Decisão |
|---|---|---|
| Dashboard | Sessão e `dashboard/me`. Estatísticas, plano, próxima leitura, formações recentes, favoritos e progresso alimentam cartões e contadores. A lista de formações é reutilizada em duas áreas visuais. | Manter o contrato; não há chamada duplicada na tela. |
| Plano ativo | Plano seguido de dias. A tela usa os primeiros sete dias, a primeira leitura pendente e contagens do plano inteiro. | Resumo no servidor; evita transferir e normalizar o ano inteiro. |
| Cronograma | Plano seguido de dias. A visão mensal agrupa dias, lê texto, datas, estado e identificadores para ações. | Uma chamada. O calendário completo ainda é necessário para os grupos mensais atuais. |
| Histórico | Lista de planos e dias apenas do plano selecionado. Usa nome, duração, datas, identificador e estado; a lista antiga também inclui o plano ativo, filtrado no cliente. | Preservar carregamento sob demanda e contrato histórico. |
| Leitura e calendário | A simulação depende do plano e da decisão voluntária; confirmação e reconciliação dependem do resultado da escrita. | Preservar ordem e idempotência; nenhuma antecipação de mutação. |
| Formações | Página de conteúdos e categorias são independentes. Cartões usam título, resumo, categoria, tipo, capa e slug; detalhes carregam descrição, URL, materiais e estado pessoal. | Manter chamadas independentes e detalhes sob demanda. O resumo paginado já evita materiais. |
| Favoritos | Lista pessoal de conteúdos; cartões usam parte dos metadados retornados. | Há espaço para uma projeção futura, mas a massa de seis itens não justificou outro contrato nesta rodada. |

O resumo adiciona consultas de contagem para reduzir o corpo. O cronograma economiza uma viagem HTTP e mantém o corpo completo. Os GETs novos usam uma transação de leitura no PostgreSQL para manter plano e progresso consistentes. O backend negocia gzip nos GETs de dias e cronograma. O proxy usa fetch, que descomprime o corpo recebido; o navegador pode receber outra codificação do servidor de borda. O laboratório HTTPS local não aplica compressão de borda.

## Método e resultados

As [tabelas por jornada e perfil](evidencias/entrega-3.6/resumo.md) incluem requisições, bytes, p50, p95, LCP e CLS. [Amostras baseline](evidencias/entrega-3.6/baseline-jornadas.json) e [candidata](evidencias/entrega-3.6/candidate-jornadas.json) usam Chromium, Next de produção, ASP.NET Core e PostgreSQL ARM64 descartável. A massa tem 365 dias por plano, 31 concluídos, seis favoritos por usuário e 24 conteúdos. Foram três repetições por perfil; p95 com três amostras equivale ao máximo. Desktop limitado: CPU 4×, 80 ms, 200.000 B/s. Mobile: 390 × 844, CPU 4×, 150 ms, mesma banda. Os tempos até a tela incluem a automação. LCP e CLS são observações laboratoriais.

O [coletor HTTP e SQL](evidencias/entrega-3.6/contratos-http-sql.json) compara os endpoints antigos e novos no mesmo backend candidato, com 12 amostras por jornada. Inclui a sequência das chamadas e comandos SQL agregados. As chamadas de autenticação do navegador entram nas tabelas de página, mas não no coletor HTTP. O corpo do plano caiu de 66.701 para 1.884 bytes; o cronograma passou de 66.701 para 66.666 bytes. No trecho API–proxy, gzip reduziu 66.666 para 19.357 bytes. A resposta recebida pelo navegador local permaneceu sem codificação de borda. O resumo usa 11 comandos SQL por jornada contra 8 no caminho anterior; o cronograma usa 7 contra 8. Ver os valores de tempo e linhas no arquivo de amostras.

Comparação HTTP no mesmo backend, anterior → candidato. SQL é a média por jornada; bytes são o corpo descomprimido. A tabela do navegador inclui também a consulta de sessão.

| Jornada | Chamadas | Bytes | p50/p95 ms | SQL |
|---|---:|---:|---:|---:|
| Dashboard | 1 → 1 | 3.655 → 3.655 | 6,8/8,8 → 6,8/8,4 | 10 → 10 |
| Plano | 2 → 1 | 66.701 → 1.884 | 10,4/12,1 → 7,1/11,8 | 8 → 11 |
| Cronograma | 2 → 1 | 66.701 → 66.666 | 11,1/14,1 → 6,8/8,3 | 8 → 7 |
| Histórico | 2 → 2 | 6.072 → 6.072 | 10,2/24,1 → 9,3/10,7 | 8 → 8 |
| Formações | 2 → 2 | 5.351 → 5.351 | 5,7/10,2 → 5,6/7,3 | 10 → 10 |
| Detalhe de conteúdo | 1 → 1 | 1.904 → 1.904 | 5,4/6,6 → 5,4/6,7 | 8 → 8 |
| Favoritos | 1 → 1 | 9.044 → 9.044 | 4,3/6,2 → 4,9/6,2 | 4 → 4 |

Nas jornadas sem alteração de contrato, as variações de latência não demonstram benefício causal da mudança.

O [levantamento de leituras e calendário](evidencias/entrega-3.6/leituras-calendario.json) mediu separadamente detalhe do plano, dias, atrasos e simulação voluntária. Cada consulta manteve uma chamada e quatro comandos SQL em média. Os corpos foram 335, 66.332, 343 e 431 bytes, respectivamente; os p50 foram 7,2, 7,3, 6,6 e 6,4 ms. A simulação continua sob demanda e seu token não é gravado na evidência. Os GETs de dias legados e novos negociam gzip quando passam pelo trecho API–proxy.

[Processos](evidencias/entrega-3.6/processos.json) e [PostgreSQL](evidencias/entrega-3.6/postgresql-recursos.json) registram CPU, memória e conexões durante a coleta HTTP. A amostragem curta não representa picos de produção. As outras jornadas mantiveram seus contratos e não demonstraram ganho causal de bytes de API.

## Prefetch

As quatro políticas foram construídas e medidas localmente. O modo automático reproduziu antecipação dos links protegidos; o seletivo antecipou formações ao aparecer o link; a intenção antecipou apenas formações no hover de mouse ou foco visível, com 700 ms de intenção antes do clique. No toque, a intenção não antecipa. A conexão com economia de dados ou 2G também não antecipa.

No desktop limitado, a política por intenção teve mediana de 238 ms após o clique, contra 465 ms sem prefetch e 243 ms no seletivo. O custo inicial foi 324.706 bytes e zero RSC, contra 334.799 bytes e dois RSC no seletivo. O automático iniciou 14 RSC. No mobile, a intenção mediu 724 ms, próximo dos 713 ms sem prefetch; o seletivo mediu 358 ms e antecipou dois RSC. A escolha preserva o custo inicial do mobile e reduz a espera com mouse quando há intenção. O ganho depende do tempo de hover e do cache do roteador. Não há prefetch de dados pessoais.

## Validação e operação

- OpenAPI: [diferença](evidencias/entrega-3.6/openapi-diferenca.json) contém duas rotas adicionadas e nenhuma mudança em caminhos ou schemas existentes.
- Backend: build Release, 4 testes unitários e 335 de integração com PostgreSQL descartável, sem ignorados. A suíte cobre isolamento, autenticação, calendário e recuperação. Também passou com SQLite: 4 unitários e 281 de integração, 54 testes exclusivos de PostgreSQL ignorados.
- Frontend: typecheck, lint e build de produção com recuperação desabilitada aprovados. Lint mantém três avisos de imagens nativas.
- Auditorias npm e NuGet sem vulnerabilidades reportadas. Gitleaks sem achados no diff e nos arquivos textuais novos.
- O [ensaio de indisponibilidade](evidencias/entrega-3.6/integracao-indisponibilidade.json) interrompeu somente o PostgreSQL descartável: os GETs retornaram 503, a sessão e o progresso foram preservados na retomada e a revogação resultou em 401.
- Chromium: 208 E2E aprovados na repetição com código estável; um E2E adicional passou com recuperação desabilitada. A primeira execução teve 207 aprovações e uma falha durante uma recarga do Next causada por edição simultânea; a repetição completa passou. O build final usou `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false`.

## Armazenamento

O guard registrou [46,694 GB antes](evidencias/entrega-3.6/armazenamento-antes.json) e [46,284 GB depois](evidencias/entrega-3.6/armazenamento-depois.json), variação de −0,410 GB. O pico estimado de 3 GB manteve a reserva de 20 GB; a meta de 50 GB ainda não foi atingida. A variação inclui atividade concorrente do sistema e não pode ser atribuída integralmente à entrega.

O inventário mostrou 18,24 GB de imagens Docker compartilhadas, 3,296 GB de volumes e 913,3 MB de cache de build. O builder informa regras de coleta com espaço reservado de 3 GiB. As dependências locais e saídas de build foram reutilizadas; o navegador temporário, caches temporários de auditoria e o laboratório rotulado foram removidos. Não houve limpeza global do Docker. PostgreSQL do laboratório usou ARM64; a verificação Gitleaks reutilizou a imagem AMD64 disponível localmente.

Durante a validação, o navegador temporário ocupou cerca de 214 MB; as saídas `.next` e `bin` da API chegaram a cerca de 137 MB e 205 MB. O inventário identifica os maiores grupos, mas não determina a origem de toda a variação do volume. As saídas usuais dos projetos foram preservadas para reutilização.

## Reprodução

Os coletores usam o laboratório local de `apps/web/scripts/performance/entrega-35-lab.py` e a massa sintética de `entrega-35-seed.py`. Após compilar o backend Release e o frontend de produção, iniciar o laboratório com `start`, executar `seed` no script do laboratório e preparar os usuários com `entrega-35-seed.py`. Executar os coletores `entrega-36-jornadas.cjs`, `entrega-36-prefetch.cjs` e os scripts `tools/benchmark/entrega-36-*.py` do backend. Os scripts de navegador precisam do Chromium do Playwright. O laboratório exige os dois repositórios lado a lado e a imagem PostgreSQL local. Use `stop-web` e `start-web-baseline` com um build isolado da 3.5 em `/private/tmp/sp35-webbaseline` para a comparação de páginas; ao terminar, execute `clean` no script do laboratório.

As políticas experimentais de prefetch exigem builds separados: links protegidos com prefetch automático; links sem prefetch; antecipação seletiva de `/app/formacoes` ao renderizar; e a política por intenção presente em `NavigationLink`. O argumento de modo do coletor identifica o build em execução. Os resultados brutos permitem revisar cada amostra.

## Encerramento e próximos passos

Na 3.5, o frontend foi encerrado no commit local `5dc2f53891b7a740c52c3965dbbfe0e6e7a30923` (`perf(frontend): conclude delivery 3.5 navigation and rendering`). O backend permaneceu em `7390d2a64b51155fa4fcee5f64a816590061b86f`, sem alterações da 3.5 a registrar. A 3.6 permanece nas branches locais para revisão, sem commit.

**Parecer: GO técnico local para revisão da 3.6.** Os contratos são aditivos, a integração e o caminho de compatibilidade passaram e a redução de transferência do plano é mensurável. Recomenda-se integrar o backend antes do frontend quando houver autorização. Nenhuma publicação, migração ou acesso à produção foi realizado.

Riscos: o resumo troca bytes por consultas SQL adicionais; medir sob concorrência representativa antes de ampliar seu uso. O cronograma ainda transfere todos os dias e a compressão efetiva no navegador depende da borda. As medidas locais têm poucas amostras e não medem cold starts, limites ou latência reais de Vercel e Render. O prefetch depende de hover ou foco e do cache de navegação do Next.

Para a 3.7, recomenda-se medir distribuição de latência e SQL com carga concorrente, verificar compressão e cache no caminho de produção quando autorizado e avaliar paginação por intervalo do cronograma e projeção de favoritos com dados representativos. Essas mudanças exigem critérios próprios de compatibilidade e não foram iniciadas nesta entrega.

