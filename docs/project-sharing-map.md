# Compartilhamento de projetos — QA Hub

Este documento registra o modelo de acesso implementado, as decisões aprovadas e as etapas SQL relacionadas ao compartilhamento. Ele substitui o mapeamento inicial, que descrevia a funcionalidade como uma proposta.

## Objetivo e estado

O proprietário pode dar acesso a um projeto sem transferir sua propriedade. Proprietário e membros podem trabalhar nos cenários e execuções do projeto. Os membros não recebem acesso aos outros projetos do proprietário.

O compartilhamento, a listagem de pessoas e as notificações de atividade estão implementados no aplicativo. O usuário confirmou a execução bem-sucedida no Supabase (`Success. No rows returned`) das etapas:

- `supabase/project_sharing_stage.sql`
- `supabase/project_sharing_people_stage.sql`
- `supabase/project_notifications_stage.sql`

## Modelo de dados

### `projects`

`owner_id` identifica quem mantém a propriedade e as ações administrativas do projeto.

### `project_members`

| Campo | Uso |
| --- | --- |
| `project_id` | Projeto ao qual a pessoa tem acesso. |
| `user_id` | Conta que recebeu acesso. |
| `role` | Papel inicial `editor`. |
| `invited_by` | Conta que concedeu o acesso. |
| `created_at` | Data de inclusão. |

A combinação `project_id` e `user_id` é única. O proprietário não precisa estar cadastrado como membro.

### `project_notifications`

Cada atividade cria uma linha para cada participante do projeto. A tabela armazena o projeto, a pessoa que realizou a ação, um resumo, a data e `read_at`. A política RLS limita leitura e atualização às notificações da própria conta. O aplicativo só tem permissão para atualizar `read_at`.

## Permissões

| Ação | Proprietário | Membro editor |
| --- | --- | --- |
| Consultar projeto e cenários | Sim | Sim |
| Criar e editar cenários | Sim | Sim |
| Registrar e consultar execuções | Sim | Sim |
| Ver proprietário e membros | Sim | Sim |
| Compartilhar ou remover membro | Sim | Não |
| Arquivar e restaurar projeto | Sim | Não |
| Sair do projeto compartilhado | Não se aplica | Sim |
| Excluir cenário ou projeto | Conforme as regras do banco | Não |

As políticas RLS do Supabase são a barreira efetiva de segurança. A interface também oculta ações administrativas de membros, mas essa ocultação não substitui as políticas do banco.

## Fluxo de compartilhamento

1. O proprietário abre **Compartilhar** no cartão do projeto.
2. Informa o e-mail de uma conta QA Hub já cadastrada.
3. A RPC `share_project_with_email` valida a sessão e a propriedade e inclui o usuário em `project_members`.
4. O projeto aparece para a pessoa membro, que pode criar/editar cenários e registrar execuções.
5. A opção **Pessoas** abre uma janela com proprietário e membros, disponível para todos os participantes.
6. O proprietário pode remover o acesso de um membro. O projeto, os cenários e o histórico permanecem.

Para uma pessoa que ainda não tem conta, o primeiro acesso por e-mail na página de login pode iniciar a criação da conta e o fluxo para configurar uma senha. Depois da conta estar disponível, o proprietário compartilha o projeto pelo e-mail cadastrado.

## Dashboard

A métrica **Projetos compartilhados** inclui projetos ativos em ambos os lados:

- Para a pessoa membro, inclui projetos nos quais sua conta está em `project_members`.
- Para o proprietário, inclui projetos próprios ativos que tenham pelo menos um membro.

O dashboard combina a consulta de participações do usuário com a RPC `list_project_members` para os projetos próprios.

## Lista de pessoas

A RPC `list_project_people` devolve o proprietário e os membros do projeto ao qual a pessoa autenticada tem acesso. Cada item inclui identificador, nome, e-mail e indicação de proprietário. A função lê `full_name` ou `name` dos metadados do Supabase Auth; sem nome de exibição, retorna o e-mail.

O usuário altera o nome em **Meu perfil**. O nome é gravado nos metadados do Auth e não exige alteração de esquema SQL.

## Notificações de atividade

O sino fica no cabeçalho. A lista atualiza quando aberta e por polling a cada 30 segundos. Abrir um aviso marca a linha como lida e leva à página do projeto. Também há ação para marcar os avisos carregados como lidos.

