# Etapa 4.3 — Autenticação

## Escopo

Login e cadastro seguem a composição V12 aprovada. O painel institucional usa a fotografia original dos Sentinelas da Manhã em versões WebP responsivas. A composição mobile apresenta o painel acima do formulário. A composição desktop usa painéis lado a lado e centraliza o conteúdo editorial. O tema escuro mantém as superfícies e os estados semânticos do Design System.

Os campos usam os componentes compartilhados, rótulos visíveis, foco de teclado e mensagens associadas. As ações mostram o estado de espera e impedem submissões duplicadas. A indisponibilidade da recuperação aparece no login e nas rotas diretas. O botão de recuperação permanece desabilitado em produção. A opção histórica de recuperação existe apenas no ambiente de desenvolvimento para os testes isolados anteriores.

Os serviços de autenticação, a coordenação de sessão, o CSRF, as validações de senha, a autorização, os destinos internos seguros e os tratamentos de falha existentes continuam na mesma camada. Não houve alteração de API, banco ou migrations.

## Fotografia e cache

A preparação em `apps/web/scripts/auth/prepare-images.py` conserva a fotografia inteira em cada arquivo. A composição aplica a película e o enquadramento por CSS. As imagens WebP têm nomes derivados do conteúdo, dimensões explícitas e cache imutável de um ano na rota de recursos. A seleção usa `srcset` e `sizes`, com prioridade alta para a fotografia visível. Não há serviço externo de transformação.

| Largura | Dimensões | Bytes |
|---|---:|---:|
| 480 | 480 × 640 | 60.588 |
| 768 | 768 × 1024 | 120.312 |
| 960 | 960 × 1280 | 158.598 |
| 1200 | 1200 × 1600 | 193.248 |

O arquivo original recebido em JPEG tem 275.731 bytes. A versão integral WebP mantém a resolução. A qualidade foi verificada visualmente nas capturas locais. A compressão WebP é com perdas. A fotografia não foi retocada nem recortada nos arquivos.

## Validação visual

Foram examinados login e cadastro em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro. A inspeção levou ao ajuste da posição do emblema, da composição editorial desktop, do enquadramento em tablet e do título de cadastro. As capturas cobrem estado normal, validação, erro de credenciais, indisponibilidade e espera. Há capturas adicionais das rotas de recuperação indisponível.

O protótipo V12 contém as composições claras mobile e web. A galeria identifica essas referências nas dimensões originais e compara os temas e estados implementados. A referência clara normal não representa uma aprovação visual específica dos estados escuros ou de erro. A galeria local está em `output/etapa-4.3/galeria.html`, na raiz compartilhada. As capturas originais ficam em `implementacao/` e `v12/`.

## Validação técnica

- Typecheck e build de produção aprovados com API simulada e recuperação desabilitada.
- Lint sem erros, com três avisos preexistentes de imagens.
- Cinco testes unitários aprovados.
- 240 testes E2E Chromium aprovados. A suíte histórica usa recuperação habilitada somente em desenvolvimento para testar a compatibilidade anterior.
- Um teste separado de recuperação desabilitada aprovado.
- Os novos cenários verificam os dois temas e cinco larguras, ausência de overflow, fotografia, navegação por teclado, validação e CSRF. A análise axe dos 20 cenários visuais não encontrou violações nos critérios automatizados selecionados.

## Riscos e limites

As capturas e testes usam dados demonstrativos e Chromium local. Leitores de tela, navegadores adicionais e redes móveis limitadas permanecem para validação integrada. A fotografia adiciona transferência ao primeiro acesso. A carga depende da largura e da densidade de pixels. A recuperação de senha continua desabilitada.

A publicação conjunta das Etapas 3 e 4 permanece pendente de aprovação final. A Etapa 4.4 não foi iniciada.

## Desempenho comparativo

Foram medidos três builds locais de produção com a mesma API simulada, Chromium em densidade 1, larguras 390 e 1440 px, três amostras por combinação de rota, versão e cache. São 108 navegações. Os números abaixo são medianas de bytes transferidos no primeiro acesso. O tempo local não representa uma rede móvel real.

| Rota | Largura | 3.8 | 4.2 | 4.3 | LCP 4.3 | CLS 4.3 |
|---|---:|---:|---:|---:|---:|---:|
| /login | 390 | 187.291 | 317.421 | 469.034 | 48 ms | 0,0000 |
| /login | 1440 | 187.291 | 317.421 | 567.044 | 44 ms | 0,0000 |
| /cadastro | 390 | 187.117 | 317.242 | 469.024 | 44 ms | 0,0000 |
| /cadastro | 1440 | 187.117 | 317.242 | 567.034 | 44 ms | 0,0000 |
| /app/plano-biblico/configurar | 390 | 186.257 | 347.053 | 346.528 | 80 ms | 0,0323 |
| /app/plano-biblico/configurar | 1440 | 186.257 | 347.053 | 346.528 | 80 ms | 0,0001 |

No login e cadastro, a 4.3 transfere 190.584 bytes de fontes no cache frio. A fotografia selecionada transfere 60.888 bytes em 390 px e 158.898 bytes em 1440 px. No cache quente, o login transfere 4.763 bytes e o cadastro 4.774 bytes. A configuração transfere 2.097 bytes no cache quente. Não houve requisições externas.

A fotografia e os pesos tipográficos necessários à composição V12 aumentam a transferência inicial. O LCP local medido permaneceu entre 44 e 48 ms nas rotas de autenticação. O resultado não prevê o LCP em redes limitadas. Os dados completos estão em [evidências](evidencias/etapa-4.3-desempenho.json). O script `apps/web/scripts/performance/compare-auth.cjs` recebe os caminhos dos builds isolados por variáveis de ambiente.

## Verificações adicionais

O servidor local respondeu ao recurso WebP com `Cache-Control: public, max-age=31536000, immutable`, tipo `image/webp` e a política CSP existente. Em densidade 2, Chromium selecionou 960 px para uma janela de 390 px e 1200 px para 1440 px. O arquivo original recebido tem SHA-256 `171cbc29b46856c872a0325fcab40fae437978d7ad295da2896d7b190d4affa9`.

**Parecer técnico** GO para a revisão do proprietário e início da 4.4 após sua aprovação visual. O resultado automatizado cobre Chromium local e respostas simuladas. A avaliação em dispositivos físicos e redes limitadas permanece pendente.

Os riscos residuais anteriores continuam registrados. Eles incluem cold start dos provedores gratuitos, variações de latência do dashboard, navegação móvel sob redes limitadas e transferência integral do cronograma. A recuperação permanece desabilitada.
