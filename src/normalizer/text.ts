/** Texto raspado vai para terminal, JSON e Discord: sai sem controles nem marcas invisíveis. */
export function cleanText(raw: string): string {
  return raw.normalize('NFC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\p{Cf}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Forma usada só para comparar: minúsculas, sem acento nem pontuação. */
export function comparable(raw: string): string {
  return raw.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
