# Secretaria Rocha

Abra `/portal/secretaria` na aplicação principal. A Agenda Rocha guarda seus próprios compromissos. Google Calendar e Outlook aparecem na mesma semana, com a origem de cada item. Ao salvar, selecione o calendário que deve receber o compromisso. A agenda consulta os provedores a cada 45 segundos com a aba visível. O painel de atividade consulta o banco a cada cinco segundos e também atualiza depois de uma ação local.

A integração usa calendários de trabalho compartilhados. Apontar os conectores para um calendário pessoal pode expor títulos, horários e locais a quem tem acesso à Secretaria. Configure as credenciais no servidor.

## Banco e acesso

1. Verifique o projeto Supabase que atende o Portal Rocha e confirme as tabelas que já existem. A Secretaria usa o login e as permissões do portal.
2. Em homologação, aplique a migração `supabase/migrations/20261203134055_secretaria_rocha.sql`. O SQL cria somente objetos `secretaria_*`. As APIs do portal usam a credencial de servidor que já existe. Os papéis `anon` e `authenticated` ficam sem acesso direto.
3. Em **Configurações e contas → Permissões**, libere **Secretaria Rocha** para quem pode consultar e operar a agenda. Libere **Campanhas da Secretaria** a quem pode salvar rascunhos. A consulta dos recebíveis também exige **Ver o financeiro**. Os perfis da Diretoria e do Desenvolvedor seguem a regra de acesso do portal.

O esquema e as consultas existentes do Portal Rocha continuam necessários para o cadastro da equipe, os empreendimentos e o Financeiro. A migração nova cobre agenda, lembretes, atividade, caixa de entrada e campanhas.

## Calendários externos

| Provedor | Credenciais e escopos |
| --- | --- |
| Google Calendar | Ative Calendar API e obtenha um refresh token OAuth da conta de trabalho com acesso ao calendário. Use `calendar.events.readonly` para consulta ou `calendar.events` para escrita, com prefixo `https://www.googleapis.com/auth/`. Configure `ROCHA_GOOGLE_CALENDAR_*`. ID vazio seleciona o calendário principal da conta. |
| Outlook / Microsoft 365 | Registre um aplicativo no Microsoft Entra. Use OAuth delegado com `offline_access` e `Calendars.Read` ou `Calendars.ReadWrite`. Obtenha um refresh token da conta de trabalho que tem acesso ao calendário. Configure `ROCHA_OUTLOOK_CALENDAR_*`, incluindo o tenant. ID vazio seleciona o calendário principal da conta. |

Para a ativação inicial, informe o ID do calendário de trabalho e mantenha `*_WRITE=false` enquanto confere a leitura. Ative `*_WRITE=true` com escopo de escrita para criar e editar. Compromissos externos recorrentes, de dia inteiro, com convidados ou de outro organizador aparecem para consulta. As alterações ocorrem no calendário selecionado e a tela verifica a versão antes de salvar. Em caso de confirmação incerta, consulte a agenda de origem e a atividade antes de repetir um lançamento.

## Assistente e consultas

Com `ROCHA_SECRETARIA_OPENAI_KEY` e `ROCHA_SECRETARIA_OPENAI_MODEL` (modelo compatível com Structured Outputs na Responses API), o pedido digitado é convertido em um formulário. A pessoa revisa e salva. A chamada envia o texto digitado e o horário de referência. A consulta de empreendimentos e o resumo dos recebíveis acontecem no servidor do portal e aparecem na área autenticada.

## WhatsApp oficial

Configure `ROCHA_META_APP_SECRET`, `ROCHA_META_VERIFY_TOKEN` e `ROCHA_META_PHONE_NUMBER_ID`. No aplicativo da Meta, aponte o webhook de WhatsApp para `https://<dominio-do-portal>/api/secretaria/whatsapp`, use o mesmo token de verificação e assine o campo `messages`. O POST valida a assinatura HMAC e o identificador do número, deduplica pelas IDs da Meta e grava as mensagens em tabela privada. O painel mostra o recebimento, com o conteúdo reservado ao fluxo futuro. Para uma conexão real, configure a retenção da caixa de entrada e valide os eventos com o número de teste da Meta.

O portal salva a antecedência e o modelo dos lembretes de compromissos da Agenda Rocha. Salva também o nome, público pretendido e modelo das campanhas. Os dois fluxos estão em modo rascunho. Para ativar entregas, a próxima etapa liga o processador da caixa de entrada, o vínculo de números a usuários autorizados, os modelos aprovados, a fila de envio e os retornos de entrega. Para marketing, a lista de destinatários precisa registrar consentimento e respeitar descadastro. As permissões do Portal Rocha precisam ser conferidas de novo em cada consulta autorizada via WhatsApp.
