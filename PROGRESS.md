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
