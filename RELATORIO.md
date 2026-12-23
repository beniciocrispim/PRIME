# PRIME 2.0.0 | Relatório de entrega

**23 de dezembro de 2026 · Banco conectado e testes reais executados. Homologação pública pendente.**

Continuação da base PRIME 1.0. Foram mantidos o catálogo, as duas fichas originais, os demais modelos, a identidade visual, os recursos de registro e as chaves de persistência. O ZIP é o pacote inicial para o desenvolvedor. A aplicação final deve ser acessada pela URL da Vercel.

**Decisão de lançamento**  
A prévia conectada pode ser implantada. Não declarar lançamento público aprovado nesta etapa. O projeto PRIME (roajvrqssxckykuvbbnq) foi localizado e recebeu oito migrações. Os projetos do Milhas em Dia ficaram intactos. O banco foi testado com contas fictícias e verificado vazio após a limpeza. Não houve deploy da aplicação. Faltam domínio e ensaios de ponta a ponta, além do processo de maioridade, identificação pública e e-mail de suporte. O responsável se identificou como o próprio criador, sem autorizar a publicação de seus dados pessoais. Consulte BANCO-PRIME.md.

## O que foi testado

| Ensaio | Resultado observado | Limite do ensaio |
| --- | --- | --- |
| Banco remoto | 28 tabelas com RLS, bucket privado, quatro tabelas na publicação Realtime e oito migrações | Banco exclusivo PRIME, sem usuários reais |
| Auth remoto | Três contas sintéticas confirmadas, login normal, senha incorreta rejeitada, getUser e renovação de sessão | Confirmação inicial por fixture de QA em SQL, não por entrega de e-mail; recuperação por e-mail pendente |
| Isolamento remoto | Perfil protegido antes de autorização social, cofre, revisão concorrente, amizade, mensagens, recibo, avisos, evento, story, grupo e mídia privada entre A/B/C | Cobertura dos fluxos centrais, não de todas as combinações de permissões |
| Realtime remoto | Cliente B assinou a publicação e recebeu mensagem inserida por A | Dois clientes SDK independentes, não dois aparelhos físicos |
| Exclusão remota | Exclusão de B conservou perfil e cofre de A; vínculo e mensagem removidos. Remoção dos objetos e dos demais usuários confirmada | 28 tabelas PRIME, Auth e bucket ficaram vazios |
| Build atualizado | Build conectado com chave publicável e revisão local sem conexão. 24 testes locais passaram após a migração 008 | Vercel ainda não publicada |
| Instalação limpa | ZIP extraído em outra pasta, npm ci, 24 testes aprovados, zero falhas e build de prévia concluído | Node 24.24.0, npm 11.21.3. Build com URL e chave de teste inertes |
| Migração anterior | O teste instalou a base 001, gravou dados e aplicou atualizar-v1.sql. Os três titulares conservaram JSON e revisão. A e B conservaram vínculo e mensagem. As fotos de perfil de teste continuaram disponíveis | PostgreSQL local PGlite. O esquema auth e os metadados de Storage foram reproduzidos em memória |
| Privacidade | A, B e C sob papéis de banco diferentes por identidade. Verificações de leitura e escrita, amizade, bloqueio, área protegida, stories, eventos, mensagens, perfis, mídia, mural, gestão e permissões | Ensaio local complementado pelos testes reais acima, ainda sem dois dispositivos físicos |
| Exclusão | Remoção do usuário B eliminou seus vínculos. A conservou o perfil, o conteúdo do treino e as três linhas de séries de teste | O ensaio remoto adicional removeu os objetos privados e verificou a preservação do cofre de A |
| Treinos | Catálogo com 219 nomes distintos e dez fichas. Percurso pelas séries dos dez modelos. Checagem das metas, repouso, revisões, cargas, tempo, importação e proteção das notas pessoais | Nomes distintos não comprovam distinção biomecânica |
| Comunicação | No navegador local, Alex aceitou o convite de Lia e a confirmação apareceu para ambos. Teste de story com publicação e abertura, avisos e acesso ao chat | Pessoas fictícias no mesmo navegador. O fluxo de três clientes SDK reais foi testado separadamente |
| Interface | Chrome em desktop e em quadros de 320, 390 e 440 px. O relógio longo foi corrigido e verificado novamente a 320 px. A busca por supino encontrou três fichas e treze exercícios | Não equivale a teste físico no iOS ou Android |
| Registro na interface | Retomada de 12,5 kg × 15. Na série com meta 12, preenchimento de 15 kg × 11. Cronômetro em 01:30. Pular descanso abriu a série seguinte com a referência correta. Pausa persistiu após reabertura | Prévia local |
| Importação | Duas linhas reconhecidas e abertas no editor como leg press horizontal 3 × 12 e cadeira flexora 4 × 8 a 12 | Formato estruturado, sem interpretar áudio ou texto livre |
| PWA | Ícones, manifesto, ação de atualização, fallback offline e exclusão de API, imagens privadas e POST do cache verificados em teste do worker | Não foi instalada pelo ícone do sistema operacional |
| Engenharia | ESLint para referências e erros básicos, npm audit com zero vulnerabilidades reportadas, sintaxe das funções, bloqueio do build de produção sem evidências e reprodução idêntica do HTML e do SQL | Não substitui auditoria de segurança ou teste de carga |

