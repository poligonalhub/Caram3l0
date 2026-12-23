import { comparable } from './text.ts';

/** Número e ano logo depois de "edital". Período como 2026/2027 não é número de edital. */
export function extractEdital(title: string): { number: string; year: number } | null {
  const match = /\bedital\b[^\d]{0,40}(\d[\d.]*)\s*\/\s*(20\d{2})(?!\d)/i.exec(title);
  if (!match || /^20\d{2}$/.test(match[1]!)) return null;
  return { number: match[1]!, year: Number(match[2]) };
}

/** `orgao|numero|ano`, ou `null` se faltar algum. */
export function canonicalKey(
  agency: string | null | undefined,
  number: string | null | undefined,
  year: number | null | undefined,
): string | null {
  const org = comparable(agency ?? '');
  const digits = (number ?? '').replace(/\D/g, '').replace(/^0+/, '');
  return org && digits && year ? `${org}|${digits}|${year}` : null;
}
