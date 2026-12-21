# Entrega 2.2.1 — Data civil do Plano Bíblico

## Contrato e aceite

1. `POST /api/planos-biblicos` envia nome e duração. O backend calcula `dataInicio` no fuso configurado e continua aceitando a data explícita dos clientes anteriores.
2. A página do Plano Bíblico apresenta a data civil devolvida pela API em `dataInicio`, sem conversão para o fuso do navegador. O cronograma continua apresentando as datas retornadas em `dataPrevista`.
3. O Playwright verifica o payload, a apresentação da data e os fluxos existentes do calendário. `npm run verify` roda typecheck, lint, build e E2E com API simulada.

## Ordem de integração

Publicar primeiro o backend compatível e validar pedidos com e sem data explícita. Depois publicar o frontend que omite a data. Para reverter as duas mudanças, retornar primeiro ao frontend que envia a data.

## Verificação local

- Estado da story no frontend: em revisão.
- O serviço omite a data de criação e a página do plano usa o campo retornado pela API. O novo E2E congela o navegador na virada UTC e confere o payload, a data apresentada e a leitura do cronograma.
- `npm run verify` passou com as versões do lockfile. Typecheck, lint, build e os 141 testes E2E foram aprovados. O lint emitiu três avisos de uso de `<img>` em componentes existentes.

## Próximas subetapas

O contrato proposto está em `_bmad-output/implementation-artifacts/plano-biblico-reajuste-voluntario.md` no backend. Com a API disponível em ambiente isolado, integrar o indicador de atraso ao dashboard e ao Plano Bíblico, o diálogo de oferta, o segundo diálogo de confirmação e a ação manual permanente. Compartilhar o fluxo entre as páginas, usando os botões, superfícies e avisos do design system. Validar foco, teclado, cancelamento, atualização da interface e supressão da oferta na mesma sessão e no mesmo dia civil. [Roadmap](https://github.com/joaodionizio/servico-palavra-backend/issues/2)
