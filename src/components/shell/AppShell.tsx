'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Bell, HelpCircle, Menu, Search } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { CommandBar } from './CommandBar';
import { Kbd } from '../ui';

export function AppShell(props: {
  org: { slug: string; name: string; logoHue?: number };
  orgs: { slug: string; name: string; role: string; accent: string | null }[];
  user: { name: string; title: string | null; avatar_hue: number };
  roleLabel: string;
  pendingApprovals: number;
  signOut: () => Promise<void>;
  restricted?: boolean;
  children: ReactNode;
}) {
  const [cmd, setCmd] = useState(false);
  const [mobile, setMobile] = useState(false);
  return (
    <div className="flex min-h-screen">
      <Sidebar {...props} mobileOpen={mobile} onClose={() => setMobile(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md lg:px-6">
          <button onClick={() => setMobile(true)} className="rounded p-1.5 text-muted hover:bg-fg/5 lg:hidden" aria-label="Open navigation"><Menu size={18} /></button>
          <button onClick={() => setCmd(true)} className="flex h-9 w-full min-w-0 max-w-[720px] items-center gap-2.5 rounded-lg border border-line bg-panel px-3 text-left text-[13px] text-faint transition-colors hover:border-faint/40">
            <Search size={15} />
            <span className="min-w-0 flex-1 truncate">Search CAST, create a project, generate content…</span>
            <span className="hidden items-center gap-0.5 sm:flex"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Link href={`/o/${props.org.slug}/approvals`} className="relative rounded-md p-2 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Approvals and notifications">
              <Bell size={17} />
              {props.pendingApprovals > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-bg" />}
            </Link>
            <Link href="/docs" className="rounded-md p-2 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Help and documentation"><HelpCircle size={17} /></Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 lg:px-8 lg:py-7">{props.children}</main>
      </div>
      <CommandBar org={props.org.slug} open={cmd} setOpen={setCmd} />
    </div>
  );
}
