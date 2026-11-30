# Entrega 1.5 — Clareza no formulário de login

Melhoria identificada na validação manual da Entrega 1.4.2. Cadastro, login, dashboard e logout funcionaram no Preview protegido.

- Associar o rótulo visível **Endereço de e-mail** ao campo de login. Usar um exemplo como `voce@exemplo.com` no placeholder.
- Manter `type="email"`. No login, usar `autocomplete="username"` no identificador e `autocomplete="current-password"` na senha. No cadastro, usar `autocomplete="email"` e `autocomplete="new-password"` nos campos correspondentes.
- Preencher o e-mail após cadastro quando o fluxo encaminhar a pessoa ao login. Usar apenas estado transitório do fluxo.
- Usar a mensagem de validação **Informe um endereço de e-mail válido.** e associá-la ao campo.
- Manter a senha fora de armazenamento da aplicação. Evitar armazenamento persistente de dados pessoais só para preencher o formulário.
