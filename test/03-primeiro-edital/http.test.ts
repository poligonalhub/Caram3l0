import { expect, it } from 'vitest';
import { createHttp, isPublicAddress } from '../../src/http/client.ts';
import { serve } from './helpers.ts';

const local = (options = {}) =>
  createHttp({ contact: 'https://exemplo.org', minDelayMs: 0, allowAddress: () => true, ...options });

it('devolve corpo e cabeçalhos e se identifica', async () => {
  const base = await serve((req, res) => res.setHeader('x-a', '1').end(req.headers['user-agent']));
  const { body, headers } = await local().get(base);
  expect(body).toBe('Caram3l0/0.1 (+https://exemplo.org)');
  expect(headers.get('x-a')).toBe('1');
});

it.each([404, 500])('status %i gera erro', async (status) => {
  const base = await serve((_req, res) => res.writeHead(status).end('x'));
  await expect(local().get(base)).rejects.toThrow(String(status));
});

it('estoura o tempo, inclusive com corpo pela metade', async () => {
  const base = await serve((req, res) => void (req.url === '/meio' && res.write('a')));
  const http = local({ timeoutMs: 150 });
  await expect(http.get(base)).rejects.toThrow(/tempo/i);
  await expect(http.get(`${base}/meio`)).rejects.toThrow(/tempo/i);
});

it('interrompe arquivo grande demais, mesmo sem Content-Length', async () => {
  const base = await serve((_req, res) => {
    res.write('x'.repeat(600));
    res.end('x'.repeat(600));
  });
  await expect(local({ maxBytes: 1000 }).get(base)).rejects.toThrow(/grande/i);
});

it('bloqueia IP privado direto e após redirecionamento', async () => {
  let secretHits = 0;
  const secret = await serve((_req, res) => void (secretHits++, res.end('segredo')));
  await expect(createHttp({ contact: 'x', minDelayMs: 0 }).get(secret)).rejects.toThrow(/privado/i);

  const target = secret.replace('127.0.0.1', '127.0.0.2');
  const base = await serve((_req, res) => res.writeHead(302, { location: target }).end());
  const http = local({ allowAddress: (ip: string) => ip === '127.0.0.1' });
  await expect(http.get(base)).rejects.toThrow(/privado/i);
  expect(secretHits).toBe(0);
});

it('segue redirecionamento permitido e recusa laço ou outro protocolo', async () => {
  const base = await serve((req, res) => {
    if (req.url === '/fim') return void res.end('ok');
    const location = { '/ok': '/fim', '/laco': '/laco' }[req.url!] ?? 'file:///etc/passwd';
    res.writeHead(302, { location }).end();
  });
  expect((await local().get(`${base}/ok`)).body).toBe('ok');
  await expect(local().get(`${base}/laco`)).rejects.toThrow(/redirecionamento/i);
  await expect(local().get(`${base}/arquivo`)).rejects.toThrow(/HTTP/);
});

it('recusa página de bloqueio', async () => {
  const base = await serve((_req, res) => res.end('<script>window["bobcmn"]="/TSPD/"</script>'));
  await expect(local().get(base)).rejects.toThrow(/bloque/i);
});

it('faz uma requisição por vez por site, com pausa', async () => {
  let active = 0;
  let peak = 0;
  const starts: number[] = [];
  const base = await serve((_req, res) => {
    starts.push(performance.now());
    peak = Math.max(peak, ++active);
    setTimeout(() => (active--, res.end('x')), 20);
  });
  const http = local({ minDelayMs: 60 });
  await Promise.all([http.get(base), http.get(base), http.get(base)]);
  expect(peak).toBe(1);
  expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(55);
  expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(55);
});

it.each([
  '10.0.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0',
  '224.0.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '64:ff9b::a00:1',
])('%s não é público', (ip) => expect(isPublicAddress(ip)).toBe(false));

it.each(['8.8.8.8', '2606:4700::1111'])('%s é público', (ip) => {
  expect(isPublicAddress(ip)).toBe(true);
});
