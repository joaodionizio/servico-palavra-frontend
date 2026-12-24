# Entrega 3.5 — Desempenho e experiência do frontend

## Escopo e estado

Baseline frontend `d5d927f592b2f26868ca718dffc4a8f20736429e` e backend `7390d2a64b51155fa4fcee5f64a816590061b86f`. As branches locais dos dois repositórios são `feat/entrega-3.5-otimizacao-frontend`. O backend permaneceu sem alterações. A candidata do frontend está disponível sem commit para revisão. Nenhum push, merge, deploy ou acesso à produção foi realizado.

## Diagnóstico

O App Router utiliza layouts e arquivos de rota como Server Components. As telas de dados, a navegação e a autenticação usam Client Components. A área protegida confirma a sessão antes de montar a tela. O provedor compartilha uma revalidação em andamento e mantém as regras de recuperação. O custo dessa verificação continua presente por razões de segurança.

O dashboard já usa a consulta consolidada. Plano e cronograma dependem do identificador do plano ativo para buscar os dias. O histórico depende da seleção do plano. Categorias e listagem de formações são carregadas em paralelo. O calendário mantém a oferta voluntária, a confirmação e a reconciliação de resultados incertos.

O inventário de rede mostrou prefetch de várias rotas protegidas ao exibir a navegação. Na administração, links de edição de diferentes conteúdos também geravam requisições RSC. As telas aplicavam animações de opacidade em camadas, inclusive sobre conteúdo já disponível. As fontes são de sistema. A imagem estática da marca tem cerca de 127 KiB e os cartões também aceitam miniaturas externas.

A auditoria consultou a documentação oficial da linha Next.js 16 e React 19. O projeto usa Next.js 16.4.5 e React 19.2.4, sem React Compiler. A documentação online acompanha a linha principal e pode incluir correções posteriores às versões instaladas.

