import Link from 'next/link';

export const metadata = { title: 'Help' };

const SECTIONS = [
  ['The hierarchy', 'Organisation → Studio → IP → World → Characters → Projects → Assets. Each organisation is an isolated workspace with its own users, rules, assets, AI memory and pipelines.'],
  ['IP Studio', 'Write the brand bible, creative rules, worlds and reference material. Everything is indexed for retrieval and inherited by every generation in that IP.'],
  ['Character Studio', 'Canonical appearance, voice, references and fidelity rules per character. Generate concepts, expression sheets, turnarounds, poses and animation prompts, and run consistency reviews against approved references.'],
  ['Production Studio', 'Film & Animation, Game, Social, Audio & Story and Consumer Products share the same IP intelligence. Tools marked “Planned” clearly state what they need.'],
  ['Workflow Engine', 'Node-based pipelines. Choose a model per stage, launch with a brief, watch stages run as background jobs, approve at gates, and regenerate any stage.'],
  ['CAST Intelligence', 'Ask for a campaign, short, game, product line or audit. Intelligence retrieves approved context, proposes a plan and lets you launch the right workflow. It never publishes, spends or changes anything without approval.'],
  ['Live vs demonstration', 'Outputs from connected providers are labelled Live. When no provider is connected, CAST uses clearly labelled demonstration placeholders. Bundled Calmlings artwork is AI-generated placeholder art.'],
  ['Approvals', 'Publishing, significant spend and irreversible actions always require a human decision by an authorised role. Requesters cannot approve their own requests.'],
];

export default function Docs() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/" className="text-xs text-accent hover:underline">← Back to CAST</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">CAST help</h1>
      <p className="mt-2 text-muted">The operating system for imagination. Press ⌘K anywhere to search, create and run actions.</p>
      <div className="mt-8 space-y-6">
        {SECTIONS.map(([t, b]) => <section key={t}><h2 className="text-[15px] font-semibold">{t}</h2><p className="mt-1 text-[13.5px] leading-6 text-muted">{b}</p></section>)}
      </div>
      <p className="mt-10 text-xs text-faint">Technical documentation (architecture, deployment, environment variables, roadmap) lives in the repository’s README and docs/ folder.</p>
    </div>
  );
}
