# Serviço da Palavra — Frontend

> Plataforma full-stack de formação bíblica, espiritual e pastoral, com usuários reais e versão V14 em produção.

[**Aplicação pública**](https://app-servico-da-palavra.vercel.app/login) · [**Backend .NET**](https://github.com/joaodionizio/servico-palavra-backend) · [**Release v14**](https://github.com/joaodionizio/servico-palavra-frontend/releases/tag/v14) · [CI](https://github.com/joaodionizio/servico-palavra-frontend/actions)

## Visão do projeto

O Serviço da Palavra reúne acompanhamento formativo e um plano bíblico individual em uma aplicação web responsiva. A V14 modernizou a interface sem substituir a identidade institucional nem interromper a evolução dos contratos existentes. O frontend possui experiência adaptada a celular, tablet e desktop, temas claro e escuro, navegação contextual e estados de carregamento, erro e sucesso.

| Camada | Tecnologia |
|---|---|
| Interface | Next.js 16 · React 19 · TypeScript |
| Estilo | Tailwind CSS 4 |
| Testes | Playwright · Node test runner · axe-core |
| Integração | API REST em ASP.NET Core, proxy de mesma origem |
| Entrega | GitHub Actions · Vercel |

## Funcionalidades

- Autenticação e perfil com sessões mantidas por cookies HttpOnly.
- Dashboard, busca e filtros de formações, materiais, favoritos e progresso.
- Plano bíblico personalizado, calendário adaptativo, cronograma e histórico de leitura.
- Administração de conteúdos e categorias, com autorização validada pela API.
- Layout responsivo, iconografia consistente, microinterações e suporte à preferência de movimento reduzido.

## Engenharia em destaque

- **Integração segura:** proxy de mesma origem mantém a comunicação autenticada no domínio da aplicação; escritas usam antiforgery (CSRF). A API valida autorização e titularidade.
- **Compatibilidade:** o cliente usa os contratos agregados do plano com fallback para versões anteriores da API, permitindo uma transição controlada.
- **Performance:** imagens responsivas em AVIF/WebP, fontes locais e carregamento progressivo. O conteúdo personalizado não é compartilhado em cache público.
- **Qualidade:** verificação de tipos, lint, build, testes unitários e E2E em CI, incluindo a configuração com recuperação de senha desativada.

## Resultados da V14

| Evidência | Resultado registrado |
|---|---|
| Testes em CI | 315 E2E com API simulada + 5 cenários com recuperação desabilitada |
| Login publicado | LCP de 692–832 ms na primeira navegação em três larguras no ensaio de homologação |
| Cronograma | Compatibilidade verificada entre versões do frontend e backend |
| Revisão operacional | Backup cifrado restaurado em PostgreSQL isolado; validação dos dois perfis em produção |

Os tempos de LCP são amostras pontuais de laboratório em ambiente hospedado, não métricas de campo. A homologação física móvel e alguns cenários de escrita em produção permanecem como trabalho futuro. Consulte o [relatório da V14](servico-palavra/docs/V14.md) e o [changelog](CHANGELOG.md).

## Navegação

| Perfil | Percurso | O que conferir |
|---|---|---|
| Visitante | [Login](https://app-servico-da-palavra.vercel.app/login) e [cadastro](https://app-servico-da-palavra.vercel.app/cadastro) | Campos, retorno ao login e foco. Não compartilhar links com dados de autenticação. |
| Usuário | Início → Formações → detalhe → Favoritos | Retomada, filtros, progresso e estado vazio por titular. |
| Usuário | Plano bíblico → Cronograma → Histórico | Datas, capítulos, registro da leitura e planos anteriores. Reajuste exige decisão do titular. |
| Usuário | Perfil e tema | Identidade da sessão, teclado, contraste e preferência visual. |
| Administrador | Admin → Conteúdos ou Categorias | Operações de gestão requerem autorização na API. A visibilidade do menu é apenas uma indicação. |

## Executar em ambiente isolado

Use Node 22 (CI), npm e a API local conforme o [backend](https://github.com/joaodionizio/servico-palavra-backend/tree/v14). Na raiz do checkout:

```bash
npm ci --prefix servico-palavra/apps/web
npm run dev
```

Configure o arquivo local ignorado na pasta da aplicação com base em [.env.example](servico-palavra/apps/web/.env.example). Use apenas origens locais na estação e mantenha o recurso de recuperação desligado. Substitua o endereço remoto de exemplo antes de iniciar. A URL do navegador em produção usa `/api/backend`. A origem real e a assinatura ficam exclusivamente no servidor.

## Como validar

```bash
npm run typecheck
npm run lint
npm --prefix servico-palavra/apps/web run test:unit
npm run build
npm run test:e2e
PRODUCTION_BASE_URL=https://app-servico-da-palavra.vercel.app npm run smoke:production
```

Execute os testes de escrita em loopback descartável. O último comando verifica o domínio publicado, as páginas públicas, os cabeçalhos e o proxy sem cadastro. Consulte os dois perfis de compilação em [verify.yml](.github/workflows/verify.yml). No build otimizado do Next.js 16, a opção de desenvolvimento não ativa a recuperação.

## Arquitetura e entrega

O App Router carrega o documento. O cliente valida a sessão, e o proxy encaminha a requisição HTTPS à API com a identidade de origem assinada. Não compartilhar HTML com dados privados nem repetir uma mutação após timeout sem verificar o resultado. A produção acompanha a main. Rastreamento de branches de Preview desligado. Para publicar, verificar SHA, CI, alias e a página de login em contexto anônimo.

- [Arquitetura](servico-palavra/docs/ARCHITECTURE.md) e [sistema visual](servico-palavra/docs/DESIGN-SYSTEM.md)
- [Integração e medições](servico-palavra/docs/ENTREGA-3.8.md) e [referência anterior à publicação](servico-palavra/docs/RC-V14.md)
- [Entrada web](servico-palavra/apps/web/src/app) e [testes de navegador](servico-palavra/apps/web/tests/e2e)
