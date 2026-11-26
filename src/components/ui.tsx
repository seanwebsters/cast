import Link from 'next/link';
import { clsx } from 'clsx';
import type { ComponentProps, ReactNode } from 'react';

export const cx = clsx;

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.15)]',
  secondary: 'bg-raised text-fg border border-line hover:border-faint/50 hover:bg-raised/70',
  subtle: 'bg-fg/[0.04] text-fg hover:bg-fg/[0.08]',
  ghost: 'text-muted hover:text-fg hover:bg-fg/[0.05]',
  danger: 'bg-bad/10 text-bad border border-bad/30 hover:bg-bad/15',
};
const SIZE = { sm: 'h-7 px-2.5 text-xs gap-1.5', md: 'h-8 px-3 text-[13px] gap-2', lg: 'h-10 px-4 text-sm gap-2' };

export function btnClass(variant: BtnVariant = 'secondary', size: keyof typeof SIZE = 'md', extra?: string) {
  return cx('inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50', BTN[variant], SIZE[size], extra);
}

export function Button({ variant, size, className, ...p }: ComponentProps<'button'> & { variant?: BtnVariant; size?: keyof typeof SIZE }) {
  return <button {...p} className={btnClass(variant, size, className)} />;
}
export function LinkButton({ variant, size, className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: keyof typeof SIZE }) {
  return <Link {...p} className={btnClass(variant, size, className)} />;
}

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'violet';
const TONE: Record<Tone, string> = {
  neutral: 'bg-fg/[0.06] text-muted border-line',
  accent: 'bg-accent/10 text-accent border-accent/25',
  ok: 'bg-ok/10 text-ok border-ok/25',
  warn: 'bg-warn/10 text-warn border-warn/25',
  bad: 'bg-bad/10 text-bad border-bad/25',
  violet: 'bg-[#a78bfa]/10 text-[#a78bfa] border-[#a78bfa]/25',
};
export function Badge({ tone = 'neutral', children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return <span title={title} className={cx('inline-flex h-5 items-center gap-1 whitespace-nowrap rounded border px-1.5 text-2xs font-medium', TONE[tone], className)}>{children}</span>;
}

/** Marks placeholder / non-live content. Required wherever demonstration material is shown. */
export function DemoTag({ className, label = 'Demo' }: { className?: string; label?: string }) {
  return <Badge tone="warn" className={className} title="Demonstration content. Not an authentic brand asset or live generation.">{label}</Badge>;
}
export function LiveTag({ live, className }: { live: boolean | null | undefined; className?: string }) {
  return live ? <Badge tone="ok" className={className}>Live</Badge> : <DemoTag className={className} label="Demonstration" />;
}

const STATUS: Record<string, [Tone, string]> = {
  draft: ['neutral', 'Draft'], in_review: ['warn', 'In review'], approved: ['ok', 'Approved'], rejected: ['bad', 'Rejected'], archived: ['neutral', 'Archived'],
  concept: ['neutral', 'Concept'], development: ['violet', 'Development'], production: ['accent', 'Production'], review: ['warn', 'Review'], released: ['ok', 'Released'], paused: ['neutral', 'Paused'],
  pending: ['warn', 'Pending'], cancelled: ['neutral', 'Cancelled'], queued: ['neutral', 'Queued'], running: ['accent', 'Running'], awaiting_approval: ['warn', 'Awaiting approval'],
  completed: ['ok', 'Completed'], failed: ['bad', 'Failed'], skipped: ['neutral', 'Skipped'], succeeded: ['ok', 'Succeeded'], blocked: ['bad', 'Blocked'],
  pass: ['ok', 'Pass'], fail: ['bad', 'Fail'], warn: ['warn', 'Check'], unavailable: ['neutral', 'Unavailable'], active: ['ok', 'Active'],
};
export function Status({ s, className }: { s: string; className?: string }) {
  const [tone, label] = STATUS[s] ?? ['neutral', s];
  return <Badge tone={tone} className={className}>{(s === 'running' || s === 'queued') && <span className="h-1.5 w-1.5 animate-soft rounded-full bg-current" />}{label}</Badge>;
}

export const MODULE: Record<string, { label: string; tone: Tone }> = {
  film: { label: 'Animation', tone: 'accent' }, game: { label: 'Game', tone: 'ok' }, social: { label: 'Social', tone: 'violet' },
  audio: { label: 'Audio & Story', tone: 'warn' }, consumer: { label: 'Product', tone: 'bad' },
};
export function ModuleBadge({ m }: { m: string }) {
  const x = MODULE[m] ?? { label: m, tone: 'neutral' as Tone };
  return <Badge tone={x.tone}>{x.label}</Badge>;
}

export function Panel({ className, children, ...p }: ComponentProps<'section'>) {
  return <section {...p} className={cx('panel', className)}>{children}</section>;
}
export function PanelHeader({ title, action, sub, className }: { title: ReactNode; action?: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-3 px-4 pb-2 pt-3.5', className)}>
      <div className="min-w-0">
        <h2 className="truncate text-[14px] font-semibold">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="shrink-0 text-xs font-medium text-accent hover:underline">{children} →</Link>;
}

export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-xs text-muted">{eyebrow}</div>}
        <h1 className="text-[26px] font-semibold leading-8 tracking-tight">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-[13.5px] text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-2xs text-faint">{hint}</span>}
    </label>
  );
}

