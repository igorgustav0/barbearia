# Guia de Deploy — Site de Agendamento (Barbearia Alfa 2)

Este guia leva o site do zero até estar no ar, usando **Supabase** (banco de
dados Postgres) e **Vercel** (hospedagem do site). Siga os passos **na
ordem**. Não é preciso saber programar — só copiar e colar os comandos
exatamente como estão.

Reserve uns 30-40 minutos, sem pressa. Dois dos passos abaixo (marcados como
"⚠️ IMPORTANTE") são os únicos pontos deste projeto que nunca foram testados
num banco de dados real antes — é aqui que isso é verificado por quem for
fazer o deploy.

---

## O que você vai precisar antes de começar

- Uma conta no [Supabase](https://supabase.com) (pode criar com login do GitHub ou Google).
- Uma conta na [Vercel](https://vercel.com) (idem).
- Este repositório do projeto já enviado para o GitHub (se ainda não está, peça para quem te ajudou a programar subir o código lá antes de continuar).
- Node.js instalado no seu computador (só para gerar duas senhas no Passo 2 e rodar o Passo 4) — se não tiver, peça ajuda a alguém só para essa parte, ou peça para gerarem os valores necessários para você com antecedência.
- O código do projeto já baixado/clonado no seu computador, e as dependências já instaladas. Na pasta do projeto (onde está o `package.json`), rode uma vez:

  ```bash
  npm install
  ```

  Sem isso, os comandos dos Passos 2 e 4 abaixo (que usam `bcryptjs` e o `prisma`) vão falhar com um erro do tipo "Cannot find module".

---

## Passo 1 — Criar o banco de dados no Supabase

1. Entre em [supabase.com](https://supabase.com) e crie um novo projeto.
2. Escolha um nome para o projeto (ex: "barbearia-alfa-2") e uma senha forte
   para o banco de dados — **guarde essa senha**, você vai precisar dela já
   no próximo passo.
3. Espere o Supabase terminar de criar o projeto (leva 1-2 minutos).
4. Agora você vai copiar **duas** connection strings (endereços de conexão
   do banco) diferentes. O site precisa das duas — cada uma tem um papel:

   | Variável       | Para que serve                                         | Qual copiar no Supabase |
   |----------------|---------------------------------------------------------|--------------------------|
   | `DATABASE_URL` | Usada pelo site no ar (Vercel), em todo acesso ao banco | A do **pooler** (conexões compartilhadas), modo **Transaction** — porta **6543** |
   | `DIRECT_URL`   | Usada **só** para criar/atualizar as tabelas (Passo 4)  | A conexão **direta** (sem pooler) — porta **5432** |

   **Por que duas?** A conexão direta do Supabase normalmente só funciona em
   redes com IPv6 (a não ser que o projeto tenha o complemento pago de IPv4).
   O seu computador de casa pode ter IPv6 e conectar sem problema — mas os
   servidores da Vercel **não** conseguem usar IPv6. Ou seja: se o site usasse
   só a conexão direta, tudo poderia funcionar no seu computador e depois
   **falhar no ar**. O pooler funciona em qualquer rede, por isso o site usa
   ele; a conexão direta fica só para as migrações.

   **Onde achar:** no painel do projeto no Supabase, procure o botão
   **Connect** (no topo da página do projeto) ou a área de banco de dados nas
   configurações do projeto (**Project Settings → Database**). Os nomes dos
   botões podem mudar com o tempo; o que importa é identificar as duas
   strings pelo conteúdo:

   - **Direta** (vira `DIRECT_URL`): o endereço é parecido com
     `db.xxxxxxxx.supabase.co` e a porta é **5432**. Pode aparecer com o
     nome "Direct connection".
   - **Pooler, modo Transaction** (vira `DATABASE_URL`): o endereço contém
     `pooler.supabase.com` e a porta é **6543**. Pode aparecer como
     "Transaction pooler" ou "Connection pooling" com modo "Transaction".
     Cuidado para **não** pegar a do pooler em modo "Session" (essa usa a
     porta 5432 com endereço `pooler.supabase.com`) — tem que ser a da
     porta **6543**.

   Copie as duas no formato **URI** (começam com `postgresql://`).

5. Em **cada uma** das duas strings, substitua o trecho `[YOUR-PASSWORD]`
   pela senha do banco que você escolheu no item 2 acima.

6. **Só na string do pooler** (`DATABASE_URL`), acrescente no final, colado
   ao `/postgres`:

   ```
   ?pgbouncer=true&connection_limit=1
   ```

   Ficando parecido com:

   ```
   postgresql://postgres.abcdefgh:SUA-SENHA@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1
   ```

   (Se a string copiada já tiver algum `?` com parâmetros no final, use `&`
   em vez de `?` no começo do trecho acima.) Esse trecho é obrigatório: sem
   ele, o Prisma (a biblioteca que o site usa para falar com o banco) dá
   erros aleatórios ao usar o pooler.

   A `DIRECT_URL` fica do jeito que foi copiada (só com a senha no lugar).

Guarde as duas strings completas — elas vão ser usadas no Passo 3 e no
Passo 4.

> **Como saber se as strings estão certas:** o Passo 4 testa as duas — o
> `prisma migrate deploy` usa a `DIRECT_URL`, e o `prisma db seed` usa a
> `DATABASE_URL` (pooler). Se der erro de conexão em algum dos dois, volte
> aqui e confira a string correspondente (senha, porta, o trecho
> `?pgbouncer=true...`). Mas atenção: o Passo 4 roda **no seu computador**,
> não na Vercel. O teste definitivo de que o site no ar consegue falar com o
> banco é o **Passo 6** — a primeira vez que você abre o site publicado, faz
> login no painel e faz um agendamento. Se o Passo 4 passou mas o site no ar
> dá erro ao carregar `/agendar` ou ao fazer login, a causa mais provável é
> a `DATABASE_URL` configurada na Vercel (confira se é a do pooler, porta
> 6543, com o `?pgbouncer=true&connection_limit=1` no final).

---

## Passo 2 — Gerar as duas senhas de administrador

O painel administrativo do site (onde confirmar/recusar agendamentos) usa
duas variáveis de ambiente, não uma conta de usuário num banco de dados.
Você vai gerar as duas agora, no seu computador, usando o próprio código do
projeto.

Abra um terminal **na pasta do projeto** (onde está o `package.json`) e
rode, um comando por vez:

**1. Gerar o hash da senha do admin** — troque `<escolha uma senha>` pela
senha que o dono/administrador vai usar para entrar no painel:

```bash
node -e "console.log(require('bcryptjs').hashSync('<escolha uma senha>', 10))"
```

Isso imprime algo parecido com:

```
$2b$10$L07QanllZZWJTXK87xjNKOthEMFY7VGeG.9PAIG7AsOjhDDEAYqxy
```

Copie essa linha inteira — ela é o valor de `ADMIN_PASSWORD_HASH`.

**2. Gerar o segredo de sessão** (um valor aleatório, não precisa decorar nem
guardar fora daqui):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copie o resultado — ele é o valor de `ADMIN_SESSION_SECRET`.

### ⚠️ IMPORTANTE — a armadilha do `$` no hash da senha

O hash gerado no passo 1 **sempre começa com `$2b$10$...`** — cheio de
cifrões. Isso é normal do formato bcrypt, não é erro.

O problema: tanto o arquivo `.env` local quanto (possivelmente) o painel de
variáveis de ambiente da Vercel tratam `$algumacoisa` como se fosse uma
referência a outra variável (igual ao shell do Linux/Mac) e silenciosamente
**apagam ou corrompem** esses trechos. Se isso acontecer, a senha do admin
nunca mais funciona — e não aparece nenhum erro avisando, o login só falha
sempre, como se a senha estivesse errada.

Por isso, ao colocar o valor de `ADMIN_PASSWORD_HASH`:

- **No arquivo `.env` local** (se for rodar o projeto na sua máquina):
  escreva `\$` em vez de `$` em cada cifrão do hash. Ou seja, o hash
  `$2b$10$L07Qan...` deve ser digitado no `.env` como:
  ```
  ADMIN_PASSWORD_HASH="\$2b\$10\$L07Qan..."
  ```
- **No painel de variáveis de ambiente da Vercel** (Passo 4 abaixo): não dá
  para garantir de antemão se a Vercel faz o mesmo tipo de substituição que
  o `.env` local. **Não assuma que funciona nem que precisa escapar — teste
  de verdade.** Depois do primeiro deploy, faça login no painel admin do
  site com a senha escolhida (Passo 6 tem o checklist disso). Se o login
  falhar mesmo com a senha certa, volte aqui, edite a variável na Vercel
  colocando `\$` no lugar de cada `$` do hash, e faça o redeploy.

---

## Passo 3 — Criar o projeto na Vercel

1. Entre em [vercel.com](https://vercel.com) e clique em **Add New → Project**.
2. Escolha **Import Git Repository** e selecione o repositório deste projeto
   (autorize o acesso da Vercel ao GitHub se for pedido).
3. A Vercel deve detectar automaticamente que é um projeto **Next.js** — não
   precisa mudar nenhuma configuração de build.
4. **Antes de clicar em Deploy**, vá na seção **Environment Variables** da
   tela de configuração do projeto e adicione as quatro variáveis abaixo
   (uma por uma, nome exato à esquerda, valor à direita):

   | Nome da variável       | Valor                                                                 |
   |-------------------------|------------------------------------------------------------------------|
   | `DATABASE_URL`          | A string do **pooler** (porta 6543, com `?pgbouncer=true&connection_limit=1`) — Passo 1 |
   | `DIRECT_URL`            | A string **direta** (porta 5432) — Passo 1                              |
   | `ADMIN_PASSWORD_HASH`   | O hash gerado no Passo 2 (veja o aviso sobre `$` acima!)                |
   | `ADMIN_SESSION_SECRET`  | O valor aleatório gerado no Passo 2                                     |

   Cadastre as duas strings do banco na Vercel. O site no ar usa só a
   `DATABASE_URL` (pooler) para funcionar; a `DIRECT_URL` fica lá para que a
   configuração da Vercel seja igual à do arquivo `.env.example` do projeto
   e para que qualquer comando de migração rodado no futuro já encontre as
   duas.

5. Ainda **não** clique em "Deploy" se ainda não fez o Passo 4 — o site vai
   subir, mas vai ficar sem tabelas no banco e sem serviços/horários
   cadastrados até você rodar o próximo passo.

---

## Passo 4 — ⚠️ IMPORTANTE: aplicar o banco de dados no Postgres real (primeiro teste real)

Tudo que existe hoje neste projeto em termos de banco de dados — a estrutura
das tabelas (`prisma/migrations/`) e os dados iniciais (barbeiros, serviços,
horário de funcionamento) — foi criado e revisado **sem nunca ter tocado um
Postgres de verdade**. Foi tudo gerado e testado contra um banco local de
mentira (SQLite), que serve só para checar a lógica, não para garantir que o
Postgres real vai aceitar sem erro.

Este passo é a primeira vez que isso acontece de verdade. Faça-o com
atenção e **confira a saída do comando**, não assuma que "rodou sem travar"
significa "funcionou".

Os comandos abaixo precisam das **duas** strings do Passo 1. No seu
computador, na pasta do projeto, rode:

```bash
DATABASE_URL="<string do pooler, porta 6543, com ?pgbouncer=true&connection_limit=1>" DIRECT_URL="<string direta, porta 5432>" npx prisma migrate deploy
```

(No Windows, se estiver usando PowerShell em vez do exemplo acima, defina as
duas variáveis antes, uma por linha:
`$env:DATABASE_URL="..."` e `$env:DIRECT_URL="..."`, e depois rode só
`npx prisma migrate deploy`. Nos próximos comandos deste passo, no
PowerShell, as variáveis já ficam valendo — basta rodar o `npx ...`.)

Este comando usa a `DIRECT_URL` (conexão direta). Se der erro de conexão
aqui (algo como `Can't reach database server`), uma causa comum é a sua
internet não ter IPv6 — nesse caso, peça ajuda: dá para rodar a migração
pela string do pooler em modo **Session** (porta 5432 no endereço
`pooler.supabase.com`) no lugar da `DIRECT_URL`, só para este comando.

Leia a saída do comando:
- Se aparecer algo como `All migrations have been successfully applied`,
  deu certo — siga para o próximo comando.
- Se aparecer qualquer linha com `Error`, **pare aqui** e não continue para
  o deploy. Copie a mensagem de erro e peça ajuda (ou volte para quem
  programou o site) antes de seguir — normalmente é problema na senha ou no
  formato da `DATABASE_URL`.

Depois que a migração aplicar sem erro, rode (com as mesmas duas strings):

```bash
DATABASE_URL="<mesma string do pooler de cima>" DIRECT_URL="<mesma string direta de cima>" npx prisma db seed
```

Esse comando cria os dois barbeiros, os serviços e os horários de
funcionamento iniciais. De novo: confira a saída em busca de erros antes de
considerar este passo concluído. Este comando já passa pela `DATABASE_URL`
(pooler) — se ele funcionar, é um bom sinal de que a string do pooler está
certa. Mas lembre: o teste de verdade de que o **site no ar** consegue usar
o banco é o Passo 6, porque a Vercel acessa a internet de um jeito diferente
do seu computador.

> Depois de seguir esse passo uma vez com sucesso, você **não precisa**
> repeti-lo nos próximos deploys — ele é só para preparar o banco de dados
> na primeira vez. Deploys futuros (novas versões do código) não voltam a
> rodar o seed automaticamente.

---

## Passo 5 — Fazer o deploy

Com as variáveis de ambiente configuradas (Passo 3) e o banco de dados já
preparado (Passo 4), volte para a Vercel e clique em **Deploy**.

Espere a Vercel terminar o build (alguns minutos). Ao final, ela mostra o
link do site no ar (algo como `https://seu-projeto.vercel.app`).

---

## Passo 6 — ⚠️ IMPORTANTE: testes que só podem ser feitos agora, com o site no ar

Os dois testes abaixo verificam exatamente as duas coisas deste projeto que
nunca puderam ser testadas de verdade antes do deploy. **Não pule nenhum
dos dois.**

### 6.1 — Testar o login do admin

- [ ] Abra `https://seu-projeto.vercel.app/admin` (ou o caminho de login do
      painel administrativo) e entre com a senha escolhida no Passo 2.
- [ ] Login funcionou de primeira → ótimo, siga para o próximo teste.
- [ ] Login falhou mesmo com a senha certa → é o problema do `$` descrito no
      Passo 2. Vá nas variáveis de ambiente do projeto na Vercel, edite
      `ADMIN_PASSWORD_HASH` trocando cada `$` por `\$`, salve, e peça um
      redeploy (Vercel → Deployments → ... → Redeploy). Teste o login de
      novo.

### 6.2 — Testar que dois agendamentos no mesmo horário NUNCA são aceitos os dois

Esta é a garantia mais importante do site inteiro: dois clientes não podem
ficar agendados no mesmo barbeiro, mesmo serviço, mesma data e mesmo
horário. O código que impede isso depende de um recurso específico do
Postgres real (chamado "isolamento Serializable") que **nunca pôde ser
testado de verdade** até este momento — só foi revisado no código, nunca
visto em ação contra um banco de dados real. Faça este teste antes de
considerar o site liberado para uso.

Por que não dá para testar clicando em duas abas: cada agendamento leva
bem menos de um segundo para ser processado. Clicando em duas abas, mesmo
rápido, o primeiro já terminou quando o segundo chega — e o segundo é
recusado por uma checagem comum, não pela proteção do Postgres. Esse teste
passaria mesmo se a proteção não estivesse funcionando. Por isso, o teste
abaixo dispara os **dois pedidos exatamente ao mesmo tempo**, por um pequeno
código colado no navegador.

Passo a passo:

- [ ] Abra `https://seu-projeto.vercel.app/admin` e faça login (o teste
      usa a sessão do admin para descobrir os IDs dos barbeiros).
- [ ] Ainda nessa aba, abra as **Ferramentas do desenvolvedor** do navegador
      (tecla **F12**, ou clique com o botão direito na página → "Inspecionar")
      e clique na aba **Console**. (O Chrome pode pedir para você digitar
      `allow pasting` antes de deixar colar código — se pedir, digite isso,
      aperte Enter, e cole de novo.)
- [ ] Escolha uma data **futura** em que a barbearia abre (ex: a próxima
      terça-feira) e troque `"AAAA-MM-DD"` no código abaixo por ela, no
      formato ano-mês-dia (ex: `"2027-01-12"`).
- [ ] Cole o código inteiro no Console e aperte **Enter**:

```js
const DATA = "AAAA-MM-DD"; // <- troque pela data escolhida

// Descobre um serviço, um barbeiro e um horário livre de verdade no site.
const services = await (await fetch("/api/services")).json();
const { barbers } = await (await fetch("/api/admin/barbers")).json();
const serviceId = services[0].id;
const barberId = barbers.find((b) => b.active).id;
const { slots } = await (
  await fetch(`/api/available-slots?date=${DATA}&serviceId=${serviceId}&barberId=${barberId}`)
).json();
if (!slots || slots.length === 0) throw new Error("Nenhum horário livre nessa data. Escolha outra data.");
const startMinutes = slots[0];
console.log("Testando:", services[0].name, "com", barbers.find((b) => b.id === barberId).name, DATA, "às", Math.floor(startMinutes / 60) + "h" + String(startMinutes % 60).padStart(2, "0"));

// Dispara os DOIS agendamentos ao mesmo tempo, para o mesmo horário.
const body = JSON.stringify({ serviceId, barberId, date: DATA, startMinutes, clientName: "Teste A", clientPhone: "11999999999" });
const [r1, r2] = await Promise.all([
  fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body }),
  fetch("/api/appointments", { method: "POST", headers: { "Content-Type": "application/json" }, body: body.replace('"Teste A"', '"Teste B"') }),
]);
console.log("Resultado:", r1.status, r2.status);
```

- [ ] Leia a última linha que aparece no Console, `Resultado: ...`:
  - **Esperado:** um `201` e um `409` (em qualquer ordem, ex:
    `Resultado: 201 409`). `201` = agendamento criado; `409` = recusado com
    "Esse horário acabou de ser preenchido, escolha outro.". Isso significa
    que a proteção contra agendamento duplicado está funcionando no banco de
    dados real.
  - **Problema sério:** `Resultado: 201 201` — os dois foram aceitos para o
    mesmo horário (double-booking). Pare e avise quem programou o site antes
    de divulgar o site para clientes.
  - Qualquer outro número (ex: `400`, `500`) — o teste não rodou direito.
    Confira a data escolhida (futura, dia em que a barbearia abre, formato
    `AAAA-MM-DD`) e tente de novo; se continuar, peça ajuda.
- [ ] Confira também no painel: recarregue `/admin` e veja a aba
      **Pendentes**. Deve aparecer **só um** agendamento de teste ("Teste A"
      **ou** "Teste B") naquela data e horário — nunca os dois.
- [ ] Rode o teste mais umas 2-3 vezes (sem trocar a data: o código pega
      sozinho o próximo horário livre). Todas as vezes o resultado deve ser
      um `201` e um `409`.
- [ ] No final, **recuse** (botão "Recusar") os agendamentos de teste no
      painel, para liberar os horários.

Se preferir montar os valores na mão em vez de deixar o código descobrir:
o `serviceId` aparece em `https://seu-projeto.vercel.app/api/services`, o
`barberId` em `https://seu-projeto.vercel.app/api/admin/barbers` (logado no
admin), e também dá para ver todos os valores na aba **Network/Rede** das
Ferramentas do desenvolvedor, fazendo um agendamento normal em `/agendar` e
clicando no pedido `appointments` → **Payload**. `startMinutes` é o horário
em minutos desde a meia-noite (ex: 9h30 = `570`).

---

## Depois do primeiro deploy

- Deploys seguintes: basta enviar (`git push`) novas mudanças de código para
  o repositório — a Vercel faz o redeploy automaticamente. Você só repete os
  Passos 4 (migrate/seed) se houver mudanças na estrutura do banco de dados
  no futuro, e nesse caso normalmente só o `prisma migrate deploy` (sem
  `db seed` de novo, para não duplicar os dados iniciais).
- Guarde a senha do admin e as duas connection strings do Supabase em um
  lugar seguro (gerenciador de senhas). Quem tiver a `DATABASE_URL` ou a
  `DIRECT_URL` tem acesso total ao banco de dados do site.
