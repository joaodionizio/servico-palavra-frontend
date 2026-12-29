# Entrega 3.7 — Integração e experiência de primeiro acesso

Story compartilhada `entrega-3.7-cold-start-infraestrutura`. Branch local `feat/entrega-3.7-cold-start-infraestrutura`. A revisão da 3.6 resultou no commit local `3b98e4d0cf22e74e6794c308b5dbbf97eb5e2e8d`, sobre a baseline `5dc2f53891b7a740c52c3965dbbfe0e6e7a30923`.

## Avaliação

O frontend mantém a identidade visual, os contratos e o comportamento de autenticação. A interface já informa a conexão após 5 s e a demora após 30 s. A preparação de CSRF permite uma nova leitura em falha transitória, dentro do prazo existente. O proxy e o cliente não repetem operações de escrita automaticamente. O cliente invalida o token após um 400 de CSRF inválido e solicita uma nova ação do usuário. A assinatura HMAC é emitida a cada requisição, e sua validade permanece inalterada. A espera anterior à assinatura não consome sua validade.

O ensaio local iniciou três processos Next de produção até a resposta de /login. O p50 foi 241,0 ms e o p95/máximo foi 274,8 ms. O resultado inclui o processo local e o gateway TLS de teste. Uma função hospedada tem comportamento de inicialização e alocação próprio.

O ensaio Chromium iniciou a primeira tentativa com a API indisponível, observou dois 503 de CSRF e aguardou o erro exibido. Após o backend ficar pronto, o usuário simulado tentou novamente. O login com essa espera levou aproximadamente 4.379 ms. O dashboard recarregado levou 98 ms. Foram observados dois POSTs de login bem-sucedidos e um POST de logout. A alteração do security stamp invalidou a sessão e redirecionou ao login. O tempo inclui a espera artificial de 3 s. Os resultados detalhados estão em `docs/evidencias/entrega-3.7/integracao-browser.json` do backend.

## Validação

Build de produção, typecheck e lint concluídos. Os 208 E2E Chromium e o teste de recuperação desabilitada passaram. O lint registrou três avisos preexistentes de uso de img. A auditoria npm informou zero vulnerabilidades. Gitleaks não encontrou credenciais no diff local. O cliente foi ajustado para impedir o reenvio automático de uma escrita após CSRF inválido. O teste de sessão confirma uma única escrita por ação e uma nova obtenção de CSRF na tentativa manual. O script do ensaio permanece disponível.

## Integração e reversão

A otimização do resumo ocorre no backend e preserva o contrato HTTP. Nenhuma mudança de schema ou ordem obrigatória de publicação foi introduzida. A reversão do backend restaura a consulta anterior. A remoção do script de ensaio não afeta a aplicação. O relatório técnico e a matriz de infraestrutura ficam em `docs/ENTREGA-3.7.md` e `docs/ENTREGA-3.7-INFRAESTRUTURA.md` do backend.

**NO-GO para iniciar a 3.8 automaticamente.** A validação local passou, mas o tempo de inicialização sob limite de CPU não melhorou de forma consistente. A revisão e a decisão sobre o risco residual permanecem abertas. Nenhuma publicação ou mudança de infraestrutura foi realizada.