Os triggers criam notificações para proprietário e membros ativos, incluindo a pessoa que executou a ação. São cobertos:

- Inclusão ou remoção de membros.
- Mudança de nome ou descrição, arquivamento e restauração do projeto.
- Criação, edição de título/observações ou remoção de cenário.
- Registro de execução; resultado `falhou` recebe resumo de falha.

Atividades comuns não geram avisos em projetos sem membros. Eventos de entrada/saída são tratados para também notificar o proprietário quando o último membro sai.

## Etapas SQL

### Compartilhamento (`project_sharing_stage.sql`)

Cria `project_members`, funções RPC e atualiza as políticas de `projects`, `test_cases` e `test_executions`. Depende das tabelas existentes, `projects.owner_id`, `projects.deleted_at`, `test_cases.project_id` como texto e `test_executions.executed_by`.

### Consulta de participantes (`project_sharing_people_stage.sql`)

Cria a função `list_project_people(uuid)`. A execução é permitida ao proprietário ou a um membro do projeto indicado. A função retorna nome e e-mail dos participantes daquele projeto.

### Notificações (`project_notifications_stage.sql`)

Cria a tabela `project_notifications`, políticas RLS, permissões e triggers para os eventos descritos acima. Depende de `project_members`, `projects`, `test_cases` e `test_executions`.

### Criação de projetos (`create_project_rpc_stage.sql`)

Cria a RPC `create_project(text, text)`, executável somente por usuários autenticados. A função atribui `owner_id` usando `auth.uid()` no banco. O fluxo de criação em `app/projects/page.js` depende desta etapa.

`supabase/project_url_stage.sql` adiciona `projects.project_url` e atualiza a criação para receber o link externo separado da descrição. Execute essa etapa para habilitar a criação e edição do link no aplicativo.

`supabase/test_folders_stage.sql` adiciona `test_cases.folder_name`, opcional, para agrupar cenários por área. A tela continua calculando os totais sobre todos os cenários, independentemente da pasta.

### Exclusão permanente e saída de membro (`archive_projects.sql`)

A versão atual de `permanently_delete_archived_project(uuid)` exige o proprietário, um projeto arquivado, nenhum membro vinculado e uma autenticação por senha recente. Em uma transação, remove o histórico de execuções, os cenários, os dados auxiliares de propriedade e o projeto. O app pede a senha antes de chamar a RPC e oferece ao proprietário o gerenciamento de membros também na lista de projetos arquivados.

O mesmo arquivo cria `leave_project(uuid)`, que permite a um membro sair do projeto. O projeto deixa de aparecer na lista desse membro.

As etapas de compartilhamento, consulta de participantes, notificações, criação de projetos e a versão atualizada de `archive_projects.sql` foram aplicadas no Supabase e confirmadas pelo usuário. A função `create_project(text, text)` foi confirmada com `Success. No rows returned`; a exclusão permanente atual também foi validada pelo usuário. Scripts SQL antigos de preparação de propriedade, histórico ou transferência não devem ser executados novamente sem avaliar a estrutura atual: alguns são etapas únicas e interrompem quando encontram objetos existentes.

## Arquivos da aplicação

- `app/projects/page.js`: lista, compartilhamento, saída e remoção de membros, exclusão permanente com senha e janela de pessoas.
- `app/dashboard/page.js`: contagem de projetos ativos e compartilhados e seus indicadores.
- `app/project/[id]/page.js`: cenários e execução colaborativa.
- `app/test/[id]/page.jsx`: detalhes e histórico de execução.
- `app/NotificationBell.js`: lista, contagem, leitura e navegação das notificações.
- `app/layout.js`: sessão, perfil, nome de exibição, sino e navegação global.
- `app/login/page.js`: login, cadastro e primeiro acesso por link.

## Cuidados de manutenção

- Não conceda leitura direta irrestrita de `project_members`; as funções RPC verificam o projeto e o usuário.
- Preserve o isolamento de RLS para projetos, cenários, execuções e notificações.
- Se o schema de notificações mudar, alinhe os nomes de campos usados em `app/NotificationBell.js`.
- Se os tipos de atividade forem alterados, ajuste em conjunto os triggers do SQL e a interface de notificações.
- O compartilhamento atual é por e-mail de uma conta QA Hub; o envio do link de primeiro acesso e a concessão de acesso ao projeto são passos separados.
