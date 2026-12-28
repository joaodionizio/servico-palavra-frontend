# Etapa 4 — Proposta de redesign do Serviço da Palavra

**Estado local:** identidade V14 preservada. As Etapas 4.5 e 4.6 têm evidências locais de plano e formações. A 4.7 cobre perfil e administração. Consulte o relatório de encerramento local para os resultados e limites. A homologação física móvel permanece pendente de autorização. As direções abaixo são o histórico do planejamento. Consulte [comparação V12](ETAPA-4.2-COMPARACAO-V12.md) e [Design System](DESIGN-SYSTEM.md).

**Story de planejamento:** `etapa-4-redesign-experiencia`

**Dependência:** encerramento local da Entrega 3.8. A publicação das Etapas 3 e 4 será conjunta, após aprovação final.

**Custo adicional previsto:** R$ 0.

## Objetivo e limites

Reorganizar toda a experiência com qualidade visual premium, clareza e continuidade entre jornadas. Preservar a identidade católica, o nome, a marca, a paleta azul e amarelo e os temas existentes. Preservar funcionalidades, regras de negócio, dados históricos e permissões. Recuperação de senha permanece desabilitada. Nenhuma mudança de API, banco ou infraestrutura faz parte desta proposta.

A composição parte do celular: conteúdo e ação principal primeiro, controles legíveis e navegação simples. No desktop, propor navegação lateral, coluna principal com largura de leitura controlada e áreas auxiliares quando houver informação útil. Definir a transição entre composições pelo espaço disponível e pelo conteúdo, evitando apenas ampliar cartões móveis.

### Decisões com o proprietário

1. Aprovar princípios de direção: tom editorial, densidade, uso do azul e dourado, tipografia de leitura e presença de elementos católicos.
2. Comparar propostas de composição em telas representativas: entrada, dashboard, plano e detalhe de formação. Registrar escolha e ajustes para tema claro e escuro.
3. Aprovar protótipos navegáveis com estados de erro, espera e vazio em celular e desktop. Só então autorizar a implementação por entregas.
4. Registrar critérios de aceite, limites de escopo e orçamento de desempenho antes de iniciar código. Mudanças de identidade ou de regras exigem decisão própria.

### Direções para comparação

| Direção | Composição proposta | Ponto a avaliar |
|---|---|---|
| A — Editorial bíblica | Títulos com serifa de sistema, corpo sem serifa, azul como base e dourado em ações e detalhes. Referências discretas à Bíblia aberta e à cruz na ornamentação. | Priorizar leitura prolongada e hierarquia; validar legibilidade e uso contido dos símbolos. |
| B — Santuário | Superfícies claras com molduras delicadas inspiradas em vitrais, ritmo simétrico e azul profundo nos destaques. | Validar se os ornamentos preservam contraste e não competem com o conteúdo no celular. |
| C — Formação cotidiana | Superfícies mais compactas, tipografia de sistema e ênfase na próxima ação, com marca e detalhes católicos nas áreas de identidade. | Validar se a densidade mantém a atmosfera de oração e estudo. |

A direção A é a primeira candidata para discussão pela prioridade dada à leitura. Todas conservam a paleta e a marca; a escolha depende do proprietário. Avaliar os mesmos estados e conteúdos nos dois temas antes de decidir.

### Composição a prototipar

- **Celular:** cabeçalho compacto, menu acessível, próxima ação no início da página e seções em sequência. Exibir detalhes sob demanda quando isso ajudar a leitura.
- **Desktop:** navegação lateral com destinos persistentes, coluna principal com largura de leitura limitada e coluna de apoio para progresso e atalhos quando houver conteúdo. Em telas de leitura, reservar espaço à leitura e reduzir a área de apoio.
- **Estados:** apresentar carregamento com espaço reservado, ausência de dados, falha recuperável e sessão indisponível nos protótipos. Incluir textos longos e tema escuro na comparação.

## Sequência proposta

### 4.1 — Auditoria visual e consolidação dos protótipos

- Inventariar rotas, componentes, estilos, imagens e artefatos existentes em `_bmad-output/implementation-artifacts`. Revisar as jornadas públicas, autenticadas e administrativas nos dois temas.
- Mapear inconsistências, hierarquia, contraste, navegação, conteúdo longo e estados de falha. Registrar capturas locais com dados sintéticos e uma matriz de telas por largura.
- Produzir alternativas de direção e protótipos para decisão do proprietário, incluindo composição móvel e desktop. Registrar decisões e pendências.
- **Aceite:** inventário rastreável, protótipos com estados críticos e direção aprovada pelo proprietário. Esta é a primeira condição para implementar.

