# Etapa 4.7 — Perfil e administração

Story compartilhada de planejamento `etapa-4-redesign-experiencia`. A implementação é local ao frontend. O backend mantém os contratos e controles da entrega 3.8. Não há alteração de schema, migration ou contrato.

## Escopo implementado

- Perfil com cabeçalho e superfícies semânticas V14, leitura e edição adaptáveis, validação, confirmação de sucesso e mensagens de erro acessíveis. A edição permanece disponível após conflito.
- Administração de conteúdos e categorias com superfícies e controles responsivos, filtros, paginação, formulários de criação e edição e confirmação de exclusão em diálogo com foco gerenciado.
- Envios simultâneos são bloqueados na interface. Respostas antigas de consultas não substituem consultas mais recentes. O formulário de edição exige carregamento válido antes de salvar.
- Materiais omitidos em uma edição sem alterações são preservados. Remover todos envia uma lista vazia. Substituir materiais envia a lista editada.
- A autorização administrativa continua no AuthGate e no backend. As operações usam o cliente HTTP e a proteção CSRF existentes. Recuperação de senha permanece desabilitada na configuração real.

## Aceite e validação

A suíte E2E cobre acesso comum bloqueado, larguras de 320 a 1440 px, edição de perfil após conflito, confirmação e cancelamento por teclado, falha de edição e semântica de materiais. As evidências locais estão em `output/etapa-4.7` na raiz compartilhada.

O cliente impede duplicação local de envio e preserva a edição quando recebe conflito. O contrato atual não oferece controle de versão por ETag para impedir toda sobrescrita entre usuários. A proteção concorrente do servidor permanece limitada às garantias do backend existente.

## Integração e reversão

A versão atual e a versão modificada usam os mesmos endpoints e formatos. A reversão do frontend é independente. Nenhuma publicação foi autorizada nesta execução. A homologação física móvel e a revisão visual independente permanecem registradas para validação futura autorizada.

## Estabilidade visual

O diagnóstico local em 768 px identificou mudança de linha das ações do cabeçalho de conteúdos após o carregamento da fonte. A composição em larguras intermediárias reserva uma linha para as ações. O teste de regressão verifica a posição e a nova coleta registrou CLS máximo de 0,00143 para essa rota e largura, com cache frio.
