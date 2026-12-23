import { comparable } from './text.ts';

export type Deadline =
  | { type: 'fixed'; at: string }
  | { type: 'rolling' | 'unknown'; at: null };

const DEFAULT_ZONE = 'America/Fortaleza';
const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto',
  'setembro', 'outubro', 'novembro', 'dezembro'];

export const toIso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Rejeita datas que o JavaScript "corrigiria", como 31/02. */
function utc(y: number, mo: number, d: number, h: number, mi: number, s: number): number | null {
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  const same = date.getUTCMonth() === mo - 1 && date.getUTCDate() === d &&
    date.getUTCHours() === h && date.getUTCMinutes() === mi && date.getUTCSeconds() === s;
  return same ? date.getTime() : null;
}

/** `2027-01-04 23:59:00` no fuso dado -> UTC. `null` se a data ou o fuso forem inválidos. */
export function zonedToUtc(local: string, timeZone: string): string | null {
  const parts = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)(?:\.\d+)?$/.exec(local);
  if (!parts) return null;
  const [y, mo, d, h, mi, s] = parts.slice(1).map(Number) as [number, number, number, number, number, number];
  const wall = utc(y, mo, d, h, mi, s);
  if (wall === null) return null;
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
  } catch {
    return null;
  }
  const offset = Date.parse(`${format.format(wall).replace(' ', 'T')}Z`) - wall;
  return toIso(new Date(wall - offset));
}

/** Só aceita o texto inteiro em um formato conhecido; qualquer sobra vira `unknown`. */
export function parseDeadline(raw: string | undefined): Deadline {
  const unknown: Deadline = { type: 'unknown', at: null };
  const text = raw?.trim() ?? '';
  if (comparable(text) === 'fluxo continuo') return { type: 'rolling', at: null };

  const iso = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)Z$/.exec(text);
  if (iso) {
    const at = zonedToUtc(iso[1]!, 'UTC');
    return at ? { type: 'fixed', at } : unknown;
  }

  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const match = new RegExp(
    '^(?:ate\\s+)?(?:o\\s+dia\\s+)?' +
    `(\\d{1,2})[ºo°]?(?:/(\\d{1,2})/|\\s+de\\s+(${MONTHS.join('|')})\\s+de\\s+)(\\d{4})` +
    '(?:,?\\s+(?:as\\s+)?(\\d{1,2})(?:h|:)(\\d{2})?h?)?\\.?$',
  ).exec(plain);
  if (!match) return unknown;
  const [, day, numeric, name, year, hour, minute] = match;
  const pad = (value: string | number) => String(value).padStart(2, '0');
  const month = numeric ?? MONTHS.indexOf(name!) + 1;
  const time = hour === undefined ? '23:59:59' : `${pad(hour)}:${minute ?? '00'}:00`;
  const at = zonedToUtc(`${year}-${pad(month)}-${pad(day!)} ${time}`, DEFAULT_ZONE);
  return at ? { type: 'fixed', at } : unknown;
}
