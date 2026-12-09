# Site da Barbearia Alfa 2 com Agendamento Online — Design

## Intenção / Por quê

A Barbearia Alfa 2 (Barra Grande) tem 2 barbeiros e hoje atende por ordem de
chegada ou agendamento manual via WhatsApp, sem nenhum controle central de
horários. O site deve permitir que clientes agendem horário online, evitando
conflitos, e dar ao barbeiro uma visão central dos agendamentos (admin).

## Goals (v1)

- Site público com: nome, endereço (com mapa), horário de funcionamento,
  lista de serviços com preço.
- Fluxo de agendamento para o cliente: escolhe serviço, escolhe barbeiro
  (Barbeiro 1, Barbeiro 2, ou "tanto faz"), escolhe data/horário dentre os
  horários realmente livres, informa nome e WhatsApp.
- Nenhum horário pode ser agendado duas vezes para o mesmo barbeiro
  (bloqueio automático de conflito).
- Todo agendamento novo entra como **pendente** e aparece na página de
  admin (protegida por senha). O barbeiro confirma ou recusa direto no
  admin (sem notificação automática por WhatsApp nesta fase — ver Fase 2).
- Admin mostra a agenda por barbeiro (dia/semana) e permite:
  - bloquear horários manualmente (ex: durante atendimento por ordem de
    chegada);
  - marcar um barbeiro como **"off"/indisponível** num dia específico
    (ex: imprevisto, doença) — bloqueia automaticamente todos os
    horários daquele dia para aquele barbeiro;
  - editar o horário de funcionamento (abre/fecha por dia da semana);
  - editar preço e duração de cada serviço.
- Horário de funcionamento padrão: segunda a sábado, 9h às 19h, fechado
  domingo — mas editável no admin, pois pode mudar.
- Normalmente os dois barbeiros trabalham no mesmo horário padrão; a
  escala "off" cobre as exceções (doença, imprevisto).
- Durações de serviço com um padrão inicial (30 min para todos), editável
  depois no admin.

## Fase 2 (futuro, fora do escopo agora)

- Notificação automática por WhatsApp pro barbeiro quando chega um
  agendamento novo, e pro cliente quando é confirmado ou recusado.
  Decisão de como implementar (biblioteca não-oficial tipo
  whatsapp-web.js, que exige um aparelho sempre ligado e hospedagem com
  processo persistente pago; ou API oficial paga) fica para quando essa
  fase for priorizada — não bloqueia o v1.

## Non-goals

- Pagamento online (continua presencial).
- Fila digital de ordem de chegada (continua sendo controlada pessoalmente
  na loja).
- Múltiplas filiais.
- Conta/login de cliente — o cliente agenda só com nome e WhatsApp, sem
  criar conta.

## Anti-goals (falharia mesmo "funcionando")

- Cliente conseguir marcar dois horários conflitantes no mesmo barbeiro.
- Um barbeiro marcado como "off" aparecer como disponível para agendamento.
- Agendamento pendente ficar "perdido" — sempre visível e claro no admin.

## Constraints

- Custo recorrente baixo ou zero (negócio pequeno, 2 cadeiras) — viável
  no v1 porque, sem o bot de WhatsApp, não é mais necessário um servidor
  com processo sempre ativo.
- Gerenciável pelos próprios barbeiros, sem conhecimento técnico.
- Git já instalado localmente; projeto em
  `C:\Users\Igor\Documents\barbearia` (repositório git inicializado nesta
  sessão).

## Approaches consideradas

1. **Site estático + formulário que só manda WhatsApp, sem banco de
   dados.** Descartado: não impede conflito de horário, não dá ao barbeiro
   visão central nem permite confirmar/recusar.
2. **Next.js (front + API) + banco Postgres (Supabase, camada grátis),
   hospedado em serverless (Vercel, camada grátis).** — **Escolhida para
   o v1.** Como a notificação por WhatsApp foi adiada pra Fase 2, não há
   mais necessidade de um processo sempre ativo: serverless resolve tudo
   que o v1 precisa (site público, agendamento, admin) com custo zero.
3. **Mesma base + bot de WhatsApp (não-oficial ou API oficial) rodando em
   servidor com processo persistente.** Fica para a Fase 2, quando for
   decidido se compensa o custo/risco extra.

## Decisões técnicas (minhas, já que a escolha de stack foi delegada)

- **Framework:** Next.js (React) — site público, admin e rotas de API no
  mesmo projeto.
- **Banco de dados:** PostgreSQL via Supabase (camada gratuita), acessado
  com Prisma ORM.
- **Hospedagem:** Vercel (camada gratuita) — serverless é suficiente para
  o escopo do v1.
- **Autenticação do admin:** login único por senha compartilhada entre os
  2 barbeiros (simples; dá pra separar por barbeiro depois se precisar).
- **Atribuição quando o cliente escolhe "tanto faz":** o sistema atribui
  automaticamente a um barbeiro disponível naquele horário (se os dois
  estiverem livres, alterna entre eles); o barbeiro pode reatribuir
  manualmente no admin antes de confirmar, se quiser.
- **Serviços com preço "a combinar" (Pigmentação, Luzes, Reflexo, Nevou):**
  ficam disponíveis para agendamento online normalmente, mostrando "a
  combinar" no lugar do preço — preço final e duração ajustados no admin
  quando definidos.
- **Serviços e preços iniciais:** Corte R$35, Barba R$35; os demais "a
  combinar" (ver acima). Duração inicial de 30 min para todos os
  serviços, editável no admin.

## O que fica a cargo de quem construir (próximo passo: plano de execução)

- Estrutura exata de telas (home, página de agendamento, login admin,
  dashboard admin).
- Modelo de dados (barbeiros, serviços, agendamentos, horários
  bloqueados, status "off" por dia).
- Regras de cálculo de horários livres a partir da duração de cada
  serviço e do horário de funcionamento configurado.
