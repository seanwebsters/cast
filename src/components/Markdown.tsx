import { Fragment, type ReactNode } from 'react';

/** Minimal, safe Markdown (paragraphs, headings, lists, bold, italics, code). No HTML passthrough. */
function inline(s: string): ReactNode[] {
  const parts = s.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong>
      : p.startsWith('`') && p.endsWith('`') ? <code key={i} className="rounded bg-fg/10 px-1 font-mono text-[0.9em]">{p.slice(1, -1)}</code>
      : p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em>
      : <Fragment key={i}>{p}</Fragment>,
  );
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <div className="prose-cast">
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter(Boolean);
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l)))
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ''))}</li>)}</ul>;
        if (/^#{1,4}\s/.test(b)) return <h2 key={i}>{inline(b.replace(/^#+\s/, ''))}</h2>;
        return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}
