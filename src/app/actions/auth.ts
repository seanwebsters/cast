'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { z } from 'zod';
import { systemTx } from '@/lib/db';
import { verifyPassword } from '@/lib/auth/password';
import { createSession, destroySession } from '@/lib/server/session';
import type { ActionResult } from '@/components/ui-client';

const attempts = new Map<string, { n: number; at: number }>();
function throttle(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || now - a.at > 60_000) { attempts.set(key, { n: 1, at: now }); return false; }
  a.n++;
  return a.n > 8;
}

/** Verifies credentials against Supabase Auth (when configured) and returns the auth user id. */
async function supabaseVerify(email: string, password: string): Promise<string | null> {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error('Supabase Auth is selected but SUPABASE_URL / SUPABASE_ANON_KEY are not set');
  const r = await fetch(`${url.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  if (!r.ok) return null;
  const d = await r.json();
  return d?.user?.id ?? null;
}

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200), next: z.string().optional() });

export async function signIn(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { ok: false, error: 'Enter a valid email address and password.' };
  const { email, password, next } = p.data;
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? 'local';
  if (throttle(`${ip}:${email}`)) return { ok: false, error: 'Too many attempts. Wait a minute and try again.' };

  const user = await systemTx((q) => q.one(`select id, password_hash, external_id from users where email = $1`, [email]));
  let ok = false;
  if (process.env.CAST_AUTH_PROVIDER === 'supabase') {
    const extId = await supabaseVerify(email, password).catch(() => null);
    ok = !!extId && !!user;
    if (ok && user && !user.external_id) await systemTx((q) => q.query(`update users set external_id = $2 where id = $1`, [user.id, extId]));
  } else {
    ok = !!user && (await verifyPassword(password, user.password_hash));
  }
  if (!ok || !user) return { ok: false, error: 'Those credentials don’t match an account with access to CAST.' };

  await createSession(user.id);
  const orgs = await systemTx((q) => q.query<{ slug: string }>(`select o.slug from memberships m join organisations o on o.id = m.org_id where m.user_id = $1 order by m.created_at`, [user.id]));
  if (next && /^\/o\/[a-z0-9-]+(\/[\w\-/?=&%.]*)?$/.test(next)) redirect(next);
  if (!orgs.length) return { ok: false, error: 'Your account is not a member of any workspace yet. Ask an administrator for an invitation.' };
  redirect(`/o/${orgs[0].slug}`);
}

export async function signOut() {
  await destroySession();
  redirect('/login');
}
