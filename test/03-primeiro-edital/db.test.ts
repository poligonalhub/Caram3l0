import { Worker } from 'node:worker_threads';
import { expect, it } from 'vitest';
import { openDb } from '../../src/db/connection.ts';
import { migrate } from '../../src/db/migrate.ts';
import { tempDb, tempDbPath } from './helpers.ts';

type Db = ReturnType<typeof openDb>;
const dump = (db: Db) => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all();

function opportunity(db: Db, values: Record<string, unknown> = {}) {
  const row = { title: 'Edital', ...values };
  const keys = Object.keys(row);
  return Number(db.prepare(
    `INSERT INTO opportunities (${keys.join(',')}) VALUES (${keys.map((k) => `@${k}`).join(',')})`,
  ).run(row).lastInsertRowid);
}

it('migrar duas vezes não altera nada', () => {
  const db = tempDb();
  opportunity(db);
  const before = dump(db);
  migrate(db);
  expect(dump(db)).toEqual(before);
  expect(db.prepare('SELECT count(*) FROM opportunities').pluck().get()).toBe(1);
});

it('toda conexão tem chaves estrangeiras, espera e WAL', () => {
  const path = tempDbPath();
  tempDb(path);
  const again = tempDb(path);
  expect(again.pragma('foreign_keys', { simple: true })).toBe(1);
  expect(again.pragma('busy_timeout', { simple: true })).toBe(5000);
  expect(again.pragma('journal_mode', { simple: true })).toBe('wal');
});

it('rejeita dados inválidos', () => {
  const db = tempDb();
  expect(() => opportunity(db, { review_status: 'talvez' })).toThrow(/CHECK/);
  expect(() => opportunity(db, { deadline_type: 'fixed' })).toThrow(/CHECK/);
  expect(() => opportunity(db, { review_flags: '{' })).toThrow(/CHECK/);
  opportunity(db, { canonical_key: 'a|1|2027' });
  expect(() => opportunity(db, { canonical_key: 'a|1|2027' })).toThrow(/UNIQUE/);
  expect(() => db.prepare(
    "INSERT INTO opportunity_sources (opportunity_id, source_id, source_url, source_item_key) VALUES (99, 99, 'x', 'y')",
  ).run()).toThrow(/FOREIGN KEY/);
});

it('gatilhos atualizam updated_at e pending_since', () => {
  const db = tempDb();
  const id = opportunity(db, { updated_at: '2020-01-01T00:00:00Z' });
  const get = () => db.prepare('SELECT updated_at, pending_since FROM opportunities WHERE id = ?')
    .get(id) as { updated_at: string; pending_since: string | null };
  db.prepare('UPDATE opportunities SET pending_update_review = 1 WHERE id = ?').run(id);
  expect(get().updated_at > '2026').toBe(true);
  expect(get().pending_since).toMatch(/^\d{4}-\d\d-\d\dT/);
  db.prepare('UPDATE opportunities SET pending_update_review = 0 WHERE id = ?').run(id);
  expect(get().pending_since).toBeNull();
});

it('due_reminders respeita janela, publicação e pendência', () => {
  const db = tempDb();
  const inDays = (days: number) => new Date(Date.now() + days * 864e5).toISOString().replace(/\.\d+/, '');
  const add = (days: number, extra = {}) => opportunity(db, {
    review_status: 'publicado', deadline_type: 'fixed', deadline_at: inDays(days), ...extra,
  });
  const week = add(5);
  const day = add(0.5);
  add(9);
  add(-1);
  add(5, { pending_update_review: 1 });
  add(5, { review_status: 'revisar' });
  add(5, { lifecycle_status: 'cancelado' });
  expect(db.prepare('SELECT opportunity_id id, event_type t FROM due_reminders ORDER BY id').all())
    .toEqual([{ id: week, t: 'lembrete_7d' }, { id: day, t: 'lembrete_1d' }]);
});

it('duas conexões escrevendo não geram SQLITE_BUSY', async () => {
  const path = tempDbPath();
  const db = tempDb(path);
  const code = `
    const { workerData } = require('node:worker_threads');
    import(workerData.module).then(({ openDb }) => {
      const db = openDb(workerData.path);
      const add = db.prepare("INSERT INTO opportunities (title) VALUES ('x')");
      for (let i = 0; i < 100; i++) db.transaction(() => add.run()).immediate();
      db.close();
    });`;
  const module = new URL('../../src/db/connection.ts', import.meta.url).href;
  await Promise.all([1, 2].map(() => new Promise<void>((done, fail) => {
    new Worker(code, { eval: true, execArgv: [], workerData: { module, path } })
      .on('error', fail)
      .on('exit', (exit) => (exit === 0 ? done() : fail(new Error(`saída ${exit}`))));
  })));
  expect(db.prepare('SELECT count(*) FROM opportunities').pluck().get()).toBe(200);
}, 20_000);
