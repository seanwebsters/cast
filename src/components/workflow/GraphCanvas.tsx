'use client';
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { AudioLines, CheckCircle2, Clapperboard, FileText, Film, Image as ImageIcon, LayoutGrid, Loader2, PackageCheck, PenLine, ShieldCheck, Users, Volume2, XCircle, PauseCircle, MinusCircle } from 'lucide-react';
import { cx } from '../ui';
import type { NodeType, WfEdge, WfNode } from '@/lib/workflows/types';

export const NODE_W = 208;
export const NODE_H = 76;
const ICON: Record<NodeType, any> = { brief: FileText, text: PenLine, script: Clapperboard, storyboard: LayoutGrid, character_refs: Users, image: ImageIcon, video: Film, voiceover: Volume2, sound: AudioLines, approval: ShieldCheck, export: PackageCheck };
const STATUS_RING: Record<string, string> = {
  completed: 'border-ok/60', running: 'border-accent ring-2 ring-accent/25', queued: 'border-accent/50', awaiting_approval: 'border-warn ring-2 ring-warn/20',
  failed: 'border-bad', rejected: 'border-bad', skipped: 'border-line opacity-70', pending: 'border-line',
};
const STATUS_ICON: Record<string, any> = { completed: CheckCircle2, running: Loader2, queued: Loader2, awaiting_approval: PauseCircle, failed: XCircle, rejected: XCircle, skipped: MinusCircle };

export function edgePath(a: WfNode, b: WfNode) {
  const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2;
  const dx = Math.max(40, Math.abs(x2 - x1) / 2);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function GraphCanvas({
  nodes, edges, statuses, selected, onSelect, editable, onMove, onConnect, onSelectEdge, selectedEdge, meta,
}: {
  nodes: WfNode[]; edges: WfEdge[]; statuses?: Record<string, string>; selected?: string | null; onSelect?: (id: string | null) => void;
  editable?: boolean; onMove?: (id: string, x: number, y: number) => void; onConnect?: (from: string, to: string) => void;
  onSelectEdge?: (i: number | null) => void; selectedEdge?: number | null; meta?: Record<string, string>;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [scale, setScale] = useState(1);
  const width = Math.max(900, ...nodes.map((n) => n.x + NODE_W + 80));
  const height = Math.max(420, ...nodes.map((n) => n.y + NODE_H + 80));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // read-only views scale to fit the container width
  useEffect(() => {
    if (editable || !wrap.current) return;
    const el = wrap.current;
    const ro = new ResizeObserver(() => setScale(Math.min(1, (el.clientWidth - 8) / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [editable, width]);

  const local = (e: RPE) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left + wrap.current!.scrollLeft, y: e.clientY - r.top + wrap.current!.scrollTop };
  };
  const onDown = (e: RPE, n: WfNode) => {
    onSelect?.(n.id);
    if (!editable) return;
    const p = local(e);
    drag.current = { id: n.id, dx: p.x - n.x, dy: p.y - n.y };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMoveEv = (e: RPE) => {
    const p = local(e);
    if (connecting) setCursor(p);
    if (!drag.current) return;
    const snap = (v: number) => Math.max(0, Math.round(v / 20) * 20);
    onMove?.(drag.current.id, snap(p.x - drag.current.dx), snap(p.y - drag.current.dy));
  };

  return (
    <div
      ref={wrap}
      className={cx('relative overflow-auto rounded-lg border border-line bg-bg', editable && 'h-[540px]')}
      style={{ backgroundImage: 'radial-gradient(rgb(var(--line)) 1px, transparent 1px)', backgroundSize: '20px 20px', height: editable ? undefined : Math.min(540, height * scale + 4) }}
      onPointerMove={onMoveEv}
      onPointerUp={() => { drag.current = null; }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) { onSelect?.(null); onSelectEdge?.(null); setConnecting(null); } }}
    >
      <div className="relative origin-top-left" style={{ width, height, transform: scale < 1 ? `scale(${scale})` : undefined }}>
        <svg className="absolute inset-0" width={width} height={height}>
          <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="rgb(var(--faint))" /></marker></defs>
          {edges.map((e, i) => {
            const a = byId.get(e.from), b = byId.get(e.to);
            if (!a || !b) return null;
            const done = statuses?.[e.from] === 'completed' || statuses?.[e.from] === 'skipped';
            return (
              <g key={i} onClick={() => editable && onSelectEdge?.(i)} className={editable ? 'cursor-pointer' : ''}>
                <path d={edgePath(a, b)} stroke="transparent" strokeWidth={14} fill="none" />
                <path d={edgePath(a, b)} fill="none" markerEnd="url(#arr)" strokeWidth={selectedEdge === i ? 2.5 : 1.5}
                  stroke={selectedEdge === i ? 'rgb(var(--accent))' : done ? 'rgb(var(--ok) / 0.6)' : 'rgb(var(--faint) / 0.7)'} strokeDasharray={statuses && !done ? '4 4' : undefined} />
              </g>
            );
          })}
          {connecting && cursor && byId.get(connecting) && (
            <path d={edgePath(byId.get(connecting)!, { ...byId.get(connecting)!, x: cursor.x, y: cursor.y - NODE_H / 2 } as WfNode)} stroke="rgb(var(--accent))" strokeWidth={1.5} fill="none" strokeDasharray="4 3" />
          )}
        </svg>
        {nodes.map((n) => {
          const Icon = ICON[n.type] ?? FileText;
          const st = statuses?.[n.id];
          const SI = st ? STATUS_ICON[st] : null;
          return (
            <div
              key={n.id}
              className={cx('absolute select-none rounded-lg border bg-panel shadow-sm transition-shadow', st ? STATUS_RING[st] : 'border-line', selected === n.id && 'ring-2 ring-accent/50', editable && 'cursor-grab active:cursor-grabbing')}
              style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
              onPointerDown={(e) => onDown(e, n)}
            >
              <div className="flex h-full items-center gap-2.5 px-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-raised text-muted"><Icon size={15} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium">{n.label}</div>
                  <div className="truncate text-2xs text-faint">{meta?.[n.id] ?? n.type.replace('_', ' ')}</div>
                </div>
                {SI && <SI size={15} className={cx(st === 'completed' ? 'text-ok' : st === 'failed' || st === 'rejected' ? 'text-bad' : st === 'awaiting_approval' ? 'text-warn' : st === 'skipped' ? 'text-faint' : 'animate-spin text-accent')} />}
              </div>
              {editable && (
                <>
                  <button
                    aria-label="Connect into this stage"
                    onPointerDown={(e) => { e.stopPropagation(); if (connecting && connecting !== n.id) { onConnect?.(connecting, n.id); setConnecting(null); } }}
                    className={cx('absolute -left-[7px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 border-panel', connecting && connecting !== n.id ? 'bg-accent' : 'bg-faint')}
                  />
                  <button
                    aria-label="Connect from this stage"
                    onPointerDown={(e) => { e.stopPropagation(); setConnecting(connecting === n.id ? null : n.id); setCursor(local(e)); }}
                    className={cx('absolute -right-[7px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 border-panel', connecting === n.id ? 'bg-accent' : 'bg-faint hover:bg-accent')}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      {connecting && <div className="pointer-events-none absolute left-3 top-3 rounded bg-accent px-2 py-1 text-2xs font-medium text-white">Click an input port to connect · Esc / click canvas to cancel</div>}
    </div>
  );
}
