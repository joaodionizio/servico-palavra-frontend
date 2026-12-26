# Design System do Serviço da Palavra

A fundação da entrega 4.2 usa o V12 como referência visual clara. A paleta escura é uma proposta técnica validada para contraste nos pares semânticos e sujeita à revisão visual das jornadas. As telas completas serão migradas nas entregas seguintes.

## Fontes de verdade

- `apps/web/src/app/tokens.css` define cores, tipografia, espaçamento, raios, sombras, movimento e camadas.
- `apps/web/src/app/design-system.css` implementa as primitivas e a compatibilidade com estilos legados.
- `apps/web/src/components/ui/` contém as primitivas React.
- `apps/web/public/fonts/` contém Inter e Lora nos pesos 400 e 700 convertidos do pacote V12 para WOFF2 sem reduzir o conjunto de caracteres. A licença e os avisos de copyright estão em `OFL.txt`. As fontes são servidas localmente com `font-display: swap`.
- O tema continua sendo controlado pela classe `dark` no elemento HTML e pela preferência existente. Não há chamada de rede para fontes.

## Uso das primitivas

| Primitiva | Uso e estados |
|---|---|
| Button / LinkButton | Ações primária, secundária, discreta, dourada e destrutiva. `loading` bloqueia nova submissão e informa ocupação. Links mantêm navegação e política de prefetch existente. |
| IconButton | Ações compactas com nome acessível obrigatório e alvo mínimo de 44 px. Usado no recolhimento da navegação. |
| Field / Input | Rótulo visível associado ao controle, ajuda ou erro associado por `aria-describedby`. O controle recebido por Field deve aplicar os atributos fornecidos. |
| Card / Badge | Superfície e indicador textual. A cor complementa a informação do texto. |
| PageHeading | Hierarquia editorial com título, descrição e detalhe opcionais. Aplicado à configuração do plano. |
| Progress | Valor limitado ao intervalo visual de 0 a 100, com nome e valor acessíveis. O cálculo de negócio permanece na origem. |
| Modal | Diálogo nativo na camada superior, fundo inerte, foco inicial, ciclo de Tab, Escape e restauração de foco. Aplicado ao mês do cronograma. |
| Loading / EmptyState / StatusNotice | Espera com anúncio discreto, ausência de dados e avisos de sucesso, erro, informação ou indisponibilidade. Ações de tentativa são fornecidas pela jornada. |

Os controles de escolha usam `ui-choice` e `aria-pressed`. A seleção combina borda, superfície e marcador dourado. O foco visível usa o token `--sp-focus`. Os estados desabilitados devem preservar o rótulo e comunicar o motivo quando necessário.

## Composição

A escala é 4, 8, 12, 16, 20, 24 e 32 px. Campos têm altura mínima de 48 px e controles de ação de 44 px. A composição editorial usa Lora e o corpo usa Inter. A marca pode manter seu tratamento próprio. O espaçamento se adapta ao conteúdo e a navegação conserva composições distintas por largura.

O dourado vivo é reservado a destaque e fundos com texto azul. Texto dourado usa a variante escura para manter legibilidade. O tema escuro define superfícies azuladas e cores de texto próprias. A preferência de movimento reduzido desativa transições e animações globais já existentes.

## Integração incremental

Os estilos históricos de jornadas ainda não migradas permanecem em `globals.css`, `responsive-hardening.css`, `admin-experience.css` e `theme-contrast.css`. Novos componentes devem usar tokens semânticos e as primitivas. A migração de cada jornada deve remover regras locais redundantes quando houver cobertura de regressão. Não há catálogo publicado.

A referência visual não altera contratos, permissões, dados, sessão, CSRF ou regras de negócio. A recuperação de senha permanece desabilitada. O diálogo nativo de reajuste do calendário continua com seu fluxo próprio de confirmação e reconciliação.

## Verificação

`npm run test:unit` verifica pares de contraste e identidade dos tokens. `tests/e2e/design-system.spec.ts` cobre 320, 390, 768, 1024 e 1440 px nos dois temas, movimento reduzido, zoom CSS de 200%, navegação por teclado, contraste automatizado com axe e controles administrativos. A análise automatizada é limitada aos componentes examinados. Zoom do navegador, leitores de tela e dispositivos físicos continuam indicados para a revisão integrada.

## Subconjuntos de fontes

Os tokens priorizam os subconjuntos latinos WOFF2 locais, com fallback para os arquivos completos nos demais intervalos Unicode. Os arquivos derivados usam nomes próprios conforme a licença OFL. O script `apps/web/scripts/fonts/build-latin-subsets.py` reproduz a preparação com fonttools e brotli. A seleção por rota e peso é feita pelo navegador. A análise de transferência consta na [revisão complementar](ETAPA-4.2-REVISAO-COMPLEMENTAR.md).
