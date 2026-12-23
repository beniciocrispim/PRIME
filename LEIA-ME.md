# PRIME 2.0.0

**Situação em 23/12/2026**  
**Banco PRIME instalado, conectado e vazio.** Código preparado para prévia conectada e homologação. Produção pública permanece bloqueada até completar os critérios externos de lançamento. Consulte BANCO-PRIME.md para ver as evidências reais e os passos restantes. O relatório de cobertura dos 72 pedidos está em RELATORIO.md.

## Caminho rápido para o próximo passo

1. Extraia este ZIP em uma pasta nova. Abra ABRIR-PRIME.html apenas para ver a interface local.
2. O Supabase PRIME, referência roajvrqssxckykuvbbnq, já tem as oito migrações instaladas, a chave pública está em prime-public.json e o banco está vazio. **Não execute instalar.sql novamente.**
3. Para a prévia conectada, instale Node.js 24, abra o terminal na pasta que contém package.json e rode:

```sh
npx vercel@latest login
npx vercel@latest link
npx vercel@latest deploy
```

Vincule apenas o novo projeto PRIME na Vercel. A primeira publicação de produção pode ser bloqueada pelo checklist. Use a CLI para criar a prévia. Envie a URL da prévia ao desenvolvedor para validar as configurações de Auth e os fluxos restantes. Não precisa enviar nenhuma senha.

4. Quando os testes de lançamento estiverem concluídos, mantenha o mesmo projeto e domínio e publique com `npx vercel@latest deploy --prod`. As pessoas receberão as atualizações pelo mesmo endereço. Não desative a barreira de produção para contornar os testes.

## Para analisar agora

Extraia o ZIP e abra ABRIR-PRIME.html no navegador. Este arquivo único é uma prévia separada com pessoas fictícias. Use Perfil, Trocar perfil de teste para alternar entre Alex e Lia e testar um convite. Publicações e mensagens ficam no dispositivo. O navegador pode limitar a persistência em arquivos locais. Use somente dados fictícios. Não envie esse HTML à Vercel como se fosse a aplicação conectada.

O projeto conectado é a pasta completa com index.html, src, api, public, tools e supabase. O build da Vercel entrega a aplicação e as rotas de servidor. O pacote não contém senhas nem chaves privilegiadas. Inclui somente a URL e a chave publicável do PRIME, destinadas ao navegador. As pessoas que usarem a URL final receberão as próximas versões pelo mesmo endereço.

## 1. Instalação local

Use Node.js 24 e npm. Abra um terminal na pasta que contém package.json.

```sh
npm ci
npm test
npm run revisao
```

Para conectar o ambiente de desenvolvimento, copie .env.example para .env.local. As duas variáveis públicas já estão preenchidas para o PRIME. Se estiver usando um banco isolado de QA, substitua ambas. Rode `npm run dev`. Sem as variáveis, o servidor de desenvolvimento abre a prévia local. O build normal usa o projeto PRIME de prime-public.json por padrão; a revisão local não usa essa conexão. Para compilar a aplicação conectada use `npm run build`. A geração de sw.js faz parte desse comando. O comando `npm run preview` serve a saída estática sem as funções da Vercel. Para testar push ou logs de servidor, use o ambiente Preview da Vercel.

## 2. Supabase exclusivo

**Esta etapa de banco já foi realizada em 23/12/2026.** Os passos 1 a 4 abaixo são referência para recuperação ou instalação em outro projeto, não para repetir no PRIME atual. Os ajustes de Auth (passo 5) dependem de domínio, remetente e caixas de teste.

