'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { GraphCanvas } from './GraphCanvas';
import { Button, cx, Field } from '../ui';
import type { ActionResult } from '../ui-client';
import { NODE_DEFS, type NodeType, type WfGraph, type WfNode } from '@/lib/workflows/types';

interface Opt { ref: string; label: string; providerName: string; status: string }

export function WorkflowEditor({ initial, save, models, canEdit }: { initial: WfGraph; save: (graph: string) => Promise<ActionResult>; models: Record<string, Opt[]>; canEdit: boolean }) {
  const [g, setG] = useState<WfGraph>(initial);
  const [sel, setSel] = useState<string | null>(null);
  const [edge, setEdge] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const node = g.nodes.find((n) => n.id === sel) ?? null;
  const update = (fn: (g: WfGraph) => WfGraph) => { setG(fn); setDirty(true); setMsg(null); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && edge != null && !(e.target as HTMLElement).closest('input,textarea,select')) {
        update((x) => ({ ...x, edges: x.edges.filter((_, i) => i !== edge) }));
        setEdge(null);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [edge]);

  const add = (type: NodeType) => {
    const id = `${type}_${Math.random().toString(36).slice(2, 6)}`;
    const maxX = Math.max(0, ...g.nodes.map((n) => n.x));
    const n: WfNode = { id, type, label: NODE_DEFS[type].label, x: maxX + 260, y: 160, config: NODE_DEFS[type].defaultModel ? { model: 'auto' } : {} };
    update((x) => ({ ...x, nodes: [...x.nodes, n] }));
    setSel(id);
  };
  const setCfg = (patch: Partial<WfNode['config']>) => node && update((x) => ({ ...x, nodes: x.nodes.map((n) => (n.id === node.id ? { ...n, config: { ...n.config, ...patch } } : n)) }));
  const groups = useMemo(() => {
    const m = new Map<string, NodeType[]>();
    for (const d of Object.values(NODE_DEFS)) m.set(d.group, [...(m.get(d.group) ?? []), d.type]);
    return [...m];
  }, []);
  const meta = Object.fromEntries(g.nodes.map((n) => {
    const def = NODE_DEFS[n.type];
    if (!def.capability) return [n.id, def.group];
    const opts = models[def.capability] ?? [];
    const chosen = n.config.model && n.config.model !== 'auto' ? opts.find((o) => o.ref === n.config.model) : opts.find((o) => o.status === 'live');
    return [n.id, chosen ? `${chosen.providerName} · ${chosen.label}` : 'No provider connected'];
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-[180px_1fr_300px]">
      {canEdit && (
        <div className="space-y-3">
          {groups.map(([grp, types]) => (
            <div key={grp}>
              <div className="label">{grp}</div>
              <div className="space-y-1">{types.map((t) => <button key={t} onClick={() => add(t)} className="flex w-full items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1.5 text-left text-xs hover:border-faint"><Plus size={12} className="text-faint" />{NODE_DEFS[t].label}</button>)}</div>
            </div>
          ))}
        </div>
      )}
      <div className={cx(!canEdit && 'xl:col-span-2')}>
        <GraphCanvas nodes={g.nodes} edges={g.edges} selected={sel} onSelect={(id) => { setSel(id); setEdge(null); }} editable={canEdit} meta={meta}
          onMove={(id, x, y) => update((s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }))}
          onConnect={(from, to) => update((s) => (s.edges.some((e) => e.from === from && e.to === to) ? s : { ...s, edges: [...s.edges, { from, to }] }))}
          onSelectEdge={setEdge} selectedEdge={edge} />
        <div className="mt-2 flex items-center justify-between text-2xs text-faint">
          <span>Drag stages to arrange · click a right-hand port, then a left-hand port, to connect · select a connection and press Delete to remove it</span>
          {canEdit && (
            <span className="flex items-center gap-2">
              {msg && <span className={msg.ok ? 'text-ok' : 'text-bad'}>{msg.ok ? msg.message ?? 'Saved' : msg.error}</span>}
              {edge != null && <Button size="sm" variant="danger" onClick={() => { update((x) => ({ ...x, edges: x.edges.filter((_, i) => i !== edge) })); setEdge(null); }}><Trash2 size={12} />Remove connection</Button>}
              <Button size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={pending} onClick={() => start(async () => { const r = await save(JSON.stringify(g)); setMsg(r); if (r.ok) setDirty(false); })}>
                {pending ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}{dirty ? 'Save changes' : 'Saved'}
              </Button>
            </span>
          )}
        </div>
      </div>
      <div className="rounded-lg border border-line bg-panel p-4">
        {node ? (
          <div className="space-y-3">
            <div><div className="text-[13px] font-semibold">{NODE_DEFS[node.type].label}</div><p className="mt-1 text-xs leading-5 text-muted">{NODE_DEFS[node.type].description}</p></div>
            <Field label="Label"><input value={node.label} disabled={!canEdit} onChange={(e) => update((x) => ({ ...x, nodes: x.nodes.map((n) => (n.id === node.id ? { ...n, label: e.target.value } : n)) }))} className="input" /></Field>
            {NODE_DEFS[node.type].capability && (
              <Field label="Model" hint="Each stage can use a different provider. Unconnected providers are listed but disabled.">
                <select value={node.config.model ?? 'auto'} disabled={!canEdit} onChange={(e) => setCfg({ model: e.target.value })} className="input">
                  <option value="auto">Auto (gateway policy)</option>
                  {(models[NODE_DEFS[node.type].capability!] ?? []).filter((o) => o.status !== 'demo').map((o) => <option key={o.ref} value={o.ref} disabled={o.status !== 'live'}>{o.providerName} · {o.label}{o.status !== 'live' ? ` (${o.status.replace('_', ' ')})` : ''}</option>)}
                </select>
              </Field>
            )}
            {(NODE_DEFS[node.type].batch || node.type === 'storyboard') && <Field label={node.type === 'storyboard' ? 'Shots' : 'Batch size'}><input type="number" min={1} max={6} value={node.config.count ?? 3} disabled={!canEdit} onChange={(e) => setCfg({ count: Math.max(1, Math.min(6, Number(e.target.value))) })} className="input" /></Field>}
            {node.type === 'image' && <Field label="Frame"><select value={node.config.size ?? '1536x1024'} disabled={!canEdit} onChange={(e) => setCfg({ size: e.target.value as any })} className="input"><option value="1536x1024">Landscape 3:2</option><option value="1024x1024">Square</option><option value="1024x1536">Portrait 2:3 (social)</option></select></Field>}
            {['text', 'script', 'image'].includes(node.type) && <Field label="Extra direction"><textarea rows={4} value={node.config.instructions ?? ''} disabled={!canEdit} onChange={(e) => setCfg({ instructions: e.target.value })} className="input text-xs" /></Field>}
            {node.type === 'approval' && <Field label="Required approver"><select value={node.config.requiredRole ?? 'creative_director'} disabled={!canEdit} onChange={(e) => setCfg({ requiredRole: e.target.value as any })} className="input"><option value="creative_director">Creative director</option><option value="producer">Producer</option><option value="org_admin">Organisation admin</option></select></Field>}
            {canEdit && node.type !== 'brief' && <Button size="sm" variant="danger" onClick={() => { update((x) => ({ nodes: x.nodes.filter((n) => n.id !== node.id), edges: x.edges.filter((e) => e.from !== node.id && e.to !== node.id) })); setSel(null); }}><Trash2 size={12} />Delete stage</Button>}
          </div>
        ) : (
          <div className="text-xs leading-5 text-muted">
            <div className="mb-2 text-[13px] font-semibold text-fg">Stage settings</div>
            Select a stage to choose its model, batch size and direction. Every AI stage runs through the CAST gateway with the IP’s rules inherited automatically.
          </div>
        )}
      </div>
    </div>
  );
}
