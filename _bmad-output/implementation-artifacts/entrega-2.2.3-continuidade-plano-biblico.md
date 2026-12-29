# Entrega 2.2.3 — Continuidade e proteção da alteração do Plano Bíblico

## Contrato e aceite

1. Enviar em `POST /api/planos-biblicos/alterar` o `planoAtivoId` que o formulário carregou. Diante de `409`, atualizar o ativo e exibir aviso. O envio seguinte depende de ação explícita do usuário.
2. Disponibilizar consulta dos planos substituídos pelo histórico existente da API. Usar o cronograma em modo de consulta, com as conclusões retornadas pelo backend e sem controles de progresso.
3. Validar os dois fluxos por E2E e executar `npm run verify`. Reaproveitar os controles e avisos acessíveis em telas pequenas e nos dois temas.

## Ordem de integração

Publicar primeiro o backend que aceita o campo opcional e verifica a precondição sob bloqueio. Depois publicar este cliente. Na reversão conjunta, voltar primeiro ao frontend anterior. O histórico usa as rotas já existentes.

## Verificação local

Estado da story no frontend: em revisão.

- `npm run verify` aprovou typecheck, lint, build e 143 E2E. O lint emitiu os três avisos de `<img>` já registrados nas entregas anteriores.
- Os novos E2E conferem o ID enviado, o aviso, a leitura do novo plano, o segundo envio somente após ação explícita e o cronograma histórico sem controles de progresso.
