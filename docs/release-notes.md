# Registro de alterações do QA Hub

## Pacote preparado para publicação — 22/12/2026

Este pacote reúne as alterações de produto, documentação e SEO preparadas no commit `feat: prepare SEO and site monitoring`, além da correção do texto na página do cenário de teste.

### Ajuste de verificação do Search Console

- Adicionada ao metadado HTML inicial a tag de verificação fornecida para `https://qahub-app.vercel.app/`.
- Atualizados os passos e o checkpoint para refletir que falta publicar e clicar em **Verificar** no Search Console.

### Projetos e cenários

- As ações **Editar projeto** e **Enviar históricos** ficam no cabeçalho interno do projeto para reduzir a quantidade de botões nos cartões.
- A configuração GitHub do projeto fica recolhida no formulário de edição.
- O campo da pasta no detalhe do cenário agora mostra corretamente **Pasta do cenário**.
- As mensagens de erro ao salvar a pasta também usam acentuação correta.

### Integração GitHub

- Conexão da conta GitHub via OAuth e armazenamento criptografado dos tokens no servidor.
- Configuração de owner, repositório, branch e caminho base por projeto.
- Publicação automática de um relatório Markdown para cada execução registrada.
- Envio manual dos históricos completos, agrupados por pasta de testes, com data e hora do envio.
- Verificação de acesso atual ao projeto antes de uma publicação individual.

### SEO e monitoramento

- Metadados em português, canonical, Open Graph e Twitter no layout principal.
- `robots.txt` e `sitemap.xml` gerados pelo App Router; rotas autenticadas e APIs ficam fora do rastreamento.
- Suporte a códigos de verificação do Google Search Console e Bing Webmaster Tools por variável de ambiente.
- Suporte opcional a Google Tag Manager, restrito às rotas públicas `/` e `/login`.
- Roteiro de configuração e validação em `docs/seo-monitoramento.md`.

### Documentação e artefatos

- Atualização do README com a integração GitHub e os passos de SEO e monitoramento.
- Guia detalhado da integração GitHub em `docs/github-integration.md`.
- PDF de funcionalidades em `docs/qa-hub-funcionalidades.pdf` e script para regenerá-lo em `scripts/generate-functionalities-pdf.mjs`.
- `.gitattributes` identifica PDFs como arquivos binários para o Git.
