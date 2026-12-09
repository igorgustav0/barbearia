# Site da Barbearia Alfa 2 com Agendamento Online — Design

## Intenção / Por quê

A Barbearia Alfa 2 (Barra Grande) tem 2 barbeiros e hoje atende por ordem de
chegada ou agendamento manual via WhatsApp, sem nenhum controle central de
horários. O site deve permitir que clientes agendem horário online, evitando
conflitos, e dar ao barbeiro uma visão central dos agendamentos (admin),
além de confirmação/recusa integrada ao WhatsApp.

## Goals

- Site público com: nome, endereço (com mapa), horário de funcionamento
  (seg–sáb, fechado domingo), lista de serviços com preço.
- Fluxo de agendamento para o cliente: escolhe serviço, escolhe barbeiro
  (Barbeiro 1, Barbeiro 2, ou "tanto faz"), escolhe data/horário dentre os
  horários realmente livres, informa nome e WhatsApp.
- Nenhum horário pode ser agendado duas vezes para o mesmo barbeiro
  (bloqueio automático de conflito).
- Todo agendamento novo entra como **pendente** e aparece na página de
  admin (protegida por senha).
- O barbeiro recebe uma notificação automática no WhatsApp com os dados do
  agendamento e um link que abre a tela de confirmação no admin.
- O barbeiro pode confirmar ou recusar o agendamento tanto pelo link do
  WhatsApp quanto diretamente na página admin.
- Se o barbeiro recusar, o cliente recebe uma mensagem automática no
  WhatsApp avisando.
- Admin mostra a agenda por barbeiro (dia/semana) e permite bloquear
  horários manualmente (ex: durante atendimento por ordem de chegada).
- Durações de serviço com um padrão inicial (30 min para todos), editável
  depois no admin.

## Non-goals

- Pagamento online (continua presencial).
- Fila digital de ordem de chegada (continua sendo controlada pessoalmente
  na loja).
- Múltiplas filiais.
- Conta/login de cliente — o cliente agenda só com nome e WhatsApp, sem
  criar conta.

## Anti-goals (falharia mesmo "funcionando")

- Cliente conseguir marcar dois horários conflitantes no mesmo barbeiro.
- Barbeiro perder um agendamento por falha silenciosa na notificação do
  WhatsApp, sem conseguir ver isso no admin de qualquer forma.
- Cliente recusado não ser avisado e aparecer na loja sem saber que foi
  recusado.

## Constraints

- Custo recorrente baixo ou zero (negócio pequeno, 2 cadeiras).
- Gerenciável pelos próprios barbeiros, sem conhecimento técnico.
- Git já instalado localmente; projeto em
  `C:\Users\Igor\Documents\barbearia` (repositório git inicializado nesta
  sessão).

## Approaches consideradas

1. **Site estático + formulário que só manda WhatsApp, sem banco de
   dados.** Descartado: não impede conflito de horário, não dá ao barbeiro
   visão central nem permite confirmar/recusar.
2. **Next.js (front + API) + banco Postgres (Supabase, camada grátis) +
   WhatsApp não-oficial (whatsapp-web.js) rodando como processo em
   background no mesmo servidor, hospedado num serviço com processo
   sempre ativo (Railway/Render, camada grátis).** — **Escolhida.**
   Resolve tudo: fonte única da agenda, admin, confirmação e aviso via
   WhatsApp sem custo mensal (dentro do limite do free tier esperado para
   o volume de uma barbearia pequena). Risco aceito: a sessão do WhatsApp
   (não-oficial) pode cair de vez em quando e pedir reconexão via QR code,
   como no WhatsApp Web.
3. **Mesma coisa, mas com a API oficial do WhatsApp Business
   (Twilio/Meta).** Mais robusta, mas com custo por mensagem e processo de
   aprovação de conta business que pode levar dias — descartada por
   enquanto, dado o porte do negócio. Dá pra trocar depois sem redesenhar
   o resto (só troca a peça que envia a mensagem).

## Decisões técnicas (minhas, já que a escolha de stack foi delegada)

- **Framework:** Next.js (React) — site público, admin e rotas de API no
  mesmo projeto.
- **Banco de dados:** PostgreSQL via Supabase (camada gratuita), acessado
  com Prisma ORM.
- **Autenticação do admin:** login único por senha compartilhada entre os
  2 barbeiros (simples; dá pra separar por barbeiro depois se precisar).
- **WhatsApp:** `whatsapp-web.js`, autenticado uma vez via QR code,
  rodando como processo em background no mesmo servidor da aplicação.
- **Hospedagem:** serviço com processo persistente (Railway ou Render,
  camada gratuita) — necessário porque o bot do WhatsApp precisa manter
  conexão ativa, o que não funciona em hospedagem serverless pura (ex.
  Vercel sozinho).
- **Serviços e preços iniciais:** Corte R$35, Barba R$35; Pigmentação,
  Luzes, Reflexo e Nevou entram com preço "a combinar" (editável no admin
  depois que os barbeiros definirem valores). Duração inicial de 30 min
  para todos os serviços, editável no admin.

## O que fica a cargo de quem construir (próximo passo: plano de execução)

- Estrutura exata de telas (home, página de agendamento, login admin,
  dashboard admin).
- Modelo de dados (barbeiros, serviços, agendamentos, horários
  bloqueados).
- Regras de cálculo de horários livres a partir da duração de cada
  serviço.
- Texto exato das mensagens de WhatsApp (nova solicitação pro barbeiro,
  confirmação/recusa pro cliente).
- Fluxo de primeiro setup do WhatsApp (escaneamento do QR code) e onde
  esse processo roda em produção.
