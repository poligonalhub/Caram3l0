import { requireConfig } from '../config.ts';
import { openDb } from '../db/connection.ts';
import { migrate } from '../db/migrate.ts';
import { formatList, listForReview } from '../storage/curation.ts';

if (process.argv[2] !== 'list') {
  console.error('Uso: npm run curate -- list');
  process.exit(2);
}
const db = openDb(requireConfig(['DATABASE_PATH']).DATABASE_PATH);
migrate(db);
console.log(formatList(listForReview(db)));
db.close();
