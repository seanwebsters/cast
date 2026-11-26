'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft, Wand2, Plus, ArrowRight, Sparkles, Users, FolderKanban, Images, Workflow, Upload, Moon } from 'lucide-react';
import { cx, Kbd } from '../ui';

interface Hit { type: string; id: string; title: string; sub?: string; href: string; thumb?: string | null }
interface Cmd { id: string; label: string; hint?: string; icon: any; run: () => void; group: string }

const ICON: Record<string, any> = { ip: Sparkles, character: Users, project: FolderKanban, asset: Images, workflow: Workflow };

export function CommandBar({ org, open, setOpen }: { org: string; open: boolean; setOpen: (o: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const base = `/o/${org}`;

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, setOpen]);
  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);
  useEffect(() => {
    if (!q.trim()) { setHits([]); return; }
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/o/${org}/search?q=${encodeURIComponent(q)}`, { signal: ac.signal }).then((r) => (r.ok ? r.json() : { hits: [] })).then((d) => setHits(d.hits ?? [])).catch(() => {});
    }, 120);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q, org]);

  const go = (href: string) => { setOpen(false); router.push(href); };
  const commands: Cmd[] = useMemo(() => {
    const all: Cmd[] = [
      { id: 'new-project', group: 'Create', label: 'New project', icon: Plus, run: () => go(`${base}/projects?new=1`) },
      { id: 'upload', group: 'Create', label: 'Upload assets', icon: Upload, run: () => go(`${base}/assets?upload=1`) },
      { id: 'gen-image', group: 'Create', label: 'Generate on-brand image', hint: 'Character Studio', icon: Sparkles, run: () => go(`${base}/characters?generate=1`) },
      { id: 'run-wf', group: 'Create', label: 'Run a production workflow', icon: Workflow, run: () => go(`${base}/workflows`) },
      { id: 'nav-dash', group: 'Go to', label: 'Command Centre', icon: ArrowRight, run: () => go(base) },
      { id: 'nav-ip', group: 'Go to', label: 'IP Studio', icon: ArrowRight, run: () => go(`${base}/ips`) },
      { id: 'nav-char', group: 'Go to', label: 'Character Studio', icon: ArrowRight, run: () => go(`${base}/characters`) },
      { id: 'nav-prod', group: 'Go to', label: 'Production Studio', icon: ArrowRight, run: () => go(`${base}/production`) },
      { id: 'nav-assets', group: 'Go to', label: 'Asset Library', icon: ArrowRight, run: () => go(`${base}/assets`) },
      { id: 'nav-appr', group: 'Go to', label: 'Approvals', icon: ArrowRight, run: () => go(`${base}/approvals`) },
      { id: 'nav-usage', group: 'Go to', label: 'Usage & Costs', icon: ArrowRight, run: () => go(`${base}/usage`) },
      { id: 'nav-models', group: 'Go to', label: 'AI Gateway', icon: ArrowRight, run: () => go(`${base}/models`) },
      { id: 'nav-admin', group: 'Go to', label: 'Organisation settings', icon: ArrowRight, run: () => go(`${base}/admin`) },
      {
        id: 'theme', group: 'Preferences', label: 'Toggle light / dark mode', icon: Moon, run: () => {
          const h = document.documentElement; const n = h.classList.contains('dark') ? 'light' : 'dark';
          h.classList.remove('dark', 'light'); h.classList.add(n); document.cookie = `cast_theme=${n}; path=/; max-age=31536000; samesite=lax`; setOpen(false);
        },
      },
    ];
    const t = q.trim().toLowerCase();
    const list = t ? all.filter((c) => c.label.toLowerCase().includes(t)) : all;
    const ask: Cmd[] = t ? [{ id: 'ask', group: 'CAST Intelligence', label: `Ask CAST Intelligence: “${q.trim()}”`, icon: Wand2, run: () => go(`${base}/intelligence?q=${encodeURIComponent(q.trim())}`) }] : [];
    return [...ask, ...list];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, base]);

  const rows = [...hits.map((h) => ({ kind: 'hit' as const, h })), ...commands.map((c) => ({ kind: 'cmd' as const, c }))];
  useEffect(() => setSel(0), [q, hits.length]);

  if (!open) return null;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(rows.length - 1, s + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const r = rows[sel];
      if (!r) return;
      if (r.kind === 'hit') go(r.h.href); else r.c.run();
    }
  };
  let lastGroup = '';
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/55 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="animate-in w-full max-w-[640px] overflow-hidden rounded-xl border border-line bg-panel shadow-pop" role="dialog" aria-label="Command bar">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="text-faint" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search CAST, create a project, generate content…" className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint" />
          <Kbd>esc</Kbd>
        </div>
        <div className="max-h-[56vh] overflow-y-auto p-1.5">
          {hits.length > 0 && <div className="px-2.5 pb-1 pt-2 text-2xs font-medium uppercase tracking-wider text-faint">Results</div>}
          {rows.map((r, i) => {
            if (r.kind === 'hit') {
              const Icon = ICON[r.h.type] ?? ArrowRight;
              return (
                <button key={`h${r.h.type}${r.h.id}`} onMouseEnter={() => setSel(i)} onClick={() => go(r.h.href)} className={cx('flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left', sel === i && 'bg-fg/[0.06]')}>
                  {r.h.thumb ? <img src={r.h.thumb} alt="" className="h-7 w-7 rounded object-cover" /> : <span className="flex h-7 w-7 items-center justify-center rounded bg-raised text-muted"><Icon size={14} /></span>}
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px]">{r.h.title}</span>{r.h.sub && <span className="block truncate text-2xs text-muted">{r.h.sub}</span>}</span>
                  <span className="text-2xs capitalize text-faint">{r.h.type}</span>
                </button>
              );
            }
            const head = r.c.group !== lastGroup ? r.c.group : null;
            lastGroup = r.c.group;
            return (
              <div key={r.c.id}>
                {head && <div className="px-2.5 pb-1 pt-2 text-2xs font-medium uppercase tracking-wider text-faint">{head}</div>}
                <button onMouseEnter={() => setSel(i)} onClick={r.c.run} className={cx('flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left', sel === i && 'bg-fg/[0.06]')}>
                  <span className={cx('flex h-7 w-7 items-center justify-center rounded', r.c.id === 'ask' ? 'bg-accent/15 text-accent' : 'bg-raised text-muted')}><r.c.icon size={14} /></span>
                  <span className="flex-1 truncate text-[13px]">{r.c.label}</span>
                  {r.c.hint && <span className="text-2xs text-faint">{r.c.hint}</span>}
                  {sel === i && <CornerDownLeft size={13} className="text-faint" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-2xs text-faint">
          <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
          <span className="flex items-center gap-1"><Kbd>↵</Kbd> open</span>
          <span className="ml-auto">Search covers IPs, characters, projects, assets and workflows in this workspace only.</span>
        </div>
      </div>
    </div>
  );
}
