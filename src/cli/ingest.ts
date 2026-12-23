import { collectors } from '../collectors/index.ts';
import { requireConfig } from '../config.ts';
import { openDb } from '../db/connection.ts';
import { migrate } from '../db/migrate.ts';
import { createHttp } from '../http/client.ts';
import { ingest } from '../storage/ingest.ts';

const config = requireConfig(['DATABASE_PATH', 'HTTP_CONTACT']);
const db = openDb(config.DATABASE_PATH);
migrate(db);
const results = await ingest(db, collectors, createHttp({ contact: config.HTTP_CONTACT }));
db.close();
for (const { source, status, found, created, errors } of results) {
  console.log(`${source}: ${status}, ${found} itens, ${created} novos`);
  for (const error of errors) console.error(`  ${error}`);
}
if (results.some((run) => run.status === 'error')) process.exitCode = 1;
