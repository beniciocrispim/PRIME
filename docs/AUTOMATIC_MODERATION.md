# Moderação automática de fotos — PRIME 4.3

O fluxo é opcional para contas cuja maioridade já foi confirmada por meio confiável pelo responsável autorizado. Não concede direitos novos, não permite autodeclaração e não altera os usuários atuais. A chamada de moderação usa apenas o JPEG preparado, com consentimento explícito por submissão, e a API guarda um resultado associado ao hash exato. A chave do provedor deve ser provisionada em segredo server-side `PRIME_OPENAI_MODERATION_KEY`, nunca no GitHub ou navegador. O uso da API requer autorização e configuração pelo titular. Não envie arquivos reais de usuários em QA.

A classificação de segurança por OpenAI não é capaz por si só de provar que uma foto não contém identidade, rosto, localização ou informação de terceiros. A publicação automática exige também uma segunda verificação independente de privacidade, ainda NÃO integrada. Ausência de chave, erro de rede, formato inesperado, conteúdo sinalizado ou ausência dessa verificação deixam a publicação pendente. O SQL só admite dupla autorização de servidor vinculada ao hash e a audiência automatizada permanece entre contas adultas verificadas. Não existe aprovação automática ativa neste deploy.

Vídeos continuam no fluxo de processamento seguro; o worker local não é infraestrutura de produção. A moderação humana independente continua disponível quando o responsável tiver sido legitimamente configurado.

Referência: https://platform.openai.com/docs/guides/moderation
