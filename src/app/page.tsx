'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Film,
  FolderPlus,
  Layers,
  Mic,
  Play,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { StudioHeader } from '@/components/layout/StudioHeader';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/lib/utils';
import type { Project, ProviderHealth } from '@/lib/types/studio';

const PHASE_LABELS: Record<Project['phase'], { label: string; tone: 'default' | 'violet' | 'sky' | 'emerald' | 'amber' }> = {
  draft: { label: 'Borrador', tone: 'default' },
  audio_imported: { label: 'Audio Importado', tone: 'sky' },
  transcribed: { label: 'Transcrito', tone: 'sky' },
  directed: { label: 'Storyboard Listo', tone: 'violet' },
  visuals_ready: { label: 'Visuales Listos', tone: 'amber' },
  rendered: { label: 'MP4 Exportado', tone: 'emerald' },
};

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [health, setHealth] = useState<ProviderHealth | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [projRes, healthRes] = await Promise.all([
          fetch('/api/projects'),
          fetch('/api/health/providers'),
        ]);
        if (projRes.ok) {
          const data = (await projRes.json()) as { projects: Project[] };
          setProjects(data.projects);
        }
        if (healthRes.ok) {
          setHealth((await healthRes.json()) as ProviderHealth);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const totalScenes = projects.reduce((sum, p) => sum + p.storyboard.length, 0);
  const totalTracks = projects.reduce((sum, p) => sum + p.audio_tracks.length, 0);
  const renderedCount = projects.filter((p) => Boolean(p.render_output)).length;

  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.12),_transparent_50%),_#060913]">
      <StudioHeader activePath="/" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="space-y-2 max-w-2xl">
            <Badge tone="violet">
              <Sparkles className="h-3.5 w-3.5" />
              Estudio de Producción Audiovisual IA
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Transforma grabaciones de voz en{' '}
              <span className="bg-gradient-to-r from-violet-400 to-sky-400 bg-clip-text text-transparent">
                videos científicos 1080p
              </span>
            </h1>
            <p className="text-sm sm:text-base text-slate-400">
              Importa tus narraciones reales, transcribe con marcas temporales, genera un storyboard con
              AI Video Director, produce visuales independientes y exporta en Remotion.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/projects/new">
              <Button size="lg">
                <FolderPlus className="h-5 w-5" />
                Crear Nuevo Proyecto
              </Button>
            </Link>
          </div>
        </motion.section>

        {/* Provider Status Banner */}
        {health && (
          <Card className="p-4 border-slate-800/90">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                {health.gemini.configured ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">
                    Estado de Proveedores e Integraciones
                  </p>
                  <p className="text-xs text-slate-400">
                    {health.gemini.configured
                      ? 'Gemini API lista para Transcripción, AI Video Director y Generación Visual.'
                      : 'Configura GEMINI_API_KEY (y/o OPENAI_API_KEY) en .env.local para habilitar la transcripción, dirección IA y generación de imágenes reales.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={health.gemini.configured ? 'emerald' : 'amber'}>
                  Gemini: {health.gemini.configured ? 'Conectado' : 'Pendiente API Key'}
                </Badge>
                <Badge tone={health.openai.configured ? 'emerald' : 'default'}>
                  OpenAI Whisper: {health.openai.configured ? 'Conectado' : 'Opcional'}
                </Badge>
                <Badge tone="sky">Remotion + FFmpeg: Listo</Badge>
                <Badge tone={health.supabase.configured ? 'emerald' : 'default'}>
                  Storage: {health.supabase.mode === 'supabase' ? 'Supabase' : 'Local Seguro'}
                </Badge>
              </div>
            </div>
          </Card>
        )}

        {/* Metrics */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="p-4 flex items-center gap-3">
            <div className="rounded-xl bg-violet-500/15 p-2.5 text-violet-400">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Proyectos</p>
              <p className="text-2xl font-bold text-white">{projects.length}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="rounded-xl bg-sky-500/15 p-2.5 text-sky-400">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Escenas Storyboard</p>
              <p className="text-2xl font-bold text-white">{totalScenes}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-400">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Pistas de Audio</p>
              <p className="text-2xl font-bold text-white">{totalTracks}</p>
            </div>
          </Card>
          <Card className="p-4 flex items-center gap-3">
            <div className="rounded-xl bg-emerald-500/15 p-2.5 text-emerald-400">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-slate-400">Videos Exportados</p>
              <p className="text-2xl font-bold text-white">{renderedCount}</p>
            </div>
          </Card>
        </section>

        {/* Projects Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-white">Proyectos Recientes</h2>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[1, 2].map((i) => (
                <Card key={i} className="h-52 animate-pulse bg-slate-900/60" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {projects.map((project, idx) => {
                const phaseInfo = PHASE_LABELS[project.phase];
                const readyVisuals = project.storyboard.filter((s) => Boolean(s.image_url)).length;
                return (
                  <motion.div
                    key={project.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.05 }}
                  >
                    <Card className="p-6 h-full flex flex-col justify-between hover:border-violet-500/40 transition-colors">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-lg font-bold text-white">{project.name}</h3>
                            <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                              {project.description || 'Sin descripción'}
                            </p>
                          </div>
                          <Badge tone={phaseInfo.tone}>{phaseInfo.label}</Badge>
                        </div>

                        <div className="flex flex-wrap gap-3 pt-2 text-xs text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-sky-400" />
                            {formatDuration(project.target_duration_seconds)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-violet-400" />
                            {project.narrator_count} narradores
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5 text-indigo-400" />
                            {project.storyboard.length} escenas ({readyVisuals} visuales)
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            {project.resolution} · {project.fps}fps
                          </span>
                        </div>
                      </div>

                      <div className="mt-6 flex items-center justify-between border-t border-slate-800/80 pt-4">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <Mic className="h-3.5 w-3.5" />
                          {project.audio_tracks.length} audio(s)
                        </div>
                        <Link href={`/projects/${project.id}`}>
                          <Button size="sm">
                            <Play className="h-3.5 w-3.5" />
                            Abrir Estudio
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
