# Entrega 1.5.2 — Dependências do frontend

Branch local `integration/security-hardening`. Baseline `5b6f3dd7d1bcfe3b04e6a1d709ede09582094be8`. O formulário e seus testes preexistentes foram preservados em `c74167b`. Os manifestos de dependência foram corrigidos em `ec41aee`. O patch backend correspondente é `6fb2198`.

## Contrato e ordem de integração

O patch conserva o contrato do proxy `/api/backend`, os cookies, o CSRF, a identidade assinada e a autorização no backend. O ajuste preexistente do login fica em um commit independente. Uma futura publicação pode atualizar o backend antes do frontend e manter a sequência `optional` → assinatura no frontend → verificação hospedada antes de `required`. A compatibilidade operacional do modo hospedado segue a Entrega 1.4.2.

## Resolução auditada

| Dependência | Antes | Depois |
| --- | --- | --- |
| Next.js e eslint-config-next | 16.4.3 | 16.4.5 |
| ESLint | 10.13.0 | 9.39.5 |
| TypeScript-ESLint | 8.72.1 | 8.74.0 |
| minimatch | 10.2.6 e 3.1.5 | 11.0.9 e 3.1.5 |

O npm audit inicial atribuiu sete advisories moderados de produção ao Next.js: `GHSA-mfr8-8qww-v76h`, `GHSA-vc7v-qv4w-wrv8`, `GHSA-rhh4-g77r-r9qj`, `GHSA-vvgp-ww4w-46vf`, `GHSA-f3mh-rxg3-f5g2`, `GHSA-7qx7-33qx-rqx2` e `GHSA-pc58-hwjq-p385`. Todos estão na correção 16.4.5. [Release oficial](https://github.com/vercel/next.js/releases/tag/v16.4.5)

O advisory de desenvolvimento `GHSA-g3hv-75wg-m249` atingia minimatch 10.2.6 via ESLint diretamente, via ESLint → @eslint/config-array e via eslint-config-next → typescript-eslint → parser/plugins → @typescript-eslint/typescript-estree. O último caminho passou a usar 11.0.9. O ESLint 9.39.5 e os plugins de importação, acessibilidade e React usam a linha 3.1.5, fora da faixa desse advisory. [Advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

O ESLint 10.15.0 foi avaliado com a cadeia já corrigida, mas três plugins de eslint-config-next 16.4.5 ainda declaram suporte até o ESLint 9. A combinação adotada passou em `npm ci --strict-peer-deps` e `npm ls`. A linha 9 encerrou o suporte em agosto de 2026. Esse é um risco residual da ferramenta de desenvolvimento. React 19.2.4 e TypeScript 5.8.3 foram mantidos. [Ciclo de suporte do ESLint](https://eslint.org/version-support/)

## Evidências

- Node 22.23.5 e npm 10.9.9. Instalação limpa e auditorias completa e de produção concluídas com zero vulnerabilidades reportadas pelo npm.
- Typecheck, lint e build aprovados. O lint apontou os três avisos preexistentes sobre `<img>`. O build não emitiu aviso de segurança.
- 140 E2E passaram no Chromium. A integração com Next.js, ASP.NET Core e PostgreSQL 18.6 descartável passou em cadastro, login, logout, CSRF, cookies, HMAC em `required`, acesso direto, cotas, HTTP 429, autorização e cold start simulado.

## Prevenção e publicação

O workflow atual audita produção com limiar `high`. Verificações gratuitas em runners padrão de repositórios públicos podem tornar a auditoria de produção bloqueante a partir de `moderate` e rodar a auditoria completa em um passo próprio para visibilidade das dependências de desenvolvimento. Dependency Review pode bloquear a introdução de dependências vulneráveis no PR. Secret scanning nativo e uma varredura com Gitleaks no intervalo do PR, com valores omitidos nos logs, cobrem a prevenção de segredos. A avaliação não alterou workflows nem configurações remotas. [Dependency Review](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependency-review) · [Secret scanning](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning) · [Gitleaks](https://github.com/gitleaks/gitleaks)

A CI dos novos SHAs, a resolução do suporte do runtime backend e a validação operacional hospedada continuam como pendências antes da publicação.
