# SEO e monitoramento do QA Hub

Este guia acompanha a configuração para o domínio público `https://qahub-app.vercel.app`. Os arquivos e verificações externas só estarão ativos depois que a versão atual for publicada na Vercel.

## Estado atual

| Item | Estado |
| --- | --- |
| Metadados SEO, título, descrição, canonical e Open Graph | Implementados no código; aguardam publicação. |
| `robots.txt` e `sitemap.xml` | Implementados; aguardam publicação e conferência no domínio. |
| Google Search Console | Meta tag de verificação adicionada; aguardando publicação e clique em **Verificar**. |
| PageSpeed Insights | Aguardando execução dos relatórios mobile e desktop. |
| Bing Webmaster Tools | Aguardando cadastro ou importação do Search Console. |
| Google Analytics 4 e Google Tag Manager | Integração preparada; falta criar o container e informar o ID `GTM-...`. |
| Meta | Aguardando identificar qual API é desejada. |

## 1. Publicar e conferir os arquivos SEO

Depois que a versão for publicada, abra:

- `https://qahub-app.vercel.app/robots.txt`
- `https://qahub-app.vercel.app/sitemap.xml`
- `https://qahub-app.vercel.app/`

O sitemap inclui a página pública inicial. As telas de dashboard, projetos, cenários, login, autenticação e APIs são excluídas do rastreamento em `robots.txt`.

## 2. Google Search Console

1. Entre no [Google Search Console](https://search.google.com/search-console) e adicione a propriedade `https://qahub-app.vercel.app/` como **prefixo do URL**. A verificação de domínio por DNS exige controle do domínio; para o endereço hospedado no subdomínio Vercel, use uma propriedade por prefixo e um método de verificação oferecido pelo Google.
2. Escolha a verificação por **tag HTML** e copie somente o valor do atributo `content` da meta tag.
3. O valor de verificação atual já está no metadado do site. Um novo valor pode ser definido pela variável `GOOGLE_SITE_VERIFICATION`.
4. Publique a versão atual, volte ao Search Console e clique em **Verificar**.
5. Em **Sitemaps**, envie `sitemap.xml`.
6. Use **Inspeção de URL** para testar a página inicial e solicitar indexação.

O código já inclui a meta tag quando `GOOGLE_SITE_VERIFICATION` está configurada. A verificação comprova a propriedade; não garante uma posição específica nem indexação imediata.

## 3. PageSpeed Insights

Execute o [PageSpeed Insights](https://pagespeed.web.dev/) para `https://qahub-app.vercel.app/` em **mobile** e **desktop**. Guarde as pontuações e os itens recomendados para comparar depois das correções. O relatório pode mostrar dados de laboratório e, quando o site tiver dados de usuários suficientes no Chrome, dados reais de campo.

## 4. Bing Webmaster Tools

1. Entre no [Bing Webmaster Tools](https://www.bing.com/webmasters/).
2. Importe o site já verificado no Google Search Console, se essa opção estiver disponível, ou adicione `https://qahub-app.vercel.app/` manualmente.
3. Se usar verificação por meta tag, configure o valor de `content` em `BING_SITE_VERIFICATION` na Vercel e publique a versão.
4. Confirme a verificação e envie `https://qahub-app.vercel.app/sitemap.xml` se o Bing ainda não o importar.

## 5. Google Analytics 4 e Google Tag Manager

1. Crie uma propriedade GA4 e um fluxo de dados **Web** para `https://qahub-app.vercel.app/`. Guarde o ID de medição `G-...`.
2. Crie um container Web no Google Tag Manager e guarde o ID `GTM-...`.
3. Na Vercel, configure `NEXT_PUBLIC_GTM_ID` com o ID do container e publique a versão.
4. No Tag Manager, crie uma tag **Google tag** com o ID `G-...` e use o acionador de visualização de página. A instalação do QA Hub carrega o container apenas nas páginas públicas `/` e `/login`.
5. Para navegação entre essas duas rotas sem recarregar a página, configure também um acionador de evento personalizado chamado `qa_hub_virtual_page_view` e envie os parâmetros `page_path` e `page_title` como visualização de página do GA4.
6. Use **Preview** no Tag Manager para validar e depois publique o container. No GA4, confira o relatório **Tempo real**.

O componente de analytics não envia eventos de navegação de projetos, cenários ou dashboard, evitando registrar seus identificadores no Analytics. Configure as opções de consentimento e privacidade aplicáveis ao site antes de ativar as tags.

## 6. Identificar a API da Meta

“API de conversação da Meta” pode significar produtos diferentes:

- **Conversions API:** envia eventos de ações do site para medição e atribuição de anúncios no Meta Events Manager. Para esta opção serão necessários o identificador do conjunto de dados/Pixel, um token e a definição dos eventos que podem ser enviados.
- **API do WhatsApp/Messenger:** integra envio e recebimento de mensagens. Exige configuração de um app e conta empresarial Meta, além de credenciais e webhooks.

Não configure nenhuma delas até escolher o objetivo. Se a intenção é medir visitas, cadastros ou outras ações para anúncios, a opção provável é **Conversions API**; para conversar com visitantes, é a integração de mensagens.

## Fontes oficiais

- [Verificar propriedade no Search Console](https://support.google.com/webmasters/answer/9008080)
- [Adicionar propriedade ao Search Console](https://support.google.com/webmasters/answer/34592)
- [Enviar sitemap ao Search Console](https://support.google.com/webmasters/answer/7451001)
- [Inspeção de URL no Search Console](https://support.google.com/webmasters/answer/9012289)
- [Sobre o PageSpeed Insights](https://developers.google.com/speed/docs/insights/v5/about)
- [Adicionar e verificar site no Bing Webmaster Tools](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b)
- [Configurar o Google tag no GA4](https://support.google.com/analytics/answer/15756615)
- [Parâmetros da Meta Conversions API](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/)