- [Server e Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)
- [Carregamento de dados e streaming](https://nextjs.org/docs/app/getting-started/fetching-data)
- [Navegação e prefetch](https://nextjs.org/docs/app/getting-started/linking-and-navigating)
- [Lazy loading](https://nextjs.org/docs/app/guides/lazy-loading)
- [Checklist de produção](https://nextjs.org/docs/app/guides/production-checklist)
- [React Profiler](https://react.dev/reference/react/Profiler)
- [React memo](https://react.dev/reference/react/memo)

## Alterações

- A navegação protegida e os botões de links internos protegidos deixam de antecipar rotas automaticamente. A navegação continua usando o App Router e as verificações de sessão existentes.
- A entrada do conteúdo autenticado deixa de depender da animação de opacidade. Os estados de erro, controles e identidade visual foram preservados.
- O diálogo de reajuste do calendário passa a ser carregado sob demanda. O controle da oferta automática e a lógica de confirmação permanecem ativos no componente original.
- O formulário de login passa a ser renderizado no HTML inicial. A leitura do aviso de sessão expirada fica em uma fronteira `Suspense` própria. O destino após login continua passando pela validação de rotas internas.
- As miniaturas dos cartões usam carregamento adiado e decodificação assíncrona. O espaço da capa continua reservado pelo contêiner.
- A configuração do ESLint registra o plugin de hooks no objeto que define as regras. A configuração da baseline falhava antes de executar a análise.

Não foram introduzidas dependências, cache compartilhado de dados personalizados ou alterações de contrato HTTP.

## Método

O laboratório usa Chromium, build Next.js de produção com webpack, ASP.NET Core candidato e PostgreSQL descartável ARM64. O proxy local assina a identidade de ingresso. Contas, conteúdos, planos e favoritos são sintéticos. A recuperação de senha está desabilitada no build de produção.

Cada versão tem três repetições por rota e perfil, totalizando 180 amostras de página por versão. O cache frio usa um contexto novo e o aquecido usa recarga no mesmo contexto. A ordem das rotas gira entre as rodadas. O desktop local usa CPU e rede sem limitação. O desktop limitado usa CPU 4×, latência de 80 ms e download de 200.000 bytes/s. O mobile usa 390 × 844, escala 2, toque, CPU 4×, latência de 150 ms e o mesmo limite de download. O upload limitado é de 93.750 bytes/s.

LCP e FCP vêm diretamente do Chromium até a coleta após inatividade de rede. CLS usa janelas de sessão de até cinco segundos. O bloqueio soma a parcela acima de 50 ms das tarefas longas após FCP até a coleta. É uma aproximação laboratorial, sem cálculo de TTI. Não representa INP de usuários reais. A duração de script vem do CDP. Um hook de diagnóstico conta commits da raiz React. O build normal não fornece durações por componente. O tempo de interação inclui a automação do navegador. A navegação é medida em ensaio separado até o conteúdo do destino estar visível.

Resource Timing fornece a transferência. O JavaScript observado até a inatividade inclui antecipações de recursos. O inventário do HTML separa os scripts iniciais e estima seus tamanhos gzip. Recursos em cache podem apresentar transferência zero. As versões foram executadas em sequência no mesmo computador, com três amostras por grupo. A variabilidade e a ordem podem influenciar os tempos.

## Evidências

- [Comparação por rota, perfil e cache](evidencias/entrega-3.5/comparacao-rotas.md)
- [Medianas, mínimos e máximos de todas as métricas](evidencias/entrega-3.5/resumo.csv)
- [Amostras baseline](evidencias/entrega-3.5/baseline.jsonl) e [candidata](evidencias/entrega-3.5/candidate.jsonl)
- [Recursos baseline](evidencias/entrega-3.5/baseline-recursos.json) e [candidata](evidencias/entrega-3.5/candidate-recursos.json)
- [Bundles baseline](evidencias/entrega-3.5/baseline-bundles.json) e [candidata](evidencias/entrega-3.5/candidate-bundles.json)
- [Captura desktop antes](evidencias/entrega-3.5/baseline-desktop-local-dashboard.png) e [depois](evidencias/entrega-3.5/candidate-desktop-local-dashboard.png)
- [Captura mobile antes](evidencias/entrega-3.5/baseline-mobile-limitado-formacoes.png) e [depois](evidencias/entrega-3.5/candidate-mobile-limitado-formacoes.png)
- [Miniaturas baseline](evidencias/entrega-3.5/baseline-imagens.json) e [candidata](evidencias/entrega-3.5/candidate-imagens.json)
- [Navegação baseline](evidencias/entrega-3.5/baseline-navegacao.json) e [candidata](evidencias/entrega-3.5/candidate-navegacao.json)
- [Atribuição de CLS mobile](evidencias/entrega-3.5/mobile-cls-candidata.json)
- [Integração real](evidencias/entrega-3.5/integracao.jsonl)

## Resultados

As tabelas vinculadas apresentam todas as rotas nos três perfis, com cache frio e aquecido. O CSV inclui FCP, LCP, CLS, bloqueio aproximado, tarefas longas, commits React, recursos, transferência, chamadas à API, tempo até a tela e duração de script, com mediana, mínimo e máximo. As linhas de navegação da coleta principal original foram descartadas das tabelas. A navegação válida usa a espera pelo conteúdo do destino no ensaio separado.

### Ganhos observados

| Medida com cache frio | Baseline | Candidata |
|---|---:|---:|
| LCP dashboard desktop local | 488 ms | 124 ms |
| LCP dashboard mobile limitado | 2.308 ms | 1.924 ms |
| LCP plano mobile limitado | 2.752 ms | 2.384 ms |
| LCP formações mobile limitado | 3.100 ms | 2.692 ms |
| CLS login mobile limitado | 0,351 | 0 |
| Recursos dashboard desktop local | 40 | 19 |
| Recursos formações desktop local | 46 | 18 |
| Recursos administração desktop local | 58 | 17 |
| JavaScript transferido dashboard desktop local | 191,9 KiB | 163,1 KiB |

O inventário separado de rede encontrou 14 requisições RSC no dashboard e 26 na administração da baseline. A candidata não antecipou RSC nesses dois ensaios. As chamadas de API necessárias à sessão e aos dados permaneceram presentes. Os resultados de transferência até a inatividade incluem o custo de prefetch removido.

A atribuição de CLS do login identificou o cartão de entrada mudando de altura de 252 para 560 pixels no viewport mobile. O formulário estava dentro de uma fronteira `Suspense` sem conteúdo inicial. Após o ajuste, as três coletas específicas não registraram deslocamentos. O LCP do login mobile mudou de 800 para 816 ms e o tempo até o campo visível passou de 1.580 para 812 ms. A presença do campo é uma aproximação da prontidão visual e não mede a conclusão da hidratação.

O ensaio de miniaturas usa a mesma imagem sintética com URLs distintas. Em mobile limitado, as 12 imagens da baseline transferiram 1.564.368 bytes antes da rolagem. A candidata carregou 4 imagens e 521.456 bytes inicialmente. Após rolar até a última capa, 8 imagens tinham sido carregadas. Em desktop local, o navegador carregou as 12 imagens nas duas versões. O limiar de lazy loading é definido pelo navegador.

### Custos e resultados inconclusivos

A navegação do dashboard para formações ficou mais lenta nos perfis limitados. A mediana desktop passou de 260 para 443 ms e a mobile de 694 para 1.048 ms. No desktop local, passou de 91 para 94 ms. O prefetch da baseline já estava aquecido quando a interação começou. O teste de formações para detalhes ficou próximo nos dois perfis limitados. Esse custo deslocado para o clique merece acompanhamento antes de uma eventual publicação.

A soma gzip estimada dos scripts iniciais do dashboard passou de 202.556 para 201.485 bytes. O total de chunks passou de 52 para 53 e o tamanho não comprimido do build de 1.181.121 para 1.186.917 bytes. O ganho de transferência observado vem principalmente da redução de antecipações. A divisão do diálogo acrescenta uma carga quando o reajuste é aberto.

Os commits de raiz React permaneceram com medianas de 7 no desktop e 8 no mobile nas páginas protegidas frias. Não foi demonstrada redução consistente de renderizações. Houve 60 tarefas longas observadas em cada versão nas 180 amostras. No dashboard mobile, o bloqueio aproximado passou de 12 para 18 ms. A duração mediana de script nas páginas protegidas frias mobile passou de 108 para 102,8 ms. A amostra limitada e a variabilidade não permitem atribuir uma redução geral de processamento.

As três repetições por grupo permitem identificar tendências laboratoriais, com alcance limitado para pequenas diferenças. O backend, a rede local e a máquina foram compartilhados entre as rodadas. As medições não abrangem dispositivos físicos, conexões de produção ou dados reais de usuários. A redução visual de opacidade antecipa a pintura e explica parte do ganho de LCP sem reduzir na mesma proporção o tempo até os dados.

## Validação e segurança

O build de produção usa recuperação de senha desabilitada. A integração real confirmou login, dashboard, plano ativo com 365 dias e simulação do calendário. O backend rejeitou HMAC inválido e o proxy descartou a identidade forjada recebida do navegador. O cookie manteve `Secure` e `HttpOnly`.

Durante a interrupção do PostgreSQL descartável, a leitura da sessão e a tentativa de escrita retornaram 503. Após a retomada, a sessão voltou a responder 200 com o mesmo cookie e sem redirecionamento para login. O hash do calendário e o progresso permaneceram iguais. A revogação posterior retornou 401. As páginas de recuperação permaneceram indisponíveis e o fragmento de redefinição foi removido.

Typecheck e build de produção aprovados. A suíte E2E isolada passou em 207 testes com recuperação habilitada nos mocks locais. O cenário adicional com recuperação desabilitada também passou. O teste novo cobre o aviso de sessão expirada. O lint passou com três avisos existentes da regra `@next/next/no-img-element`. O uso de imagens nativas preserva as origens e a política de segurança atuais. A auditoria npm não encontrou vulnerabilidades. O Gitleaks examinou o diff e os arquivos textuais novos sem encontrar segredos.

## Riscos e recomendações

- Monitorar a primeira navegação sob rede limitada. Uma eventual antecipação por intenção ou de um único destino frequente precisa de medição própria e avaliação de custo.
- Medir LCP, CLS e INP com dados reais quando houver autorização e infraestrutura de observabilidade adequada. Os ensaios atuais não medem experiência de campo.
- Para a 3.6, investigar a dependência entre a leitura do plano ativo e a consulta dos dias, além do histórico selecionado. Qualquer alteração de contrato deve preservar autorização, isolamento e compatibilidade entre versões.
- Para a Entrega 4, revisar a hierarquia visual dos heróis, a sobreposição da arte com os títulos, a densidade mobile e os estados de espera na navegação. Preservar os temas e os controles de teclado.

## Reprodução local

Os scripts ficam em `apps/web/scripts/performance`. O laboratório exige o build Release do backend candidato, a imagem ARM64 `postgres:18` já disponível e Chromium instalado para o Playwright. A inicialização usa portas locais e cria um volume identificado para a tarefa. O arquivo privado temporário contém credenciais sintéticas aleatórias e é removido por `clean`.

Antes de builds e ensaios, execute o `storage-guard.py` conforme a política da raiz. O build de comparação usa as variáveis abaixo.

```sh
NEXT_PUBLIC_API_URL=/api/backend NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false NEXT_TELEMETRY_DISABLED=1 node_modules/.bin/next build --webpack
python3 scripts/performance/entrega-35-lab.py start
python3 scripts/performance/entrega-35-lab.py seed
python3 scripts/performance/entrega-35-seed.py
node scripts/performance/entrega-35-benchmark.cjs candidate
node scripts/performance/entrega-35-recursos.cjs candidate
python3 scripts/performance/entrega-35-bundles.py candidate
node scripts/performance/entrega-35-navegacao.cjs candidate
node scripts/performance/entrega-35-integrada.cjs
python3 scripts/performance/entrega-35-lab.py clean
```

O ensaio de integração encerra e reinicia somente o PostgreSQL identificado do laboratório. A baseline exige checkout ou arquivo do commit aprovado e build equivalente. O ensaio de miniaturas usa `images-unique` e restaura a massa com `images-restore`. O comando `start-web-baseline` espera o build isolado em `/private/tmp/sp35-webbaseline`.

As tabelas são regeneradas com `entrega-35-resumo.py` e `entrega-35-tabelas.py`. A suíte E2E usa a configuração `playwright.entrega-35.config.cjs`, com recuperação habilitada apenas nos mocks locais. A execução adicional com `TEST_PASSWORD_RECOVERY_DISABLED=true` valida a configuração desabilitada.

## Armazenamento e limpeza

A medição inicial registrou 49,97 GB livres. Após a limpeza dos recursos da tarefa, foram medidos 45,88 GB. A meta de 50 GB ficou 4,12 GB acima do espaço disponível. A reserva operacional de 20 GB foi preservada durante os ensaios. A variação total do volume não pode ser atribuída exclusivamente à tarefa.

O cache BuildKit observado ocupava 706,9 MB, abaixo do limite de 3 GB. O laboratório PostgreSQL, seu volume identificado, processos, arquivos privados, cópias de teste e caches temporários foram removidos. As imagens e os volumes de outros projetos foram preservados. Os recursos normais de desenvolvimento do frontend e o build ficaram disponíveis para revisão.

- [Medição inicial](evidencias/entrega-3.5/armazenamento-antes.json)
- [Medição final](evidencias/entrega-3.5/armazenamento-depois.json)
- [Resultados das validações](evidencias/entrega-3.5/validacoes.json)

## Parecer

**GO para a preparação manual da Entrega 3.6.** A candidata preservou os controles de sessão e passou nas validações locais. A regressão de navegação sob rede limitada e a meta de armazenamento pendente devem constar da revisão. A aprovação de publicação permanece separada. Nenhuma atividade da 3.6 foi iniciada.
