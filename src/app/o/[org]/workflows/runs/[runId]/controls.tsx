'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RotateCcw, Square } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ActionResult } from '@/components/ui-client';

export function RunControls({ cancel, active }: { cancel: () => Promise<ActionResult>; active: boolean }) {
  const [p, start] = useTransition();
  const router = useRouter();
  if (!active) return null;
  return <Button variant="danger" size="sm" disabled={p} onClick={() => start(async () => { await cancel(); router.refresh(); })}>{p ? <Loader2 size={13} className="animate-spin" /> : <Square size={12} />}Cancel run</Button>;
}

export function StepRegenerate({ run }: { run: () => Promise<ActionResult> }) {
  const [p, start] = useTransition();
  const router = useRouter();
  return (
    <button disabled={p} onClick={() => start(async () => { await run(); router.refresh(); })} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs text-accent hover:bg-accent/10">
      {p ? <Loader2 size={11} className="animate-spin" /> : <RotateCcw size={11} />}Regenerate
    </button>
  );
}
