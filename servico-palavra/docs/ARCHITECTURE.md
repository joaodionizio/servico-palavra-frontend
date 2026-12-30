# Arquitetura Frontend — Serviço da Palavra V14

A V14 é a versão publicada. Consulte a [homologação e operação](V14.md), o [design system](DESIGN-SYSTEM.md) e a [arquitetura do backend](https://github.com/joaodionizio/servico-palavra-backend/blob/main/docs/ARCHITECTURE.md).

## Visão de componentes

```mermaid
flowchart LR
    N["Navegador · UI responsiva"] --> R["Next.js App Router"]
    R --> C["Componentes, hooks e serviços"]
    C --> H["Cliente HTTP centralizado"]
    H --> P["Proxy de mesma origem"]
    P --> A["API REST · ASP.NET Core"]
    A --> DB[("PostgreSQL")]
```

## Organização do repositório

O app Next.js fica em `servico-palavra/apps/web`. A raiz do checkout oferece scripts que delegam para esse diretório.

```text
servico-palavra/apps/web/
  src/
    app/          # layouts, rotas e integração HTTP do Next.js
    components/   # composição e componentes de interface
    hooks/        # lógica reutilizável de interface
    lib/          # cliente HTTP, sessão e utilitários
    services/     # integração dos fluxos com os contratos da API
    types/        # tipos compartilhados da aplicação
  tests/
    e2e/
    unit/
```

## Sessão e fronteiras de responsabilidade

- Produção usa o proxy `/api/backend` na origem da aplicação web. O encaminhamento à API é feito do lado servidor.
- Em desenvolvimento, a origem é configurável por `NEXT_PUBLIC_API_URL`; use apenas ambiente local descartável.
- O cliente HTTP centralizado em `src/lib/api.ts` envia cookies de sessão e prepara CSRF para operações mutáveis.
- O backend é a autoridade para autenticação, autorização, titularidade, persistência e regras de negócio. O menu e os estados visuais não constituem controles de segurança.
- Após validar a sessão, o frontend carrega os recursos específicos do usuário. Dados privados não devem ser compartilhados por cache público.
- Erros de rede, sessão, manutenção e validação recebem feedback distinto. Uma mutação com resultado incerto não deve ser repetida automaticamente sem reconciliação.
- Os contratos agregados do plano e cronograma possuem fallback por ausência de rota na versão anterior da API; não transformar erros de autorização em fallback.

## Interface e desempenho

A experiência mantém identidade visual institucional, temas claro e escuro, adaptação a dispositivos e indicadores de estado. O sistema visual separa componentes e padrões comuns dos fluxos específicos de cada rota. Imagens responsivas, fontes locais e placeholders com dimensões estáveis apoiam o carregamento. A preferência de movimento reduzido é respeitada.

A [Entrega 3.8](ENTREGA-3.8.md) documenta os contratos e a evolução do carregamento. A [V14](V14.md) registra as amostras hospedadas e os limites: não há série de campo equivalente nem validação física móvel completa.

## Qualidade e entrega

GitHub Actions executa typecheck, lint, testes unitários, builds e Playwright, com verificações distintas para recuperação de senha desabilitada. A Vercel publica a main de produção; previews de desenvolvimento permanecem isolados. A API mantém deploy controlado. Veja [README](../../README.md) para execução e [V14](V14.md) para a versão operacional e a contingência.

## Princípios

- Não acessar o banco diretamente do frontend.
- Preservar a semântica dos contratos e separar apresentação de regras de negócio.
- Manter a hierarquia visual e a acessibilidade durante mudanças.
- Testar isoladamente com dados fictícios; nunca usar dados pessoais em screenshots ou fixtures públicas.
