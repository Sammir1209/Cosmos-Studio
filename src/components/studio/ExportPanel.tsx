'use client';

import { CheckCircle2, Download, Film, Loader2, Play } from 'lucide-react';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatBytes, formatDuration } from '@/lib/utils';
import type { JobRecord, Project } from '@/lib/types/studio';

interface ExportPanelProps {
  project: Project;
  activeJob: JobRecord | null;
  onStartRender: () => Promise<void>;
}

export function ExportPanel({ project, activeJob, onStartRender }: ExportPanelProps) {
  const isRendering =
    activeJob?.type === 'render' &&
    (activeJob.state === 'queued' || activeJob.state === 'running');

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Film className="h-5 w-5 text-violet-400" />
              Exportación de Video Final (Remotion + FFmpeg)
            </h2>
            <p className="text-xs text-slate-400">
              Renderiza la composición completa en MP4 H.264 conservando las voces originales.
            </p>
          </div>
          <Button
            size="lg"
            disabled={isRendering || project.storyboard.length === 0}
            onClick={() => void onStartRender()}
          >
            {isRendering ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Renderizando MP4...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Exportar MP4 ({project.fps || 60} FPS)
              </>
            )}
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#060913] p-3">
            <p className="text-[11px] text-slate-400">Formato</p>
            <p className="text-sm font-semibold text-white">MP4 (H.264)</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#060913] p-3">
            <p className="text-[11px] text-slate-400">Resolución</p>
            <p className="text-sm font-semibold text-white">{project.resolution}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#060913] p-3">
            <p className="text-[11px] text-slate-400">Cuadros por segundo</p>
            <p className="text-sm font-semibold text-white">{project.fps} FPS</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#060913] p-3">
            <p className="text-[11px] text-slate-400">Escenas</p>
            <p className="text-sm font-semibold text-white">{project.storyboard.length}</p>
          </div>
        </div>

        {/* Live Render Progress */}
        {activeJob?.type === 'render' && (
          <div className="rounded-xl border border-slate-800 bg-[#060913] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-sky-300">{activeJob.message}</span>
              <span className="font-mono text-white">{activeJob.progress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                style={{ width: `${activeJob.progress}%` }}
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-300"
              />
            </div>
            {activeJob.error && (
              <p className="text-xs text-rose-400">Error: {activeJob.error}</p>
            )}
          </div>
        )}
      </Card>

      {/* Rendered Output */}
      {project.render_output && (
        <Card className="p-6 space-y-4 border-emerald-500/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-semibold text-white">Video Exportado Listo</h3>
                <p className="text-xs text-slate-400">
                  {project.render_output.resolution} · {project.render_output.fps}fps ·{' '}
                  {formatDuration(project.render_output.duration_seconds)} ·{' '}
                  {formatBytes(project.render_output.size_bytes)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="emerald">MP4 Listo</Badge>
              <a href={project.render_output.video_url} download>
                <Button size="sm">
                  <Download className="h-4 w-4" />
                  Descargar MP4
                </Button>
              </a>
            </div>
          </div>

          <video
            controls
            src={project.render_output.video_url}
            className="w-full rounded-xl border border-slate-800 bg-black aspect-video"
          />
        </Card>
      )}
    </div>
  );
}
