import { redirect } from 'next/navigation';
import { currentUser, userOrgs } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export default async function Root() {
  const user = await currentUser();
  if (!user) redirect('/login');
  const orgs = await userOrgs(user.id);
  redirect(orgs[0] ? `/o/${orgs[0].slug}` : '/login');
}
