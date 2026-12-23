import type { Db } from '../db/connection.ts';

export interface ReviewItem {
  id: number;
  title: string;
  agency: string | null;
  deadline_type: string;
  deadline_at: string | null;
  review_flags: string[];
  urls: string[];
}

/** Fila de revisão: vencidos por último, depois por prazo mais próximo. */
export function listForReview(db: Db): ReviewItem[] {
  const rows = db.prepare(`
    SELECT o.id, o.title, o.agency, o.deadline_type, o.deadline_at,
           coalesce(o.review_flags, '[]') AS review_flags,
           (SELECT json_group_array(source_url) FROM opportunity_sources WHERE opportunity_id = o.id) AS urls
    FROM opportunities o
    WHERE o.review_status = 'revisar'
    ORDER BY coalesce(julianday(o.deadline_at) < julianday('now'), 0),
             o.deadline_at IS NULL, o.deadline_at, o.id`,
  ).all() as (Omit<ReviewItem, 'review_flags' | 'urls'> & { review_flags: string; urls: string })[];
  return rows.map((row) => ({
    ...row, review_flags: JSON.parse(row.review_flags), urls: JSON.parse(row.urls),
  }));
}

export function formatDeadline(at: string | null, type: string): string {
  if (at === null) return type === 'rolling' ? 'fluxo contínuo' : 'prazo desconhecido';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Fortaleza', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(at));
}

export function formatList(items: ReviewItem[]): string {
  if (items.length === 0) return 'Nada para revisar.';
  return items.map((item) => [
    `#${item.id}  ${item.title}`,
    `    ${item.agency ?? 'órgão desconhecido'} | ${formatDeadline(item.deadline_at, item.deadline_type)}` +
      (item.review_flags.length ? ` | ${item.review_flags.join(', ')}` : ''),
    ...item.urls.map((url) => `    ${url}`),
  ].join('\n')).join('\n');
}
