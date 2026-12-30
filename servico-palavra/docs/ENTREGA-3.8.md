# Entrega 3.8 — Navegação, contratos e preparação visual

Story compartilhada `entrega-3.8-integracao-regressao-final`. O frontend está na branch local `integration/entrega-3.8`, no SHA `33867d2eb75374122c71091a19967133a7e7e28d`. O backend correspondente está em `81877dc8eaf87a9d4678f9d15f209a13b3a8fe54`. Os coletores e documentos da 3.8 foram revisados para encerramento local.

## Contrato e integração

O cliente usa os GETs autenticados de resumo e cronograma do plano bíblico. O resumo conserva os totais e a próxima leitura, inclusive fora dos sete primeiros dias. O cronograma mantém o calendário completo. Quando a rota nova retorna 404 de rota ausente, o cliente utiliza as rotas antigas. Erros de sessão, autorização, limite e indisponibilidade continuam visíveis.

O backend pode ser integrado primeiro para disponibilizar os novos contratos. Na ordem inversa, o fallback mantém a navegação enquanto o backend anterior estiver ativo. A reversão de cada aplicação preserva a compatibilidade dos GETs. A reversão do frontend da 3.7 restaura o comportamento anterior de retry de CSRF e exige revisão de segurança. Nenhuma alteração de schema acompanha a 3.8.

Os critérios de aceitação incluem continuidade e revogação de sessão, isolamento por usuário, resumo e calendário consistentes, navegação acessível em desktop e mobile e recuperação de senha desabilitada. A escrita rejeitada por CSRF exige nova ação explícita. A interface mantém os dados do formulário para a tentativa manual.

## Evidências

O typecheck, o lint e o build de produção passaram com recuperação desabilitada. O lint conserva três avisos de imagens nativas. A suíte Chromium aprovou 208 testes e o cenário adicional de recuperação desabilitada. A integração local real com Next, API e PostgreSQL verificou 503, recuperação manual, logout e revogação.

A comparação intercalada de builds de produção inicial e final consta no [relatório do backend](https://github.com/joaodionizio/servico-palavra-backend/blob/main/docs/ENTREGA-3.8.md) e nos [dados de navegação](https://github.com/joaodionizio/servico-palavra-backend/blob/main/docs/evidencias/entrega-3.8/navegacao-browser.json). Os viewports de 1440×900 e 390×844 não apresentaram overflow horizontal nas páginas medidas. A navegação de dashboard para formações teve amostras mais lentas na versão final, especialmente em mobile. A amostra pequena exige nova medição representativa antes de atribuir causa.

## Recomendações para a Entrega 4

| Área | Orientação técnica |
|---|---|
| Carregamento progressivo | Renderizar a estrutura e o conteúdo independente cedo. Carregar dados pessoais após validação de sessão e manter placeholders com dimensões estáveis. Preservar reconciliação após escritas. |
| Espera e cold start | Manter mensagens de conexão e demora, com indicação acessível de estado. Oferecer tentativa manual após erro e impedir duplicação de escritas. Medir a duração de ponta a ponta antes de ajustar os limiares. |
| Navegação responsiva | Validar menus, foco, retorno e áreas de toque em larguras estreitas e desktop. Preservar a antecipação por intenção sem compartilhar dados personalizados em cache. |
| Estabilidade visual | Reservar espaço para capas e cartões, evitar deslocamentos na troca de estados e observar CLS por jornada. Verificar especialmente dashboard, plano e detalhe. |
| Hierarquia | Priorizar próxima leitura, progresso e ações principais. Validar estados vazios, históricos e erros com a mesma atenção aos estados preenchidos. |
| Componentes | Medir renderizações e trabalho de JavaScript antes de introduzir memoização. Manter limites claros entre componentes de servidor e cliente. |
| JavaScript e imagens | Registrar bytes transferidos por rota com cache frio e quente. Definir orçamento após medir a baseline. Avaliar dimensões, formatos, carregamento e custo de otimização das imagens dentro da infraestrutura gratuita. |
| Acessibilidade | Testar teclado, foco visível, nomes acessíveis, anúncios de estado, contraste e movimento reduzido. Complementar os testes automatizados com navegação manual. |
| Temas | Validar contraste e legibilidade dos temas claro e escuro em estados normais, de foco, erro e espera. Preservar a preferência do usuário e evitar mudança visual durante a hidratação. |

Os documentos existentes em `_bmad-output/implementation-artifacts`, incluindo design system, responsividade, interação e acessibilidade, permanecem preservados. A implementação do redesign requer uma etapa própria.

## Parecer

**Etapa 3 encerrada tecnicamente no ambiente local**, após revisão dos arquivos da 3.8 e dos SHAs de referência. A revisão preservou as evidências de validação existentes; não houve nova execução de suítes ou benchmarks. Nenhuma publicação ou integração em `main` foi realizada.

A revisão conferiu o escopo dos arquivos novos, os registros de validação e os SHAs das duas branches. A busca complementar por padrões de credenciais e caminhos pessoais nos arquivos novos não encontrou ocorrências. O resultado anterior do Gitleaks consta no registro de validações do backend. O seletor de cronograma do coletor de navegação foi corrigido para corresponder ao título da página; as medições registradas são as da execução anterior à revisão.

## Riscos residuais

- Cold start dos provedores gratuitos: comportamento hospedado depende de validação em janela autorizada.
- Variações de latência do dashboard: a amostra local não permite concluir comportamento sob carga real.
- Navegação mobile sob redes limitadas: medir jornadas e prefetch na validação integrada.
- Transferência integral do cronograma: preservar contrato e medir custo antes de propor paginação.
- Recuperação de senha desabilitada: manter bloqueio e avaliar eventual ativação em decisão própria.

O [planejamento da Etapa 4](ETAPA-4-PLANEJAMENTO.md) aguarda direção visual do proprietário. A publicação das Etapas 3 e 4 será conjunta, após aprovação final.
