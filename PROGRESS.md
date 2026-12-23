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
- **Resultado**: portão aprovado. O ticket **não** está `done`: falta a confirmação humana das fontes.
- **Notas**: evidências e recomendação em `docs/fontes.md`. A SECULT-PB responde com desafio anti-robô e ficou sem fixture.
- **Pendências**: ✋ confirmar as fontes da v1 e a ordem (recomendado: JP Cultura, Mapa da Cultura com filtro, Funjope; SECULT-PB fora). Os tickets 03 a 11 dependem desta resposta.
