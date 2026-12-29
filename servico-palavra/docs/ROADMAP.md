# Roadmap do frontend — Serviço da Palavra

## V14 publicada · 4.10.6 e 4.11

A [homologação](V14.md) descreve o comportamento em produção. O [changelog](../../CHANGELOG.md) identifica a versão. Os registros de preparação abaixo descrevem a situação em cada revisão histórica.

| Entrega | Resultado |
|---|---|
| 1 e 2 | Segurança, integridade e plano preservados. Recuperação de senha mantida fora da produção. |
| 3 | Contratos, medições e carregamento integrados com a etapa visual. |
| 4.10.5 | Domínio publicado com autenticação própria da aplicação e contingência preservada. |
| 4.10.6 | Sessões de teste renovadas, navegação autenticada e leitura anônima verificadas. Cobertura física parcial. |
| 4.11 | Versões de código identificadas pela tag v14. Revisão de histórico e evidências consolidada nos dois repositórios. |

### Acompanhamento posterior à V14

- Recolher medições comparáveis de campo, manter a meta de LCP frio inferior a 2 s e verificar as rotas pendentes.
- Registrar iPhone 15 Plus e Galaxy A55 reais, leitores de tela, ampliação, rotação e teclado. Validar a próxima manutenção com perfis válidos desde antes do corte.
- Comprovar a rotina diária, a retenção por 30 dias e o tempo de restauração completo com os meios autorizados.
- Manter recuperação de senha sob autorização específica. Concorrência de edição entre administradores depende de decisão de contrato.

## Histórico até a candidata V14

## V2 atual

- Estrutura Next.js com App Router
- Login, cadastro e sessao autenticada por cookie HttpOnly
- Area logada com dashboard, formacoes, favoritos, plano biblico, cronograma e perfil
- Area admin focada em conteudos/formacoes e categorias
- Client HTTP usando `NEXT_PUBLIC_API_URL`, `credentials: include` e CSRF em escritas
- Integracao com API real externa

## Fora do escopo da V2 inicial

- Biblioteca
- Trilhas
- Upload de arquivos
- Admin avancado de usuarios e rankings

## Fora deste repositorio

- Backend ASP.NET Core
- Banco de dados
- Migrations
- Seed
- Upload real de arquivos

## Etapa 4.1 e fundação 4.2

O proprietário aprovou o V12 e encerrou a Etapa 4.1. A comparação das 42 composições e as diferenças funcionais estão em [ETAPA-4.2-COMPARACAO-V12.md](ETAPA-4.2-COMPARACAO-V12.md). A fundação da 4.2 está documentada em [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). A revisão técnica antecede o início da 4.3. A publicação conjunta das Etapas 3 e 4 permanece sujeita à aprovação final.

## Consolidação 4.2 e autenticação 4.3

A fundação 4.2 foi consolidada localmente em `0ef47aae296addc6c75b37a01442faf103c98953`. A [revisão complementar](ETAPA-4.2-REVISAO-COMPLEMENTAR.md) registra as medições e os gates. A [autenticação 4.3](ETAPA-4.3-AUTENTICACAO.md) está em revisão local. A 4.4 permanece pendente.


## Continuidade da Etapa 4

O [planejamento completo](ETAPA-4-PLANEJAMENTO.md) registra escopos, critérios e ordem de integração.

| Etapa | Escopo | Critério de encerramento |
|---|---|---|
| 4.5 | Plano bíblico, cronograma e histórico | Fidelidade das referências, continuidade, datas e diálogos validados localmente. |
| 4.6 | Formações, conteúdos e favoritos | Busca, filtros, retorno, paginação e ações preservados. |
| 4.7 | Perfil e administração | Edição, confirmação, falhas, autorização e semântica dos materiais verificadas. |
| 4.8 | Responsividade, acessibilidade, temas e refinamento | Revisão de larguras, zoom, teclado, leitor de tela, temas e movimento reduzido. |
| 4.9 | Validação integrada das Etapas 3 e 4 | Evidências comparáveis, testes de segurança e regressão, revisão visual e acessibilidade. |
| Auditoria integral pré-publicação | Código e recursos frontend e backend, dependências, desempenho e arquitetura | Achados fundamentados, remoções seguras e testes de regressão. |
| Revisão geral pré-publicação | Segurança, desempenho, arquitetura, funcionalidade, acessibilidade e qualidade visual | Evidências integradas e avaliação fundamentada, com pendências explícitas. |
| 4.10 | Publicação controlada | Autorização explícita, plano de reversão e verificação operacional. |


## Consolidação pré-publicação da V14

Story compartilhada `etapa-4-redesign-experiencia`. O aceite técnico exige preservar cookies HttpOnly, CSRF, isolamento, datas civis, histórico e autorização administrativa. A meta laboratorial é LCP inferior a 2 s por rota e dispositivo. A medição separa cache frio e quente, API sintética e API real local. O desempenho hospedado continua sem homologação.

O frontend mantém a verificação de sessão antes de abrir dados protegidos. A 404 usa destino interno fixo em `/app` e o mesmo controle de acesso. As fontes locais menores mantêm as variantes completas para os demais caracteres. O backend 3.8 permanece compatível com os dois frontends. Não há mudança de endpoint, payload ou schema. A ordem prevista, após autorização, é backend compatível seguido do frontend. A reversão de cada lado é independente e deve manter CSRF e os ativos das versões ainda em uso.

A API pode comprimir o calendário em gzip. O fetch do servidor Next decodifica o corpo e a camada HTTP do framework remove os cabeçalhos de tamanho e codificação. Verificar a compressão no último salto antes de atribuir ao navegador os bytes medidos na API. Preservar o JSON completo e `no-store`.

O build otimizado mantém a recuperação de senha desabilitada. Os cenários que exigem os formulários ativos pertencem ao ambiente isolado de desenvolvimento. A integração local usa uma base nova descartável, manutenção aberta apenas na fixture e nenhuma credencial existente. Relatório e inventário ficam em `output/fechamento/` na raiz compartilhada.

### Consolidação arquitetural da V14

Na story compartilhada `etapa-4-redesign-experiencia`, os documentos protegidos podem iniciar somente o GET de sessão pelo proxy local do mesmo domínio antes da hidratação. A interface continua a exigir validação e o backend aplica a autorização. A criação e a substituição do plano dependem da transação e do bloqueio existentes. O repositório grava a raiz pelo EF e os filhos em conjuntos parametrizados, com SQL específico para PostgreSQL e SQLite. Ao alterar o mapeamento dos filhos, conferir as listas explícitas de colunas nas duas rotinas.

O aceite inclui uma leitura de sessão por entrada normal, integridade de 425 dias e 1.215 vínculos na base de referência, rollback no último vínculo inválido e continuidade do histórico. Não há mudança pública nem migração. Após autorização, a ordem prevista continua backend e depois frontend, com reversão independente para cada artefato anterior. Evidências locais em `output/arquitetura-v14/` na raiz compartilhada. A execução hospedada da 4.10 exige autorização própria.
