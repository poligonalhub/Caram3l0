# Fontes de editais: reconhecimento

Só registra o que foi observado em respostas reais. As fixtures estão em `test/fixtures/<fonte>/`.

**Fontes da v1, confirmadas por João Mário em 23/12/2026 (✋ ticket 02):**

1. **JP Cultura** como primeira fonte (ticket 03): API estruturada e só com editais do município.
2. **Mapa da Cultura** como segunda (ticket 06): mesma API, mas a maior parte do que está aberto não é edital. Precisa de filtro.
3. **Funjope** como terceira (ticket 09): são notícias, não editais estruturados, mas anuncia seleções que não estão no JP Cultura.
4. **SECULT-PB** fora da v1, enquanto o site bloquear acesso automatizado.

O ticket 03 sugeria começar pelo Mapa da Cultura "ou a fonte aprovada no 02"; a fonte aprovada para começar é o JP Cultura.

## JP Cultura

- **URL**: https://jpcultura.joaopessoa.pb.gov.br/oportunidades/ (item: `/oportunidade/<id>/`)
- **robots.txt**: não existe (404). Nenhum link de termos de uso encontrado na página de oportunidade examinada.
- **API**: sim, Mapas Culturais. `GET /api/opportunity/find` com `@select`, `@order`, `@limit` e `@page`; o total vem no cabeçalho `API-Metadata`. 44 oportunidades, 1 com prazo aberto na data da coleta.
- **RSS**: não encontrado. A página do item não anuncia feed e `/oportunidades/rss` devolve HTML.
- **HTML**: página do item responde 200, com cerca de 760 KB. Desnecessário.
- **Estratégia**: `api`
- **Campos disponíveis**: `id`, `name`, `shortDescription`, `registrationFrom`, `registrationTo` (com fuso `America/Recife`), `ownerEntity` (órgão), `files.downloads`, `updateTimestamp`; nem sempre preenchidos: `totalResource` (16 de 20) e `registrationProponentTypes` (15 de 20).
- **Campos ausentes**: número e ano do edital só aparecem dentro do título, e nem sempre. Não há tipo de documento: `files.downloads` mistura anexos e resultados. No item 292, nenhum dos arquivos listados é o edital principal.
- **Data da coleta**: 23/12/2026

## Mapa da Cultura

- **URL**: https://mapa.cultura.gov.br/oportunidades/ (item: `/oportunidade/<id>/`)
- **robots.txt**: não existe (404). Nenhum link de termos de uso encontrado na página de oportunidade examinada.
- **API**: sim, a mesma do JP Cultura. 367 oportunidades listadas, 66 com prazo aberto.
- **RSS**: não encontrado. A página do item não anuncia feed e `/oportunidades/rss` devolve HTML.
- **HTML**: página do item responde 200, com cerca de 1 MB. Desnecessário.
- **Estratégia**: `api`
- **Campos disponíveis**: os mesmos do JP Cultura. Fluxo contínuo aparece com prazo `2111-01-01` (39 das 66 abertas), que deve virar `rolling`, nunca data real.
- **Campos ausentes**: não há indicação de que o item seja um edital oficial. Qualquer pessoa publica: há cursos, grupos musicais e testes. Só 7 das 66 têm "edital", "chamamento" ou "chamada pública" no título, e 2 dessas são testes. O filtro `@verified=1` devolve zero itens. Não há estado ou município no que foi coletado.
- **Data da coleta**: 23/12/2026

## Funjope

- **URL**: https://www.joaopessoa.pb.gov.br/secretarias/funjope/
- **robots.txt**: existe; bloqueia `/wp-admin/`, `/wp-includes/`, `/assets/` e `/wp-content/plugins/`. A API não está bloqueada.
- **API**: sim, WordPress. `GET /wp-json/wp/v2/posts?categories=30&search=edital`. 514 notícias; total em `X-WP-Total`.
- **RSS**: sim, `/feed/?s=funjope+edital`. Traz menos controle que a API.
- **HTML**: a página da secretaria responde 200.
- **Estratégia**: `api`
- **Campos disponíveis**: `id`, `link`, `title`, `content` (HTML), `date_gmt`, `modified_gmt`, `categories`.
- **Campos ausentes**: prazo, número do edital, órgão e documento como campos; quando existem, estão no texto. Os links levam ao Portal da Transparência, ao JP Cultura ou ao 1Doc. A busca também traz resultados de seleção e notícias comuns.
- **Data da coleta**: 23/12/2026

## SECULT-PB

- **URL**: https://paraiba.pb.gov.br/diretas/secretaria-da-cultura
- **robots.txt**: existe e permite acesso geral (`User-agent: *` sem restrição); bloqueia alguns robôs nomeados.
- **API**: bloqueada. A busca do Plone (`/@search`) também devolve o desafio anti-robô.
- **RSS**: `/RSS` devolve o desafio anti-robô, não um feed.
- **HTML**: bloqueado. As páginas da secretaria e `/editais` respondem 200, mas com um desafio em JavaScript (F5, `/TSPD/`) no lugar do conteúdo.
- **Estratégia**: nenhuma. Não tentamos contornar a proteção. Caminho sugerido: pedir à SECULT-PB um feed ou a liberação do User-Agent do Caram3l0.
- **Campos disponíveis**: nenhum observado.
- **Campos ausentes**: todos. Por isso não há fixture desta fonte.
- **Data da coleta**: 23/12/2026

## Dados pessoais nas fixtures

As respostas foram gravadas com os campos pedidos no `@select` e estas alterações: nome do responsável removido; nome de agente que não seja claramente uma instituição trocado por `[agente]`; e-mails e telefones trocados por marcadores.