1. Crie ou libere o projeto PRIME e guarde a senha do banco em local seguro. Confira o nome e a referência. Nunca use os projetos do Milhas em Dia. Para ensaiar testes de atualização, use um projeto de QA descartável separado dos dados reais.
2. No SQL Editor do projeto novo e vazio, rode apenas supabase/instalar.sql, em uma execução. É uma transação única. A versão que já tem o esquema PRIME 1.0 usa apenas supabase/atualizar-v1.sql, após backup. Se já há migrações parciais, inspecione o esquema e aplique somente as migrações ausentes em ordem. Não rode as duas opções nem repita o script agregado. Se houve erro de transação, confirme o rollback e corrija a causa antes de tentar de novo.
3. As oito migrações numeradas em supabase/migrations são a fonte oficial. `npm run sql` regenera os dois arquivos agregados. 001 instala a base, 002 inclui comunicação, 003 separa registros privados, 004 cria unidades e grupos, 005 configura o bucket, 006 valida fichas, 007 isola a galeria, 008 adiciona o índice de academia e restringe a execução direta de uma função de evento do Supabase. A primeira execução pressupõe os schemas auth e storage gerenciados pelo Supabase.
4. Mantenha prime_private fora dos schemas expostos pela Data API. Mantenha RLS ativo em public.prime_* e em storage.objects. Confirme que prime-media é privado, aceita apenas image/jpeg e limita cada arquivo a 196608 bytes. Não adicione política global de leitura. Confira a publicação supabase_realtime para prime_messages, prime_alerts, prime_events e prime_stories. Confira alertas de segurança e desempenho do projeto real antes de promover.
5. Em Authentication, habilite e-mail e senha, confirmação obrigatória de e-mail, novos cadastros e senha mínima de oito caracteres. Desabilite login anônimo. Configure os limites de envio e o SMTP do remetente verificado. Teste a entrega e os links de confirmação e recuperação em caixas reais de teste. Configure Site URL e adicione as URLs HTTPS exatas com barra final nos redirecionamentos autorizados. Não use curingas amplos para projetos que não controla.
6. Em Connect ou Project Settings, copie Project URL e a chave **publishable**. Nunca coloque chave secret, service_role, senha do banco, VAPID privada ou credenciais de teste em variáveis VITE_, no repositório ou no chat.

Verificações no SQL Editor do projeto isolado

```sql
select relname, relrowsecurity from pg_class
where relnamespace='public'::regnamespace and relkind='r'
and relname like 'prime_%' order by relname;
select id,public,file_size_limit,allowed_mime_types
from storage.buckets where id='prime-media';
select tablename from pg_publication_tables
where pubname='supabase_realtime' and tablename like 'prime_%';
```

A primeira consulta deve retornar 28 tabelas com RLS. O editor privilegiado não comprova o acesso de um aluno. Rode também os testes com autenticação normal.

## 3. Vercel

1. Use um novo projeto PRIME, separado dos demais. Na pasta extraída, rode `npx vercel@latest login` e `npx vercel@latest link`. Selecione sua conta e crie ou vincule somente o projeto correto. Verifique .vercel/project.json antes de publicar. Para fluxo por Git, use repositório privado sem arquivos .env e o diretório que contém package.json como raiz.
2. Use Vite, Node 24, instalação `npm ci`, build `npm run build` e saída dist. Mantenha as funções em api e os cabeçalhos em vercel.json. Ative as variáveis de sistema da Vercel para que VERCEL_ENV esteja disponível no build. Configure as variáveis abaixo por ambiente. O PRIME ainda está vazio e pode ser usado na homologação inicial. Antes de aceitar pessoas reais, mantenha ambientes de QA e produção separados. Substitua URL e chave em conjunto para ligar a prévia a outro projeto.
3. Gere uma prévia com `npx vercel@latest deploy`. Use a URL que voltar para configurar as URLs de autenticação. No Windows, PUBLICAR-DEPOIS.cmd chama o utilitário opcional que já usa a URL e a chave pública do PRIME. PRIMEIRO vincule o projeto. O utilitário não grava variáveis persistentes na Vercel.
4. Confirme HTTPS, autenticação, envios, ausência de credenciais no navegador e rotas de servidor no domínio real da prévia. Acompanhe os logs em Runtime Logs. A rota /api/error só registra um código fixo de erro de renderização após autenticar. Não registra textos de usuários.
5. Somente com o roteiro concluído, registre em release.json a referência do projeto de produção e uma identificação breve, verificável e sem dados pessoais das evidências por item. Deixe campos pendentes em branco. A verificação do arquivo é uma barreira operacional, não executa os ensaios por conta própria. O script de build impede a produção na Vercel quando faltam registros obrigatórios ou contato. Conteúdo editorial pode continuar desativado. Quando aprovado, use `npx vercel@latest deploy --prod` na mesma raiz, valide o domínio final e guarde o identificador dessa implantação para reversão.

| Variável | Destino e uso |
| --- | --- |
| VITE_SUPABASE_URL | URL HTTPS sem barra final; valor padrão já configurado em prime-public.json |
| VITE_SUPABASE_PUBLISHABLE_KEY | Chave pública já configurada em prime-public.json; substitua apenas para outro projeto autorizado |
| VITE_CONTROLLER | Identificação pública revisada do responsável |
| VITE_SUPPORT_EMAIL | E-mail de atendimento verificado e autorizado para publicação |
| VITE_CONTENT_REVIEWED | Padrão no. Somente yes depois da revisão profissional registrada |
| PRIME_SUPABASE_URL | Só no servidor. Mesmo banco do ambiente |
| PRIME_SUPABASE_SECRET | Só no servidor. Chave secreta para push e limpeza |
| VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY | Configurar no servidor para avisos opcionais |
| VAPID_CONTACT | Contato de operação no formato mailto:contato@dominio |
| CRON_SECRET | Credencial aleatória forte exclusiva para o agendador de limpeza |