### 4.2 — Design System e componentes compartilhados

- Consolidar tokens semânticos de cor, tipografia, espaçamento, bordas, elevação, foco e movimento sobre a base CSS existente. Documentar pares de contraste nos dois temas.
- Padronizar botões, links, campos, mensagens, cartões, cabeçalhos, navegação, diálogos e placeholders. Definir exemplos de estados e regras de uso.
- Migrar gradualmente, mantendo estilos antigos nas áreas ainda não migradas. Preferir recursos nativos e dependências existentes.
- **Aceite:** catálogo revisável, componentes com foco e estados acessíveis, sem alterações de contratos ou regressão de hidratação e preferência de tema.

### 4.3 — Autenticação

- Revisar entrada e cadastro, mensagens de validação, espera de conexão, sessão indeterminada e falha de CSRF. Manter ação manual para repetir escritas após falha e preservar os dados do formulário.
- Desenhar a composição de marca para telas amplas e a sequência curta de formulário no celular. Manter recuperação desabilitada e acesso direto bloqueado.
- **Aceite:** teclado, preenchimento automático, mensagens anunciadas e foco previsível; preservar revogação, cookies, autorização e proteção CSRF.

### 4.4 — Dashboard e navegação

- Destacar próxima leitura, progresso e acesso às jornadas. No desktop, distribuir informação principal e apoio por prioridade; no celular, ordenar por tarefa e reduzir ornamentos.
- Revisar menu, navegação por intenção, tema e saída. Manter o carregamento progressivo, os dados pessoais após validação de sessão e os espaços reservados.
- **Aceite:** destino ativo identificável, menu operável por teclado e toque, foco restaurado e ausência de deslocamentos visuais relevantes. Medir a navegação para formações sob rede limitada.

### 4.5 — Plano Bíblico, cronograma e histórico

- Organizar resumo, próxima leitura, progresso, configuração, ajuste voluntário, atrasos, calendário completo e consulta histórica. No desktop, usar espaço para leitura e comparação; no celular, privilegiar sequência e detalhes sob demanda.
- Preservar datas civis, leituras concluídas, continuidade, isolamento e tratamento de concorrência. Manter resumo e cronograma com os contratos atuais e a contingência para rotas antigas.
- **Aceite:** estados ativo, sem plano, histórico, atrasos, simulação e confirmação legíveis; diálogos contêm foco e restauram a posição. Escrita incerta exige reconciliação explícita.

### 4.6 — Formações, conteúdos e favoritos

- Revisar listagem, filtros, paginação, detalhe, materiais e favoritos. Definir proporções de capas e espaços reservados; compor grades conforme largura e legibilidade.
- Preservar filtros e retorno de navegação quando suportados, autorização e operações existentes. Tratar ausência de imagem, títulos extensos, erro e lista vazia.
- **Aceite:** jornadas de busca, abertura, retorno e favorito preservadas, com teclado, toque e sem deslocamento causado por imagens.

### 4.7 — Perfil e administração

- Organizar dados de perfil, edição, confirmação e erros. Revisar administração de conteúdos e categorias, criação, edição e materiais.
- Usar formulários e tabelas adaptáveis, com ações destrutivas claras e confirmação adequada. Preservar validação, autorização administrativa e semântica de materiais omitidos, vazios e substituídos.
- **Aceite:** usuário comum não acessa administração; alterações concorrentes e falhas mantêm o estado recuperável; operações e permissões existentes continuam válidas.

### 4.8 — Responsividade, acessibilidade, temas e refinamento

