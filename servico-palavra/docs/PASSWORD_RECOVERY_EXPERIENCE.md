# Entrega 2.3.5 — Experiência de recuperação

## Fluxo

O link do login transfere o e-mail apenas em memória para a página de recuperação. A confirmação é genérica e orienta a verificar a pasta de spam. O intervalo de cinco minutos é contado após a resposta ou falha e vale na memória da aba. Recarregar a página apaga esse estado local. Os limites persistentes do backend continuam autoritativos.

Uma resposta indeterminada exige nova ação manual após a espera. O formulário de redefinição aceita query antiga e fragmento novo, limpa a URL atual e envia os dados no corpo do POST. Os campos permitem alternar a visibilidade separadamente. A política exibida corresponde à configuração Identity atual. Após confirmação, o usuário segue para o login.

## Capturas

As imagens em [screenshots/entrega-2.3.5](screenshots/entrega-2.3.5/) mostram solicitação, validação, confirmação, link inválido, redefinição e sucesso em desktop e mobile. Foram geradas com dados fictícios e API simulada. O script de reprodução fica em `apps/web/tests/screenshots/recovery.mjs`.

## Suspensão na Entrega 2.4

`NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false` (padrão ausente ou diferente de `true`) omite o link no login e mostra indisponibilidade nas rotas diretas. A flag é incorporada ao build. O backend tem bloqueio próprio em `Email__PasswordReset__Enabled=false`; mantenha ambas desabilitadas na publicação. A ativação futura exige novo build do frontend após validação do backend e transporte.

## Integração

Para a ativação futura de recuperação, primeiro valide o backend habilitado com a UI ainda desabilitada e então publique o frontend habilitado. Para a publicação integrada do calendário 2.5, siga a barreira e a ordem do runbook coordenado. A compatibilidade dos dois formatos de link permite manter o calendário e os contratos existentes. Em rollback, reverter primeiro o backend e conservar o frontend compatível até expirar a validade dos últimos fragmentos. Considerar atrasos do provedor de e-mail.

A remoção de Server-Timing na Entrega 2.3.4 reduz uma exposição observável. As distribuições de timing e as regras de elegibilidade estão registradas na documentação do backend. A validação local não comprova indistinguibilidade em produção.
