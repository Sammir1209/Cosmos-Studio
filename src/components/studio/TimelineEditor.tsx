'use client';

import { useMemo, useState } from 'react';
import { Player } from '@remotion/player';
import { Film, Mic, Save, Subtitles, Volume2 } from 'lucide-react';
import { CosmosVideo } from '@/remotion/CosmosVideo';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/lib/utils';
import type { Project } from '@/lib/types/studio';

interface TimelineEditorProps {
  project: Project;
  onProjectUpdate: (updated: Project) => void;
}

export function TimelineEditor({ project, onProjectUpdate }: TimelineEditorProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    project.storyboard[0]?.scene_id ?? ''
  );
  const [saving, setSaving] = useState(false);

  const totalDuration = useMemo(() => {
    const maxScene = project.storyboard.reduce((m, s) => Math.max(m, s.end_time), 0);
    const maxAudio = project.audio_tracks.reduce(
      (m, t) => Math.max(m, (t.offset_seconds ?? 0) + t.duration_seconds),
      0
    );
    return Math.max(10, maxScene, maxAudio, project.target_duration_seconds);
  }, [project]);

  const fps = project.fps || 30;
  const durationInFrames = Math.max(fps, Math.round(totalDuration * fps));

  const selectedScene = project.storyboard.find((s) => s.scene_id === selectedSceneId);

  function updateTrackVolume(trackId: string, volume: number) {
    const nextTracks = project.audio_tracks.map((t) =>
      t.id === trackId ? { ...t, volume } : t
    );
    onProjectUpdate({ ...project, audio_tracks: nextTracks });
  }

  function updateSceneDuration(sceneId: string, duration: number) {
    const safeDur = Math.max(2, duration);
    let cursor = 0;
    const nextScenes = project.storyboard.map((s) => {
      const dur = s.scene_id === sceneId ? safeDur : s.duration;
      const updated = {
        ...s,
        start_time: Number(cursor.toFixed(2)),
        duration: Number(dur.toFixed(2)),
        end_time: Number((cursor + dur).toFixed(2)),
      };
      cursor += dur;
      return updated;
    });
    onProjectUpdate({ ...project, storyboard: nextScenes });
  }

  async function saveChanges() {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyboard: project.storyboard,
          audio_tracks: project.audio_tracks,
        }),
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
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Remotion Live Preview */}
        <Card className="p-4 lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Film className="h-4 w-4 text-sky-400" />
              Vista Previa en Tiempo Real (Remotion Player)
            </h2>
            <Badge tone="sky">
              {project.resolution} · {fps} FPS · {formatDuration(totalDuration)}
            </Badge>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
            <Player
              component={CosmosVideo}
              inputProps={{
                projectName: project.name,
                scenes: project.storyboard,
                audioTracks: project.audio_tracks,
                transcript: project.transcript,
              }}
              durationInFrames={durationInFrames}
              compositionWidth={1920}
              compositionHeight={1080}
              fps={fps}
              controls
              style={{ width: '100%', aspectRatio: '16 / 9' }}
            />
          </div>
        </Card>

        {/* Inspector Panel */}
        <Card className="p-5 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white">Inspector de Edición</h3>

            {selectedScene ? (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-[#060913] p-3.5">
                <p className="text-xs font-semibold text-violet-400">
                  Escena {selectedScene.scene_number}: {selectedScene.title}
                </p>
                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Duración (segundos)</label>
                  <input
                    type="number"
                    min={2}
                    max={300}
                    step={1}
                    value={selectedScene.duration}
                    onChange={(e) =>
                      updateSceneDuration(selectedScene.scene_id, Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#0d1221] px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Transición: <span className="text-sky-300">{selectedScene.transition}</span> ·{' '}
                  {selectedScene.start_time}s → {selectedScene.end_time}s
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Selecciona una escena en el timeline.</p>
            )}

            {/* Audio Volume Mixer */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                Volumen de Pistas Originales
              </p>
              {project.audio_tracks.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sube pistas de voz en Estudio de Audio para ajustar su volumen aquí.
                </p>
              ) : (
                project.audio_tracks.map((track) => (
                  <div
                    key={track.id}
                    className="rounded-lg border border-slate-800 bg-[#060913] p-2.5 space-y-1"
                  >
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200 font-medium">{track.speaker_label}</span>
                      <span className="text-sky-400">{Math.round(track.volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={track.volume}
                      onChange={(e) => updateTrackVolume(track.id, Number(e.target.value))}
                      className="w-full accent-violet-500"
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          <Button onClick={() => void saveChanges()} disabled={saving} className="w-full">
            <Save className="h-4 w-4" />
            {saving ? 'Guardando Timeline...' : 'Guardar Cambios del Editor'}
          </Button>
        </Card>
      </div>

      {/* Horizontal Multi-track Timeline */}
      <Card className="p-5 space-y-4 overflow-x-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Timeline Multipista</h3>
          <span className="text-xs font-mono text-slate-400">
            0:00 — {formatDuration(totalDuration)}
          </span>
        </div>

        <div className="min-w-[720px] space-y-2.5">
          {/* Video Track */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-violet-400" />
              Video
            </div>
            <div className="flex-1 flex h-14 rounded-xl bg-[#060913] border border-slate-800 p-1 gap-1">
              {project.storyboard.map((scene) => {
                const widthPct = Math.max(5, (scene.duration / totalDuration) * 100);
                const active = scene.scene_id === selectedSceneId;
                return (
                  <button
                    key={scene.scene_id}
                    type="button"
                    onClick={() => setSelectedSceneId(scene.scene_id)}
                    style={{ width: `${widthPct}%` }}
                    className={`rounded-lg px-2.5 py-1 text-left transition-all cursor-pointer overflow-hidden border ${
                      active
                        ? 'border-sky-400 bg-violet-600/35 text-white'
                        : 'border-slate-700/60 bg-[#131b2e] text-slate-300 hover:border-violet-500/60'
                    }`}
                  >
                    <p className="text-[11px] font-semibold truncate">
                      {scene.scene_number}. {scene.title}
                    </p>
                    <p className="text-[10px] text-slate-400">{scene.duration}s</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio Track */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 text-sky-400" />
              Voces
            </div>
            <div className="flex-1 relative h-12 rounded-xl bg-[#060913] border border-slate-800 p-1 flex items-center gap-1">
              {project.audio_tracks.length === 0 ? (
                <span className="text-[11px] text-slate-500 px-3">
                  Pistas de audio originales aparecerán aquí al importarlas
                </span>
              ) : (
                project.audio_tracks.map((track) => {
                  const widthPct = Math.max(8, (track.duration_seconds / totalDuration) * 100);
                  return (
                    <div
                      key={track.id}
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-lg bg-sky-500/20 border border-sky-500/40 px-2 flex items-center justify-between overflow-hidden"
                    >
                      <span className="text-[11px] text-sky-200 truncate">
                        {track.speaker_label}
                      </span>
                      <span className="text-[10px] text-sky-400 font-mono">
                        {formatDuration(track.duration_seconds)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Subtitles Track */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Subtitles className="h-3.5 w-3.5 text-emerald-400" />
              Subtítulos
            </div>
            <div className="flex-1 flex h-10 rounded-xl bg-[#060913] border border-slate-800 p-1 gap-1 overflow-hidden">
              {project.transcript.map((seg) => {
                const dur = Math.max(1, seg.end_time - seg.start_time);
                const widthPct = Math.max(3, (dur / totalDuration) * 100);
                return (
                  <div
                    key={seg.id}
                    style={{ width: `${widthPct}%` }}
                    title={`${seg.speaker}: ${seg.text}`}
                    className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 flex items-center text-[10px] text-emerald-200 truncate"
                  >
                    {seg.text}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
