'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, Loader2 } from 'lucide-react';
import { ActionForm, type ActionResult, type FormAction } from '@/components/ui-client';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui';

function SendButton() {
  const { pending } = useFormStatus();
  return (
    <>
      {pending && <span className="absolute -top-7 left-0 flex items-center gap-1.5 text-xs text-muted"><Loader2 size={12} className="animate-spin" />Retrieving approved context and planning…</span>}
      <button disabled={pending} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent text-white disabled:opacity-60" aria-label="Send">{pending ? <Loader2 size={15} className="animate-spin" /> : <ArrowUp size={16} />}</button>
    </>
  );
}

export function Composer({ action, ips, conversationId, initial, autoSubmit, defaultIp }: { action: FormAction; ips: { id: string; name: string }[]; conversationId?: string; initial?: string; autoSubmit?: boolean; defaultIp?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (autoSubmit && initial && !done.current) {
      done.current = true;
      ref.current?.querySelector('form')?.requestSubmit();
    }
  }, [autoSubmit, initial]);
  return (
    <div ref={ref}>
      <ActionForm action={action} className="relative">
        <input type="hidden" name="conversation_id" value={conversationId ?? ''} />
        <div className="flex items-end gap-2 rounded-xl border border-line bg-panel p-2 focus-within:border-accent/50">
          <select name="ip_id" defaultValue={defaultIp} className="h-9 rounded-md border border-line bg-bg px-2 text-xs" aria-label="IP">{ips.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
          <textarea name="q" required rows={1} defaultValue={initial} placeholder="e.g. Develop a Christmas campaign featuring Blue, Apricus and Kintsugi"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }}
            className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-[13.5px] outline-none placeholder:text-faint" />
          <SendButton />
        </div>
      </ActionForm>
    </div>
  );
}

export function ActionButton({ run, children, variant = 'secondary' }: { run: () => Promise<ActionResult>; children: React.ReactNode; variant?: any }) {
  const [p, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const router = useRouter();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button size="sm" variant={variant} disabled={p} onClick={() => start(async () => { const r = await run(); setMsg(r); if (r.ok && r.redirect) router.push(r.redirect); else router.refresh(); })}>{p && <Loader2 size={12} className="animate-spin" />}{children}</Button>
      {msg && (msg.message || msg.error) && <span className={`max-w-sm text-2xs ${msg.ok ? 'text-muted' : 'text-bad'}`}>{msg.ok ? msg.message : msg.error}</span>}
    </span>
  );
}
