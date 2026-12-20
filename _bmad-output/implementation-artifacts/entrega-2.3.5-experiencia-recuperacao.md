# Entrega 2.3.5 — Interface e experiência de recuperação

Status: review

## Plano e aceite

- Reutilizar o layout de autenticação e a política de senha vigente.
- Transferir o e-mail do login apenas em memória e oferecer confirmação genérica com intervalo de cinco minutos.
- Melhorar validação, foco, visibilidade independente e tratamento de falhas sem reenvio automático.
- Preservar links antigos e novos, segurança e contratos JSON.
- Validar com gates completos, Playwright e PostgreSQL descartável com Mailjet simulado.
- Registrar capturas, evidências de enumeração e publicação coordenada. Não criar migrations.

## Verificação

- `npm run verify` aprovado com typecheck, lint, build e 186 E2E.
- Testes de teclado, contraste, estados de erro, espera, cooldown, links e calendário. Capturas desktop e mobile disponíveis na documentação.

Evidências e publicação coordenada em [Experiência de recuperação](../../servico-palavra/docs/PASSWORD_RECOVERY_EXPERIENCE.md).
