'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Home, Sparkles, Users, Clapperboard, Images, Workflow, Wand2, FolderKanban, CheckCircle2, UserRound, Gauge, Building2, ChevronDown, ChevronRight,
  PanelLeftClose, PanelLeftOpen, Cpu, Check, LogOut, Moon, Sun, Gamepad2, Megaphone, AudioLines, Package, Film,
} from 'lucide-react';
import { Avatar, cx } from '../ui';

interface Org { slug: string; name: string; role: string; accent: string | null }
interface Props {
  org: { slug: string; name: string; logoHue?: number };
  orgs: Org[];
  user: { name: string; title: string | null; avatar_hue: number };
  pendingApprovals: number;
  roleLabel: string;
  signOut: () => Promise<void>;
  mobileOpen: boolean;
  onClose: () => void;
  restricted?: boolean;
}

const PRODUCTION = [
  { m: 'film', label: 'Film & Animation', icon: Film },
  { m: 'game', label: 'Game Studio', icon: Gamepad2 },
  { m: 'social', label: 'Social Studio', icon: Megaphone },
  { m: 'audio', label: 'Audio & Story', icon: AudioLines },
  { m: 'consumer', label: 'Consumer Products', icon: Package },
];

export function Sidebar({ org, orgs, user, pendingApprovals, roleLabel, signOut, mobileOpen, onClose, restricted }: Props) {
  const path = usePathname();
  const base = `/o/${org.slug}`;
  const [collapsed, setCollapsed] = useState(false);
  const [prodOpen, setProdOpen] = useState(path.startsWith(`${base}/production`));
  const [orgMenu, setOrgMenu] = useState(false);
  const [userMenu, setUserMenu] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem('cast.sidebar') === '1'); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => { onClose(); setOrgMenu(false); setUserMenu(false); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [path]);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('cast.sidebar', c ? '0' : '1'); } catch { /* ignore */ }
      return !c;
    });
  };
  const c = collapsed && !mobileOpen;

  const primary = [
    { href: base, label: 'Command Centre', icon: Home, exact: true },
    { href: `${base}/ips`, label: 'IP Studio', icon: Sparkles },
    { href: `${base}/characters`, label: 'Character Studio', icon: Users },
  ];
  const tools = [
    { href: `${base}/assets`, label: 'Asset Library', icon: Images },
    { href: `${base}/workflows`, label: 'Workflow Engine', icon: Workflow },
    { href: `${base}/intelligence`, label: 'CAST Intelligence', icon: Wand2 },
  ];
  const secondary = [
    { href: `${base}/projects`, label: 'Projects', icon: FolderKanban },
    { href: `${base}/approvals`, label: 'Approvals', icon: CheckCircle2, count: pendingApprovals },
    { href: `${base}/team`, label: 'Team', icon: UserRound },
    { href: `${base}/usage`, label: 'Usage & Costs', icon: Gauge },
    { href: `${base}/models`, label: 'AI Gateway', icon: Cpu },
    { href: `${base}/admin`, label: 'Organisation', icon: Building2 },
  ];
  const isActive = (href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + '/'));

  const Item = ({ href, label, icon: Icon, exact, count }: { href: string; label: string; icon: any; exact?: boolean; count?: number }) => (
    <Link
      href={href}
      title={c ? label : undefined}
      className={cx(
        'group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
        isActive(href, exact) ? 'bg-fg/[0.07] font-medium text-fg' : 'text-muted hover:bg-fg/[0.04] hover:text-fg',
        c && 'justify-center px-0',
      )}
    >
      <Icon size={16} strokeWidth={1.75} className="shrink-0" />
      {!c && <span className="truncate">{label}</span>}
      {!c && !!count && <span className="ml-auto rounded bg-accent/15 px-1.5 text-2xs font-semibold text-accent">{count}</span>}
    </Link>
  );

  const theme = () => {
    const html = document.documentElement;
    const next = html.classList.contains('dark') ? 'light' : 'dark';
    html.classList.remove('dark', 'light');
    html.classList.add(next);
    document.cookie = `cast_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} />}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-panel transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          c ? 'w-[60px]' : 'w-[248px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className={cx('flex items-start justify-between px-4 pb-3 pt-4', c && 'px-0 justify-center')}>
          {c ? (
            <Link href={base} className="text-lg font-black tracking-tight">C.</Link>
          ) : (
            <Link href={base} className="block">
              <div className="text-[22px] font-black leading-none tracking-[-0.04em]">CAST<span className="text-accent">.</span></div>
              <div className="mt-1 text-2xs leading-4 text-muted">The operating system for imagination.</div>
            </Link>
          )}
          {!c && (
            <button onClick={toggle} className="hidden rounded p-1 text-faint hover:bg-fg/5 hover:text-fg lg:block" aria-label="Collapse sidebar"><PanelLeftClose size={15} /></button>
          )}
        </div>

        <div className={cx('relative px-3 pb-2', c && 'px-2')}>
          <button onClick={() => setOrgMenu((o) => !o)} className={cx('flex w-full items-center gap-2 rounded-md border border-line bg-raised/60 p-1.5 text-left hover:border-faint/40', c && 'justify-center')}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px] font-bold text-white" style={{ background: `hsl(${org.logoHue ?? 205} 65% 50%)` }}>{org.name[0]}</span>
            {!c && <><span className="min-w-0 flex-1 truncate text-[13px] font-medium">{org.name}</span><ChevronDown size={14} className="text-faint" /></>}
          </button>
          {orgMenu && (
            <div className="animate-in absolute left-3 right-3 top-full z-50 mt-1 min-w-[200px] rounded-lg border border-line bg-raised p-1 shadow-pop">
              <div className="px-2 py-1 text-2xs uppercase tracking-wider text-faint">Workspaces</div>
              {orgs.map((o) => (
                <Link key={o.slug} href={`/o/${o.slug}`} className="flex items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-fg/5">
                  <span className="flex-1 truncate">{o.name}</span>
                  {o.slug === org.slug && <Check size={14} className="text-accent" />}
                </Link>
              ))}
              <div className="mt-1 border-t border-line px-2 py-1.5 text-2xs text-faint">Each workspace is fully isolated.</div>
            </div>
          )}
        </div>

        <nav className={cx('flex-1 space-y-0.5 overflow-y-auto px-3 py-2', c && 'px-2')}>
          {restricted ? (
            <>
              <Item href={`${base}/projects`} label="My projects" icon={FolderKanban} />
              <Item href={`${base}/assets`} label="Assets" icon={Images} />
              <p className="px-2.5 pt-3 text-2xs leading-4 text-faint">External collaborator access: you can see and upload to your assigned projects only.</p>
            </>
          ) : (<>
          {primary.map((i) => <Item key={i.href} {...i} />)}
          <div>
            <button
              onClick={() => (c ? toggle() : setProdOpen((o) => !o))}
              title={c ? 'Production Studio' : undefined}
              className={cx('flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors', path.startsWith(`${base}/production`) ? 'text-fg' : 'text-muted hover:bg-fg/[0.04] hover:text-fg', c && 'justify-center px-0')}
            >
              <Clapperboard size={16} strokeWidth={1.75} className="shrink-0" />
              {!c && <><span className="flex-1 text-left">Production Studio</span>{prodOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</>}
            </button>
            {prodOpen && !c && (
              <div className="ml-[18px] mt-0.5 space-y-0.5 border-l border-line pl-2">
                {PRODUCTION.map((p) => (
                  <Link key={p.m} href={`${base}/production/${p.m}`} className={cx('flex h-7 items-center gap-2 rounded-md px-2 text-[12.5px]', path === `${base}/production/${p.m}` ? 'bg-fg/[0.07] text-fg' : 'text-muted hover:text-fg')}>
                    <p.icon size={14} strokeWidth={1.75} />{p.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
          {tools.map((i) => <Item key={i.href} {...i} />)}
          <div className="my-3 border-t border-line" />
          {secondary.map((i) => <Item key={i.href} {...i} />)}
          </>)}
        </nav>

        {collapsed && (
          <button onClick={toggle} className="mx-auto mb-2 hidden rounded p-1.5 text-faint hover:bg-fg/5 hover:text-fg lg:block" aria-label="Expand sidebar"><PanelLeftOpen size={15} /></button>
        )}
        <div className={cx('relative border-t border-line p-3', c && 'px-2')}>
          <button onClick={() => setUserMenu((o) => !o)} className={cx('flex w-full items-center gap-2.5 rounded-md p-1 text-left hover:bg-fg/[0.04]', c && 'justify-center')}>
            <Avatar name={user.name} hue={user.avatar_hue} size={30} />
            {!c && (
              <div className="min-w-0 flex-1 leading-4">
                <div className="truncate text-[13px] font-medium">{user.name}</div>
                <div className="truncate text-2xs text-muted">{user.title ?? roleLabel}</div>
              </div>
            )}
            {!c && <ChevronRight size={14} className="text-faint" />}
          </button>
          {userMenu && (
            <div className="animate-in absolute bottom-full left-3 z-50 mb-1 w-56 rounded-lg border border-line bg-raised p-1 shadow-pop">
              <div className="px-2 py-1.5 text-2xs text-faint">{roleLabel} · {org.name}</div>
              <button onClick={theme} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-fg/5"><Moon size={14} className="hidden dark:block" /><Sun size={14} className="dark:hidden" />Toggle light / dark</button>
              <form action={signOut}>
                <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-[13px] text-bad hover:bg-bad/10"><LogOut size={14} />Sign out</button>
              </form>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
