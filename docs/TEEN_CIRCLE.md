# PRIME — círculo de confiança (4.4)

A rede adulta e o diário privado não foram alterados. A nova audiência de fotos e stories é separada, por padrão indisponível e restrita a contas com faixa 16–17 confirmada por fonte confiável. Não existe autodeclaração, pesquisa pública de adolescentes ou mensagem direta nesse círculo. Cada convite expira em 24h e só é consumido uma vez; ambos escolhem conectar. O dono seleciona essa audiência explicitamente, e somente os contatos existentes no momento do envio podem ver a cópia aprovada. Desconectar apaga o acesso anterior; maioridade verificada ou revogação também encerra o círculo. Originais e legendas continuam privados. Denúncia revoga a publicação.

**Pendências para operação real:** uma integração de aferição etária confiável que emita e revogue registros server-side (`prime_private.teen_age_receipts`) com expiração anterior à maioridade, limitada a 90 dias. Nenhum documento, selfie ou data de nascimento deve ser guardado pelo PRIME sem necessidade. Nenhum registro real foi emitido. O fluxo para menores de 16 deve ter vínculo e supervisão de responsável conforme legislação e orientação vigente. O moderador autorizado ainda precisa estar ativo; aprovação automática de cópias ainda depende de integração real e revisão adequada à faixa etária. Vídeo continua aguardando processamento seguro. Não liberar por autodeclaração nem trocar a idade de usuários existentes.

Testes Postgres usam somente perfis sintéticos e simulam recibos confiáveis; não constituem aferição de idade real nem conferem direitos a usuários de produção.

Referências: https://about.fb.com/br/news/2025/02/introduzindo-conta-de-adolescente-no-brasil/ ; https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-guia-sobre-mecanismos-de-afericao-de-idade-e-estende-prazo-para-plataformas-se-adaptarem-a-implantacao-dessas-solucoes

## Pesquisa (4.4.1)
A aba Pessoas é visível para todas as contas; o próprio @ pode ser encontrado localmente. A busca de outros @ no círculo retorna somente o identificador de conexões existentes, verificadas e com opt-in mútuo; nunca UUID, foto, nome, localização, data de nascimento ou contatos. Não há busca de desconhecidos. Desativar a visibilidade, expirar a idade verificada ou desfazer a conexão remove o resultado.
