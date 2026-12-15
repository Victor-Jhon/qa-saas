# Proposta: compartilhar projetos do QA Hub

Este documento descreve uma proposta para permitir que o proprietario de um projeto compartilhe o acesso com outra conta do QA Hub. E somente um mapeamento para revisao: nao altera o aplicativo nem o Supabase.

## Objetivo

Compartilhar um projeto sem trocar seu proprietario. O proprietario e o membro conseguem consultar o projeto, criar cenarios de teste e registrar execucoes. O acesso a um projeto compartilhado nao deve revelar os demais projetos do proprietario.

## Como funciona hoje

- `projects.owner_id` define um unico proprietario.
- As politicas registradas em `supabase/owner_isolation_rls.sql` permitem acesso a projetos somente ao proprietario.
- Os cenarios pertencem ao projeto por `test_cases.project_id`, atualmente do tipo `TEXT`.
- A etapa de historico em `supabase/test_executions_stage.sql` tambem valida o proprietario antes de permitir leitura ou registro de execucoes.
- A acao atual `Transferir` troca `owner_id`; depois disso, o proprietario anterior perde acesso.

## Modelo proposto

Manter `projects.owner_id` como proprietario e criar uma tabela `project_members` para os acessos compartilhados:

| Campo | Finalidade |
| --- | --- |
| `project_id` | Projeto compartilhado |
| `user_id` | Conta que recebeu acesso |
| `role` | Permissao do membro; inicialmente `editor` |
| `invited_by` | Proprietario que concedeu acesso |
| `created_at` | Data em que o acesso foi concedido |

A combinacao de `project_id` e `user_id` deve ser unica. Um proprietario nao precisa de uma linha propria em `project_members`.

### Fluxo inicial recomendado

1. O proprietario escolhe **Compartilhar** no cartao do projeto.
2. Informa o email de uma conta ja cadastrada no QA Hub.
3. O servidor confere se quem compartilha e realmente o proprietario e adiciona o membro.
4. O membro passa a ver aquele projeto na lista e no dashboard.
5. Ambos podem criar cenarios e registrar resultados e observacoes de execucao.
6. O proprietario pode remover o acesso depois. A propriedade e os dados continuam com ele.

Para a primeira versao, compartilhar apenas com uma conta existente evita depender de envio de email ou de um fluxo separado de aceitacao de convite. Se o email ainda nao tiver uma conta, a interface deve informar isso e pedir que a pessoa se cadastre antes.

## Permissoes propostas

| Acao | Proprietario | Membro editor |
| --- | --- | --- |
| Ver projeto e seus cenarios | Sim | Sim |
| Criar cenarios | Sim | Sim |
| Editar titulo e observacoes do cenario | Sim | Sim |
| Registrar execucao e observacoes | Sim | Sim |
| Excluir cenario | Sim | Nao, inicialmente |
| Arquivar ou restaurar projeto | Sim | Nao |
| Compartilhar ou remover membros | Sim | Nao |
| Transferir propriedade | Sim | Nao |
| Excluir projeto | Sim, conforme regras atuais | Nao |

Manter exclusao, arquivamento e gestao de acesso com o proprietario reduz o risco de um membro remover dados ou retirar o acesso de todos. A permissao de editar cenarios existentes pode ser limitada ao proprietario caso se prefira que membros apenas criem e executem.

## Mudancas tecnicas necessarias

### Supabase e seguranca

- Criar `project_members` com chaves estrangeiras, unicidade e RLS habilitada.
- Permitir que um usuario leia seus proprios acessos; a listagem de membros do projeto pode ser fornecida por uma funcao restrita ao proprietario.
- Criar funcoes seguras para adicionar e remover membros por email. Elas devem validar a sessao, a propriedade, o projeto e impedir compartilhar consigo mesmo.
- Atualizar as politicas de `projects` para leitura pelo proprietario ou membro, mantendo insercao, arquivamento, exclusao e alteracao de `owner_id` sob controle do proprietario.
- Atualizar as politicas de `test_cases` para que membros leiam, criem e editem cenarios somente nos projetos compartilhados.
- Atualizar leitura e insercao em `test_executions` para membros. `executed_by` continua vindo de `auth.uid()` para identificar quem registrou o resultado.
- Preservar o historico append-only e os triggers de sincronizacao de status.
- Revalidar os grants e as politicas existentes para evitar que uma politica permissiva antiga abra acesso alem do esperado.

As politicas de banco sao a barreira de seguranca; esconder botoes na interface, sozinho, nao protege os dados.

### Aplicativo

- Trocar **Transferir** por **Compartilhar** para proprietarios.
- Adicionar uma tela/modal para informar email, ver membros atuais e remover acesso.
- Identificar projetos compartilhados na lista, sem confundi-los com projetos proprios.
- Ocultar acoes exclusivas do proprietario para membros.
- Manter a criacao de cenarios e o registro de execucoes disponiveis para ambos.
- Atualizar dashboard, projetos arquivados, consultas de cenarios e historico para trabalhar com projetos proprios e compartilhados.
- Manter a transferencia de propriedade como uma acao separada, se ela ainda for desejada.

## Ordem sugerida de entrega

1. Confirmar as permissoes e o fluxo de convite deste documento.
2. Preparar uma etapa SQL revisavel para tabela, funcoes, grants e RLS; nao executar ate revisao.
3. Adaptar o aplicativo para mostrar projetos compartilhados e gerenciar membros.
4. Validar os casos de permissao com duas contas: proprietario e membro.
5. Aplicar a etapa de banco no Supabase e publicar o aplicativo em coordenacao, para evitar que a interface dependa de politicas ainda nao aplicadas.

## Criterios de aceite

- O proprietario continua vendo e administrando o projeto apos compartilhar.
- O membro ve somente o projeto compartilhado e seus dados associados.
- O membro consegue criar um cenario e registrar uma execucao.
- Um usuario sem acesso nao consegue ler nem alterar o projeto por chamadas diretas ao Supabase.
- Remover um membro encerra seu acesso sem excluir projetos, cenarios ou historico.
- A transferencia de propriedade continua distinta do compartilhamento.

## Decisoes do escopo aprovado

- O compartilhamento inicial e feito pelo email de uma conta ja cadastrada no QA Hub.
- O membro editor pode criar e editar cenarios e registrar execucoes.
- Exclusao de cenarios, arquivamento, exclusao de projeto e gestao de membros ficam com o proprietario.
- A acao visivel de transferencia foi substituida por **Compartilhar** na interface. A rotina antiga de transferencia no banco permanece sem botao no app.
- A etapa SQL foi criada em `supabase/project_sharing_stage.sql`, mas ainda precisa ser revisada e aplicada no Supabase.

