import { expect, it } from 'vitest';
import type { Collector, CollectedItem } from '../../src/collectors/types.ts';
import type { Http } from '../../src/http/client.ts';
import { formatList, listForReview } from '../../src/storage/curation.ts';
import { ingest } from '../../src/storage/ingest.ts';
import { tempDb } from './helpers.ts';

const http: Http = { get: () => Promise.reject(new Error('sem rede')) };
const now = new Date('2026-12-23T12:00:00Z');
const item = (key: string, extra: Partial<CollectedItem> = {}): CollectedItem => ({
  sourceItemKey: key, sourceUrl: `https://fonte.gov.br/${key}`, title: `Edital ${key}/2026`,
  agency: 'Funjope', editalNumber: key, year: 2026, deadlineRaw: '2027-01-05T02:59:00Z',
  documentUrls: ['https://fonte.gov.br/a.pdf'], metadata: {}, ...extra,
});
const source = (id: string, items: CollectedItem[], warnings: string[] = []): Collector => ({
  id, name: id, strategy: 'api', baseUrl: `https://${id}.gov.br`,
  collect: async () => ({ items, warnings }),
});
const count = (db: ReturnType<typeof tempDb>, table: string) =>
  db.prepare(`SELECT count(*) FROM ${table}`).pluck().get();
const runs = (db: ReturnType<typeof tempDb>) =>
  db.prepare('SELECT status, items_found f, items_new n, error_summary e FROM scraper_runs ORDER BY id').all();

it('item novo entra em revisar, com flags, e aparece na lista', async () => {
  const db = tempDb();
  await ingest(db, [source('a', [
    item('1'), item('2', { deadlineRaw: '2026-01-01T00:00:00Z', documentUrls: [] }),
  ])], http, now);
  const list = listForReview(db);
  expect(list).toMatchObject([
    { title: 'Edital 1/2026', deadline_at: '2027-01-05T02:59:00Z', review_flags: [] },
    { title: 'Edital 2/2026', review_flags: ['sem_documento', 'prazo_vencido'] },
  ]);
  const text = formatList(list);
  expect(text).toContain('04/01/2027');
  expect(text).toContain('https://fonte.gov.br/1');
  expect(text).toContain('prazo_vencido');
  expect(formatList([])).toMatch(/nada/i);
});

it('rodar duas vezes não duplica e registra as execuções', async () => {
  const db = tempDb();
  const sources = [source('a', [item('1'), item('2')])];
  await ingest(db, sources, http, now);
  await ingest(db, sources, http, now);
  expect(count(db, 'opportunities')).toBe(2);
  expect(count(db, 'opportunity_sources')).toBe(2);
  expect(count(db, 'sources')).toBe(1);
  expect(runs(db)).toEqual([
    { status: 'ok', f: 2, n: 2, e: null }, { status: 'ok', f: 2, n: 0, e: null },
  ]);
});

it('em revisar, a coleta atualiza; publicado e rejeitado ficam como estão', async () => {
  const db = tempDb();
  await ingest(db, [source('a', [item('1'), item('2'), item('3')])], http, now);
  db.exec(`UPDATE opportunities SET review_status = 'publicado' WHERE title LIKE 'Edital 2/%';
           UPDATE opportunities SET review_status = 'rejeitado' WHERE title LIKE 'Edital 3/%'`);
  const changed = ['1', '2', '3'].map((k) => item(k, { deadlineRaw: '2027-02-01T02:59:00Z' }));
  await ingest(db, [source('a', changed)], http, now);
  expect(db.prepare('SELECT review_status s, deadline_at d FROM opportunities ORDER BY id').all()).toEqual([
    { s: 'revisar', d: '2027-02-01T02:59:00Z' },
    { s: 'publicado', d: '2027-01-05T02:59:00Z' },
    { s: 'rejeitado', d: '2027-01-05T02:59:00Z' },
  ]);
});

it('recoletar sem mudança preserva o que a curadoria editou', async () => {
  const db = tempDb();
  await ingest(db, [source('a', [item('1')])], http, now);
  db.exec("UPDATE opportunities SET title = 'Corrigido'");
  await ingest(db, [source('a', [item('1')])], http, now);
  expect(listForReview(db)).toMatchObject([{ title: 'Corrigido' }]);
});

it('mesma chave canônica em outra fonte: um registro, duas origens', async () => {
  const db = tempDb();
  await ingest(db, [source('a', [item('8')]), source('b', [item('x', { editalNumber: '008' })])], http, now);
  expect(count(db, 'opportunities')).toBe(1);
  expect(count(db, 'opportunity_sources')).toBe(2);
});

it('coletor que lança erro é registrado e não impede os outros', async () => {
  const db = tempDb();
  const broken: Collector = { ...source('a', []), collect: async () => { throw new Error('estrutura mudou'); } };
  const results = await ingest(db, [broken, source('b', [item('1')])], http, now);
  expect(results.map((r) => r.status)).toEqual(['error', 'ok']);
  expect(runs(db)).toMatchObject([{ status: 'error', e: 'estrutura mudou' }, { status: 'ok', n: 1 }]);
});

it('falha no meio de um item não deixa registro pela metade', async () => {
  const db = tempDb();
  db.exec(`CREATE TRIGGER quebra BEFORE INSERT ON opportunity_sources
           WHEN NEW.source_item_key = '1' BEGIN SELECT RAISE(ABORT, 'falhou'); END`);
  await ingest(db, [source('a', [item('1'), item('2')], ['aviso do coletor'])], http, now);
  expect(count(db, 'opportunities')).toBe(1);
  expect(runs(db)).toMatchObject([{ status: 'partial', f: 2, n: 1 }]);
  expect(JSON.stringify(runs(db))).toMatch(/aviso do coletor.*falhou/);
});
