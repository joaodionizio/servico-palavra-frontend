# Entrega 2.4 — Integração e regressão

Story compartilhada `integration/entrega-2.4`. Partida `0568f28` (2.3.5), contendo o calendário até `0bc2353` (2.2.6), sobre main `bb90806`.

- Aceite: `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false` por padrão. O login omite a opção de recuperação e as rotas diretas apresentam indisponibilidade. `true` preserva o fluxo 2.3.5. Backend exige `Email__PasswordReset__Enabled=true` e fila válida para admitir, redefinir ou despachar. Com flag falsa, responde 503 uniforme após controles de segurança.
- Preservar oferta e ação manual de reajuste, confirmação explícita de ambas as escolhas, histórico, datas civis, concorrência e idempotência. Cobrir sessão e calendário com E2E existentes e testar ambas as configurações de recuperação.
- Repetir auditorias, typecheck, lint, build e E2E; usar API simulada e integração local com backend PostgreSQL descartável.
- Dependência e ordem 2.5: sob barreira, backend primeiro com migration aditiva e flag falsa, frontend depois com flag falsa. O frontend anterior não oferece reajuste voluntário e o servidor anterior a 2.2.4 pode mover datas automaticamente. Preservar cookies, HMAC required, CSRF e Data Protection. Consultar `docs/ENTREGA_2_5_RUNBOOK.md` no backend para backup, GO/NO-GO, rollback e pendência independente de e-mail.

## Evidências locais (21/12/2026)

- Main local, `origin/main` e SHA remoto consultado coincidentes. Branch 2.3.5 e stash preservados.
- A auditoria original encontrou GHSA-w3gc-668g-rf8f (cross-spawn), GHSA-rfgr-cjwv-66j6 (semver) e GHSA-3924-r96c-gp9w (minimatch). `npm audit fix --package-lock-only --ignore-scripts` atualizou transitivas dentro das faixas existentes. `npm ci` e auditorias de produção e completas registraram zero vulnerabilidades; `package.json`, Next.js e React preservados.
- Gate `npm run verify` (typecheck, lint, build e 186 E2E com recuperação habilitada para a suíte). Teste adicional com `TEST_PASSWORD_RECOVERY_DISABLED=true npm run test:e2e`, verificando link oculto, páginas diretas sem formulário, limpeza de query/fragmento e ausência de POSTs de senha.
- Ensaio Chromium com frontend de produção local, proxy Next.js, TLS descartável, HMAC `required` e API real sobre PostgreSQL 18.6. A sessão da main permaneceu válida, oferta no dashboard, confirmação de manter sem gravação, ação manual no Plano Bíblico com confirmação de reajuste e preservação do histórico/datas. Ambos os POSTs de recuperação retornaram 503 com flag falsa; o link não apareceu no login. Compatibilidade de sessões antes/depois do corte validada no retorno de código à main sobre schema aditivo, em ambiente isolado.
- Gitleaks v8.30.1 com imagem fixada na CI aprovou o histórico `main..HEAD` e as alterações staged, com rede desativada.
