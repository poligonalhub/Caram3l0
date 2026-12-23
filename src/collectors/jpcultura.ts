import type { Http } from '../http/client.ts';
import { zonedToUtc } from '../normalizer/dates.ts';
import { extractEdital } from '../normalizer/keys.ts';
import { cleanText } from '../normalizer/text.ts';
import { normalizeUrl } from '../normalizer/url.ts';
import type { CollectedItem, Collector } from './types.ts';

const BASE = 'https://jpcultura.joaopessoa.pb.gov.br';
const SELECT = 'id,name,shortDescription,registrationTo,createTimestamp,totalResource,' +
  'registrationProponentTypes,ownerEntity,files.downloads';
const MAX_PAGES = 50;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const broken = (detail: string) => new Error(`JP Cultura: estrutura inesperada (${detail})`);

/** `{ date, timezone }` do Mapas Culturais -> UTC. */
function toUtc(value: unknown): string | null {
  return isObject(value) && typeof value.date === 'string' && typeof value.timezone === 'string'
    ? zonedToUtc(value.date, value.timezone)
    : null;
}

function parseItem(raw: unknown): CollectedItem {
  if (!isObject(raw) || !Number.isInteger(raw.id)) throw new Error('sem id');
  if (typeof raw.name !== 'string' || !cleanText(raw.name)) throw new Error('sem título');
  if (!('registrationTo' in raw)) throw new Error('sem o campo de prazo');

  const title = cleanText(raw.name);
  const edital = extractEdital(title);
  const publishedAt = toUtc(raw.createTimestamp);
  const item: CollectedItem = {
    sourceItemKey: String(raw.id),
    sourceUrl: `${BASE}/oportunidade/${raw.id}/`,
    title,
    documentUrls: [],
    metadata: { totalResource: raw.totalResource, proponentTypes: raw.registrationProponentTypes },
  };
  if (isObject(raw.ownerEntity) && typeof raw.ownerEntity.name === 'string') {
    item.agency = cleanText(raw.ownerEntity.name);
  }
  if (edital) Object.assign(item, { editalNumber: edital.number, year: edital.year });
  if (publishedAt) item.publishedAt = publishedAt;
  if (typeof raw.shortDescription === 'string') item.rawText = cleanText(raw.shortDescription);

  if (raw.registrationTo !== null) {
    const deadline = toUtc(raw.registrationTo);
    if (!deadline) throw new Error('prazo ilegível');
    // A plataforma usa 2111 para inscrições sem fim.
    item.deadlineRaw = deadline.startsWith('2111-') ? 'fluxo contínuo' : deadline;
  }

  // Sem arquivos, `files` vem como lista vazia; com arquivos, como objeto.
  const downloads = isObject(raw.files) ? raw.files.downloads ?? [] : [];
  if (!Array.isArray(downloads)) throw new Error('lista de arquivos ilegível');
  for (const file of downloads) {
    const url = isObject(file) && typeof file.url === 'string' ? normalizeUrl(file.url) : null;
    if (url) item.documentUrls.push(url);
  }
  return item;
}

async function fetchPage(http: Http, page: number): Promise<{ rows: unknown[]; numPages: number }> {
  const query = `@select=${SELECT}&@order=createTimestamp%20DESC&@limit=50&@page=${page}`;
  const { headers, body } = await http.get(`${BASE}/api/opportunity/find?${query}`);
  let rows: unknown;
  let meta: unknown;
  try {
    rows = JSON.parse(body);
    meta = JSON.parse(headers.get('API-Metadata') ?? 'null');
  } catch {
    throw broken('JSON inválido');
  }
  if (!Array.isArray(rows)) throw broken('a resposta não é uma lista');
  if (!isObject(meta) || typeof meta.numPages !== 'number') throw broken('sem API-Metadata');
  if (rows.length === 0 && meta.numPages >= page) throw broken('página vazia antes do fim');
  return { rows, numPages: meta.numPages };
}

export const collector: Collector = {
  id: 'jpcultura',
  name: 'JP Cultura',
  strategy: 'api',
  baseUrl: BASE,
  async collect({ http }) {
    const items = new Map<string, CollectedItem>();
    const warnings: string[] = [];
    let numPages = 1;
    for (let page = 1; page <= numPages; page++) {
      const result = await fetchPage(http, page);
      numPages = result.numPages;
      if (numPages > MAX_PAGES) throw broken(`${numPages} páginas`);
      for (const raw of result.rows) {
        try {
          const item = parseItem(raw);
          items.set(item.sourceItemKey, item);
        } catch (error) {
          const id = isObject(raw) ? raw.id : undefined;
          warnings.push(`item ${id ?? '?'}: ${(error as Error).message}`);
        }
      }
    }
    if (items.size === 0 && warnings.length > 0) throw broken(`nenhum item legível; ${warnings[0]}`);
    return { items: [...items.values()], warnings };
  },
};
