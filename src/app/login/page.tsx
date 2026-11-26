import { redirect } from 'next/navigation';
import { currentUser, userOrgs } from '@/lib/server/session';
import { LoginForm } from './LoginForm';

export const metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await currentUser();
  if (user) {
    const orgs = await userOrgs(user.id);
    if (orgs[0]) redirect(next ?? `/o/${orgs[0].slug}`);
  }
  const demo = process.env.CAST_DEMO_MODE !== '0' && process.env.CAST_AUTH_PROVIDER !== 'supabase';
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/hero-calmlings.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-bg/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-bg" />
        <div className="absolute bottom-10 left-10 max-w-md">
          <div className="text-[44px] font-black leading-none tracking-[-0.045em]">CAST<span className="text-accent">.</span></div>
          <p className="mt-3 text-lg text-fg/90">The operating system for imagination.</p>
          <p className="mt-2 text-[13px] text-muted">One platform for every IP and every creative discipline: development, production and commercialisation, with your creative rules carried into every tool.</p>
          <p className="mt-6 text-2xs text-faint">Artwork: AI-generated demonstration placeholder for the Calmlings sample workspace.</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 lg:hidden"><div className="text-3xl font-black tracking-[-0.045em]">CAST<span className="text-accent">.</span></div><p className="text-xs text-muted">The operating system for imagination.</p></div>
          <h1 className="text-xl font-semibold">Sign in to your workspace</h1>
          <p className="mt-1 text-[13px] text-muted">{process.env.CAST_AUTH_PROVIDER === 'supabase' ? 'Authentication by Supabase Auth.' : 'Use your CAST credentials.'} Enterprise SSO (SAML/OIDC) is on the roadmap.</p>
          <LoginForm next={next} demo={demo} />
        </div>
      </div>
    </div>
  );
}
