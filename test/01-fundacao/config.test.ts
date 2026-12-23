import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG_KEYS, requireConfig } from '../../src/config.ts';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('configuração', () => {
  it('devolve os valores pedidos', () => {
    expect(requireConfig(['DATABASE_PATH'], { DATABASE_PATH: 'data/a.sqlite' })).toEqual({
      DATABASE_PATH: 'data/a.sqlite',
    });
  });

  it.each([undefined, '', '   '])('ausente (%j) gera erro claro, sem expor segredos', (value) => {
    const secret = 'https://discord.example/api/webhooks/1/segredo';
    const env = { DISCORD_WEBHOOK_URL: secret, DATABASE_PATH: value };
    let message = '';
    try {
      requireConfig(['DISCORD_WEBHOOK_URL', 'DATABASE_PATH'], env);
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('DATABASE_PATH');
    expect(message).toContain('.env.example');
    expect(message).not.toContain('segredo');
  });

  it('.env.example lista todas as chaves, sem webhook preenchido', () => {
    const example = read('.env.example');
    for (const key of CONFIG_KEYS) expect(example).toMatch(new RegExp(`^${key}=`, 'm'));
    expect(example).not.toMatch(/WEBHOOK_URL=\S/);
  });
});

describe('arquivos do projeto', () => {
  it.each(['package.json', 'pote/mapacultura.json'])('%s é JSON válido', (path) => {
    expect(() => JSON.parse(read(path))).not.toThrow();
  });
});