export function Progress({ value, className, tone = 'accent' }: { value: number; className?: string; tone?: 'accent' | 'ok' | 'warn' | 'bad' }) {
  const c = { accent: 'bg-accent', ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad' }[tone];
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-fg/[0.08]', className)}>
      <div className={cx('h-full rounded-full transition-all', c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Avatar({ name, hue = 220, size = 28, className }: { name: string; hue?: number; size?: number; className?: string }) {
  const initials = name.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span
      className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${hue} 45% 42%), hsl(${(hue + 30) % 360} 40% 30%))` }}
      title={name}
    >
      {initials}
    </span>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-1 text-faint">{icon}</div>}
      <div className="text-sm font-medium">{title}</div>
      {children && <div className="max-w-sm text-xs text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-raised px-1 font-mono text-[10px] text-muted">{children}</kbd>;
}

export function Tabs({ tabs, active, base }: { tabs: { id: string; label: string; count?: number }[]; active: string; base: string }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`${base}${base.includes('?') ? '&' : '?'}tab=${t.id}`}
          scroll={false}
          className={cx('-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-medium transition-colors', active === t.id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg')}
        >
          {t.label}
          {t.count != null && <span className="rounded bg-fg/[0.07] px-1 text-2xs text-muted">{t.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function Swatch({ hex, name }: { hex: string; name?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-6 w-6 shrink-0 rounded border border-line" style={{ background: hex }} />
      <div className="min-w-0 leading-4">
        {name && <div className="truncate text-xs">{name}</div>}
        <div className="font-mono text-2xs uppercase text-faint">{hex}</div>
      </div>
    </div>
  );
}

export function Thumb({ src, alt, className, demo, children }: { src: string | null; alt: string; className?: string; demo?: boolean; children?: ReactNode }) {
  return (
    <div className={cx('relative overflow-hidden rounded-md bg-raised', className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-2xs text-faint">No preview</div>
      )}
      {demo && <span title="Demonstration placeholder" className="absolute left-1.5 top-1.5 rounded bg-black/55 px-1 py-px text-[9px] font-semibold uppercase tracking-wider text-warn backdrop-blur">Demo</span>}
      {children}
    </div>
  );
}

export const money = (cents: number | string | null | undefined, opts: { compact?: boolean; currency?: string } = {}) => {
  const v = Number(cents ?? 0) / 100;
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: opts.currency ?? 'USD', maximumFractionDigits: v < 10 && !opts.compact ? 2 : 0, notation: opts.compact && v >= 10000 ? 'compact' : 'standard' }).format(v);
};
export const fmtDate = (d: string | Date | null | undefined, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  d ? new Intl.DateTimeFormat('en-GB', o).format(new Date(d)) : '—';
export function timeAgo(d: string | Date) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
}
