'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FolderPlus, Loader2 } from 'lucide-react';
import { StudioHeader } from '@/components/layout/StudioHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { VideoFormat, VideoResolution } from '@/lib/types/studio';

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDuration, setTargetDuration] = useState(180);
  const [language, setLanguage] = useState('es');
  const [narratorCount, setNarratorCount] = useState(2);
  const [resolution, setResolution] = useState<VideoResolution>('1920x1080');
  const [format, setFormat] = useState<VideoFormat>('landscape-16-9');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          target_duration_seconds: Number(targetDuration),
          language,
          narrator_count: Number(narratorCount),
          resolution,
          format,
        }),
      });
      const data = (await res.json()) as { project?: { id: string }; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'No se pudo crear el proyecto');
      }
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#060913]">
      <StudioHeader activePath="/projects/new" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al Dashboard
        </Link>

        <Card className="p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Nuevo Proyecto Audiovisual</h1>
            <p className="text-sm text-slate-400 mt-1">
              Configura los parámetros base antes de importar las grabaciones de voz.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-200">Nombre del proyecto</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Origen cósmico del carbono"
                className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-200">Descripción</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Objetivo científico, tono narrativo y público..."
                className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-200">
                  Duración objetivo (segundos)
                </label>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={targetDuration}
                  onChange={(e) => setTargetDuration(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-200">Idioma</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="es">Español (es)</option>
                  <option value="en">Inglés (en)</option>
                  <option value="pt">Portugués (pt)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-200">
                  Cantidad de narradores
                </label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={narratorCount}
                  onChange={(e) => setNarratorCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-200">Resolución</label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as VideoResolution)}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="1920x1080">1920 × 1080 (Full HD 1080p)</option>
                  <option value="1280x720">1280 × 720 (HD 720p)</option>
                  <option value="1080x1920">1080 × 1920 (Vertical 9:16)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-200">Formato de video</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as VideoFormat)}
                className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="landscape-16-9">Horizontal 16:9 (YouTube / Documental)</option>
                <option value="portrait-9-16">Vertical 9:16 (Reels / Shorts)</option>
                <option value="square-1-1">Cuadrado 1:1</option>
              </select>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Link href="/">
                <Button type="button" variant="outline">
                  Cancelar
                </Button>
              </Link>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creando...
                  </>
                ) : (
                  <>
                    <FolderPlus className="h-4 w-4" />
                    Crear y Abrir Estudio
                  </>
                )}
              </Button>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
