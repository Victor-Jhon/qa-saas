# Ponto de retomada — SEO e monitoramento

Atualizado em 22/12/2026.

## Objetivo

Indexar e monitorar o site público do QA Hub, seguindo uma etapa por vez e com instruções simples.

## Site

- Domínio principal confirmado: `https://qahub-app.vercel.app`
- Repositório: `Victor-Jhon/qa-saas`, branch `main`.
- Último commit enviado: `838052d` (`feat: prepare SEO and site monitoring`).
- A Vercel mostrou o último deploy como concluído.

## O que já foi feito

- Metadados SEO, canonical e Open Graph na página principal.
- `robots.txt` e `sitemap.xml` publicados.
- O usuário abriu os dois endereços e confirmou que responderam corretamente.
- A meta tag fornecida pelo Search Console foi incluída no metadado do site; falta publicar e clicar em **Verificar**.
- O `robots.txt` permite rastrear `/` e exclui rotas internas e APIs.
- O sitemap contém a página inicial `https://qahub-app.vercel.app/`.
- O projeto passou no lint focado e no build de produção.
- O código tem suporte a verificação do Google (`GOOGLE_SITE_VERIFICATION`) e Bing (`BING_SITE_VERIFICATION`) por variável de ambiente.
- O código tem suporte opcional ao Google Tag Manager (`NEXT_PUBLIC_GTM_ID`), restrito às rotas públicas `/` e `/login`.

## Próximo passo exato

Configurar a propriedade no Google Search Console:

1. Acessar <https://search.google.com/search-console>.
2. Selecionar a propriedade `https://qahub-app.vercel.app/`.
3. Voltar à tela dos métodos de verificação e clicar em **Verificar** usando a opção **Tag HTML**.

Depois da verificação, enviar `sitemap.xml` e inspecionar a página inicial.

## Etapas seguintes

1. Search Console: verificar propriedade, enviar sitemap e inspecionar a página inicial.
2. PageSpeed Insights: executar análise mobile e desktop e registrar os resultados.
3. Bing Webmaster Tools: importar a propriedade verificada do Google ou verificar no Bing.
4. Google Analytics 4 e Google Tag Manager: criar propriedade GA4, fluxo Web e container Web; configurar GTM/GA4.
5. Meta: decidir se a necessidade é Conversions API para eventos/anúncios ou API de mensagens para WhatsApp/Messenger.

## Como retomar em outra conversa

Peça: **“Continue pelo checkpoint `docs/seo-monitoramento-checkpoint.md`.”**

Não inclua senhas, tokens privados ou chaves em mensagens. IDs públicos de verificação e o ID `GTM-...` podem ser configurados sem compartilhar credenciais de conta.
