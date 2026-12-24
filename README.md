# QA Hub

Aplicação web para organizar projetos de QA, cadastrar cenários, registrar execuções e acompanhar resultados. Projetos podem ser compartilhados com outras contas: proprietário e membros trabalham nos mesmos cenários, e as atividades do projeto ficam visíveis em notificações.

## Índice

- [O que o aplicativo oferece](#o-que-o-aplicativo-oferece)
- [Tecnologias](#tecnologias)
- [Executar localmente](#executar-localmente)
- [Rotas principais](#rotas-principais)
- [Como funciona o compartilhamento](#como-funciona-o-compartilhamento)
- [Notificações](#notificações)
- [Integração com GitHub](#integração-com-github)
- [SEO e monitoramento](#seo-e-monitoramento)
- [Perfil e autenticação](#perfil-e-autenticação)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Supabase e etapas SQL](#supabase-e-etapas-sql)
- [Comandos disponíveis](#comandos-disponíveis)

## O que o aplicativo oferece

- Página de apresentação e páginas de prévia visual do QA Hub.
- Autenticação por e-mail e senha; cadastro sem confirmação de e-mail e recuperação de senha.
- Projetos com criação, edição, arquivamento, restauração e exclusão permanente com confirmação por senha; a exclusão remove cenários e histórico e exige que os membros sejam removidos antes.
- Cenários de teste com título, observações e situação atual.
- Pastas opcionais para agrupar cenários por área, como Login, Dashboard e Interface; os totais e resultados continuam considerando todos os cenários do projeto.
- Histórico de execuções com resultado, observações e uma imagem de evidência opcional por execução (JPG, PNG ou WebP, até 5 MB).
- Integração opcional com GitHub: publicação automática de relatórios por execução e envio manual dos históricos agrupados por pasta de teste.
- Dashboard com projetos ativos, projetos compartilhados, quantidade de cenários e resultados.
- Compartilhamento de projeto com uma conta identificada por e-mail, lista de pessoas com acesso e remoção de membros pelo proprietário.
- Membros podem sair de projetos compartilhados; o projeto deixa de aparecer na lista da conta.
- Notificações no sino do cabeçalho para atividades nos projetos compartilhados.
- Nome de exibição editável no perfil; quando não há nome cadastrado, as telas mostram o e-mail.
- Interface responsiva em português brasileiro, com tema escuro.

## Tecnologias

- Next.js 16 com App Router e JavaScript.
- React 19.
- Tailwind CSS 4.
- Supabase Auth, PostgREST e PostgreSQL com Row Level Security (RLS).
- Recharts para gráficos, Framer Motion para transições e Lucide para ícones.

## Executar localmente

Requisitos: Node.js e npm instalados, além de um projeto Supabase configurado.

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie `.env.local` na raiz com as credenciais públicas do projeto Supabase:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICA_ANON
   NEXT_PUBLIC_APP_URL=https://qa.seudominio.com
   SUPABASE_SECRET_KEY=sb_secret_SUA_CHAVE_PRIVADA
   GITHUB_OAUTH_CLIENT_ID=ID_DO_OAUTH_APP
   GITHUB_OAUTH_CLIENT_SECRET=SEGREDO_DO_OAUTH_APP
   GITHUB_TOKEN_ENCRYPTION_KEY=CHAVE_BASE64_DE_32_BYTES
   NEXT_PUBLIC_GTM_ID=GTM-XXXXXXXX
   GOOGLE_SITE_VERIFICATION=TOKEN_DO_SEARCH_CONSOLE
   BING_SITE_VERIFICATION=TOKEN_DO_BING_WEBMASTER
   ```

   Em produção, configure `NEXT_PUBLIC_APP_URL` na Vercel com `https://qahub-app.vercel.app` e aplique a Production. No Supabase, defina esse endereço como Site URL, adicione `https://qahub-app.vercel.app/auth/callback` em Redirect URLs, desative **Confirm email** em **Authentication > Sign In / Providers > User Signups** e desative **Enable magic links and email OTP** no provedor **Email**. Novas contas entram com a senha escolhida sem verificar o e-mail informado; a recuperação de senha continua enviando um link.

   O cliente Supabase é criado em `lib/supabase.js`. Não coloque chaves `service_role` no navegador e não envie `.env.local` ao Git.

3. Inicie o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

4. Abra <http://localhost:3000>.

A raiz apresenta `public/design-preview.html`. Uma segunda prévia de interface fica em `public/app-preview.html`. A área autenticada usa os componentes React em `app/`.

A chave `SUPABASE_SECRET_KEY` e usada somente pela rota de exclusao no servidor. Nunca use o prefixo `NEXT_PUBLIC_` nela. Configure-a tambem nas variaveis de Production da Vercel; nao envie `.env.local` ao Git.

## Integração com GitHub

Para habilitar os relatórios no GitHub, crie um **GitHub OAuth App** com callback `http://localhost:3000/api/github/callback` para desenvolvimento. Configure as variáveis `GITHUB_OAUTH_CLIENT_ID` e `GITHUB_OAUTH_CLIENT_SECRET` acima. O OAuth App usa o escopo `repo`, necessário para escrever em repositórios privados; isso autoriza o app a acessar os repositórios privados disponíveis à conta conectada.

Gere a chave de criptografia com Node.js: `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` e salve em `GITHUB_TOKEN_ENCRYPTION_KEY`. Use uma chave exclusiva em cada ambiente e não a coloque no Git. O servidor precisa de `SUPABASE_SECRET_KEY` para persistir tokens criptografados.

Antes de usar, revise e aplique manualmente `supabase/github_integration_stage.sql` no projeto Supabase. O proprietário conecta sua conta GitHub e configura owner, nome do repositório, branch e pasta base nas opções do projeto. Os detalhes de configuração, os dois modos de publicação, a estrutura de diretórios e os passos para resolver erros estão em [docs/github-integration.md](docs/github-integration.md).

## SEO e monitoramento

A aplicação publica metadados SEO, `robots.txt` e `sitemap.xml`. O passo a passo de Search Console, PageSpeed Insights, Bing Webmaster Tools, Google Analytics/Tag Manager e a decisão sobre APIs da Meta está em [docs/seo-monitoramento.md](docs/seo-monitoramento.md).

Para habilitar foto de perfil e exclusao de conta, execute `supabase/profile_and_account_deletion.sql` no SQL Editor do Supabase. O script cria o bucket de fotos e as politicas de acesso, alem da funcao que remove projetos proprios, cenarios, execucoes e dados associados antes de excluir a conta Auth.

Para cadastrar um link externo por projeto, execute `supabase/project_url_stage.sql` no SQL Editor do Supabase. O campo **Link do projeto** fica separado da descrição; ao abrir um projeto, a descrição aparece em uma janela e os links nela e no campo próprio podem ser acessados.

Para organizar cenários em pastas, execute `supabase/test_folders_stage.sql` no SQL Editor do Supabase. A pasta é opcional e pode ser informada ao criar um cenário ou alterada na página dele; cenários sem pasta ficam em **Sem pasta**.

## Rotas principais

| Rota | Função |
| --- | --- |
| `/` | Apresentação visual do QA Hub. Usuários autenticados são encaminhados ao dashboard. |
| `/login` | Entrar, criar conta com senha e recuperar senha. |
| `/auth/callback` | Validar o link/código enviado pelo Supabase Auth e concluir a sessão. |
| `/set-password` | Definir ou redefinir a senha após abrir um link válido. |
| `/api/account/delete` | Validar a sessao e senha, remover os dados proprios e excluir a conta Auth. |
| `/dashboard` | Resumo de projetos e cenários. |
| `/projects` | Projetos ativos, compartilhamento e gestão de membros. |
| `/archived` | Projetos arquivados e ações de restauração/exclusão. |
| `/project/[id]` | Cenários associados a um projeto e registro de resultados. |
| `/test/[id]` | Detalhes de um cenário e histórico de execuções. |

O layout compartilhado em `app/layout.js` controla a sessão, a navegação, o perfil e o sino de notificações. A validação de acesso aos dados é feita no Supabase pelas políticas RLS; esconder um botão no navegador não substitui essa proteção.

## Como funciona o compartilhamento

`projects.owner_id` continua identificando o proprietário. A tabela `project_members` associa outros usuários aos projetos sem transferir a propriedade.

| Ação | Proprietário | Membro |
| --- | --- | --- |
| Ver projeto e seus cenários | Sim | Sim |
| Criar e editar cenários | Sim | Sim |
| Registrar execuções | Sim | Sim |
| Ver pessoas com acesso | Sim | Sim |
| Compartilhar ou remover membros | Sim | Não |
| Arquivar/restaurar projeto | Sim | Não |
| Excluir cenário ou projeto | Conforme regras do projeto | Não |

O compartilhamento inicial procura uma conta pelo e-mail. O proprietário vê a lista de pessoas; membros também podem abrir **Pessoas** para identificar proprietário e colegas. O dashboard considera compartilhado um projeto ativo tanto para o membro quanto para o proprietário que o compartilhou.

O banco aplica as permissões sobre projetos, cenários e execuções. Funções RPC validam a identidade do usuário ao compartilhar, listar ou remover membros. Consulte [docs/project-sharing-map.md](docs/project-sharing-map.md) para o fluxo e as regras com mais detalhe.

## Notificações

O sino lista atividades dos projetos compartilhados e mostra a quantidade não lida. A lista é atualizada ao abrir o sino e por consulta periódica a cada 30 segundos. Abrir um aviso leva ao projeto e marca o aviso como lido; também é possível marcar os avisos listados como lidos.

O banco registra:

- Inclusão e remoção de membros.
- Renomeação, alteração da descrição, arquivamento e restauração de projeto.
- Criação, edição de título/observações e remoção de cenários.
- Execuções registradas; uma execução com resultado `falhou` aparece como falha.

O proprietário e os membros ativos recebem as notificações. Atividades comuns só são armazenadas quando o projeto está compartilhado; alterações de membros são registradas durante a entrada/saída. A tabela tem RLS para que cada conta leia e marque como lidas apenas as próprias notificações.

## Perfil e autenticação

O avatar no cabeçalho ou o botão **Meu perfil** abre a edição do nome de exibição. O nome é salvo nos metadados do Supabase Auth (`full_name` e `name`) e usado nas listas de participantes e notificações, com e-mail como alternativa.

No cadastro, a pessoa informa e-mail, senha e confirmação da senha; as senhas precisam coincidir. A pessoa entra sem confirmar o e-mail, então o endereço informado não é verificado. Para contas existentes sem senha ou para recuperar o acesso, use **Esqueci a senha**; o Supabase envia o link de recuperação, tratado pelo callback antes de abrir `/set-password`, onde a senha nova também deve ser confirmada.

A janela **Meu perfil** permite enviar uma foto JPG, PNG ou WebP de ate 5 MB. As fotos ficam em um bucket publico; nao envie imagens sensiveis. A opcao **Excluir conta** pede a senha atual e remove a conta, os projetos de propriedade da pessoa, cenarios, execucoes, fotos e os acessos compartilhados desses projetos.

## Estrutura do repositório

```text
app/
  auth/callback/       Callback dos links de autenticação
  archived/            Projetos arquivados
  dashboard/           Dashboard e métricas
  login/               Login, cadastro com senha e recuperação
  project/[id]/        Cenários de um projeto
  projects/            Lista de projetos e compartilhamento
  set-password/        Configuração de senha por link
  test/[id]/           Detalhe do cenário e histórico
  NotificationBell.js  Sino e lista de notificações
  layout.js            Sessão, navegação, perfil e notificações
  page.js              Página inicial
lib/supabase.js        Cliente Supabase do navegador
public/                Pré-visualizações HTML e arquivos estáticos
supabase/              Etapas SQL, políticas, funções e triggers
 docs/                  Documentação complementar
```

## Supabase e etapas SQL

Os arquivos em `supabase/` são scripts para revisão e execução no SQL Editor; não são executados automaticamente pelo Next.js. Alguns scripts são etapas únicas e param se detectarem objetos existentes. Não os execute novamente sem conferir o estado do banco.

As etapas de compartilhamento e notificações confirmadas nesta implementação foram executadas no projeto Supabase:

1. `project_sharing_stage.sql` — tabela de membros, RPCs e políticas de acesso compartilhado.
2. `project_sharing_people_stage.sql` — RPC segura para listar proprietário e membros ativos de um projeto.
3. `project_notifications_stage.sql` — tabela de notificações, RLS e triggers de atividade.

Outros scripts documentam a preparação de propriedade, histórico de execução, sincronização de status, arquivamento e rotinas antigas de transferência. Eles podem depender da estrutura atual ou ser etapas mutuamente exclusivas. Consulte cada cabeçalho SQL e valide o banco antes de executar qualquer um.

Para anexar imagens às execuções, revise e aplique `supabase/execution_evidence_stage.sql` no SQL Editor antes de publicar a interface que usa esse recurso. O script cria um bucket privado e políticas para que apenas pessoas com acesso ao projeto vejam as evidências.

## Comandos disponíveis

```bash
npm run dev    # servidor local em http://localhost:3000
npm run build  # build de produção
npm run start  # servidor de produção
npm run lint   # ESLint
```

Não há uma suíte de testes automatizados configurada atualmente.
