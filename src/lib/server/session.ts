import 'server-only';
import { cookies, headers } from 'next/headers';
import { createHash, randomBytes } from 'node:crypto';
import { cache } from 'react';
import { systemTx } from '@/lib/db';

export const SESSION_COOKIE = 'cast_session';
const TTL_DAYS = 14;

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  title: string | null;
  avatar_hue: number;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  const h = await headers();
  const expires = new Date(Date.now() + TTL_DAYS * 86400_000);
  await systemTx((q) =>
    q.query(`insert into sessions(id, user_id, expires_at, ip, user_agent) values ($1,$2,$3,$4,$5)`, [
      digest(token),
      userId,
      expires.toISOString(),
      h.get('x-forwarded-for')?.split(',')[0] ?? null,
      h.get('user-agent')?.slice(0, 300) ?? null,
    ]),
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.CAST_INSECURE_COOKIES !== '1',
    path: '/',
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await systemTx((q) => q.query(`delete from sessions where id = $1`, [digest(token)]));
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  return systemTx((q) =>
    q.one<SessionUser>(
      `select u.id, u.email, u.name, u.title, u.avatar_hue
         from sessions s join users u on u.id = s.user_id
        where s.id = $1 and s.expires_at > now()`,
      [digest(token)],
    ),
  );
});

/** Organisations the signed-in user belongs to (for the workspace switcher). */
export const userOrgs = cache(async (userId: string) =>
  systemTx((q) =>
    q.query<{ id: string; slug: string; name: string; role: string; accent: string | null }>(
      `select o.id, o.slug, o.name, m.role, o.branding->>'accent' as accent
         from memberships m join organisations o on o.id = m.org_id
        where m.user_id = $1 order by o.name`,
      [userId],
    ),
  ),
);
