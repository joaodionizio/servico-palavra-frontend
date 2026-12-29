# Comparação técnica do V12

A aprovação visual do proprietário encerra a 4.1. O V12 substitui o V05. A auditoria anterior preservou 53 cenários, 212 capturas, 384 páginas e 64 verificações automatizadas de acessibilidade. Essas evidências foram reutilizadas.

O HTML V12 tem SHA-256 `b47854966429b8375dbb64bc79197e52b1f270f49862d1c52b3ce2896555a940` no ZIP e no arquivo enviado separadamente. Foram inspecionadas as 21 jornadas em ambas as composições, mobile e web. As folhas de contato e o inventário de controles estão em `output/etapa-4.2/evidencias/` na raiz compartilhada. O HTML é uma demonstração e inclui estados futuros sem permissão para ativação.

| V12, mobile e web | Rota ou componente real | Comparação e encaminhamento |
|---|---|---|
| Início | `/app`, `/app/dashboard` | Próxima leitura, progresso e formações existem. Composição lateral no desktop e navegação inferior mobile ficam para 4.4. Preservar respostas parciais e falhas. |
| Plano bíblico | `/app/plano-biblico` | Resumo, leituras e progresso existentes. Ações de conclusão, desfazer, histórico e reajuste voluntário precisam permanecer na composição da 4.5. |
| Formações | `/app/formacoes` | Busca, filtros e cartões correspondem. A grade desktop e os filtros móveis serão migrados na 4.6. Preservar paginação e erros. |
| Detalhe da formação | `/app/formacoes/[slug]` | Mídia, materiais, favorito e conclusão existem. Preservar fallbacks e autorização de mídia. Composição na 4.6. |
| Favoritos | `/app/favoritos` | Lista pessoal existente. Preservar isolamento e estados vazio/erro. Cartões na 4.6. |
| Cronograma | `/app/cronograma`, MonthlySchedule | Estrutura desktop de fases e meses já existe. A adaptação móvel e a consulta mensal pertencem à 4.5. A camada do diálogo foi corrigida na 4.2. |
| Configurar plano | `/app/plano-biblico/configurar` | Opções de duração e continuidade correspondem. A seleção foi padronizada na 4.2. Manter limites, conflitos e decisões reais de progresso na 4.5. |
| Perfil | `/app/perfil` | Consulta e edição existentes. O atalho de senha do protótipo não deve habilitar recuperação. Composição na 4.7. |
| Entrar | `/login` | Formulário e sessão existentes. Foto institucional integral e película serão integradas na 4.3. Preservar destinos seguros e CSRF. |
| Cadastro | `/cadastro` | Campos e validações existentes. Foto institucional na 4.3, mantendo política de senha e estados de envio. |
| Esqueci minha senha | `/esqueci-senha` | A aplicação informa indisponibilidade. Não há envio autorizado. Manter bloqueio na 4.3. |
| Redefinir senha | `/redefinir-senha` | A aplicação bloqueia o fluxo e limpa parâmetros. Preservar comportamento na 4.3. |
| Administração de conteúdos | `/admin/conteudos` | Busca, filtros, publicação, edição, exclusão e paginação existentes. Preservar autorização e confirmações na 4.7. |
| Categorias | `/admin/categorias` | Criação, edição, ativação e exclusão existentes. Preservar cor, ordem e conflito de uso na 4.7. |
| Novo conteúdo | `/admin/conteudos/novo` | Campos, origem, categoria e materiais existentes. Rótulos dos materiais corrigidos na 4.2. Composição na 4.7. |
| Editar conteúdo | `/admin/conteudos/[id]/editar` | Reutiliza formulário real. Preservar distinção entre materiais omitidos, vazios e substituídos na 4.7. |
| Leitura de hoje | DailyReadingCard e plano ativo | O cartão real oferece leitura e conclusão no plano. O V12 apresenta uma tela dedicada. Preservar ações e regras na 4.5, sem criar contrato ou rota obrigatória nesta entrega. |
| Plano sem cadastro | `/app/plano-biblico` sem plano | Estado vazio existente e ação de criar. Preservar dados e fluxo na 4.5. |
| Criar plano | `/app/plano-biblico/configurar` sem plano | Mesma configuração com modo de criação. Primitivas de escolha e cabeçalho aplicadas na 4.2. |
| Link de recuperação inválido | `/redefinir-senha` | O protótipo ilustra estado futuro. A aplicação mantém indisponibilidade e limpeza da URL. |
| Redefinição concluída | Sem fluxo público habilitado | Prévia futura sem correspondência operacional autorizada. Preservar bloqueio. |

## Limites e decisões

A navegação inferior do V12 e a navegação lateral serão tratadas na 4.4. O tema escuro não tem 42 composições aprovadas no HTML e recebe validação técnica própria. Os dados, fotos de capas e estados de demonstração do protótipo não substituem dados ou contratos reais. A foto original do grupo foi recebida e sua aplicação em login e cadastro permanece na 4.3.

A matriz da 4.1 continua cobrindo histórico de planos, reajuste por consentimento, falhas de sessão e estados administrativos adicionais. A ausência de uma composição específica no V12 para esses estados exige preservar o comportamento real e registrá-los na entrega da jornada. Não há alteração de API, banco ou autorização.
