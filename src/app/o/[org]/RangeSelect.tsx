'use client';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';

export function RangeSelect({ value }: { value: number }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => router.push(`${path}?range=${e.target.value}`)}
        className="h-9 appearance-none rounded-md border border-line bg-panel pl-3 pr-9 text-[13px] outline-none hover:border-faint/40"
        aria-label="Date range"
      >
        <option value={7}>Last 7 days</option>
        <option value={30}>Last 30 days</option>
        <option value={90}>Last 90 days</option>
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}