A validação encontrou e corrigiu a leitura do grupo pelo criador no mesmo INSERT com retorno. A política corrigida faz parte da migração 004. Também foram corrigidos o relógio estreito e a contagem de séries de trabalho por músculo. Os exemplos de avaliação ficam fora do build conectado.

## Cobertura dos 72 pedidos

**Local** significa que existe um fluxo utilizável sem serviço remoto. **Integrado** significa que há implementação no cliente e no banco ou servidor, com validação externa pendente. **Parcial** identifica limites específicos. **Desligado** e **Pendente** indicam que não se deve anunciar a função como disponível em produção.

| Item | Estado | Resultado ou limite |
| --- | --- | --- |
| 1 | Local | Tema escuro, verde-lima, fontes locais e arte muscular preservados |
| 2 | Local | Perfil inicial recolhe objetivo, experiência, frequência e equipamento |
| 3 | Local | Início ou retomada em um toque pelo cartão do dia |
| 4 | Local | Início, Treinos, Comunidade, Chat e Perfil no rodapé. Evolução no cartão semanal. Agenda no cabeçalho |
| 5 | Integrado | Sino, contadores e central com filtros |
| 6 | Integrado | Pesquisa em fichas, biblioteca e pessoas visíveis segundo RLS |
| 7 | Parcial | Carregamento, vazio, atualização e erro nos fluxos principais. Sem auditoria exaustiva de cada combinação |
| 8 | Parcial | Foco, rótulos, contraste e alvos ampliados. Falta revisão completa com leitores de tela e dispositivos reais |
| 9 | Local | Verificação de telas principais em três larguras móveis e desktop |
| 10 | Local | Treino do dia, semana, agenda, evolução e atalhos |
| 11 | Local | Uma série por vez, contagem, anterior, próximo, descanso de 90 s e pular |
| 12 | Local | Repetições realizadas começam vazias. Rascunhos legados sem confirmação mantêm a meta como referência |
| 13 | Local | Carga, reps, RIR opcional de 0 a 10 e nota privada |
| 14 | Local | Aquecimento identificado e editável. Comparação de trabalho exclui aquecimentos. Resumo bruto inclui tudo que foi feito |
| 15 | Local | Tipo total, par, por lado ou unilateral. Registros sem tipo ficam separados. Pares e carga por lado multiplicam por dois. Reps por lado também abrangem os dois lados |
| 16 | Local | Identidade inclui variante, aparelho, tipo de carga e lados. Ajuste em campo privado |
| 17 | Local | Referência da série anterior e da última sessão comparável |
| 18 | Desligado | Regra opcional e explicável de duas sessões com metas e RIR. Exige revisão profissional |
| 19 | Local | Troca por biblioteca preserva a linha original e indica a substituição |
| 20 | Local | Pausar, retomar, corrigir no resumo e guardar localmente. Sincronização real precisa de rede |
| 21 | Local | Descanso por exercício e por série ativa. Som e vibração independentes sujeitos ao aparelho |
| 22 | Local | Volume por região, dias, gráfico de evolução e recordes por variante |
| 23 | Local | Comparação móvel de 7 e 30 dias, calendário, CSV e JSON |
| 24 | Local | Criar, duplicar, ordenar e revisar antes de salvar uma importação no formato nome 3x10 ou nome 4x8 a 12 |
| 25 | Local | Filtros por região, equipamento, objetivo e favoritos |
| 26 | Parcial | Detecta nomes repetidos sem apagar nomes anteriores. Variações parecidas permanecem separadas para revisão |
| 27 | Parcial | Ilustração regional esquemática com ajustes por variante. Músculos secundários descritos em famílias de movimento. Faltam mapas individualizados e revisão dos 219 |
| 28 | Parcial | Orientações por família e opções da mesma região. Sem vídeos, imagens de execução inventadas ou alegação de validação profissional |
| 29 | Desligado | Dez modelos organizados por duração estimada, nível, objetivo e ambiente. Conteúdo geral depende de revisão |
| 30 | Parcial | Favoritos, cadastro próprio e alternativas por região. Correspondência com equipamentos usa nomes e precisa de validação |
| 31 | Integrado | Entidades estáveis para cidade, UF e unidade. Texto legado preservado, sem associação automática ambígua |
| 32 | Integrado | Solicitação pelo suporte, revisão humana e chaves normalizadas para evitar duplicatas |
| 33 | Integrado | Lista de equipamentos por unidade. Só moderação publica correções |
| 34 | Integrado | Usar unidade privada e entrar no mural são decisões separadas |
| 35 | Integrado | Evento privado com ficha, parceiro, data, hora, unidade ou local e duração |
| 36 | Integrado | Convite em dupla, aceite, recusa e cancelamento. Grupos têm mural próprio, sem evento simultâneo para vários convidados |
| 37 | Integrado | Agenda individual, rotina semanal, conflito e arquivo de calendário. O aviso de 15 minutos requer importação |
| 38 | Integrado | Alterações pedem nova confirmação. A atualização é verificada pela versão do evento |
| 39 | Integrado | Cada pessoa inicia sua cópia da ficha e o registro fica na própria conta |
| 40 | Integrado | Confirmação de conclusão opcional e revogável, só para a dupla. Não mostra cargas |
| 41 | Integrado | Desafio semanal de dias distintos. Cada membro vê o próprio progresso |
| 42 | Integrado | Grupos privados por convite, mural e ficha. Convites de grupo aparecem na lista de grupos |
| 43 | Integrado | Feed com foto, texto e ficha. Filtros de amigos e comunidade geral. Comunidades de unidade têm mural separado |
| 44 | Integrado | Prazo de leitura de 24 h, amigos ou destinatário individual. Remoção de mídia órfã depende do agendador |
| 45 | Integrado | Foto compacta, bio, interesses e conquista opcional autodeclarada |
| 46 | Integrado | Links de post, evento e ficha enviada no chat usam login e permissões. Compartilhar texto fora do app cria uma cópia sem controle posterior |
| 47 | Integrado | Conversas privadas entre amigos, pesquisa por pessoa e avisos não lidos |
| 48 | Integrado | Realtime recebido pelo SDK em rede real e recibo persistido. Atualização periódica como fallback. Validação em aparelhos pendente |
| 49 | Integrado | Mensagens, amizade, curtidas, comentários e convites de treino |
| 50 | Desligado | Push opcional por VAPID. Avisos internos independentes |
| 51 | Desligado | Dez dicas gerais com fontes OMS e CDC. Até revisão, a versão conectada só dá acesso às fontes |
| 52 | Integrado | Bloquear, silenciar, denunciar, analisar no painel e registrar resposta. Medidas administrativas dependem do operador |
| 53 | Concluído | PRIME dedicado conectado, migrações instaladas e dados de QA removidos. Milhas em Dia intacto |
| 54 | Integrado | Supabase Auth, cadastro, confirmação de e-mail configurável, recuperação e encerramento. Login e renovação testados no PRIME real. SMTP, cadastro e recuperação por e-mail ainda não testados |
| 55 | Parcial | RLS em 28 tabelas e políticas do bucket. Ensaios locais e remotos de A, B e C. Falta matriz exaustiva e validação nos aparelhos |
| 56 | Integrado | Conta privada, cargas privadas e fotos de evolução isoladas. Compartilhamento por escolha |
| 57 | Parcial | Modo protegido no banco até verificação de maioridade. Sem provedor automático ou fluxo homologado de autorização para menores |
| 58 | Integrado | Projeção por sessão e série, eventos, unidades, avisos e conteúdo. O cofre versionado ainda é a origem das gravações de treino |
| 59 | Integrado | Oito migrações incrementais, ensaio local e instruções de backup e reversão. Restauração de produção por testar |
| 60 | Parcial | Mesclagem com base comum por ID e campos de registros. Colisões na mesma série ou mudanças estruturais pedem escolha. Cópia de ambas antes da decisão |
| 61 | Parcial | Pendências de treino e preferências persistem em localStorage com revisão e reenvio. Rede exigida para chat, mídia e convites. Quota, limpeza do navegador e múltiplas abas offline limitam a garantia |
| 62 | Integrado | JPEG comprimido, limite de tamanho, bucket privado, URLs curtas. Avatar legado guardado na linha de perfil |
| 63 | Parcial | Validações SQL, política de autor, limites nas principais inserções, cabeçalhos e funções de servidor. Falta teste de abuso, volume e limites dos provedores |
| 64 | Parcial | Exclusão própria, exportação de perfil, treinos e registros sociais próprios, download separado de fotos privadas, termos e chamados. Faltam contato, retenção e análise jurídica. Não é exportação integral de todos os dados dos provedores |
| 65 | Parcial | Manifesto, cache restrito, aviso de atualização e restauração local. Falta lançamento por ícone em aparelho real |
| 66 | Parcial | Configuração com URL e chave publicável preenchidas, rotas, cabeçalhos, logs e barreira de produção. Domínio, HTTPS e ambientes reais da Vercel pendentes |
| 67 | Parcial | Regressão local e teste externo com três contas, sessão, Realtime e exclusão. Duas máquinas e atualização da PWA por executar |
| 68 | Integrado | Permissões separadas no servidor. Treino, chat, grupos e agenda não exigem assinatura |
| 69 | Desligado | Relatório de 90 dias e blocos de planejamento sob autorização. Sem cobrança ou preço publicado |
| 70 | Parcial | Solicitação, verificação humana externa, permissão por unidade, indicadores agregados, mural e desafio. Sem gestão comercial ativada |
| 71 | Desligado | Solicitação de personal e rascunho privado para titular autorizado. Sem venda ou prescrição |
| 72 | Integrado | Indicadores agregados de perfil, ativação, primeiro treino, retorno após 7 dias e convites aceitos. Não mede retenção por coorte nem expõe cargas ao administrador |

## Antes de convidar o pessoal do trabalho

O projeto exclusivo já foi confirmado. Confirme o canal de suporte e a responsabilidade legal. Faça os ensaios reais indicados em LEIA-ME.md, confira os resultados e resolva eventuais falhas. Não marque etapas em release.json sem evidência. O conteúdo profissional e as funções pagas podem continuar desligados. O lançamento do produto social depende de um processo adequado para verificação e proteção dos usuários.
