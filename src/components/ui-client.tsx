'use client';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { btnClass, cx } from './ui';

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  redirect?: string;
  data?: any;
}
export type FormAction = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export function Submit({ children, variant = 'primary', size = 'md', className, pendingLabel, disabled, name, value }: { children: ReactNode; variant?: any; size?: any; className?: string; pendingLabel?: string; disabled?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} className={btnClass(variant, size, className)}>
      {pending && <Loader2 size={14} className="animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/**
 * Form bound to a server action. Shows inline error/success, optionally resets,
 * redirects, or calls onDone. Server actions return ActionResult.
 */
export function ActionForm({ action, children, className, reset, onDone, success = true }: { action: FormAction; children: ReactNode; className?: string; reset?: boolean; onDone?: (r: ActionResult) => void; success?: boolean }) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!state) return;
    if (state.ok && reset) ref.current?.reset();
    if (state.ok && state.redirect) router.push(state.redirect);
    if (state.ok) onDone?.(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={run} className={className}>
      {children}
      {state && !state.ok && <p role="alert" className="mt-2 rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-xs text-bad">{state.error}</p>}
      {state?.ok && success && state.message && <p className="mt-2 rounded-md border border-ok/25 bg-ok/10 px-2.5 py-1.5 text-xs text-ok">{state.message}</p>}
    </form>
  );
}

export function Dialog({ trigger, title, children, wide, triggerClass, defaultOpen }: { trigger: ReactNode; title: string; children: ReactNode | ((close: () => void) => ReactNode); wide?: boolean; triggerClass?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      <span onClick={() => setOpen(true)} className={cx('contents', triggerClass)}>{trigger}</span>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-[10vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-label={title} className={cx('animate-in w-full rounded-xl border border-line bg-panel shadow-pop', wide ? 'max-w-3xl' : 'max-w-lg')}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-sm font-semibold">{title}</h3>
              <button onClick={() => setOpen(false)} className="rounded p-1 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Close"><X size={16} /></button>
            </div>
            <div className="p-4">{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>
          </div>
        </div>
      )}
    </>
  );
}

/** Polls router.refresh() while `active` (e.g. a workflow run is executing). */
export function AutoRefresh({ active, ms = 2500 }: { active: boolean; ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), ms);
    return () => clearInterval(t);
  }, [active, ms, router]);
  return null;
}

export function NotAvailable({ children, label = 'Not yet available' }: { children: ReactNode; label?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative inline-flex" onMouseLeave={() => setShown(false)}>
      <span onClick={() => setShown((s) => !s)} className="contents">{children}</span>
      {shown && <span className="absolute left-0 top-full z-30 mt-1 w-64 rounded-md border border-line bg-raised p-2 text-xs text-muted shadow-pop">{label}</span>}
    </span>
  );
}
