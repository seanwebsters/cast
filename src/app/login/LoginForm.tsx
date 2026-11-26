'use client';
import { useState } from 'react';
import { ActionForm, Submit } from '@/components/ui-client';
import { signIn } from '../actions/auth';

const DEMO = [
  { email: 'jamie@calmstudios.demo', who: 'Jamie Duarte', role: 'Organisation admin · Calm Studios' },
  { email: 'priya@calmstudios.demo', who: 'Priya Raman', role: 'Creative director · Calm Studios' },
  { email: 'tom@calmstudios.demo', who: 'Tom Okafor', role: 'Producer · Calm Studios' },
  { email: 'lena@calmstudios.demo', who: 'Lena Fischer', role: 'Artist · Calm Studios' },
  { email: 'sam@partner-studio.demo', who: 'Sam Rivera', role: 'External collaborator (scoped)' },
  { email: 'ada@northwind.demo', who: 'Ada Lindqvist', role: 'Admin · Northwind Pictures (separate tenant)' },
];

export function LoginForm({ next, demo }: { next?: string; demo: boolean }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  return (
    <>
      <ActionForm action={signIn} className="mt-6 space-y-3">
        <input type="hidden" name="next" value={next ?? ''} />
        <label className="block"><span className="label">Email</span><input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input h-9" /></label>
        <label className="block"><span className="label">Password</span><input name="password" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} className="input h-9" /></label>
        <Submit className="h-9 w-full" pendingLabel="Signing in…">Sign in</Submit>
      </ActionForm>
      {demo && (
        <div className="mt-8 rounded-lg border border-line bg-panel p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium">Demonstration accounts</span>
            <span className="font-mono text-2xs text-faint">password: cast-demo</span>
          </div>
          <div className="space-y-0.5">
            {DEMO.map((d) => (
              <button key={d.email} type="button" onClick={() => { setEmail(d.email); setPw('cast-demo'); }} className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-fg/5">
                <span className="text-[12.5px]">{d.who}</span>
                <span className="truncate text-2xs text-muted">{d.role}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-2xs text-faint">Shown only in demo mode. Set CAST_DEMO_MODE=0 in production.</p>
        </div>
      )}
    </>
  );
}
