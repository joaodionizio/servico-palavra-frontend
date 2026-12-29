# Entrega 2.2.6 — Consistência final do Plano Bíblico

## Escopo e dependência

Frontend baseado em `0d05b4e6bf70c2eb5e143cbc843dd6b537046084`, backend baseado em `994b01c38a55c397ab58924207c6e4694e447278`. As rotas voluntárias e seus tokens seguem o contrato da Entrega 2.2.4. O campo aditivo `calendarioAtrasos` no plano ativo e no resumo do dashboard transporta data civil e quantidade de atrasos. Quando o campo está ausente, a oferta continua consultando a situação pela API da 2.2.4. O corte e a recuperação dos pares seguem a proposta `publicacao-coordenada-2.2.1-a-2.2.6.md` do backend.

## Interface e consistência

- A próxima leitura é a primeira pendência por ordem do dia. Dashboard e plano distinguem ausência de leituras de um plano totalmente concluído. A previsão persistida aparece no dashboard, plano, cronograma e histórico. Dias históricos continuam somente para leitura.
- Plano e cronograma confirmam conclusão e desmarcação com mensagens de progresso. Em substituição concorrente, recarregam o ativo. A simulação, o reajuste e a reconciliação usam as datas, o token e o estado do backend.
- O modal exibe a diferença civil entre previsões em dias, para mais, para menos ou sem diferença. Os botões iniciais têm larguras iguais no desktop e ficam empilhados no mobile. A segunda etapa de manutenção usa “Manter meu calendário”. O diálogo, os tokens de estilo e a restauração de foco da entrega anterior foram preservados.
- Com Web Locks, a oferta é única entre abas que compartilham o perfil. Sem Web Locks, o marcador de sessão fica em `sessionStorage` e a oferta é limitada por aba. A decisão explícita continua compartilhada por dia civil, conta e plano em `localStorage`. Se o navegador bloquear armazenamento, a ação manual permanece disponível. Login, cadastro, logout e expiração podem atualizar a sessão da oferta sem aguardar Web Locks. O E2E mantém um lock deliberadamente ocupado por outra aba durante login e logout.

## Medições no navegador

| Cenário com o par candidato | GET adicional de situação | GET adicional de simulação |
| --- | ---: | ---: |
| Sem plano, plano em dia ou concluído | 0 | 0 |
| Primeira oferta com cinco dias de atraso | 0 | 1 |
| Navegação para o plano depois da oferta | 0 | 0 |
| Ação manual | 0 | 1 |

A simulação em trânsito é compartilhada na mesma aba entre dashboard e plano quando pertencem à mesma conta, sessão, data civil e plano. O tratamento de confirmação com resposta perdida ainda faz uma leitura de situação para reconciliar o estado antes de permitir reenvio explícito. A contagem não inclui autenticação, leituras ordinárias da página ou refresh após confirmação.

A validação local cruzou o proxy same-origin e o backend candidato no PostgreSQL 18.6 descartável. Verificou situações sem plano, sem atraso e com exatamente cinco dias de atraso, fechamento sem escrita, manutenção, confirmação, obsolescência por progresso de outra sessão, atualização sem recarregar, consistência após recarga, término, conclusão fora de ordem, desmarcação, mudança de duração, sucessores e histórico. O backend testa as duas ordens da corrida sob bloqueio transacional. O smoke local separado também verificou HMAC em modo `required`, cookies, CSRF e limites.

O corte começa pelo backend sob a barreira de manutenção e termina com frontend e backend validados antes de reabrir o tráfego. A recuperação prioriza o par voluntário 2.2.5 com 2.2.4 ou outro par validado. O frontend atualmente publicado não oferece reajuste manual.

## Verificação local

Estado da story: em revisão.

- `NEXT_PUBLIC_API_URL=/api/backend npm run verify` concluiu typecheck, lint, build e 166 testes E2E. O lint manteve três avisos de imagens preexistentes. Os testes verificaram a interface em 320, 390, 768, 1024 e 1440 px com foco, Escape e restauração de foco, além do tema escuro e movimento reduzido. A integração capturou as três etapas em desktop claro de 1440 × 900 e em mobile escuro de 320 × 650.
- Para rodar novamente a integração local, gere o build para o proxy same-origin e o DLL Release do backend candidato. Execute, em `servico-palavra/apps/web`, o script abaixo com a porta do PostgreSQL isolado e o banco de teste `servico_palavra_calendar_browser_tests`.

```bash
SERVICO_PALAVRA_TEST_POSTGRES_PORT=<porta> node tests/integration/calendar-adjustment.mjs <dll-release> <base-biblica-v2.json> <pasta-capturas>
```
