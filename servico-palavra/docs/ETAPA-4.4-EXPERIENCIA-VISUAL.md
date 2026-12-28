# Etapa 4.4 — experiência visual

Implementação local orientada pelo protótipo V14. A navegação autenticada adapta a barra lateral para uma barra inferior e um menu em telas estreitas. A página inicial e o plano bíblico usam os componentes de leitura, progresso e próximas leituras. O cronograma mantém a consulta por meses e oferece expansão por período no mobile.

Os controles de favorito e conclusão fornecem retorno imediato e reconciliam falhas. A ação Desfazer usa as operações existentes depois de uma gravação confirmada. Os diálogos mantêm foco e retorno ao acionador. As animações respeitam a preferência de movimento reduzido.

A arte da leitura diária é pré-carregada no início e no plano bíblico. O ensaio local comparativo registrou redução do LCP frio após antecipar a solicitação da imagem.

A autenticação conserva a composição visual e os arquivos fotográficos aprovados na 4.3.5. O backend e os contratos de API permanecem inalterados.

## Validação

Executar typecheck, lint, testes unitários, build e Playwright no frontend. A configuração de recuperação desabilitada é validada separadamente com TEST_PASSWORD_RECOVERY_DISABLED=true. O pacote comparativo e os dados brutos são produzidos em output/etapa-4.4 na raiz compartilhada do projeto.

## Pendências

Os resultados físicos do MacBook Air M4 da etapa 4.3.5 permanecem registrados. iPhone 15 Plus e Galaxy A55 dependem de homologação física futura autorizada. Os limites de LCP do fallback WebP em desktop devem ser avaliados com os dados do relatório comparativo. A aprovação independente continua com o proprietário. A Etapa 4.5 não foi iniciada.
