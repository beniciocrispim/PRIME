# PRIME 3.0.0-preview.1 • 24/12/2026

Base verificada no GitHub e no Vercel em 40a14b46a20f76276229e0167da6b2d1dfb9010e. O código anterior corresponde à árvore Git 10910cd180567ac042012a96fd19c339a1f9f52c. A produção continua em https://prime-pearl-eight.vercel.app/. Esta é uma prévia. Os resultados abaixo não justificam uma nota 95 nem a promoção.

## Evidência visual

Capturas do Chromium emulado, com perfis e mídia de teste. A revisão local usa dados sintéticos. Não representa atividade de usuários nem autorização social real.

Entrada e início, antes e depois de cada tela

![Mobile](mobile.webp)

Entrada no computador, antes e depois

![Desktop](desktop.webp)

Feed elegível simulado, editor de story, diário, reprodução de WebM, aparência e tema claro

![Testes de mídia](midia.webp)

## Verificação

| Fluxo | Resultado | Limite da prova |
|---|---|---|
| Produção | Conferido o deploy da 2.1.4 no alias do PRIME e inventário por contagem | Sem acesso ao conteúdo privado |
| Instalação e testes | npm ci isolado, npm test 41/41, build de produção no escopo training, build de revisão | Os critérios de release social permanecem sem evidência |
| Importador C1 | 21 nomes reconhecidos de imediato. 5 linhas pedem confirmação. As sugestões escolhidas no teste produzem 26 exercícios, 5 fichas e descanso separado | Nenhum aparelho ambíguo substituído automaticamente |
| C2 | Aquecimento separado. 2.050 kg e três séries no total, 1.600 kg e duas séries de trabalho | Registros anteriores preservados |
| Entrada | Sem excesso horizontal em 320, 360, 390, 412, 768, 1024 e 1440 px. Botão inteiro até 530 px em 360 × 640 | Emulação, sem Safari ou aparelhos físicos |
| Story e carrossel | Upload local, texto e figurinha, recarga e visualização, ordem e remoção de uma das três fotos | Sem publicação de vídeo para terceiros. Zoom central e cortes são instruções de exibição |
| Curtos | Três arquivos de teste WebM silenciosos de 10 segundos. Após a rolagem, mudou o ID e apenas um vídeo ficou ativo. Pausa verificada | Sem reprodutor testado no iOS. Gravação via câmera nativa depende do aparelho |
| Diário e aparência | IndexedDB separado por titular. Troca de conta sem os itens nem o tema do perfil anterior. Tema claro e cor azul persistiram à recarga | Não é criptografia local. Só usar em dispositivo pessoal. Ao sair da conta os arquivos ficam no navegador. Limpar dados do site apaga a cópia local |
| Política de mídia | PGlite com três contas sintéticas. Privado, pendente, expirado, amizade, bloqueio, anônimo, quota, exclusão e limpeza | Storage físico e transferência entre dispositivos não verificados |
| Validador | Deno check e validação local de JPEG, MP4 e WebM sintéticos. Arquivos corrompidos rejeitados | Não houve execução no ambiente hospedado |
| Chat e conexão | Testes isolados anteriores de políticas continuam passando | Sem moderadores e sem contas de rede identificável na consulta. Sem teste de mensagem livre real |
| Agenda | Teste de URL do Google Agenda com UTC e fuso. Atalhos para horários frequentes | Link de criação exige confirmação no Google. Sem sincronização bidirecional |
| Autenticação, e-mails e push | Não verificados de ponta a ponta nesta prévia | Painel de backup e modelos pediu login |
| Desempenho | JS inicial da revisão 470,71 → 454,38 kB. JS inicial conectado 694,07 → 678,84 kB. Módulos adiados. Sem pré-cache de MP3 | CSS inicial de revisão 70,76 → 76,87 kB. Sem medições de campo ou alegação de redução do total transferido |

## Reprodução