## 4. Pessoas, segurança e administração

O cadastro por e-mail é aberto quando habilitado no Supabase. O modo inicial permite treino, fichas pessoais, agenda individual e suporte. Descoberta, contatos, grupos e envio social ficam fechados para pessoas sem confirmação de maioridade. A proteção também existe no banco. **Ainda não há serviço automático de verificação de idade.** A declaração do usuário no app não altera a permissão. Antes da abertura pública, defina um processo de verificação adequado com responsáveis legais e profissionais de privacidade. Não solicite documentos pelo chat do app. Uma pessoa menor de idade não deve ser marcada como adulta para liberar recursos.

O responsável pode atribuir permissões pelo SQL Editor em ambiente controlado. Os exemplos exigem substituir os marcadores pelo UUID validado em Authentication. Não execute indiscriminadamente. O primeiro comando serve apenas para contas de teste adultas já verificadas ou pessoas efetivamente verificadas pelo processo aprovado.

```sql
insert into public.prime_rights(owner,social_ok)
values ('UUID_ADULTO_VERIFICADO',true)
on conflict(owner) do update set social_ok=excluded.social_ok;

insert into public.prime_rights(owner,moderator)
values ('UUID_MODERADOR_AUTORIZADO',true)
on conflict(owner) do update set moderator=excluded.moderator;

update public.prime_rights set social_ok=false where owner='UUID_A_RESTRINGIR';
```

O moderador acessa Perfil, Moderação e indicadores. Resolva pedidos e denúncias, confirme o endereço e o nome da unidade antes de aprovar. Para editar, use o ID da unidade que acompanha a sugestão e confirme o catálogo inteiro de equipamentos. Para cadastrar, deixe o ID em branco. Ao aceitar representantes de academia, valide vínculo e autorização de comunicação por outro canal, depois associe um titular verificado em prime_managers. A academia só vê dados agregados de engajamento quando há pelo menos dez participantes. Os desafios contam dias, sem divulgar as cargas.

Não há checkout. Plus e rascunhos profissionais só ficam acessíveis por autorização de servidor, respectivamente plus_until e professional. Não ative vendas, anúncios pagos ou prescrição profissional com esse pacote. O preço de R$ 19,90 por mês ou R$ 149,90 por ano é apenas hipótese comercial.

## 5. Notificações e mídia

• O sino, os contadores e a agenda funcionam sem VAPID. O push é opcional. Gere o par uma única vez com `npx web-push generate-vapid-keys` em terminal seguro. Configure o par e o contato na Vercel e refaça a implantação. A pessoa ativa o recurso em Notificações. Teste primeiro plano, segundo plano, revogação e saída. Não envie chave privada ao usuário. As funções entregam avisos genéricos em respostas às ações no app. Não há serviço independente que garanta reenvio se o disparo falhar.

• A agenda exporta compromissos privados .ics com lembrete de 15 minutos. O calendário do celular precisa importar o arquivo. Reagendamentos exigem nova importação. As recorrências semanais pertencem à agenda individual. Os convites em dupla são eventos separados.

• A leitura de story expira em 24 horas. Os registros vencidos são limpos na próxima publicação. A rota GET /api/cleanup usa Authorization com o valor Bearer seguido de espaço e CRON_SECRET. Configure um agendador de servidor, por exemplo uma entrada em crons de vercel.json com path /api/cleanup e schedule "0 5 * * *" após configurar os segredos. A função remove em lotes de até 200 os arquivos órfãos de posts e stories. Não apaga a galeria. Uma URL já assinada pode permanecer utilizável até o seu curto vencimento. A foto do perfil continua como JPEG compacto na linha protegida do perfil para preservar compatibilidade.

## 6. Homologação obrigatória

A primeira rodada real no Supabase PRIME verificou senha, sessão, três contas, perfis protegidos, revisão do cofre, amizade, chat e Realtime, notificação interna, story, agenda, grupo, Storage privado e exclusão. As contas fictícias foram apagadas. BANCO-PRIME.md descreve os resultados. Os passos abaixo completam a validação de ponta a ponta em navegador, aparelhos, e-mail e domínio de implantação.

Use um ambiente de teste sem usuários reais e registre resultados em local privado.

