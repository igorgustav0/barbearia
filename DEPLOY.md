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
4. No painel do Supabase, vá em **Project Settings → Database** e procure a
   seção **Connection string**. Copie a string no formato **URI**
   (começa com `postgresql://postgres:...`).
5. Na string copiada, substitua o trecho `[YOUR-PASSWORD]` pela senha do
   banco que você escolheu no item 2 acima (ao criar o projeto). Guarde essa
   string completa — é o valor que vai virar a variável `DATABASE_URL` no
   Passo 4.

> Dica: o Supabase costuma mostrar mais de uma variante de connection string
> (direta, "pooler"/"pgbouncer" em modo transação, etc.) — qual delas
> aparece como principal pode variar de acordo com o plano e a região do
> projeto. Não tem como garantir de antemão qual variante vai funcionar com
> este projeto. Por segurança, copie a string que o painel do Supabase
> apresentar como a principal/recomendada na tela de **Connection string**.
> O teste real de se essa string funciona é o Passo 4 (`prisma migrate
> deploy`) — se der erro de conexão nesse passo, volte aqui e tente outra
> das variantes que o Supabase oferece.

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
   tela de configuração do projeto e adicione as três variáveis abaixo (uma
   por uma, nome exato à esquerda, valor à direita):

   | Nome da variável       | Valor                                                     |
   |-------------------------|------------------------------------------------------------|
   | `DATABASE_URL`          | A connection string completa do Supabase (Passo 1)         |
   | `ADMIN_PASSWORD_HASH`   | O hash gerado no Passo 2 (veja o aviso sobre `$` acima!)    |
   | `ADMIN_SESSION_SECRET`  | O valor aleatório gerado no Passo 2                         |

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

No seu computador, na pasta do projeto, rode:

```bash
DATABASE_URL="<cole aqui a connection string do Supabase, com a senha já no lugar>" npx prisma migrate deploy
```

(No Windows, se estiver usando PowerShell em vez do exemplo acima com
`DATABASE_URL=...` na mesma linha, defina a variável antes:
`$env:DATABASE_URL="..."` e depois rode só `npx prisma migrate deploy`.)

Leia a saída do comando:
- Se aparecer algo como `All migrations have been successfully applied`,
  deu certo — siga para o próximo comando.
- Se aparecer qualquer linha com `Error`, **pare aqui** e não continue para
  o deploy. Copie a mensagem de erro e peça ajuda (ou volte para quem
  programou o site) antes de seguir — normalmente é problema na senha ou no
  formato da `DATABASE_URL`.

Depois que a migração aplicar sem erro, rode (com a mesma `DATABASE_URL`):

```bash
DATABASE_URL="<mesma connection string de cima>" npx prisma db seed
```

Esse comando cria os dois barbeiros, os serviços e os horários de
funcionamento iniciais. De novo: confira a saída em busca de erros antes de
considerar este passo concluído.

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

Passo a passo:

- [ ] Abra o site no ar em **duas abas do navegador**:
      `https://seu-projeto.vercel.app/agendar` em ambas.
- [ ] Em cada uma das duas abas, preencha o **mesmo** barbeiro, **mesmo**
      serviço, **mesma** data e **mesmo** horário disponível.
- [ ] Deixe as duas abas prontas, com o formulário preenchido, faltando só
      clicar em confirmar/agendar.
- [ ] Clique em "agendar" nas duas abas o mais rápido possível, uma seguida
      da outra (num intervalo de 1-2 segundos no máximo).
- [ ] Resultado esperado: **uma aba confirma o agendamento normalmente, e a
      outra mostra a mensagem "Esse horário acabou de ser preenchido,
      escolha outro."** Esse é o comportamento correto — significa que a
      proteção contra agendamento duplicado está funcionando no banco de
      dados real.
- [ ] Se as **duas abas confirmarem o agendamento** (duas marcações para o
      mesmo horário), isso é um problema sério de double-booking — pare e
      avise quem programou o site antes de divulgar o site para clientes.

---

## Depois do primeiro deploy

- Deploys seguintes: basta enviar (`git push`) novas mudanças de código para
  o repositório — a Vercel faz o redeploy automaticamente. Você só repete os
  Passos 4 (migrate/seed) se houver mudanças na estrutura do banco de dados
  no futuro, e nesse caso normalmente só o `prisma migrate deploy` (sem
  `db seed` de novo, para não duplicar os dados iniciais).
- Guarde a senha do admin e a connection string do Supabase em um lugar
  seguro (gerenciador de senhas). Quem tiver a `DATABASE_URL` tem acesso
  total ao banco de dados do site.
