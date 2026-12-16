'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type ErrorFallback, type PlayerRef } from '@remotion/player';
import {
  AlertTriangle,
  Film,
  Mic,
  RefreshCw,
  Save,
  Subtitles,
  Volume2,
} from 'lucide-react';
import { CosmosVideo } from '@/remotion/CosmosVideo';
import { computeTransitionTimeline, resolveVisualSpec } from '@/remotion/transition-utils';
import { detectAudioOverlaps, syncProjectTimeline } from '@/lib/media/timeline-sync';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/lib/utils';
import type { AnimationPreset, Project, TransitionType } from '@/lib/types/studio';

interface TimelineEditorProps {
  project: Project;
  onProjectUpdate: (updated: Project) => void;
  onStartJob?: (endpoint: string, body?: unknown) => Promise<void>;
  busyJob?: boolean;
}

export function TimelineEditor({
  project,
  onProjectUpdate,
  onStartJob,
  busyJob = false,
}: TimelineEditorProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    project.storyboard[0]?.scene_id ?? ''
  );
  const [saving, setSaving] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const playerRef = useRef<PlayerRef | null>(null);

  const fps = project.fps || 60;

  const { items: transitionItems, totalDurationFrames: storyboardFrames } = useMemo(
    () => computeTransitionTimeline(project.storyboard, fps),
    [project.storyboard, fps]
  );

  const totalDuration = useMemo(() => {
    const storyboardSec = project.storyboard.length > 0 ? storyboardFrames / fps : 0;
    const maxAudio = project.audio_tracks.reduce(
      (m, t) => Math.max(m, (t.offset_seconds ?? 0) + t.duration_seconds),
      0
    );
    return Math.max(10, storyboardSec, maxAudio, project.target_duration_seconds);
  }, [project.storyboard.length, project.audio_tracks, project.target_duration_seconds, storyboardFrames, fps]);

  const durationInFrames =
    project.storyboard.length > 0
      ? Math.max(storyboardFrames, Math.round(totalDuration * fps))
      : Math.max(fps, Math.round(totalDuration * fps));

  const linkedTrackIds = useMemo(
    () => new Set(project.transcript.map((s) => s.track_id)),
    [project.transcript]
  );

  const playableTracks = useMemo(() => {
    const hasLinked = project.audio_tracks.some((t) => linkedTrackIds.has(t.id));
    const list = hasLinked
      ? project.audio_tracks.filter((t) => linkedTrackIds.has(t.id))
      : project.audio_tracks;
    return [...list].sort((a, b) => (a.offset_seconds ?? 0) - (b.offset_seconds ?? 0));
  }, [project.audio_tracks, linkedTrackIds]);

  const overlaps = useMemo(() => detectAudioOverlaps(playableTracks), [playableTracks]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const onFrame = (e: { detail: { frame: number } }) => {
      setCurrentFrame(e.detail.frame);
    };
    player.addEventListener('frameupdate', onFrame);
    return () => {
      player.removeEventListener('frameupdate', onFrame);
    };
  }, [durationInFrames]);

  const renderErrorFallback: ErrorFallback = useCallback(
    ({ error }) => (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[#060913] p-6 text-center text-rose-300">
        <AlertTriangle className="h-7 w-7 text-amber-400" />
        <p className="text-sm font-semibold">Error al reproducir vista previa audiovisual</p>
        <p className="max-w-md text-xs text-slate-400">
          {error.message || 'Verifica las pistas de audio en Estudio de Audio y vuelve a intentarlo.'}
        </p>
      </div>
    ),
    []
  );

  const selectedScene = project.storyboard.find((s) => s.scene_id === selectedSceneId);

  function updateTrackVolume(trackId: string, volume: number) {
    const nextTracks = project.audio_tracks.map((t) =>
      t.id === trackId ? { ...t, volume } : t
    );
    onProjectUpdate({ ...project, audio_tracks: nextTracks });
  }

  function updateSceneField(
    sceneId: string,
    patch: { transition?: TransitionType; preset?: AnimationPreset }
  ) {
    const nextScenes = project.storyboard.map((s) => {
      if (s.scene_id !== sceneId) return s;
      const spec = resolveVisualSpec(s);
      return {
        ...s,
        transition: patch.transition ?? s.transition,
        visual_spec: patch.preset ? { ...spec, preset: patch.preset } : s.visual_spec ?? spec,
      };
    });
    onProjectUpdate({ ...project, storyboard: nextScenes });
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

  async function saveChanges(syncFirst = false) {
    setSaving(true);
    try {
      const payloadProject = syncFirst ? syncProjectTimeline(project) : project;
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fps: payloadProject.fps,
          storyboard: payloadProject.storyboard,
          audio_tracks: payloadProject.audio_tracks,
          transcript: payloadProject.transcript,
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

  function seekToScene(sceneId: string) {
    setSelectedSceneId(sceneId);
    const match = transitionItems.find((item) => item.scene.scene_id === sceneId);
    if (match && playerRef.current) {
      playerRef.current.seekTo(match.startFrame);
    }
  }

  const playheadPct = Math.max(0, Math.min(100, (currentFrame / Math.max(1, durationInFrames)) * 100));

  return (
    <div className="space-y-6">
      {overlaps.length > 0 && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <p className="text-xs">
              Se detectaron {overlaps.length} traslape(s) entre pistas de voz. Reordena
              automáticamente para evitar que se mezclen.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => void saveChanges(true)}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
            Corregir traslapes y sincronizar
          </Button>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Remotion Live Preview */}
        <Card className="p-4 lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Film className="h-4 w-4 text-sky-400" />
              Vista Previa en Tiempo Real (Remotion Player)
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Cuadros por segundo (FPS)"
                value={fps}
                onChange={(e) => {
                  const nextFps = Number(e.target.value);
                  onProjectUpdate({ ...project, fps: nextFps });
                }}
                className="rounded-lg border border-slate-700 bg-[#060913] px-2 py-1 text-xs font-semibold text-sky-300"
              >
                <option value={60}>60 FPS (Fluido)</option>
                <option value={30}>30 FPS (Estándar)</option>
              </select>
              {onStartJob && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busyJob || project.audio_tracks.length === 0}
                  onClick={() =>
                    void onStartJob(`/api/projects/${project.id}/sync-gemini`, { forceAll: false })
                  }
                >
                  Sincronizar con Gemini IA
                </Button>
              )}
              <Badge tone="sky">
                {project.resolution} · {fps} FPS · {formatDuration(currentFrame / fps)} /{' '}
                {formatDuration(totalDuration)}
              </Badge>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
            <Player
              ref={playerRef}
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
              errorFallback={renderErrorFallback}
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
                    step={0.5}
                    value={selectedScene.duration}
                    onChange={(e) =>
                      updateSceneDuration(selectedScene.scene_id, Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#0d1221] px-3 py-1.5 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Transición</label>
                    <select
                      value={selectedScene.transition}
                      onChange={(e) =>
                        updateSceneField(selectedScene.scene_id, {
                          transition: e.target.value as TransitionType,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#0d1221] px-2 py-1 text-xs text-white"
                    >
                      <option value="crossfade">Fade suave</option>
                      <option value="slide">Deslizar (Slide)</option>
                      <option value="zoom">Iris</option>
                      <option value="fade">Fade</option>
                      <option value="none">Corte</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Animación</label>
                    <select
                      value={resolveVisualSpec(selectedScene).preset}
                      onChange={(e) =>
                        updateSceneField(selectedScene.scene_id, {
                          preset: e.target.value as AnimationPreset,
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#0d1221] px-2 py-1 text-xs text-white"
                    >
                      <option value="night_walk_city">1. Caminata Belén</option>
                      <option value="observatory_question">2. Observatorio</option>
                      <option value="planet_conjunction">3. Planetas Conjunción</option>
                      <option value="supernova_daylight">4. Supernova</option>
                      <option value="comet_chronicle">5. Cometa</option>
                      <option value="stellar_fusion">6. Fusión H→He</option>
                      <option value="quantum_photons">7. Cuántica E=h·f</option>
                      <option value="cosmic_wonder_vs_ads">8. Asombro vs Anuncios</option>
                      <option value="family_reflection">9. Familia y Despedida</option>
                      <option value="stellar_fusion_quantum">Fusión + Cuántica</option>
                      <option value="science_diagram">Diagrama</option>
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Ventana: {selectedScene.start_time}s → {selectedScene.end_time}s
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Selecciona una escena en el timeline.</p>
            )}

            {/* Audio Volume Mixer */}
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              <p className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                Volumen de Pistas ({playableTracks.length})
              </p>
              {playableTracks.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sube o graba pistas de voz en Estudio de Audio para ajustar su volumen aquí.
                </p>
              ) : (
                playableTracks.map((track) => (
                  <div
                    key={track.id}
                    className="rounded-lg border border-slate-800 bg-[#060913] p-2.5 space-y-1"
                  >
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200 font-medium truncate">
                        {track.speaker_label} · {track.offset_seconds}s
                      </span>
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

          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => void saveChanges(true)}
              disabled={saving}
              className="w-full"
            >
              <RefreshCw className={`h-4 w-4 ${saving ? 'animate-spin' : ''}`} />
              Reordenar y Sincronizar Timeline
            </Button>
            <Button onClick={() => void saveChanges(false)} disabled={saving} className="w-full">
              <Save className="h-4 w-4" />
              {saving ? 'Guardando Timeline...' : 'Guardar Cambios del Editor'}
            </Button>
          </div>
        </Card>
      </div>

      {/* Horizontal Proportional Multi-track Timeline */}
      <Card className="p-5 space-y-4 overflow-x-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Timeline Multipista Proporcional</h3>
          <span className="text-xs font-mono text-slate-400">
            0:00 — {formatDuration(totalDuration)}
          </span>
        </div>

        <div className="min-w-[760px] space-y-2.5">
          {/* Video Track */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-violet-400" />
              Video
            </div>
            <div className="relative flex-1 h-14 rounded-xl bg-[#060913] border border-slate-800 overflow-hidden">
              {project.storyboard.map((scene) => {
                const leftPct = Math.max(0, (scene.start_time / totalDuration) * 100);
                const widthPct = Math.max(2, (scene.duration / totalDuration) * 100);
                const active = scene.scene_id === selectedSceneId;
                return (
                  <button
                    key={scene.scene_id}
                    type="button"
                    onClick={() => seekToScene(scene.scene_id)}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-1 bottom-1 rounded-lg px-2 py-1 text-left transition-all cursor-pointer overflow-hidden border ${
                      active
                        ? 'border-sky-400 bg-violet-600/35 text-white z-10'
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
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-400 z-20"
              />
            </div>
          </div>

          {/* Audio Track (proportional to offset_seconds) */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 text-sky-400" />
              Voces
            </div>
            <div className="relative flex-1 h-12 rounded-xl bg-[#060913] border border-slate-800 overflow-hidden">
              {playableTracks.length === 0 ? (
                <span className="flex h-full items-center text-[11px] text-slate-500 px-3">
                  Pistas de audio originales aparecerán aquí en su posición exacta
                </span>
              ) : (
                playableTracks.map((track) => {
                  const leftPct = Math.max(0, ((track.offset_seconds ?? 0) / totalDuration) * 100);
                  const widthPct = Math.max(2, (track.duration_seconds / totalDuration) * 100);
                  const isSecond = /(2|samuel)/i.test(track.speaker_label);
                  return (
                    <div
                      key={track.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={`${track.speaker_label}: ${track.offset_seconds}s → ${(track.offset_seconds + track.duration_seconds).toFixed(2)}s`}
                      className={`absolute top-1 bottom-1 rounded-lg border px-2 flex items-center justify-between overflow-hidden ${
                        isSecond
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                      }`}
                    >
                      <span className="text-[11px] truncate">{track.speaker_label}</span>
                      <span className="text-[10px] font-mono opacity-80 ml-1">
                        {formatDuration(track.duration_seconds)}
                      </span>
                    </div>
                  );
                })
              )}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-400 z-20"
              />
            </div>
          </div>

          {/* Subtitles Track (proportional to start_time) */}
          <div className="flex items-center gap-3">
            <div className="w-28 shrink-0 text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Subtitles className="h-3.5 w-3.5 text-emerald-400" />
              Subtítulos
            </div>
            <div className="relative flex-1 h-10 rounded-xl bg-[#060913] border border-slate-800 overflow-hidden">
              {project.transcript.map((seg) => {
                const dur = Math.max(0.5, seg.end_time - seg.start_time);
                const leftPct = Math.max(0, (seg.start_time / totalDuration) * 100);
                const widthPct = Math.max(1.5, (dur / totalDuration) * 100);
                return (
                  <div
                    key={seg.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`${seg.speaker} (${seg.start_time}s → ${seg.end_time}s): ${seg.text}`}
                    className="absolute top-1 bottom-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 flex items-center text-[10px] text-emerald-200 truncate"
                  >
                    {seg.text}
                  </div>
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-400 z-20"
              />
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
