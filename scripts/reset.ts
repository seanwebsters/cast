/** Delete the local PGlite database and stored files. Local mode only. */
import fs from 'node:fs';
import path from 'node:path';

if (process.env.DATABASE_URL) {
  console.error('Refusing to reset: DATABASE_URL is set. Reset a managed database through your provider.');
  process.exit(1);
}
const dir = process.env.CAST_DATA_DIR ?? path.join(process.cwd(), '.data');
for (const sub of ['pglite', 'storage']) fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
console.log(`Local data removed from ${dir}. It will be re-created and re-seeded on next start.`);
