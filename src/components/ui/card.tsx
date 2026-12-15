import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-800/80 bg-[#0d1221]/90 backdrop-blur-md shadow-xl shadow-black/30',
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: 'default' | 'violet' | 'sky' | 'emerald' | 'amber' | 'rose';
}) {
  const tones = {
    default: 'bg-slate-800/80 text-slate-300 border-slate-700/70',
    violet: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
    sky: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className
      )}
      {...props}
    />
  );
}
