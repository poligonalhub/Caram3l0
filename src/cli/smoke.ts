// Coleta real, sem gravar nada, para uma pessoa comparar com o site.
import { collectors } from '../collectors/index.ts';
import { requireConfig } from '../config.ts';
import { createHttp } from '../http/client.ts';
import { parseDeadline } from '../normalizer/dates.ts';
import { formatDeadline } from '../storage/curation.ts';

const collector = collectors.find(({ id }) => id === process.argv[2]);
if (!collector) {
  console.error(`Uso: npm run smoke -- <${collectors.map(({ id }) => id).join('|')}>`);
  process.exit(2);
}
const http = createHttp({ contact: requireConfig(['HTTP_CONTACT']).HTTP_CONTACT });
const { items, warnings } = await collector.collect({ http });
for (const item of items) {
  const { at, type } = parseDeadline(item.deadlineRaw);
  console.log(`${item.title}\n    ${item.agency ?? 'órgão desconhecido'} | ${formatDeadline(at, type)} | ` +
    `${item.documentUrls.length} arquivos\n    ${item.sourceUrl}`);
}
for (const warning of warnings) console.error(`aviso: ${warning}`);
console.log(`\n${items.length} itens, ${warnings.length} avisos. Nada foi gravado.`);
