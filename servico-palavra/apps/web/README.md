# Servico da Palavra Web

[RC V14 · configuração e critérios de aceitação](../../docs/RC-V14.md)

Manter a recuperação desabilitada e separar builds de teste do build com proxy integrado.

Frontend V2 da plataforma **Servico da Palavra — Plataforma de Formacao Biblica e Espiritual**.

Este app e somente frontend. Ele nao cria backend, nao usa Supabase e nao acessa banco direto. A integracao acontece por uma API ASP.NET Core externa.

## Stack

- Next.js com App Router
- React
- TypeScript
- Tailwind CSS
- Playwright
- Deploy na Vercel

## Como rodar

```bash
npm install
npm run dev
```

O app abre em `http://localhost:3000`.

## Variaveis de ambiente

### Desenvolvimento local

Crie um `.env.local` com:

```bash
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Use `http://localhost:5000` para backend local, ou ajuste a porta conforme a configuracao da API.

### Producao na Vercel

Em producao, as chamadas do browser devem permanecer na mesma origem da Vercel para que cookies HttpOnly e CSRF sejam first-party.

Configure:

```bash
NEXT_PUBLIC_API_URL=/api/backend
API_BACKEND_URL=https://servico-palavra-api.onrender.com
```

`API_BACKEND_URL` e somente server-side e nao deve usar prefixo `NEXT_PUBLIC_`.

### Entrega 1.4.1 — Identidade do cliente no proxy

Em um ambiente Vercel validado, configure `TRUSTED_CLIENT_IDENTITY_SOURCE=vercel` e `TRUSTED_CLIENT_IDENTITY_KEY` no servidor. Use 32 bytes aleatórios codificados como 64 dígitos hexadecimais, exclusivos por ambiente e iguais aos do backend correspondente. A função exige `VERCEL=1` das variáveis de sistema, um único IP no `X-Forwarded-For` entregue pela Vercel e uma `API_BACKEND_URL` HTTPS. Sem a fonte configurada, o proxy opera sem assinatura. O navegador continua usando `/api/backend` e os contratos de sessão, cookies e CSRF.

Habilite primeiro a verificação `optional` no backend, depois a assinatura no frontend. Valide o ambiente e confirme os consumidores diretos de autenticação antes de habilitar `required`. Para reverter, retorne o backend a `optional` antes de desligar a assinatura no frontend. Confira a duração efetiva da função sob cold start, inclusive a configuração de Fluid Compute. [Vercel — Cabeçalhos](https://vercel.com/docs/headers/request-headers) · [Vercel — Duração de funções](https://vercel.com/docs/functions/configuring-functions/duration)

Para o teste integrado local, compile o backend em Release, gere o build deste app com `NEXT_PUBLIC_API_URL=/api/backend` e, a partir de `apps/web`, execute `node tests/integration/trusted-client-identity.mjs <caminho-para-ServicoPalavra.Api.dll>`. O teste usa Chromium, OpenSSL, SQLite e uma cadeia TLS em loopback com credenciais geradas durante a execução.
Nao configure `NEXT_PUBLIC_API_URL` diretamente com a URL publica do Render em producao; o client ja faz fallback seguro para `/api/backend`, mas manter a variavel explicita ajuda a evitar configuracao divergente.

O proxy fica em `src/app/api/backend/[...path]/route.ts` e encaminha cookies, CSRF e respostas para a API real.

## Integracao com backend

O client HTTP fica em `src/lib/api.ts`. Em desenvolvimento usa `NEXT_PUBLIC_API_URL`; em producao usa o proxy same-origin `/api/backend`.

Autenticacao esperada:

- backend com ASP.NET Core Identity;
- cookie de sessao HttpOnly;
- cookie Secure em producao;
- CSRF em operacoes de escrita;
- nenhum token de autenticacao ou reset salvo em `localStorage`.

Endpoints principais:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/auth/password/forgot`
- `POST /api/auth/password/reset`
- `GET /api/dashboard/me`
- `GET /api/categorias`
- `GET /api/conteudos`
- `GET /api/conteudos/{slug}`
- `GET /api/favoritos`
- `POST /api/favoritos/{id}`
- `DELETE /api/favoritos/{id}`
- `POST /api/progresso/conteudos/{id}/concluir`
- `DELETE /api/progresso/conteudos/{id}/concluir`
- `GET /api/planos-biblicos/ativo`
- `POST /api/planos-biblicos`
- `POST /api/planos-biblicos/alterar`
- `GET /api/planos-biblicos/{id}/dias`
- `POST /api/planos-biblicos/dias/{diaId}/concluir`
- endpoints administrativos em `/api/admin/*`

### Espera pela autenticação

Login e cadastro aguardam por até 120 s pelos cabeçalhos pendentes que ainda podem
alterar cookies. O logout tem um prazo de coordenação de 10 s. A tentativa expira
se os últimos cabeçalhos forem observados no limite ou depois dele.

Depois da coordenação, a preparação do CSRF para login e cadastro tem orçamento
próprio de 120 s. Uma falha de transporte, resposta sem JSON válido ou HTTP
502, 503 ou 504 pode gerar um único novo GET após 1 s, dentro desse orçamento.
Sair do formulário cancela a intenção até o envio do POST. As requisições
enviadas mantêm seu acompanhamento e escritas com resultado indeterminado não
são repetidas automaticamente.

Esses prazos são do navegador. Cada chamada ao proxy continua sujeita ao limite
da Function na Vercel. A configuração efetiva de Fluid Compute ainda precisa
ser confirmada no projeto.

## Rotas principais

- `/` redireciona para `/login`
- `/login`
- `/cadastro`
- `/esqueci-senha`
- `/redefinir-senha`
- `/app/dashboard`
- `/app/formacoes`
- `/app/formacoes/[slug]`
- `/app/favoritos`
- `/app/plano-biblico`
- `/app/plano-biblico/configurar`
- `/app/cronograma`
- `/app/perfil`
- `/admin/categorias`
- `/admin/conteudos`
- `/admin/conteudos/novo`
- `/admin/conteudos/[id]/editar`

## Quality gate

Na raiz do repositorio:

```bash
npm run verify
```

O CI executa audit de producao, type-check, lint, build e E2E de autenticacao, recuperacao de senha, responsividade, plano adaptativo, acessibilidade e admin.

## Smoke de producao

Depois que a versao estiver publicada:

```bash
PRODUCTION_BASE_URL=https://seu-app.vercel.app npm run smoke:production
```

Esse smoke nao usa credenciais e valida:

- `/login` e `/esqueci-senha`;
- headers de seguranca do frontend;
- proxy `/api/backend`;
- `/health` do backend;
- propagacao do `Server-Timing`;
- endpoint CSRF e cookie encaminhado pelo proxy same-origin.

Login real, reset por e-mail e operacoes administrativas continuam fazendo parte do smoke manual controlado do release, pois dependem de credenciais/SMTP do ambiente.

## Estrutura

```text
src/
  app/
  components/
    admin/
    auth/
    conteudos/
    dashboard/
    layout/
    plano-biblico/
    ui/
  hooks/
  lib/
  services/
  types/
```

## Observacao visual

A V2 preserva a identidade do projeto atual e agora compartilha design tokens, dark mode, estados de loading/erro/sucesso, responsividade e acessibilidade entre area do usuario e admin.
