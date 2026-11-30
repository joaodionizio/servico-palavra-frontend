# Entrega 1.5.3 — Versão candidata

Os dois repositórios usam `integration/security-hardening` com PRs em draft para `main`. A aceitação da candidata exige CI verde nos SHAs publicados, sem acionar produção. A implantação e a ativação de `required` dependem de validação hospedada isolada e autorização separada.

## Correções e critérios

- [PR #1](https://github.com/joaodionizio/servico-palavra-frontend/pull/1) (`a535d14`) e [PR #2](https://github.com/joaodionizio/servico-palavra-frontend/pull/2) (`63973e5`) integradas em `60599b4`. Preservam rotas internas permitidas, parâmetros e fragmentos, autorização administrativa e consistência de sessão, perfil e CSRF.
- O proxy same-origin assina a identidade fornecida pela Vercel (`20c7aeb`, integrado em `5b6f3dd`). A autenticação mantém o contrato HTTP e o formulário inclui as melhorias de `c74167b`. O patch `ec41aee` atualiza Next.js e eslint-config-next para 16.4.5 e corrige o grafo de minimatch. ESLint 9.39.5 permanece como limitação da cadeia de desenvolvimento.
- Baseline `dc21af784823` com 140 E2E Chromium, typecheck, lint, build e auditorias npm sem advisories. A CI executa a suíte completa em loopback, audita produção e a árvore com dependências de desenvolvimento a partir de severidade moderada e usa Gitleaks com saída redigida nos commits da PR.

## Integração e rollback

1. Atualizar primeiro o backend em `optional`. Configurar HTTPS, `TRUSTED_CLIENT_IDENTITY_SOURCE=vercel`, `VERCEL=1` fornecido pela plataforma e `TRUSTED_CLIENT_IDENTITY_KEY` de 32 bytes em hexadecimal, exclusiva por ambiente e compartilhada somente com o backend correspondente.
2. Validar sessão, cookies, CSRF, consumidores diretos, cotas e `Retry-After` a partir de duas redes reais em ambiente hospedado isolado, incluindo `required` e cold start. A CI usa API simulada em loopback. Um deploy de Preview automático pode ser acompanhado pelo status do build.
3. Para rollback, recolocar o backend em `optional` antes de desativar a assinatura ou reverter o frontend. Se necessário, reverter a imagem do backend depois, preservando PostgreSQL, certificado e chaves de Data Protection. A ordem, a medição de latência e memória no Render e o custo adicional zero fazem parte do aceite operacional.
