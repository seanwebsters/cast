/** Seed the demonstration workspaces (no-op if any organisation exists). */
process.env.CAST_SKIP_SEED = '1';
import { driver, migrate } from '../src/lib/db';
import { seedIfEmpty } from '../src/lib/seed';

(async () => {
  const d = await driver();
  await migrate(d);
  const seeded = await seedIfEmpty(d.tx);
  console.log(seeded ? 'Seeded Calm Studios and Northwind Pictures demonstration workspaces.' : 'Database already has organisations; nothing seeded.');
  await d.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
