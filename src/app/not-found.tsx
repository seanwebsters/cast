import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-3xl font-black tracking-[-0.045em]">CAST<span className="text-accent">.</span></div>
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="max-w-sm text-[13px] text-muted">This page doesn’t exist, or it belongs to a workspace you don’t have access to.</p>
      <Link href="/" className="text-[13px] text-accent hover:underline">Back to your workspace</Link>
    </div>
  );
}
