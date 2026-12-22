# Integração do QA Hub com GitHub

Este documento descreve como configurar e usar a integração que publica relatórios de execução e históricos de cenários no repositório GitHub configurado para cada projeto.

## O que é publicado

A integração tem dois fluxos:

1. **Relatório individual:** quando alguém registra uma execução na página de um cenário, o QA Hub tenta publicar um Markdown dessa execução. O arquivo inclui o projeto, cenário, resultado, horário da execução e observações. Se a publicação falhar, a execução continua salva no QA Hub e a página informa o erro.
2. **Histórico por pasta:** na página interna do projeto, o botão **Enviar históricos** envia um relatório consolidado para cada pasta de testes. Cada arquivo inclui os cenários da pasta e todas as execuções registradas para eles até aquele envio. Cenários sem pasta são agrupados em **Sem pasta**. Pastas sem execução também aparecem, com indicação de que ainda não têm histórico.

O envio por pasta é manual e representa uma cópia do estado dos históricos no momento do envio. Um envio posterior cria arquivos novos com outro horário; não substitui os envios anteriores.

## Onde encontrar as ações

Os cartões da lista de projetos ficam mais enxutos. Abra um projeto para encontrar suas ações no cabeçalho:

- **Enviar históricos** aparece quando o projeto tem owner e repositório configurados.
- **Editar projeto** aparece para o proprietário e abre o formulário de edição. A configuração do GitHub fica recolhida em **Integração GitHub**.

## Configuração

### Preparar o banco

Revise e execute manualmente `supabase/github_integration_stage.sql` no SQL Editor do Supabase. O script adiciona os campos GitHub à tabela `projects` e cria `github_connections`, que guarda tokens criptografados. Não é uma migração executada automaticamente pelo aplicativo.

### Preparar o OAuth App

Crie um GitHub OAuth App e configure o callback para cada ambiente. Para desenvolvimento local, use:

```text
http://localhost:3000/api/github/callback
```

Configure as variáveis de ambiente do servidor:

```env
GITHUB_OAUTH_CLIENT_ID=ID_DO_OAUTH_APP
GITHUB_OAUTH_CLIENT_SECRET=SEGREDO_DO_OAUTH_APP
GITHUB_TOKEN_ENCRYPTION_KEY=CHAVE_BASE64_DE_32_BYTES
SUPABASE_SECRET_KEY=CHAVE_PRIVADA_DO_SUPABASE
```

Gere uma chave de criptografia aleatória com:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Use chaves separadas por ambiente, configure-as também no ambiente de produção e nunca as publique no repositório. O escopo OAuth `repo` permite escrita nos repositórios aos quais a conta conectada tem acesso.

### Configurar cada projeto

Na edição do projeto, expanda **Integração GitHub** e preencha:

| Campo | Valor |
| --- | --- |
| Organização / owner | Nome da conta ou organização que aparece no endereço do repositório, por exemplo `Victor-Jhon`. |
| Repositório | Apenas o nome, sem owner, URL ou sufixo `.git`, por exemplo `qa-saas`. |
| Branch | Nome exato da branch existente, geralmente `main`. |
| Pasta de relatórios | Caminho base dentro do repositório, por padrão `qa-hub/reports`. |

O proprietário deve conectar sua conta GitHub pelo botão **Conectar conta**. Os envios usam a conexão GitHub do proprietário do projeto. Membros também podem enviar históricos consolidados, desde que tenham acesso ao projeto e a conexão do proprietário esteja ativa.

## Arquivos no repositório

Os relatórios por pasta usam esta estrutura:

```text
<pasta-base>/<projeto>/<pasta-de-testes>/historico-<data-e-hora-UTC>.md
```

Exemplo:

```text
qa-hub/reports/QA-hub/Login/historico-20261222-144137Z.md
qa-hub/reports/QA-hub/Dashboard/historico-20261222-144137Z.md
```

O horário de envio no nome do arquivo e no conteúdo é UTC, em formato ISO. O horário do commit também é registrado pelo GitHub. A API de conteúdo do GitHub cria um commit por arquivo publicado; por isso, um envio com várias pastas gera um commit para cada relatório.

Os relatórios individuais automáticos ficam diretamente na pasta base:

```text
<pasta-base>/<data-da-execução>-<id-da-execução>.md
```

Markdown é um arquivo de texto com extensão `.md`. O GitHub o mostra formatado com títulos, listas e seções.

## Resolver falhas comuns

- **GitHub não encontrou o repositório ou a branch (404):** confira se owner e repositório estão separados, se os nomes correspondem ao endereço do repositório e se a branch configurada existe. A conta GitHub conectada precisa ter acesso ao repositório.
- **A integração pede para conectar a conta:** o proprietário do projeto ainda não conectou o GitHub ou a conexão expirou. Reconecte em **Integração GitHub**.
- **Nenhum cenário para publicar:** crie ao menos um cenário no projeto e tente novamente.
- **O arquivo não aparece numa pasta vazia:** GitHub não armazena diretórios vazios; a pasta aparece depois que recebe o primeiro relatório.

## Rotas e implementação

- `app/api/github/connect/route.js`: inicia o OAuth.
- `app/api/github/callback/route.js`: recebe a autorização e salva a conexão criptografada.
- `app/api/github/status/route.js`: consulta a conta conectada.
- `app/api/github/report/route.js`: publica uma execução individual.
- `app/api/github/project-reports/route.js`: publica o histórico consolidado por pasta.
- `lib/github-integration.js`: autenticação, criptografia dos tokens e chamadas à API do GitHub.
- `app/project/[id]/page.js`: ações do cabeçalho interno do projeto.
- `app/projects/page.js`: formulário e campos da integração por projeto.
