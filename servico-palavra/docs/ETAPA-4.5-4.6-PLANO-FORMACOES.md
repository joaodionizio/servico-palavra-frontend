# Etapas 4.5 e 4.6 — Plano e formações

## Escopo local

A direção V14 e os contratos existentes foram preservados. A revisão textual da 4.4.1 permanece condicionada à homologação do proprietário. A recuperação de senha continua desabilitada na configuração real.

## Plano bíblico

O resumo apresenta progresso, próxima leitura, data civil e acesso ao plano. O cronograma agrupa os dias recebidos por mês e por períodos de seis meses, incluindo o último mês parcial. A classificação pastoral mantém a precedência histórica dos grupos e reconhece João e Salmos isolados quando não há outro grupo identificado. Os Salmos complementares não mudam a classificação pastoral do período.

O componente reutiliza os padrões de reconhecimento e agrupa dias sem copiar repetidamente os vetores. O histórico continua somente leitura. Conclusão, desfazer, reajuste voluntário, simulação, confirmação e reconciliação de falhas mantêm os serviços existentes.

Os testes usam o gerador C# e a base bíblica versionada em ambiente isolado. Os cenários têm 180, 365, 425 e 730 dias. O cenário de 425 dias reproduz os textos das capturas fornecidas, incluindo 14 meses de 30 dias e um mês de 5 dias. Nenhuma duração é fixada na aplicação.

## Formações e favoritos

A busca e os filtros são aplicados na consulta. A URL da listagem preserva a busca, a categoria, o tipo e a página carregada ao retornar do detalhe. O destino de retorno aceita apenas as listagens internas autorizadas. A versão de cada consulta impede que respostas antigas sobrescrevam resultados recentes. Falhas de paginação mantêm os resultados anteriores e permitem nova tentativa.

As capas reservam espaço proporcional e apresentam arte local quando a imagem falha. O carregamento reserva o espaço da grade. Materiais, ações de favorito e conclusão e seus estados permanecem disponíveis.

## Contratos e reversão

Story local `etapa-4-redesign-experiencia`. O frontend utiliza os contratos existentes de resumo, cronograma, histórico e conteúdos. O backend e o banco não foram alterados. A reversão pode ser feita no frontend, preservando compatibilidade com o backend atual. Não houve publicação.

## Validação

Os testes específicos estão em `pastoral-schedule.spec.ts`, `formation-journey.spec.ts` e `fidelidade-textual.spec.ts`, complementados pelas suítes de calendário, sessão, acessibilidade e responsividade. As evidências e as limitações estão em `output/etapa-4.5-4.6` na raiz compartilhada.
