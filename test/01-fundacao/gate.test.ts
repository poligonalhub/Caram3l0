import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { doneTickets, runGate } from '../../scripts/gate.js';

const repo = resolve(import.meta.dirname, '../..');
const dirs: string[] = [];

// Fica dentro do repositório para que `vitest` e `typescript` sejam resolvidos.
function project(tests: Record<string, string>, statuses: Record<string, string> = {}) {
  mkdirSync(join(repo, '.tmp'), { recursive: true });
  const root = mkdtempSync(join(repo, '.tmp', 'gate-'));
  dirs.push(root);
  const issues = join(root, 'issues');
  mkdirSync(issues);
  for (const [name, status] of Object.entries(statuses)) {
    writeFileSync(join(issues, `${name}.md`), `# ${name}\n\nStatus: ${status}\n`);
  }
  for (const [path, body] of Object.entries(tests)) {
    const file = join(root, 'test', path);
    mkdirSync(resolve(file, '..'), { recursive: true });
    if (!path.endsWith('.gitkeep')) {
      writeFileSync(file, `import { expect, it } from 'vitest';\n${body}\n`);
    }
  }
  return { root, issues };
}

const PASS = `it('ok', () => { expect(1).toBe(1); });`;
const FAIL = `it('quebra', () => { expect(1).toBe(2); });`;
const gate = (p: { root: string; issues: string }, ticket = '01') =>
  runGate({ ...p, ticket, typecheck: false });

afterAll(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe.concurrent('portão', () => {
  it('passa quando tudo passa', async () => {
    expect(await gate(project({ '01-a/a.test.ts': PASS }))).toEqual({ ok: true, problems: [] });
  });

  it.each([
    ['teste falhando', FAIL, /falh/],
    ['skip', `${PASS}\nit.skip('depois', () => {});`, /skip/],
    ['todo', `${PASS}\nit.todo('um dia');`, /todo/],
    ['only', `it.only('só este', () => {});\n${PASS}`, /falh/],
    ['arquivo sem testes', '', /falh/],
    ['erro de sintaxe', 'const = ;', /falh/],
  ])('falha com %s', async (_nome, body, reason) => {
    const result = await gate(project({ '01-a/a.test.ts': body }));
    expect(result.ok).toBe(false);
    expect(result.problems.join('\n')).toMatch(reason);
  });

  it('falha com pasta vazia', async () => {
    const result = await gate(project({ '01-a/.gitkeep': '' }));
    expect(result.problems.join('\n')).toMatch(/vazia/);
  });

  it('falha com pasta ausente', async () => {
    const result = await gate(project({ '02-b/b.test.ts': PASS }));
    expect(result.problems.join('\n')).toMatch(/não existe/);
  });

  it('inclui os tickets done e ignora os demais', async () => {
    const tests = { '01-a/a.test.ts': FAIL, '02-b/b.test.ts': PASS, '03-c/c.test.ts': FAIL };
    const ignored = project(tests, { '01-a': 'ready-for-agent', '03-c': 'blocked (rede)' });
    const included = project(tests, { '01-a': 'done', '03-c': 'ready-for-agent' });
    expect((await gate(ignored, '02')).ok).toBe(true);
    expect((await gate(included, '02')).ok).toBe(false);
  });

  it('recusa número de ticket inválido', async () => {
    await expect(gate(project({}), '../x')).rejects.toThrow(/ticket/i);
  });

  it('lê os tickets done', () => {
    const p = project({}, { '01-a': 'done', '02-b': 'ready-for-agent', '10-c': 'done' });
    expect(doneTickets(p.issues)).toEqual(['01', '10']);
  });
}, 60_000);
