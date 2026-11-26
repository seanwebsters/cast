/**
 * Tenant isolation at the database layer. These tests run real SQL against the
 * embedded Postgres with the production schema and RLS policies, as the same
 * cast_app role the application uses.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { driver, systemTx, tenantTx } from '@/lib/db';

let calm: string;
let north: string;

beforeAll(async () => {
  await driver(); // migrates + seeds both demonstration organisations
  const orgs = await systemTx((q) => q.query<{ id: string; slug: string }>(`select id, slug from organisations`));
  calm = orgs.find((o) => o.slug === 'calm-studios')!.id;
  north = orgs.find((o) => o.slug === 'northwind')!.id;
});

describe('row-level security', () => {
  it('each tenant sees only its own rows', async () => {
    const a = await tenantTx(calm, null, (q) => q.query(`select name from ips`));
    const b = await tenantTx(north, null, (q) => q.query(`select name from ips`));
    expect(a.map((r) => r.name)).toEqual(['Calmlings']);
    expect(b.map((r) => r.name)).toEqual(['Lanternfolk']);
  });

  it('a query that forgets its WHERE clause still cannot read another tenant', async () => {
    for (const table of ['characters', 'assets', 'projects', 'knowledge_chunks', 'generations', 'audit_log', 'creative_rules', 'workflows', 'approvals']) {
      const leaked = await tenantTx(calm, null, (q) => q.query(`select count(*)::int as n from ${table} where org_id <> $1`, [calm]));
      expect(leaked[0].n, table).toBe(0);
    }
  });

  it('semantic retrieval never returns another organisation’s knowledge', async () => {
    const rows = await tenantTx(calm, null, (q) => q.query(`select content from knowledge_chunks where content ilike '%CONFIDENTIAL NORTHWIND%'`));
    expect(rows).toHaveLength(0);
    const own = await tenantTx(north, null, (q) => q.query(`select content from knowledge_chunks where content ilike '%CONFIDENTIAL NORTHWIND%'`));
    expect(own.length).toBeGreaterThan(0);
  });

  it('writes are pinned to the current tenant', async () => {
    await expect(
      tenantTx(calm, null, (q) => q.query(`insert into projects(org_id, name, module) values ($1, 'Smuggled', 'film')`, [north])),
    ).rejects.toThrow(/row-level security/i);
  });

  it('cannot update or delete another tenant’s rows', async () => {
    const res = await tenantTx(calm, null, (q) => q.query(`update ips set name = 'Hijacked' where org_id = $1 returning id`, [north]));
    expect(res).toHaveLength(0);
    const still = await tenantTx(north, null, (q) => q.one(`select name from ips`));
    expect(still.name).toBe('Lanternfolk');
  });

  it('with no tenant set, the application role sees nothing', async () => {
    const d = await driver();
    const rows = await d.tx(async (q) => {
      await q.query(`set local role cast_app`);
      return q.query(`select id from assets`);
    });
    expect(rows).toHaveLength(0);
  });

  it('the audit log is append-only for the application role', async () => {
    await expect(tenantTx(calm, null, (q) => q.query(`delete from audit_log`))).rejects.toThrow(/permission denied/i);
    await expect(tenantTx(calm, null, (q) => q.query(`update audit_log set summary = 'x'`))).rejects.toThrow(/permission denied/i);
  });

  it('the directory only exposes colleagues, never credentials', async () => {
    const users = await tenantTx(north, null, (q) => q.query(`select email from users`));
    expect(users.map((u) => u.email)).toEqual(['ada@northwind.demo']);
    await expect(tenantTx(calm, null, (q) => q.query(`select password_hash from users`))).rejects.toThrow(/permission denied/i);
  });

  it('rejects malformed tenant ids', async () => {
    await expect(tenantTx("x' or 1=1 --", null, async () => 1)).rejects.toThrow(/Invalid organisation/);
  });
});
