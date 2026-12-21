# Recuperação de senha e sessões

A story 2.3.4 coordena a emissão de links no backend e a leitura no frontend. O formulário aceita o fragmento novo e a query antiga, limpa a URL atual com replaceState e mantém os dados apenas em memória. O POST usa o contrato JSON existente. Atualizar a página após a limpeza exige reabrir o link.

A rota usa no-referrer e no-store. A tela não inclui analytics ou recursos externos. O primeiro acesso a um link antigo ainda envia a query ao servidor do frontend. O fragmento novo não é enviado na requisição HTTP.

Publicar primeiro este frontend, depois o backend que emite fragmentos. Em rollback, reverter o backend e manter o frontend compatível até expirar a validade de uma hora dos últimos links emitidos. Considerar atrasos do provedor de e-mail antes de reverter o frontend.

Os testes Playwright cobrem links novos e antigos, limpeza da URL, armazenamento, corpo do POST e regressões do calendário. A validação de sessão e a persistência de Data Protection pertencem ao backend.
