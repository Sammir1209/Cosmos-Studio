'use client';

import Link from 'next/link';
import { Film, FolderPlus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function StudioHeader({ activePath = '/' }: { activePath?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060913]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-950/60 group-hover:scale-105 transition-transform">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">
              Cosmos Studio <span className="text-sky-400">AI</span>
            </span>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Producción Audiovisual Inteligente
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              activePath === '/'
                ? 'bg-slate-800/80 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Film className="h-4 w-4 text-violet-400" />
              Proyectos
            </span>
          </Link>
          <Link href="/projects/new">
            <Button size="sm">
              <FolderPlus className="h-4 w-4" />
              Nuevo Proyecto
            </Button>
          </Link>
        </nav>
      </div>
    </header>
  );
}
