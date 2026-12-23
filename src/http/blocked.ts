/** Desafio anti-robô (F5, visto na SECULT-PB com status 200) ou corpo vazio. */
export function looksBlocked(body: string): boolean {
  return body.trim() === '' || (body.includes('/TSPD/') && body.includes('bobcmn'));
}
