# Serviço da Palavra · V14 · Frontend

[Aplicação pública](https://app-servico-da-palavra.vercel.app/login) · [Notas da V14](CHANGELOG.md) · [Operação e homologação](servico-palavra/docs/V14.md) · [Roadmap](servico-palavra/docs/ROADMAP.md) · [Release v14](https://github.com/joaodionizio/servico-palavra-frontend/releases/tag/v14)

A aplicação reúne formações, favoritos e leitura bíblica no mesmo painel. A V14 está publicada. Para usar o serviço, entre com a conta da aplicação ou escolha **Criar conta**. A Vercel não exige identificação no endereço de produção. A recuperação de senha está desligada e o login omite a ação e a legenda enquanto o recurso estiver inativo.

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
