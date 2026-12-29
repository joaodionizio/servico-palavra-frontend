# Entrega 3.3 — Observabilidade geral e resiliência

Status: review. Story compartilhada `ENTREGA-3.3`. Escopo aprovado para execução local em 23/12/2026. Baselines backend `a004659c840a5605f098cbf10db95fc8fb809886` e frontend `9322abdf4f688c53020edcd94727a1c6d3231309`.

## Critérios de aceitação

1. Correlacionar proxy, API e SQL por identificador gerado pelo proxy, com validação de transporte e rotas normalizadas. Preservar os eventos de autenticação existentes, sem dados pessoais ou segredos.
2. Medir latência, tráfego, erros e saturação com limites de volume. Segmentar bootstrap, abertura de conexão e comandos, sem registrar SQL ou parâmetros.
3. Medir chamadas do cliente e proxy e falhas de carregamento/renderização com eventos locais sanitizados. Respeitar cancelamentos, sessão e contratos existentes.
4. Limitar prazos e tentativas de operações seguras, respeitar Retry-After e evitar repetição de escritas. Manter distinção entre manutenção, autorização e indisponibilidade.
5. Validar em PostgreSQL descartável, com testes integrais e ensaios comparáveis. Registrar limitações, custos, orçamento e guia operacional no relatório compartilhado.

Backend disponibiliza correlação e agregados em logs privados. Frontend gera e encaminha IDs no proxy, mantém compatibilidade com API anterior. Integrar backend antes do frontend, mantendo contratos HTTP e rollback independente. Sem migrations novas, publicação, serviços externos ou mudanças visuais. R$ 0.

## Execução final

Typecheck, ESLint, build Next, 206 E2E e o teste separado de recuperação desabilitada aprovados. Proxy n=50 antes e depois, com os percentis e falhas descritos no relatório compartilhado da raiz. A cadeia no browser para upstream usa TLS/HMAC sintético; a execução termina antes do prazo de timeout de 90 s e confirma 504, e uma queda de conexão confirma 503. Leituras de negócio permitem no máximo uma nova tentativa, 10/minuto, 2 concorrentes, apenas para GET conhecido e até 10 s de duração inicial. Escritas nunca repetem por falha de transporte. A exceção existente é a rejeição CSRF explícita antes do processamento, mantida desde 3.2.

O footprint total do build, conteúdo por rota e método estão no relatório consolidado. Nenhuma coleta externa, mudança visual de produto, chamada a dados reais ou mudança de contrato. Três avisos ESLint de imagens já existentes. A causa da perda de sessão histórica permanece sem comprovação. Status review, aguardando revisão e aprovação do resultado.
