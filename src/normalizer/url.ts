const TRACKING = /^(utm_.+|fbclid|gclid|igshid|mc_cid|mc_eid)$/i;

/** Devolve `null` para o que não for HTTP(S). */
export function normalizeUrl(raw: string): string | null {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  // `#/rota` identifica a página em sites como o Portal da Transparência.
  if (!url.hash.startsWith('#/')) url.hash = '';
  return url.href;
}
