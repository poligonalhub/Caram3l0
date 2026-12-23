import { createHash } from 'node:crypto';
import type { CollectedItem, Collector } from '../collectors/types.ts';
import type { Db } from '../db/connection.ts';
import type { Http } from '../http/client.ts';
import { parseDeadline, toIso } from '../normalizer/dates.ts';
import { canonicalKey } from '../normalizer/keys.ts';
import { reviewFlags } from '../validator/flags.ts';

export interface RunSummary {
  source: string;
  status: 'ok' | 'partial' | 'error';
  found: number;
  created: number;
  errors: string[];
}

function registerSource(db: Db, { name, strategy, baseUrl }: Collector): number {
  return db.prepare(`
    INSERT INTO sources (name, strategy, base_url) VALUES (?, ?, ?)
    ON CONFLICT (name) DO UPDATE SET strategy = excluded.strategy, base_url = excluded.base_url
    RETURNING id`).pluck().get(name, strategy, baseUrl) as number;
}

/** Grava um item inteiro ou nada. Devolve `true` se criou um registro novo. */
function storeItem(db: Db, sourceId: number, item: CollectedItem, now: Date): boolean {
  const seenAt = toIso(now);
  const hash = createHash('sha256').update(JSON.stringify([
    item.title, item.agency, item.editalNumber, item.year, item.deadlineRaw,
    [...item.documentUrls].sort(),
  ])).digest('hex');
  const deadline = parseDeadline(item.deadlineRaw);
  const values = {
    key: canonicalKey(item.agency, item.editalNumber, item.year),
    title: item.title,
    agency: item.agency ?? null,
    number: item.editalNumber ?? null,
    year: item.year ?? null,
    deadlineType: deadline.type,
    deadlineAt: deadline.at,
    flags: JSON.stringify(reviewFlags(deadline, item.documentUrls, now)),
  };

  const origin = db.prepare(`
    SELECT s.id, s.opportunity_id AS opportunityId, s.raw_payload_hash AS hash, o.review_status AS status
    FROM opportunity_sources s JOIN opportunities o ON o.id = s.opportunity_id
    WHERE s.source_id = ? AND s.source_item_key = ?`,
  ).get(sourceId, item.sourceItemKey) as
    { id: number; opportunityId: number; hash: string; status: string } | undefined;

  if (origin) {
    db.prepare('UPDATE opportunity_sources SET last_seen_at = ? WHERE id = ?').run(seenAt, origin.id);
    // Publicado ou rejeitado não muda aqui. O hash antigo fica, para o ticket 07 achar a diferença.
    if (origin.status === 'revisar' && origin.hash !== hash) {
      const taken = db.prepare('SELECT 1 FROM opportunities WHERE canonical_key = ? AND id <> ?')
        .get(values.key, origin.opportunityId);
      db.prepare(`
        UPDATE opportunities SET canonical_key = @key, title = @title, agency = @agency,
          edital_number = @number, year = @year, deadline_type = @deadlineType,
          deadline_at = @deadlineAt, review_flags = @flags
        WHERE id = @id`,
      ).run({ ...values, key: taken ? null : values.key, id: origin.opportunityId });
      db.prepare('UPDATE opportunity_sources SET raw_payload_hash = ?, source_url = ? WHERE id = ?')
        .run(hash, item.sourceUrl, origin.id);
    }
    return false;
  }

  const existing = db.prepare('SELECT id FROM opportunities WHERE canonical_key = ?')
    .pluck().get(values.key) as number | undefined;
  const opportunityId = existing ?? db.prepare(`
    INSERT INTO opportunities
      (canonical_key, title, agency, edital_number, year, deadline_type, deadline_at, review_flags)
    VALUES (@key, @title, @agency, @number, @year, @deadlineType, @deadlineAt, @flags)`,
  ).run(values).lastInsertRowid;
  db.prepare(`
    INSERT INTO opportunity_sources
      (opportunity_id, source_id, source_url, source_item_key, raw_payload_hash, first_seen_at, last_seen_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(opportunityId, sourceId, item.sourceUrl, item.sourceItemKey, hash, seenAt, seenAt);
  return existing === undefined;
}

async function ingestSource(db: Db, collector: Collector, http: Http, now: Date): Promise<RunSummary> {
  const sourceId = registerSource(db, collector);
  const runId = db.prepare('INSERT INTO scraper_runs (source_id, started_at) VALUES (?, ?)')
    .run(sourceId, toIso(new Date())).lastInsertRowid;
  const run: RunSummary = { source: collector.name, status: 'ok', found: 0, created: 0, errors: [] };
  try {
    const { items, warnings } = await collector.collect({ http });
    run.found = items.length;
    run.errors.push(...warnings);
    const store = db.transaction(storeItem);
    for (const item of items) {
      try {
        if (store.immediate(db, sourceId, item, now)) run.created++;
      } catch (error) {
        run.errors.push(`item ${item.sourceItemKey}: ${(error as Error).message}`);
      }
    }
    if (run.errors.length > 0) run.status = 'partial';
  } catch (error) {
    run.status = 'error';
    run.errors.push((error as Error).message);
  }
  db.prepare(`
    UPDATE scraper_runs SET finished_at = ?, status = ?, items_found = ?, items_new = ?, error_summary = ?
    WHERE id = ?`,
  ).run(toIso(new Date()), run.status, run.found, run.created, run.errors.join('\n') || null, runId);
  return run;
}

/** Uma fonte por vez; o erro de uma não impede as outras. */
export async function ingest(
  db: Db, collectors: Collector[], http: Http, now = new Date(),
): Promise<RunSummary[]> {
  const results: RunSummary[] = [];
  for (const collector of collectors) results.push(await ingestSource(db, collector, http, now));
  return results;
}
