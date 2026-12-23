import { describe, expect, it } from 'vitest';
import { parseDeadline, zonedToUtc } from '../../src/normalizer/dates.ts';
import { canonicalKey, extractEdital } from '../../src/normalizer/keys.ts';
import { cleanText } from '../../src/normalizer/text.ts';
import { normalizeUrl } from '../../src/normalizer/url.ts';
import { reviewFlags } from '../../src/validator/flags.ts';

describe('prazos', () => {
  it.each([
    ['30/01/2027', '2027-01-31T02:59:59Z'],
    ['30 de janeiro de 2027', '2027-01-31T02:59:59Z'],
    ['1º de março de 2027', '2027-03-02T02:59:59Z'],
    ['até 30/01/2027 às 18h', '2027-01-30T21:00:00Z'],
    ['30/01/2027 18h30', '2027-01-30T21:30:00Z'],
    ['30/01/2027, às 23:59', '2027-01-31T02:59:00Z'],
    ['2027-01-05T02:59:00Z', '2027-01-05T02:59:00Z'],
    ['29/02/2028', '2028-03-01T02:59:59Z'],
  ])('%s', (raw, at) => expect(parseDeadline(raw)).toEqual({ type: 'fixed', at }));

  it.each([
    undefined, '', '31/02/2027', '29/02/2027', '30/13/2027', '30/01/27', '30/01', 'em breve',
    '10/01/2027 a 30/01/2027', '30/01/2027 às 25h', '30/01/2027 ao meio-dia', '30 de janeiro',
    '2027-02-31T00:00:00Z',
  ])('não chuta: %j', (raw) => expect(parseDeadline(raw)).toEqual({ type: 'unknown', at: null }));

  it('fluxo contínuo não tem data', () => {
    expect(parseDeadline('fluxo contínuo')).toEqual({ type: 'rolling', at: null });
  });

  it('converte hora local pelo fuso informado', () => {
    expect(zonedToUtc('2027-01-04 23:59:00.000000', 'America/Recife')).toBe('2027-01-05T02:59:00Z');
    expect(zonedToUtc('2027-01-13 23:59:00.000000', 'Etc/GMT+3')).toBe('2027-01-14T02:59:00Z');
    expect(zonedToUtc('2027-02-31 10:00:00', 'America/Recife')).toBeNull();
    expect(zonedToUtc('2027-01-04 23:59:00', 'Lua/Cratera')).toBeNull();
  });
});

describe('URL', () => {
  it.each([
    ['https://Site.gov.br/a?utm_source=x&id=7&fbclid=y#topo', 'https://site.gov.br/a?id=7'],
    ['https://site.gov.br:443/a?b=2&a=1', 'https://site.gov.br/a?a=1&b=2'],
    // Rota observada nas notícias da Funjope: aqui o fragmento identifica o item.
    ['https://transparencia.joaopessoa.pb.gov.br/#/licitacoes?id=13039',
      'https://transparencia.joaopessoa.pb.gov.br/#/licitacoes?id=13039'],
  ])('%s', (raw, url) => expect(normalizeUrl(raw)).toBe(url));

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'nada'])('recusa %s', (raw) => {
    expect(normalizeUrl(raw)).toBeNull();
  });
});

describe('chave canônica', () => {
  it.each([
    ['Edital nº 008/2025', '008', 2025],
    ['EDITAL 8/2025', '8', 2025],
    ['Edital 60.014/2026 - Edital Walfredo Rodriguez 2026/2027', '60.014', 2026],
    ['edital de chamamento público n°002/2026PNAB 2° CICLO', '002', 2026],
  ])('lê %s', (title, number, year) => expect(extractEdital(title)).toEqual({ number, year }));

  it.each(['Prêmio Carnaval Tradição 2027', 'Edital de Fomento 2026/2027', 'Edital 2027'])(
    'não inventa número em %s', (title) => expect(extractEdital(title)).toBeNull());

  it('formatos diferentes geram a mesma chave', () => {
    const key = canonicalKey('Funjope – João Pessoa', '008', 2025);
    expect(key).toBe('funjope joao pessoa|8|2025');
    expect(canonicalKey('FUNJOPE - Joao  Pessoa', '8', 2025)).toBe(key);
  });

  it.each([[null, '8', 2025], ['Funjope', null, 2025], ['Funjope', '8', null]] as [string | null, string | null, number | null][])(
    'faltando um componente é NULL: %j', (...parts) => expect(canonicalKey(...parts)).toBeNull());
});

it('texto perde espaços repetidos e caracteres de controle', () => {
  expect(cleanText('  Edital\u001b[31m \n\t 7\u202e ')).toBe('Edital [31m 7');
});

describe('flags', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  it.each([
    [{ type: 'fixed', at: '2027-01-05T02:59:00Z' }, ['x'], []],
    [{ type: 'fixed', at: '2026-12-23T11:59:59Z' }, ['x'], ['prazo_vencido']],
    [{ type: 'unknown', at: null }, [], ['sem_documento', 'sem_prazo']],
    [{ type: 'rolling', at: null }, ['x'], []],
  ] as const)('%j', (deadline, docs, flags) => {
    expect(reviewFlags(deadline, [...docs], now)).toEqual(flags);
  });
});
