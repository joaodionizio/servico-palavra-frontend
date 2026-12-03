# Entrega 2.2.5 — Interface do calendário adaptativo voluntário

Estado no frontend: em revisão.

## Escopo e contrato

- A oferta automática usa o mesmo diálogo no dashboard e no Plano Bíblico. A ação manual fica no plano ativo e também funciona depois de manter as datas atuais ou fechar a oferta.
- O serviço de calendário consome `GET /api/planos-biblicos/{id}/calendario/atrasos` e `GET /api/planos-biblicos/{id}/calendario/simulacao`. Mostra o atraso, a data civil e as previsões da API. A primeira etapa apresenta as opções e a segunda confirma a intenção. Só o ajuste confirmado usa `POST /api/planos-biblicos/{id}/calendario/reajustes`, com `{ "tokenSimulacao": "..." }` e o CSRF do cliente HTTP existente.
- Em caso de `409`, a interface volta à decisão com uma proposta nova quando o plano ainda está ativo. Se o plano foi substituído, a interface descarta a proposta do anterior e recarrega o ativo. Uma falha de transporte durante a confirmação dispara uma leitura do estado e recarrega os dados da tela. O diálogo mostra a previsão persistida e permite reenviar o mesmo token por decisão explícita. O reenvio pode concluir a operação já autorizada ou recuperar o resultado idempotente. Quando a data civil mudou, a interface pede uma nova decisão sobre a proposta nova.
- Após confirmação, a tela aberta busca o dashboard ou o plano com seus dias. Ao navegar entre as telas, a rota de destino consulta novamente seus dados. A confirmação de manter as datas, o fechamento do diálogo e o retorno à decisão dispensam escrita no backend.

## Persistência e limites

- A oferta automática é coordenada com Web Locks no mesmo navegador e fica marcada por conta na sessão do aplicativo. Login, cadastro e logout bem-sucedidos e expiração observada iniciam ou encerram esse marcador. Abas que compartilham a sessão também compartilham o marcador.
- A última decisão fica registrada por conta e plano com a data civil retornada pelo backend. O navegador guarda somente os identificadores, a data e a escolha. Com armazenamento restrito ou sem Web Locks, a ação manual continua disponível e a oferta automática fica suprimida.
- Perfis de navegador, dispositivos e limpeza de dados são independentes. O token pendente fica em memória na aba. Depois de uma recarga completa, a ação manual começa consultando o calendário atual para apresentar nova proposta, sem reaproveitar a confirmação anterior.

## Dependências e integração

- Frontend baseado em `541a61066105508435a96b9c47e662b75b3467b1`. Backend candidato da Entrega 2.2.4 em `994b01c38a55c397ab58924207c6e4694e447278`. O contrato está em `docs/API.md` do backend, na seção de reajuste voluntário.
- A janela de publicação deve colocar o par compatível em serviço de forma coordenada. O frontend depende dos três endpoints e o backend candidato retira o reajuste automático oferecido pelo comportamento anterior. Para rollback, restaure o par anterior de forma coordenada. Datas já confirmadas ficam armazenadas. O backend anterior pode voltar a redistribuir pendências nas operações seguintes.
- O componente `CalendarAdjustment` compartilha o diálogo, os componentes `Button` e `StatusNotice` e os tokens do app. O diálogo nativo mantém o fundo inerte, já inclui a coordenação de foco e alterna as etapas na mesma superfície.

## Validação local

- A baseline passou em typecheck, lint, build e 143 testes E2E.
- `NEXT_PUBLIC_API_URL=/api/backend npm run verify` passou em typecheck, lint, build e 159 testes E2E no Chromium. O lint acusa três avisos de imagens que já existiam na baseline.
- Os novos E2E verificam o diálogo, as duas confirmações, o fechamento sem gravação, a oferta por sessão e entre abas, a preferência por conta, plano e data, o reajuste manual, a sessão expirada, `409`, `429`, falhas de rede, duplo clique, atualização e preservação do histórico. Também cobrem troca de plano ou conta durante a consulta, foco, Escape e larguras de 320, 390, 768, 1024 e 1440 px.

- A integração com o DLL Release da Entrega 2.2.4 passou em desktop (1440 × 900) e mobile (390 × 844), com Chromium, proxy same-origin, TLS em loopback e SQLite descartável. Confirmou o login real, a oferta automática, a manutenção sem gravação, o reajuste manual, a persistência do novo término e a preservação da data de início e das leituras concluídas fora de ordem. As seis capturas vieram dessa execução.

Para reproduzir a integração, gere o DLL Release do backend candidato, compile o frontend com `NEXT_PUBLIC_API_URL=/api/backend` e execute em `servico-palavra/apps/web`:

```bash
node tests/integration/calendar-adjustment.mjs /caminho/ServicoPalavra.Api.dll /caminho/base-biblica-capitulos-com-versiculos.v2.json /caminho/capturas
```
