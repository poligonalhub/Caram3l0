import { lookup } from 'node:dns/promises';
import { BlockList, isIPv4 } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { looksBlocked } from './blocked.ts';

export interface HttpResponse { url: string; headers: Headers; body: string }
export interface Http { get(url: string): Promise<HttpResponse> }

interface Options {
  /** E-mail ou página de contato, enviado no User-Agent. */
  contact: string;
  timeoutMs?: number;
  maxBytes?: number;
  minDelayMs?: number;
  /** Troque só em testes, para liberar o servidor local. */
  allowAddress?: (ip: string) => boolean;
}

const reserved = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) reserved.addSubnet(net, prefix, 'ipv4');
// Túneis e documentação dentro do espaço público de IPv6.
for (const [net, prefix] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) {
  reserved.addSubnet(net, prefix, 'ipv6');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  return isIPv4(ip)
    ? !reserved.check(ip, 'ipv4')
    : globalV6.check(ip, 'ipv6') && !reserved.check(ip, 'ipv6');
}

export function createHttp({
  contact, timeoutMs = 15_000, maxBytes = 20 * 1024 * 1024, minDelayMs = 1000,
  allowAddress = isPublicAddress,
}: Options): Http {
  const queues = new Map<string, Promise<unknown>>();

  /** Uma requisição por vez por site, com pausa depois de cada uma. */
  function inTurn<T>(host: string, task: () => Promise<T>): Promise<T> {
    const result = (queues.get(host) ?? Promise.resolve()).then(task);
    queues.set(host, result.then(() => {}, () => {}).then(() => sleep(minDelayMs, undefined, { ref: false })));
    return result;
  }

  // O endereço é conferido antes da conexão, e o `fetch` resolve o nome de novo. Isso deixa uma
  // brecha teórica de DNS rebinding, aceitável enquanto as fontes forem fixas no código.
  async function assertAllowed(url: URL) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`Só HTTP(S) é permitido: ${url.protocol}`);
    }
    const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true });
    if (!addresses.every(({ address }) => allowAddress(address))) {
      throw new Error(`Endereço privado ou reservado bloqueado: ${url.host}`);
    }
  }

  async function request(url: URL): Promise<HttpResponse | URL> {
    await assertAllowed(url);
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'user-agent': `Caram3l0/0.1 (+${contact})` },
      });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        return new URL(location, url);
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Status ${response.status} em ${url.href}`);
      }
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of response.body ?? []) {
        size += chunk.byteLength;
        if (size > maxBytes) throw new Error(`Resposta grande demais (limite de ${maxBytes} bytes): ${url.href}`);
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString('utf8');
      if (looksBlocked(body)) throw new Error(`Página de bloqueio ou vazia: ${url.href}`);
      return { url: url.href, headers: response.headers, body };
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new Error(`Tempo esgotado (${timeoutMs} ms): ${url.href}`);
      }
      throw error;
    }
  }

  return {
    async get(start) {
      let url = new URL(start);
      for (let hop = 0; hop <= 5; hop++) {
        const target = url;
        const result = await inTurn(target.host, () => request(target));
        if (!(result instanceof URL)) return result;
        url = result;
      }
      throw new Error(`Redirecionamento em excesso: ${start}`);
    },
  };
}
