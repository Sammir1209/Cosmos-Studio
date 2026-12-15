'use client';

import { useState } from 'react';
import { ImageIcon, RefreshCw, Save, Sparkles, Wand2 } from 'lucide-react';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { Project, StoryboardScene, TransitionType } from '@/lib/types/studio';

interface StoryboardViewProps {
  project: Project;
  onProjectUpdate: (updated: Project) => void;
  onStartJob: (endpoint: string, body?: unknown) => Promise<void>;
  busyJob: boolean;
}

export function StoryboardView({
  project,
  onProjectUpdate,
  onStartJob,
  busyJob,
}: StoryboardViewProps) {
  const [saving, setSaving] = useState(false);

  function updateScene(sceneId: string, patch: Partial<StoryboardScene>) {
    const next = project.storyboard.map((s) =>
      s.scene_id === sceneId ? { ...s, ...patch } : s
    );
    onProjectUpdate({ ...project, storyboard: next });
  }

  async function saveStoryboard() {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboard: project.storyboard }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: Project };
        onProjectUpdate(data.project);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Storyboard Inteligente ({project.storyboard.length} escenas)
          </h2>
          <p className="text-xs text-slate-400">
            Generado por el módulo AI Video Director respetando tiempos originales y rigor
            científico.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={() => void saveStoryboard()}>
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busyJob || project.transcript.length === 0}
            onClick={() => void onStartJob(`/api/projects/${project.id}/direct`)}
          >
            <Wand2 className="h-4 w-4 text-violet-400" />
            Regenerar Storyboard
          </Button>
          <Button
            size="sm"
            disabled={busyJob || project.storyboard.length === 0}
            onClick={() => void onStartJob(`/api/projects/${project.id}/generate-visuals`)}
          >
            <Sparkles className="h-4 w-4" />
            Generar Todas las Imágenes
          </Button>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        {project.storyboard.map((scene) => (
          <Card key={scene.scene_id} className="p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="sky">Escena {scene.scene_number}</Badge>
                    <span className="text-xs font-mono text-slate-400">
                      {scene.start_time}s → {scene.end_time}s ({scene.duration}s)
                    </span>
                  </div>
                  <input
                    value={scene.title}
                    onChange={(e) => updateScene(scene.scene_id, { title: e.target.value })}
                    className="mt-2 w-full bg-transparent text-base font-bold text-white border-b border-transparent focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <Badge tone={scene.image_url ? 'emerald' : 'amber'}>
                  {scene.image_url ? 'Visual Listo' : 'Pendiente Visual'}
                </Badge>
              </div>

              {/* Visual preview */}
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-[#060913]">
                {scene.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={scene.image_url}
                    alt={scene.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-500 p-4 text-center">
                    <ImageIcon className="h-8 w-8 text-violet-400/60" />
                    <p className="text-xs">
                      Sin imagen generada aún. Pulsa &quot;Generar Imagen&quot; para crear el
                      recurso visual con IA.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-400">
                  Narración · {scene.speaker}
                </p>
                <p className="text-xs text-slate-300 bg-[#060913] rounded-lg p-2.5 border border-slate-800/80">
                  {scene.narration_text}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Prompt de Generación Visual
                </label>
                <textarea
                  rows={2}
                  value={scene.image_prompt}
                  onChange={(e) => updateScene(scene.scene_id, { image_prompt: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-[#060913] p-2.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Texto en pantalla
                  </label>
                  <input
                    value={scene.on_screen_text}
                    onChange={(e) =>
                      updateScene(scene.scene_id, { on_screen_text: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Transición
                  </label>
                  <select
                    value={scene.transition}
                    onChange={(e) =>
                      updateScene(scene.scene_id, {
                        transition: e.target.value as TransitionType,
                      })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  >
                    <option value="crossfade">Crossfade</option>
                    <option value="fade">Fade</option>
                    <option value="zoom">Zoom</option>
                    <option value="slide">Slide</option>
                    <option value="none">Corte directo</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                disabled={busyJob}
                onClick={() =>
                  void onStartJob(`/api/projects/${project.id}/generate-visuals`, {
                    sceneId: scene.scene_id,
                  })
                }
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {scene.image_url ? 'Regenerar Imagen' : 'Generar Imagen'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
