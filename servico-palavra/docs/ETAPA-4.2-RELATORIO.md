# Etapa 4.2 — Relatório técnico do Design System

## Parecer

**GO técnico para iniciar a 4.3 após revisão desta entrega.** A fundação está implementada e os testes locais passaram. A 4.3 ainda não foi iniciada. A aprovação final da publicação conjunta das Etapas 3 e 4 permanece pendente.

A 4.1 foi encerrada por aprovação do proprietário. O V12 substitui o V05. A comparação técnica das 21 jornadas em mobile e web está em [ETAPA-4.2-COMPARACAO-V12.md](ETAPA-4.2-COMPARACAO-V12.md). Os estados futuros de recuperação do protótipo permanecem indisponíveis na aplicação.

## Implementação e decisões

- Tokens semânticos em `tokens.css`, com identidade institucional clara e proposta técnica escura. A classe `dark` e a preferência existente foram preservadas.
- Inter e Lora locais em WOFF2, com licença SIL OFL. A conversão preservou mapa de caracteres, métricas e geometria dos glifos. A referência original tinha quatro fontes TTF incorporadas.
- Primitivas Button, LinkButton, IconButton, Field, Input, Card, Badge, PageHeading, Progress, Modal, Loading, EmptyState e StatusNotice documentadas em [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).
- Aplicação representativa na configuração do plano. O diálogo mensal usa a camada superior do navegador e restaura foco. O seletor de material administrativo ganhou rótulos visíveis.
- A migração das jornadas é incremental. A foto institucional recebida será aplicada em login e cadastro na 4.3. A navegação, o cronograma completo e as demais telas seguem nas entregas próprias.
- O backend, os contratos, o banco, as migrations e as regras de segurança não foram alterados. Não há catálogo público de componentes.

## Validação

| Verificação | Resultado |
|---|---|
| Typecheck | Aprovado |
| Lint | 0 erros e 3 avisos preexistentes de imagens |
| Build de produção | Aprovado com API local simulada e recuperação desabilitada |
| Testes unitários | 5 aprovados |
| E2E Chromium | 218 aprovados, 0 falhas, 0 ignorados |
| Recuperação desabilitada | 1 E2E separado aprovado |
| Componentes | 10 cenários de integração nas larguras 320, 390, 768, 1024 e 1440 px, nos dois temas |
| Acessibilidade | 30 análises axe dos componentes presentes nos cenários, sem violações registradas nesse escopo |
| Teclado e movimento | Foco, ciclo de Tab, Escape, retorno de foco e movimento reduzido verificados |
| Zoom | Simulação por zoom CSS de 200% nos campos administrativos |

A primeira execução de regressão detectou uma diferença no ciclo de foco do diálogo nativo. O componente passou a controlar explicitamente as extremidades de Tab. A suíte final passou. Uma análise inicial também encontrou contraste insuficiente nas datas do diálogo, corrigido com o token de texto secundário.

## Evidências

Na raiz compartilhada, `output/etapa-4.2/` reúne os resultados JSON dos testes, as capturas da configuração e do diálogo nos dois temas, as folhas de contato do V12 e o inventário das 42 composições. O script de inspeção bloqueia destinos HTTP externos.

A comparação de desempenho usou dois builds locais de produção, três amostras por combinação de rota, largura, versão e cache, totalizando 48 navegações. Os dados estão em `desempenho.json` e `resumo-desempenho.md`. A medição intermediária com TTF está em `desempenho-ttf.json`.

A conversão reduziu aproximadamente 31% dos bytes de fontes transferidos nos cenários frios examinados. A 4.2 ainda acrescenta cerca de 233 a 282 kB ao primeiro acesso nas duas rotas medidas. No ambiente local, a mediana de CLS ficou até 0,0323 e não houve requisições externas. A latência local não representa redes limitadas. A transferência e a estabilidade devem ser reavaliadas na 4.9.

## Riscos e limites

- O tema escuro é uma proposta técnica. Sua aparência nas jornadas completas permanece sujeita a revisão.
- A acessibilidade automatizada cobre os componentes selecionados. Leitores de tela, zoom real do navegador e dispositivos físicos permanecem para validação integrada.
- O CSS legado de telas ainda não migradas permanece ativo. Contraste de ornamentos e hierarquia específicos de cada tela devem ser tratados nas entregas correspondentes.
- Os testes E2E usam respostas simuladas. Não validam persistência ou desempenho do backend.
- Permanecem os riscos da Etapa 3 relacionados a cold start, latência do dashboard, redes móveis limitadas e transferência integral do cronograma.

## Estado operacional

O frontend permanece na branch `integration/entrega-3.8`, HEAD `3119cc9abc0aec3ee60db3d03d626b88764d46d1`, com alterações locais da 4.2 disponíveis para revisão. O backend permanece limpo na mesma branch, HEAD `b3c40d962b2cffe6cf6ef1b55223d9b41107e32e`. As referências anteriores e os stashes foram preservados.

Não houve commit, push, merge, deploy, acesso à produção ou contratação. Custo adicional de R$ 0. A recuperação de senha permanece desabilitada no build de produção. A suíte histórica de recuperação usa uma opção exclusiva do servidor de desenvolvimento e API simulada.

## Arquivos da entrega

A relação completa de arquivos alterados e novos consta em `output/etapa-4.2/arquivos.txt`, na raiz compartilhada. A documentação do Design System, a comparação V12, este relatório, o roadmap e a story em revisão acompanham os arquivos de implementação e testes.

## Encerramento complementar

A revisão posterior corrigiu o carregamento excessivo de fontes e repetiu os gates necessários. Consulte [Revisão complementar](ETAPA-4.2-REVISAO-COMPLEMENTAR.md) para os resultados e o parecer de consolidação.