1. Em dois aparelhos, cadastre A e B. Em outro navegador, cadastre C. Confirme os três e-mails, teste senha errada, recuperação, expiração do link, saída e retorno. Verifique o modo protegido antes de conceder acesso apenas a contas adultas de teste. Mantenha as três contas sem funções administrativas.
2. A e B devem se encontrar por opção de visibilidade e aceitar amizade. Desative a descoberta depois. Envie mensagem de A a B, confira recebida, lida e notificações, foto de amigos, story individual, ficha e evento A para B. C deve ficar de fora. Confirme, altere, recuse e cancele um convite. Valide no chat e na agenda. Refaça um convite e mantenha a amizade para a leitura automatizada.
3. Para repetir as verificações de leitura, crie .env.qa local não versionado com as duas variáveis públicas do projeto de QA, PRIME_QA_REF, QA_EMAIL_A, QA_PASSWORD_A, QA_EMAIL_B, QA_PASSWORD_B, QA_EMAIL_C e QA_PASSWORD_C. Execute `npm run test:live`. Ele usa sessões normais e exige os registros da etapa anterior. Não cria contas nem envia mensagens. Remova o arquivo depois. Teste também tentativas de publicação e leitura sem autorização, Storage, remoção de acesso, silenciamento, denúncia e bloqueio no ambiente real.
4. Use o mesmo usuário em dois dispositivos para registrar séries diferentes offline. Reconecte, confira histórico e número de séries. Edite a mesma série nos dois e teste a escolha com download das versões. Não encerre a sessão nem limpe o navegador antes de sincronizar. Confira a cópia local após recarregar.
5. Instale pelo menu do navegador em Android e por Adicionar à Tela de Início no iPhone. Abra pelo ícone, feche, reabra, teste offline, fotos, teclado, áreas seguras e alerta. Faça o ensaio de atualização abaixo e teste remoção de B, verificando que a conta, as fotos pessoais e os treinos de A continuam disponíveis. As relações com B são apagadas por projeto.
6. Com o responsável e assessoria adequada, revise textos, idade, tratamento de dados de saúde, bases legais, prazos, exclusão, backup, incidentes, acessos administrativos e atendimento. Valide o canal fora do app. Registre a revisão de educação física e saúde antes de ligar orientações, modelos gerais e dicas. As fichas trazidas pelo usuário não equivalem a prescrição da equipe.

## 7. Atualizações e reversão

Mantenha o domínio, o projeto Supabase e os IDs das contas estáveis. Faça backup restaurável do Postgres incluindo Auth, cópia dos objetos privados de Storage e registro separado das configurações e segredos. Verifique restauração em ambiente isolado. Um dump de metadados não substitui a cópia dos arquivos. Não inclua backups no ZIP público.

Para ensaiar a atualização, publique a versão anterior em QA, crie duas contas com fotos, amizade, mensagens e sessões. Deixe uma série concluída e outra em andamento. Registre as contagens e exporte os dados. Aplique as migrações novas primeiro e publique o novo cliente no mesmo endereço. Verifique conta, sessão, referências, mídia, privacidade e chat pelo navegador e pelo ícone instalado. Durante a troca de versões, evite escritas de clientes antigos até concluir os testes. A base 1 continua existindo e as novas tabelas de sessões e séries são projeções transacionais do registro original.

Em versões seguintes, aplique apenas os arquivos numerados novos. O navegador recebe a atualização. Quando houver uma versão aguardando, o app oferece atualizar após o fim do treino e da edição. O usuário final não baixa ZIP nem cria outra conta. Conforme o navegador, pode ser necessário reabrir o app.

Em caso de falha, suspenda novas gravações e preserve uma cópia do estado atual. Use a implantação anterior compatível na Vercel e mantenha as políticas de segurança mais restritivas. Se o cliente antigo não respeitar o novo formato, desative as escritas e publique uma correção compatível. Use migração corretiva aditiva. Só restaure dados após testar em ambiente isolado e conciliar as alterações posteriores ao backup. O script SQL não desfaz alterações já confirmadas automaticamente.

## Referências operacionais

- [Supabase Auth e SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase Storage e políticas](https://supabase.com/docs/guides/storage/security/access-control)
- [Vercel CLI](https://vercel.com/docs/cli/deploy)
- [Lei Geral de Proteção de Dados](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
- [Estatuto Digital da Criança e do Adolescente](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm)

A documentação descreve a configuração técnica. A análise jurídica e a revisão profissional permanecem pendentes.

## Publicação inicial do registro privado
O ambiente de produção pode usar VITE_RELEASE_SCOPE=training para liberar cadastro e registro de treino sem habilitar conteúdo editorial não revisado. O RLS mantém a comunidade restrita às contas verificadas; o checklist original permanece pendente e não foi preenchido artificialmente.
