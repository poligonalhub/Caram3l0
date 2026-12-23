// Portão: checagem de tipos + testes do ticket pedido e de todos os tickets `done`.
// Uso: npm run gate -- NN   (sem número: só os tickets `done`, como no CI)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const REPO = resolve(import.meta.dirname, '..');
const ISSUES = join(REPO, '27/caramelo-tickets/.scratch/caramelo-v1/issues');

/** @param {string} pkg @param {string} bin */
const binPath = (pkg, bin) => join(dirname(require.resolve(`${pkg}/package.json`)), bin);

/** @param {string} issues @returns {string[]} */
export function doneTickets(issues) {
  return readdirSync(issues)
    .filter((name) => /^\d{2}-.+\.md$/.test(name))
    .filter((name) => /^Status:\s*done\s*$/m.test(readFileSync(join(issues, name), 'utf8')))
    .map((name) => name.slice(0, 2))
    .sort();
}

/** @param {string[]} args @param {string} cwd @returns {Promise<{ code: number, output: string }>} */
function node(args, cwd) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', fail);
    child.on('close', (code) => done({ code: code ?? 1, output }));
  });
}

/** @param {string} root @param {string[]} folders @returns {Promise<string[]>} */
async function runTests(root, folders) {
  const out = mkdtempSync(join(tmpdir(), 'caram3l0-gate-'));
  const report = join(out, 'report.json');
  try {
    const { code, output } = await node(
      [
        binPath('vitest', 'vitest.mjs'), 'run', '--root', root, '--allowOnly=false',
        '--reporter=default', '--reporter=json', `--outputFile.json=${report}`,
        ...folders.map((folder) => `test/${folder}/`),
      ],
      root,
    );
    const problems = [];
    if (code !== 0) problems.push(`testes falharam:\n${output}`);
    if (!existsSync(report)) return problems.length ? problems : ['testes falharam: sem relatório'];

    /** @type {{ testResults: { name: string, assertionResults: { status: string, fullName: string }[] }[] }} */
    const { testResults } = JSON.parse(readFileSync(report, 'utf8'));
    for (const test of testResults.flatMap((file) => file.assertionResults)) {
      if (test.status === 'todo') problems.push(`todo: ${test.fullName}`);
      else if (test.status !== 'passed' && test.status !== 'failed') {
        problems.push(`skip: ${test.fullName}`);
      }
    }
    for (const folder of folders) {
      const ran = testResults.some((file) =>
        file.name.replaceAll('\\', '/').includes(`/test/${folder}/`));
      if (!ran) problems.push(`nenhum teste rodou em test/${folder}`);
    }
    return problems;
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** @param {string} root @returns {Promise<string[]>} */
async function runTypecheck(root) {
  const { code, output } = await node([binPath('typescript', 'bin/tsc'), '--noEmit'], root);
  return code === 0 ? [] : [`checagem de tipos falhou:\n${output}`];
}

/**
 * @param {{ ticket?: string | undefined, root?: string, issues?: string, typecheck?: boolean }} options
 * @returns {Promise<{ ok: boolean, problems: string[] }>}
 */
export async function runGate({ ticket, root = REPO, issues = ISSUES, typecheck = true }) {
  if (ticket !== undefined && !/^\d{2}$/.test(ticket)) {
    throw new Error(`Número de ticket inválido: "${ticket}". Use dois dígitos, ex.: 01.`);
  }
  const tickets = [...new Set([...doneTickets(issues), ...(ticket ? [ticket] : [])])].sort();
  if (tickets.length === 0) return { ok: false, problems: ['nenhum ticket para verificar'] };

  const testRoot = join(root, 'test');
  const folders = existsSync(testRoot) ? readdirSync(testRoot) : [];
  const problems = [];
  const selected = [];
  for (const number of tickets) {
    const folder = folders.find((name) => name.startsWith(`${number}-`));
    if (!folder) problems.push(`a pasta test/${number}-* não existe`);
    else if (!readdirSync(join(testRoot, folder), { recursive: true })
      .some((name) => String(name).endsWith('.test.ts'))) {
      problems.push(`a pasta test/${folder} está vazia (sem *.test.ts)`);
    } else selected.push(folder);
  }
  if (problems.length > 0) return { ok: false, problems };

  const results = await Promise.all([
    runTests(root, selected),
    typecheck ? runTypecheck(root) : [],
  ]);
  problems.push(...results.flat());
  return { ok: problems.length === 0, problems };
}

if (import.meta.main) {
  const ticket = process.argv[2];
  const { ok, problems } = await runGate({ ticket });
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.log(ok ? `✓ portão ${ticket ?? '(tickets done)'} aprovado` : '✗ portão reprovado');
  process.exitCode = ok ? 0 : 1;
}
