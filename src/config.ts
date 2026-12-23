export const CONFIG_KEYS = [
  'DATABASE_PATH',
  'EXPORT_PATH',
  'HTTP_CONTACT',
  'DISCORD_WEBHOOK_URL',
  'DISCORD_MAINTAINERS_WEBHOOK_URL',
] as const;

export type ConfigKey = (typeof CONFIG_KEYS)[number];

/** Cada comando pede só o que usa. O erro cita nomes de variáveis, nunca valores. */
export function requireConfig<K extends ConfigKey>(
  keys: readonly K[],
  env: Record<string, string | undefined> = process.env,
): Record<K, string> {
  const missing = keys.filter((key) => !env[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Configuração ausente: ${missing.join(', ')}. Veja .env.example.`);
  }
  return Object.fromEntries(keys.map((key) => [key, env[key]!.trim()])) as Record<K, string>;
}
