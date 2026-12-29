# Etapa 4.2 — Revisão complementar

## Escopo e parecer

A fundação mantém as primitivas React compartilhadas e a integração incremental com os estilos históricos. Os tokens semânticos centralizam superfícies, texto, ações, foco, espaçamento, tipografia e temas. O diálogo mensal utiliza a camada superior nativa, com foco inicial e restauração. A configuração do plano e o formulário administrativo continuam usando seus contratos e validações existentes.

A revisão identificou carregamento excessivo de fontes completas quando caracteres de determinados blocos acionavam o fallback. A correção limita os intervalos dos arquivos completos e amplia o subconjunto latino para símbolos e pontuação. Os arquivos originais permanecem disponíveis para outros sistemas de escrita. Os subconjuntos têm nomes próprios e licença OFL. Não há preload global. O navegador escolhe os pesos 400 e 700 e carrega Lora apenas nas jornadas que a utilizam. A inclinação é sintetizada pelo navegador quando solicitada. Não houve alteração da identidade visual aprovada.

Os estilos históricos ainda coexistem com as primitivas. A migração por jornada reduz o alcance dos seletores novos. A revisão da autenticação e das demais jornadas deve continuar verificando a cascata e os temas. Não foram alterados backend, API, banco, sessão, autorização ou CSRF.

## Medição local

Foram usados builds de produção de 3.8, 4.2 original e 4.2 otimizada, a mesma API simulada, Chromium, larguras 390 e 1440 px e três amostras por combinação de rota, versão e cache. A tabela mostra medianas de bytes transferidos no primeiro acesso. Os números podem variar com a compilação. O resultado inclui documento, recursos e cabeçalhos reportados pelo navegador.

| Rota | 3.8 | 4.2 original | 4.2 otimizada | Redução sobre 4.2 original |
|---|---:|---:|---:|---:|
| Login | 187.291 | 420.692 | 317.421 | 24,5% |
| Configuração do plano | 186.257 | 467.844 | 347.053 | 25,8% |

A transferência de fontes caiu de 232.872 para 129.420 bytes no login e de 281.032 para 160.060 bytes na configuração. As larguras tiveram os mesmos valores medianos de transferência. No cache quente, a configuração otimizada transferiu 2.097 bytes e o login 3.963 bytes. Os resultados completos de LCP, CLS, recursos, cache e requisições estão em [evidências](evidencias/etapa-4.2-desempenho.json). Não houve requisições externas.

O CLS da configuração foi 0,0323 em 390 px e aproximadamente 0,0001 em 1440 px. A latência local não representa conexões móveis limitadas. O custo residual de fontes continua acima da baseline. O script de comparação está em `apps/web/scripts/performance/compare-fonts.cjs` e recebe os caminhos dos três builds isolados e o destino JSON por variáveis de ambiente.

## Gates

Typecheck, lint, build e testes unitários aprovados. A suíte E2E local e a verificação específica de recuperação desabilitada são registradas no relatório de encerramento. A revisão preserva os stashes, as referências anteriores e as evidências. A aprovação da publicação continua pendente.

A suíte Chromium aprovou 218 testes, sem falhas ou tentativas adicionais. A verificação separada de recuperação desabilitada aprovou 1 teste. O lint não apresentou erros e manteve três avisos históricos de imagens. O build de produção usou a API local simulada e a recuperação desabilitada.

**Parecer** GO para consolidar a 4.2 e iniciar a autenticação da 4.3. Os gates não verificam dispositivos físicos nem leitores de tela reais.
