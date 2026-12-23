# PRIME 2.0.0 | banco configurado e validado

Data: 23/12/2026.

Projeto exclusivo PRIME: roajvrqssxckykuvbbnq.
A configuração de navegador está em prime-public.json. Não há chave secreta, senha ou usuário de teste no ZIP.

## Banco instalado

- Oito migrações SQL aplicadas na ordem correta (prime_001_base a prime_008_hardening). Não execute o SQL agregado novamente neste projeto.
- 28 tabelas PRIME, todas com RLS.
- Bucket prime-media privado, apenas JPEG de até 196608 bytes.
- Publicação Realtime com prime_messages, prime_alerts, prime_events e prime_stories.
- Os projetos do Milhas em Dia não foram alterados.

## Testes reais no projeto PRIME

Os testes utilizaram três identidades sintéticas temporárias, com senha aleatória e endereço reservado example.invalid. A confirmação de e-mail foi preparada diretamente no banco para não enviar mensagens de teste a terceiros. As chamadas de login e os demais testes usaram a chave publicável e sessões de usuário comum, não service_role.

| Ensaio | Resultado |
| --- | --- |
| Login, identidade autenticada, senha incorreta e refresh em A/B/C | Aprovado |
| Conta sem autorização social cria perfil privado, mas não pode listar perfil nem publicar | Aprovado |
| Cofre privado de A inacessível a B e C, troca de revisão e rejeição de revisão antiga | Aprovado |
| Mensagem antes de vínculo rejeitada, aceite somente pelo destinatário, mensagem a amigo, recibo e alerta | Aprovado |
| C não lê vínculo e mensagem de A/B e não envia mensagem a B | Aprovado |
| Convite de treino e story direcionado: B recebe, C não lê | Aprovado |
| Grupo privado, entrada autorizada e mural inacessível a C | Aprovado |
| Envio de JPEG privado via Storage; amigo recebe URL assinada; C não recebe | Aprovado |
| Foto de evolução de A indisponível a B | Aprovado |
| Cliente B assinado no Realtime recebeu mensagem de A | Aprovado |
| Exclusão de B preservou perfil e cofre de A, removeu mensagem do vínculo | Aprovado |
| Remoção dos objetos e de todas as contas fictícias | Aprovado |
| Consulta SQL final | Auth, identidades, 28 tabelas e bucket com zero registros/objetos |
| npm test após migração 008 | 24 aprovados, 0 falhas |
| Build conectado e HTML separado de avaliação | Concluídos |

Os ensaios remotos foram executados por clientes SDK independentes. Não equivalem a instalação da PWA em dois celulares nem à entrega de e-mail real. Não comprovam cobertura exaustiva de cada combinação de política.

## Avisos e dependências de lançamento

- O advisor de segurança identificou proteção contra senhas vazadas desativada. Verifique a disponibilidade no seu plano e a configuração de Auth antes da abertura. [Orientação do Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- O advisor de desempenho levantou otimizações de políticas e índices. O índice de unidade foi instalado. Faça ensaio de carga antes de expandir; índices sem uso em banco vazio não são evidência de erro.
- Ainda falta publicar a prévia na Vercel e configurar o Site URL e URLs de redirecionamento no Supabase, verificar SMTP, cadastro e recuperação em e-mail real.
- Ainda falta concluir testes em dois aparelhos físicos, abertura e atualização pelo ícone PWA, conflitos offline ponta a ponta, backup/restauração e domínio de produção.
- É necessária identificação pública autorizada do responsável, e-mail de suporte e revisão do tratamento de dados e proteção de menores. Não foi criado administrador real nem concedida permissão adulta a ninguém real.
- Push, cobrança, publicação de recomendações gerais não revisadas e área comercial profissional ficam desativados até configuração e validação.
- A proteção de build impede produção pública sem registrar as evidências exigidas. Não preencher os campos por mera conveniência. Os testes já executados estão registrados como observações em release.json, não como aprovação de requisitos ainda parciais.

Para analisar, abra ABRIR-PRIME.html. Para validar a aplicação multiusuário de verdade, siga Caminho rápido em LEIA-ME.md. O projeto está configurado para usar o banco real na publicação de prévia, sem precisar repetir as migrações ou copiar a chave.
