import { type Deadline, toIso } from '../normalizer/dates.ts';

export type ReviewFlag = 'sem_documento' | 'sem_prazo' | 'prazo_vencido' | 'possivel_duplicata';

/** Flags orientam a curadoria; nunca descartam um item. */
export function reviewFlags(deadline: Deadline, documentUrls: string[], now: Date): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  if (documentUrls.length === 0) flags.push('sem_documento');
  if (deadline.type === 'unknown') flags.push('sem_prazo');
  if (deadline.type === 'fixed' && deadline.at < toIso(now)) flags.push('prazo_vencido');
  return flags;
}
