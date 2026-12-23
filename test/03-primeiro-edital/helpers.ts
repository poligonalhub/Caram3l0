import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import { openDb } from '../../src/db/connection.ts';
import { migrate } from '../../src/db/migrate.ts';

export function tempDbPath() {
  const dir = mkdtempSync(join(tmpdir(), 'caram3l0-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'test.sqlite');
}

export function tempDb(path = tempDbPath()) {
  const db = openDb(path);
  onTestFinished(() => void db.close());
  migrate(db);
  return db;
}

export async function serve(handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
