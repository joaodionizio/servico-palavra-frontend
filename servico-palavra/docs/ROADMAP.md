# Roadmap do frontend — Serviço da Palavra

## Estado das etapas

| Etapa | Estado local |
|---|---|
| 1 — Segurança e integridade | Referência das entregas anteriores; preservar proteções. |
| 2 — Plano bíblico adaptativo e recuperação | Plano preservado; recuperação de senha desabilitada. |
| 3 — Desempenho, observabilidade, contratos e arquitetura | Encerrada tecnicamente após revisão da 3.8; publicação pendente. |
| 4 — Responsividade, acessibilidade e experiência visual | Planejamento para aprovação da direção visual; implementação pendente. |

A [proposta da Etapa 4](ETAPA-4-PLANEJAMENTO.md) detalha 4.1 a 4.10. A publicação das Etapas 3 e 4 será conjunta, mediante aprovação final. Ver [Entrega 3.8](ENTREGA-3.8.md) para evidências, riscos e compatibilidade.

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
