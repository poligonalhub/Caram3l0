import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { collector } from '../../src/collectors/jpcultura.ts';
import type { Http } from '../../src/http/client.ts';

const fixture = JSON.parse(readFileSync(
  new URL('../fixtures/jpcultura/oportunidades-p1.json', import.meta.url), 'utf8',
)) as Record<string, unknown>[];

function collect(pages: unknown[], numPages: number | null = pages.length) {
  const urls: string[] = [];
  const http: Http = {
    async get(url) {
      urls.push(url);
      const page = Number(new URL(url).searchParams.get('@page'));
      const headers = new Headers();
      if (numPages !== null) headers.set('API-Metadata', JSON.stringify({ count: 1, numPages }));
      return { url, headers, body: JSON.stringify(pages[page - 1]) };
    },
  };
  return { urls, result: collector.collect({ http }) };
}

it('gera valores exatos', async () => {
  const { items, warnings } = await collect([fixture]).result;
  expect(warnings).toEqual([]);
  expect(items).toHaveLength(20);
  const pick = (key: string) => {
    const { documentUrls, rawText, metadata, ...rest } = items.find((i) => i.sourceItemKey === key)!;
    return { ...rest, docs: documentUrls.length };
  };
  const agency = 'Fundação Cultural de João Pessoa - Funjope';
  const url = (id: number) => `https://jpcultura.joaopessoa.pb.gov.br/oportunidade/${id}/`;
  expect(pick('292')).toEqual({
    sourceItemKey: '292', sourceUrl: url(292), agency, editalNumber: '60.014', year: 2026,
    title: 'Edital 60.014/2026 - Edital Walfredo Rodriguez de Fomento ao Audiovisual 2026/2027',
    publishedAt: '2026-11-17T15:05:45Z', deadlineRaw: '2027-01-05T02:59:00Z', docs: 22,
  });
  expect(pick('290')).toMatchObject({
    title: 'Prêmio Carnaval Tradição 2027', deadlineRaw: '2026-11-25T02:59:00Z', docs: 5,
  });
  expect(pick('290')).not.toHaveProperty('editalNumber');
  expect(pick('273')).toMatchObject({
    title: 'EDITAL 60.011/2026 - APOIO AS QUADRILHAS JUNINAS 2026', editalNumber: '60.011',
    deadlineRaw: '2026-05-07T02:59:00Z', docs: 9,
  });
  expect(pick('199')).toMatchObject({ deadlineRaw: '2025-02-17T23:00:00Z', docs: 0 });
});

it('percorre todas as páginas', async () => {
  const { urls, result } = collect([fixture.slice(0, 2), fixture.slice(2, 3)]);
  expect((await result).items.map((i) => i.sourceItemKey)).toEqual(['292', '290', '273']);
  expect(urls).toHaveLength(2);
});

it('item repetido entre páginas entra uma vez', async () => {
  const { items } = await collect([fixture.slice(0, 2), fixture.slice(1, 3)]).result;
  expect(items).toHaveLength(3);
});

it('item malformado vira aviso', async () => {
  const { items, warnings } = await collect([[fixture[0], { ...fixture[1], name: null }]]).result;
  expect(items).toHaveLength(1);
  expect(warnings.join()).toContain('290');
});

it('prazo 2111 é fluxo contínuo', async () => {
  const registrationTo = { date: '2111-01-01 00:00:00.000000', timezone: 'America/Recife' };
  const { items } = await collect([[{ ...fixture[0], registrationTo }]]).result;
  expect(items[0]!.deadlineRaw).toBe('fluxo contínuo');
});

it('lista vazia legítima é aceita', async () => {
  expect(await collect([[]], 0).result).toEqual({ items: [], warnings: [] });
});

it.each([
  ['resposta que não é lista', { error: true }, 1],
  ['campo renomeado em todos os itens', fixture.map(({ name, ...rest }) => ({ ...rest, nome: name })), 1],
  ['prazo removido de todos os itens', fixture.map(({ registrationTo, ...rest }) => rest), 1],
  ['sem API-Metadata', fixture, null],
  ['vazia, mas o total diz que há itens', [], 1],
])('estrutura alterada gera erro: %s', async (_nome, page, numPages) => {
  await expect(collect([page], numPages).result).rejects.toThrow(/estrutura/i);
});
