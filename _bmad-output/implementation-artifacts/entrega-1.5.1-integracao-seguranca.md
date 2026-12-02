# Entrega 1.5.1 — Integração das correções de segurança

Branch local `integration/security-hardening`, a partir de `1c423f72343040235419ec14f4daa87c2f2af062`. A integração das PRs #1 e #2 está em `60599b4`. A integração do proxy está em `5b6f3dd7d1bcfe3b04e6a1d709ede09582094be8`. O backend correspondente está em `36cc84f36ef5b8e06df6cdbc1764233db1c54554`. O formulário e as evidências estão no checkout local, pendentes de commit.

## Contrato e aceitação

- O navegador usa `/api/backend` na mesma origem. Cookies de sessão e CSRF mantêm `HttpOnly` e `Secure` em HTTPS. A autenticação só redireciona a rotas internas permitidas, preserva query e fragmento e respeita a autorização administrativa.
- A composição preserva o estado da sessão quando o logout falha e descarta respostas antigas de perfil, sessão e CSRF. A espera de recuperação anterior ao POST deve evitar submissão duplicada. O cadastro estabelece a sessão e abre `/app`. Nesse fluxo, o login fica fora do caminho do usuário e seu e-mail permanece fora de parâmetros e armazenamento do formulário.
- O formulário tem rótulo visível, exemplo de e-mail, preenchimento automático semântico e erros em português associados aos campos. O teste de aceitação verifica foco e ausência de POST para entradas inválidas. Os testes de layout cobrem 320 a 1440 px.
- Com assinatura habilitada, somente a identidade de ingresso disponibilizada pela Vercel é usada pelo proxy. A declaração HMAC vincula IP, tempo, nonce, método e alvo. O aceite local usa Chromium, TLS em loopback, Next.js, ASP.NET Core e PostgreSQL 18.6 descartável. Abrange cadastro, login, logout, contas distintas, autorização administrativa, CSRF, `required`, `429` por partição, redirecionamento e cold start simulado.

Typecheck, lint e build aprovados. O lint manteve três avisos preexistentes sobre `<img>`. Os 140 E2E passaram, um a mais que a baseline combinada. Os dois servidores Playwright foram iniciados separadamente em loopback, após a primeira inicialização encerrar com o aviso do Next.js.

## Auditoria de dependências

O lockfile fixa Next.js `16.4.3`. O primeiro build parou com `SecurityFatalError`. O comando foi repetido com o mesmo lockfile e mostrou o aviso ao completar o build. A versão `16.4.5` corrige os sete advisories moderados observados e o npm indicou `16.4.6` em 30/11/2026. [Release oficial 16.4.5](https://github.com/vercel/next.js/releases/tag/v16.4.5)

| Advisory | Faixa afetada da linha 16 | Aplicabilidade na revisão de código |
| --- | --- | --- |
| Cache com `unstable_cache` | 16.3.0–16.4.4 | Sem uso de `unstable_cache` ou `use cache`. [GHSA-mfr8-8qww-v76h](https://github.com/advisories/GHSA-mfr8-8qww-v76h) |
| Cache aninhado | 16.2.0–16.4.4 | Sem funções `use cache` aninhadas. [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8) |
| Cache com argumentos binários | 16.0.0–16.4.4 | Sem uso de `use cache`. [GHSA-rhh4-g77r-r9qj](https://github.com/advisories/GHSA-rhh4-g77r-r9qj) |
| Cache Components | 16.4.0–16.4.4 | Sem `cacheComponents` habilitado. [GHSA-vvgp-ww4w-46vf](https://github.com/advisories/GHSA-vvgp-ww4w-46vf) |
| Cookie HttpOnly no Edge | 16.0.0–16.4.4 | O proxy usa Node.js e a revisão não encontrou rotas com runtime Edge. [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2) |
| Processamento de SVG | 16.0.0–16.4.4 | A aplicação não usa o otimizador nas páginas. O endpoint do framework continua relevante em hospedagem própria. [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2) |
| Respostas entre clientes | 16.0.0–16.4.4 | O proxy reconstrói a resposta e remove cabeçalhos de enquadramento. Revise o caso ao usar hospedagem própria atrás de proxy HTTP/1.1. [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385) |

O npm reportou também `minimatch` no grafo de lint, severidade moderada, na faixa `>=7.0.0 <11.0.1`. São dois pacotes com advisories diretos e oito entradas derivadas no relatório de dependências completo. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)

## Auditoria do repositório público

Foram revisados 259 commits alcançáveis por sete branches e quatro refs de PR, configurações, workflows, documentação e o único artefato ativo, que continha dois manifestos npm. O lockfile do artefato histórico fixa Next.js `16.2.7`. A análise não identificou credencial exposta ou dados de usuários reais nas referências e no artefato acessíveis. Artefatos expirados e dados de execução privados ficam fora da evidência.

## Condições para publicação

1. Validar os patches de segurança das dependências em etapa autorizada e obter CI aprovada para os SHAs que seguirem à publicação.
2. Confirmar ausência de cobranças, orçamento gratuito, duração efetiva da função na Vercel e comportamento após inatividade no Render.
3. Configurar chave exclusiva por ambiente somente nos servidores. Publicar backend em `optional`, habilitar a assinatura no frontend com HTTPS e validar o fluxo durante a convivência entre versões.
4. Antes de ativar `required`, conferir consumidores diretos e validar HTTP hospedado, cookies, CSRF e cotas independentes em duas redes reais. Os endereços sintéticos do teste em loopback cobrem o contrato e as cotas da aplicação.
5. Para rollback, recolocar o backend em `optional` antes de desativar a assinatura ou reverter o frontend. Se necessário, reverter o backend ao SHA anterior após restabelecer a compatibilidade.
