/** Apply SQL migrations in db/migrations (Postgres via DATABASE_URL, or local PGlite). */
process.env.CAST_SKIP_SEED = '1';
import { driver, migrate } from '../src/lib/db';

(async () => {
  const d = await driver();
  await migrate(d);
  console.log(`Migrations applied (${d.kind}).`);
  await d.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
