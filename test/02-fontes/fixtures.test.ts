import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { looksBlocked } from '../../src/http/blocked.ts';

const FIXTURES = join(import.meta.dirname, '../fixtures');
const docs = () => readFileSync(join(import.meta.dirname, '../../docs/fontes.md'), 'utf8');

const files = {
  'jpcultura/oportunidades-p1.json': ['id', 'name', 'registrationTo', 'files'],
  'jpcultura/oportunidades-abertas.json': ['id', 'name', 'registrationTo', 'files'],
  'mapa-cultura/oportunidades-abertas-p1.json': ['id', 'name', 'registrationTo'],
  'mapa-cultura/oportunidades-abertas-p2.json': ['id', 'name', 'registrationTo'],
  'funjope/noticias-edital.json': ['id', 'link', 'title', 'content', 'date_gmt'],
};

const PERSONAL = {
  'e-mail': /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
  CPF: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/,
  telefone: /\(?\b\d{2}\)?\s?9?\s?\d{4}[-\s]\d{4}\b/,
  'link de WhatsApp': /(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\/\S/i,
  'segredo de webhook': /discord(app)?\.com\/api\/webhooks/i,
};

describe('fixtures das fontes', () => {
  it.each(Object.entries(files))('%s é uma resposta real, não vazia', (path, fields) => {
    const body = readFileSync(join(FIXTURES, path), 'utf8');
    expect(looksBlocked(body)).toBe(false);
    const items = JSON.parse(body) as Record<string, unknown>[];
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) for (const field of fields) expect(item).toHaveProperty(field);
  });

  it.each(Object.keys(files))('%s não tem dados pessoais nem segredos', (path) => {
    const body = readFileSync(join(FIXTURES, path), 'utf8');
    for (const [kind, pattern] of Object.entries(PERSONAL)) {
      expect(pattern.exec(body)?.[0], kind).toBeUndefined();
    }
    for (const item of JSON.parse(body) as { owner?: object }[]) {
      expect(item.owner ?? {}).not.toHaveProperty('name');
    }
  });

  it('toda fixture gravada está coberta por estes testes', () => {
    const saved = readdirSync(FIXTURES, { recursive: true })
      .map((name) => String(name).replaceAll('\\', '/'))
      .filter((name) => name.endsWith('.json'));
    expect(saved.sort()).toEqual(Object.keys(files).sort());
  });
});

describe('página de bloqueio', () => {
  it.each([
    ['desafio observado na SECULT-PB', '<html><script>window["bobcmn"] = "10111"; "/TSPD/3000"</script></html>'],
    ['corpo vazio', '  \n'],
  ])('reconhece %s', (_nome, body) => expect(looksBlocked(body)).toBe(true));

  it.each(['[]', '<html><body><h1>Editais</h1></body></html>'])('aceita %s', (body) => {
    expect(looksBlocked(body)).toBe(false);
  });
});

describe('docs/fontes.md', () => {
  it.each(['Mapa da Cultura', 'JP Cultura', 'Funjope', 'SECULT-PB'])('descreve %s', (name) => {
    const section = docs().split(/^## /m).find((part) => part.startsWith(name)) ?? '';
    for (const field of ['URL', 'robots.txt', 'API', 'RSS', 'HTML', 'Estratégia', 'Campos disponíveis', 'Campos ausentes', 'Data da coleta']) {
      expect(section, field).toContain(`**${field}**`);
    }
  });
});