1. Rodar npm ci, npm test, npm run revisao e npm run build. Usar o modo review para testes sem backend. Rodar separadamente as capturas e o teste de arquivos para não ler um PNG ainda sendo criado.
2. Em Feed, tocar Seu story e escolher uma imagem sintética. Adicionar texto, arrastar uma figurinha, salvar, recarregar e abrir o diário. Repetir em Criar com três fotos, mudar a ordem e remover uma. O álbum deve conservar as duas restantes.
3. Em Curtos, importar separadamente três WebM de teste, salvar e deslizar entre itens. Verificar tempo avançando, um único elemento video ativo, mudo inicial e pausa. Em Perfil, testar Aparência, recarregar e trocar de conta.
4. Importar test/fixtures/c1.md e confirmar manualmente as variantes. Conferir C2 em test/review3.test.mjs. Na versão pública usar contas de QA autorizadas e jamais enviar mídias pessoais de QA para outros membros.
5. Para PWA futura, concluir qualquer treino ou edição, abrir o aplicativo conectado e usar o aviso de atualização. Não limpar os dados do site. A origem de prévia não compartilha IndexedDB com o domínio de produção.

## Banco e limites

A migração incremental 013_journal.sql, a função prime-journal e o componente de cópias estão preparados para homologação. Não foram aplicados ao banco real. O banco existente exige backup verificado antes de alterar o schema. Não reaplicar 001 a 012. A função cria somente cópias privadas. O envio remoto permanece desativado. Antes de ativar, testar com duas sessões e terceiro negado, idempotência, falha durante publicação, limpeza de órfãos com agendamento, suspensão, exclusão e recuperação de backup. A limpeza por requisição ainda depende de atividade. Antes de compartilhar vídeo, tratar metadados e moderação. Reversão de interface mantém a versão anterior sem remover dados. O rollback real não foi ensaiado.

Limites propostos de teste são 16 MiB por pacote, 48 MiB por titular, 128 MiB no conjunto e 12 reservas por hora. Não são dados do plano contratado. A contagem inicial no Storage foi zero objetos. Saldo de egress, armazenamento faturável e preço não verificados. Não houve compra nem mudança de plano.

| Cenário ilustrativo | Upload por dia | Tráfego em 10 visualizações | Retenção por 30 dias |
|---|---:|---:|---:|
| 100 pessoas | 800 MB | 8 GB/dia | 24 GB |
| 1.000 pessoas | 8 GB | 80 GB/dia | 240 GB |
| 10.000 pessoas | 80 GB | 800 GB/dia | 2,4 TB |

A conta supõe 1 vídeo de 8 MB por pessoa por dia, sem capas, cache, retentativas ou transcodificação. O limite de homologação não comporta esses volumes. O diário local não usa tráfego de upload de mídia.

Ainda faltam testes supervisionados, acessibilidade completa, câmera física, importação de codecs por plataforma, gestos avançados, sincronização de mídia, operação de moderação e validação de conexões, feed e chat entre contas elegíveis em dispositivos reais.

## Arquivos da alteração
- ABRIR-PRIME.html
- docs/preview3/README.md
- docs/preview3/desktop.webp
- docs/preview3/midia.webp
- docs/preview3/mobile.webp
- package-lock.json
- package.json
- release.json
- src/Account.jsx
- src/Appearance.jsx
- src/AppearanceSettings.jsx
- src/CloudCopies.jsx
- src/Community.jsx
- src/CommunityChannels.jsx
- src/Extras.jsx
- src/Home.jsx
- src/Journal.jsx
- src/Plans.jsx
- src/ProtectedCommunity.jsx
- src/QuickCreate.jsx
- src/Social.jsx
- src/StartScreen.jsx
- src/Stats.jsx
- src/Stories.jsx
- src/TimePicker.jsx
- src/Workout.jsx
- src/core.js
- src/journal.css
- src/journalStore.js
- src/main.jsx
- src/prime3.css
- src/training.js
- supabase/atualizar-v1.sql
- supabase/functions/prime-journal/index.ts
- supabase/functions/prime-journal/packet.js
- supabase/functions/prime-journal/validate.js
- supabase/instalar.sql
- supabase/migrations/013_journal.sql
- test/fixtures/c1.md
- test/journal.test.mjs
- test/review3.test.mjs
- tools/cache.mjs
- tools/review.mjs
- tools/sql.mjs
- vercel.json
