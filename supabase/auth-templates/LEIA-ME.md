# E-mails PRIME 2.1

Modelos de autenticação em português, HTML responsivo com estilos inline e links oficiais do Supabase preservados.

No painel exclusivo PRIME, em Authentication > Email Templates, escolha o modelo de confirmação, recuperação, convite, magic link, mudança de e-mail ou reautenticação. Copie o assunto de subjects.json e o conteúdo inteiro do HTML correspondente. Não coloque um endereço de confirmação fixo; preserve a variável ConfirmationURL (ou Token para reautenticação).

A entrega na caixa principal também depende de SMTP, reputação do remetente, SPF, DKIM e DMARC. O HTML não garante que a mensagem saia do spam. Mantenha o provedor e as credenciais atuais; não publique segredos. Teste em consulta de recuperação de uma conta de teste controlada após aplicar os modelos.
