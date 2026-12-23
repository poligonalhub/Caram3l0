# Progresso da v1

## 01: Fundação do projeto e portão de testes

- **Data**: 23/12/2026
- **Comando**: `npm run gate -- 01`
- **Resultado**: aprovado (checagem de tipos e testes). `npm ci` e o portão também passam em um clone limpo, com Node 24.
- **Notas**:
  - O Node 24 executa TypeScript diretamente, então não há etapa de build; "compilar" é `npm run typecheck`.
  - `better-sqlite3`, `cheerio` e `pdfjs-dist` entram no ticket que os usar.
  - `pote/mapacultura.json` virou JSON válido com lista vazia. As respostas reais entram como fixtures no 02.
- **Pendências**: nenhuma.

## 02: Reconhecimento das fontes ✋

- **Data**: 23/12/2026
- **Comando**: `npm run gate -- 02`
- **Resultado**: portão aprovado e fontes confirmadas por João Mário em 23/12/2026.
- **Notas**: evidências e recomendação em `docs/fontes.md`. A SECULT-PB responde com desafio anti-robô e ficou sem fixture.
- **Pendências**: nenhuma. Ordem: JP Cultura, Mapa da Cultura com filtro, Funjope; SECULT-PB fora da v1.

## 03: Primeiro edital, da fonte à fila de revisão

- **Data**: 23/12/2026
- **Comando**: `npm run gate -- 03`
- **Resultado**: portão aprovado, inclusive em clone limpo. O ticket **não** está `done`: falta a conferência humana.
- **Coleta real** (banco temporário): 44 itens novos na primeira execução, 0 na segunda, sem avisos. 43 têm prazo vencido e 1 está aberto.
- **Como rodar**: copie `.env.example` para `.env`, preencha `HTTP_CONTACT` e use `npm run smoke -- jpcultura` (não grava), `npm run ingest` e `npm run curate -- list`.
- **Notas**:
  - A coleta traz também os vencidos, marcados com `prazo_vencido`, porque o JP Cultura costuma ter poucos abertos. Assim, zero itens indica problema.
  - Em alguns cadastros antigos, a plataforma informa uma pessoa ou um programa no lugar do órgão. A curadoria (04) precisa corrigir isso antes de publicar, para não expor nome de pessoa no JSON.
  - `.npmrc` desliga scripts de instalação: sem isso, `npm ci` tentava compilar o `better-sqlite3` e falhava em máquina sem compilador.
  - Mudança em item publicado ou rejeitado ainda não é tratada: é o ticket 07. Download de PDF também.
  - O cliente HTTP confere o IP antes de conectar, mas não fixa o endereço resolvido. Há uma brecha teórica de DNS rebinding, documentada em `src/http/client.ts`.
- **Pendências**: ✋ comparar título, prazo e quantidade de arquivos destes 5 itens com o site. Os tickets 04 a 11 dependem disso.

| Item | Título | Prazo (Fortaleza) | Arquivos |
| --- | --- | --- | --- |
| [292](https://jpcultura.joaopessoa.pb.gov.br/oportunidade/292/) | Edital 60.014/2026 - Walfredo Rodriguez de Fomento ao Audiovisual | 04/01/2027, 23:59 | 22 |
| [290](https://jpcultura.joaopessoa.pb.gov.br/oportunidade/290/) | Prêmio Carnaval Tradição 2027 | 24/11/2026, 23:59 | 5 |
| [273](https://jpcultura.joaopessoa.pb.gov.br/oportunidade/273/) | Edital 60.011/2026 - Apoio às Quadrilhas Juninas 2026 | 06/05/2026, 23:59 | 9 |
| [271](https://jpcultura.joaopessoa.pb.gov.br/oportunidade/271/) | Edital 60.009/2026 - Fomento a OSC | 22/05/2026, 23:59 | 9 |
| [269](https://jpcultura.joaopessoa.pb.gov.br/oportunidade/269/) | Edital 60.007/2026 - Bolsas Cultura Viva | 22/05/2026, 23:59 | 14 |