- Revisar 320, 390, 768, 1024 e 1440 px, zoom de 200%, textos longos e orientação. Verificar ausência de rolagem horizontal indevida e sobreposição.
- Usar [WCAG 2.2](https://www.w3.org/TR/WCAG22/) nível AA como meta de revisão: contraste, foco visível, ordem de leitura, nomes, mensagens de estado e tamanho dos alvos. Fazer revisão manual com teclado e leitor de tela, além das verificações automatizadas disponíveis.
- Validar tema claro e escuro, preferência antes da hidratação, movimento reduzido e uso sem hover. Refinar transições sem bloquear ações.
- **Aceite:** pendências de acessibilidade registradas e resolvidas antes da aprovação; nenhum fluxo essencial depende de cor, gesto ou animação.

### 4.9 — Validação integrada das Etapas 3 e 4

- Comparar com a baseline local da 3.8 em ambiente isolado, com dados sintéticos e versões identificadas. Medir jornadas em cache frio e quente, desktop e celular, inclusive rede limitada; registrar p50/p95, bytes, chamadas HTTP, LCP e CLS. Separar tempo da API, SQL e navegador quando disponível.
- Propor com base na medição inicial orçamentos por rota e limites de regressão antes da implementação. Repetir apenas cenários afetados ou resultados inconclusivos com amostras justificadas.
- Validar autenticação, revogação, CSRF, 401/403/429/503, isolamento, histórico, contingência de contratos e recuperação desabilitada. Reaproveitar testes existentes e acrescentar regressões específicas.
- **Aceite:** revisão visual do proprietário, revisão de acessibilidade, evidências locais comparáveis e gates pertinentes aprovados. Verificar espaço antes e depois de builds e ambientes conforme a política de armazenamento.

### Auditoria integral pré-publicação

Após concluir as implementações restantes e antes da publicação, auditar integralmente frontend e backend. Registrar a story compartilhada, o inventário e as dependências de cada remoção.

- Identificar código morto ou inalcançável, componentes, funções, classes, métodos e dependências sem uso. Verificar rotas por convenção, reflexão, configuração, scripts e demais referências indiretas.
- Revisar duplicações, recursos, imagens, fontes, estilos obsoletos, resíduos de versões e do redesign, configurações e scripts abandonados.
- Medir requisições, renderizações, consultas e processamento antes de corrigir gargalos. Revisar arquitetura, manutenção e organização nos dois repositórios.
- Preservar funcionalidades temporariamente desabilitadas, inclusive a recuperação de senha. Fundamentar cada remoção com análise estática, dinâmica e testes de regressão. Alterações de contrato ou schema dependem de autorização específica.
- **Aceite:** inventário rastreável de achados e decisões, correções autorizadas verificadas, testes relevantes aprovados e pendências justificadas. Preservar compatibilidade e reversão independente.

### Revisão geral pré-publicação

Após o saneamento, revisar todas as etapas anteriores quanto a segurança, desempenho, arquitetura, funcionalidade, acessibilidade e qualidade visual. Reunir evidências de ambos os repositórios e a matriz de pendências. A meta é 100/100 conforme os pesos aprovados, com pontuação fundamentada em evidências e homologação. Registrar limites e critérios não atendidos.

**Aceite:** revisão integrada documentada, regressões resolvidas e gates pertinentes aprovados. Homologação física móvel e avaliação independente permanecem exigências de validação futura autorizada.

### 4.10 — Publicação controlada

[RC V14](RC-V14.md) em preparação local. Publicação, integração remota e mudanças de infraestrutura continuam bloqueadas.

- Preparar inventário de versões, ordem de integração, plano de reversão por aplicação e critérios de interrupção. Manter compatibilidade com clientes antigos; nenhuma migration prevista.
- A publicação das Etapas 3 e 4 será conjunta e depende de autorização final explícita. Preferir backend compatível primeiro, seguido do frontend; conferir configuração de proxy confiável e proteção de sessão antes da janela autorizada.
- **Aceite:** plano revisado, validações locais e CI da versão candidata aprovadas quando houver publicação autorizada, verificação operacional e rollback documentados. Nenhuma ação em produção nesta fase de planejamento.

## Contrato e integração entre repositórios

O frontend concentra a implementação visual. O backend mantém os contratos e proteções da 3.8; alterações de API ou schema exigem story compartilhada e aprovação separada. O resumo e o cronograma mantêm fallback para rota ausente, sem ocultar 401, 403, 429 ou 503. A reversão isolada do frontend deve preservar a segurança de sessão e CSRF; versões antigas que repetem escrita automaticamente exigem revisão antes de uso.

Ordem: auditoria e aprovação visual → componentes → jornadas → refinamento → validação integrada → auditoria integral pré-publicação → revisão geral → autorização de publicação conjunta. Cada entrega terá critérios e evidências próprios. Não compartilhar respostas pessoais em cache nem ampliar prefetch sem medir impacto.

## Riscos e recursos

Cold start dos provedores gratuitos, latência variável do dashboard, navegação móvel em redes limitadas e transferência integral do cronograma seguem como riscos. A recuperação de senha permanece desabilitada. Acompanhar as jornadas com a observabilidade existente e revisar os riscos em 4.9. Usar ferramentas e ambientes locais existentes, sem serviços pagos ou contratação. As estimativas de esforço serão definidas após a auditoria e a aprovação dos protótipos.
