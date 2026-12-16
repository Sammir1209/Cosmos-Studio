'use client';

import { useState } from 'react';
import {
  AudioLines,
  Bot,
  CheckCircle2,
  FileAudio,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { VoiceRecorderControls } from '@/components/studio/VoiceRecorderControls';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import {
  getTrackAiVoiceOption,
  LATAM_NEURAL_VOICES,
  resolveLatamVoiceId,
} from '@/lib/providers/latam-voices';
import { formatBytes, formatDuration } from '@/lib/utils';
import type { Project, StoryStyle, TranscriptSegment } from '@/lib/types/studio';

interface AudioStudioProps {
  project: Project;
  onProjectUpdate: (updated: Project) => void;
  onStartJob: (endpoint: string, body?: unknown) => Promise<void>;
  busyJob: boolean;
}

export function AudioStudio({
  project,
  onProjectUpdate,
  onStartJob,
  busyJob,
}: AudioStudioProps) {
  const [speakerLabel, setSpeakerLabel] = useState('Narrador 1');
  const [offsetSeconds, setOffsetSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadingSegmentId, setUploadingSegmentId] = useState<string | null>(null);
  const [splittingTrackId, setSplittingTrackId] = useState<string | null>(null);
  const [deletingTrackId, setDeletingTrackId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [renameFrom, setRenameFrom] = useState('');
  const [renameTo, setRenameTo] = useState('');
  const [voiceRate, setVoiceRate] = useState('-4%');
  const [speakerVoices, setSpeakerVoices] = useState<Record<string, string>>({});
  const [voiceStudioMode, setVoiceStudioMode] = useState<'record_own' | 'ai_latam'>('ai_latam');
  const [clearingAiVoices, setClearingAiVoices] = useState(false);

  // AI Story Designer state (design brand-new stories + scenes with Gemini API)
  const [showStoryDesigner, setShowStoryDesigner] = useState(project.transcript.length === 0);
  const [storyTopic, setStoryTopic] = useState(project.description || project.name);
  const [storyStyle, setStoryStyle] = useState<StoryStyle>('documentary');
  const [storySpeakersInput, setStorySpeakersInput] = useState('');
  const [storyDuration, setStoryDuration] = useState(project.target_duration_seconds || 180);
  const [storyAlsoDirect, setStoryAlsoDirect] = useState(true);
  const [storyVoiceMode, setStoryVoiceMode] = useState<'record_own' | 'ai_latam'>('ai_latam');

  const uniqueSpeakers = Array.from(
    new Set(project.transcript.map((s) => s.speaker.trim()).filter(Boolean))
  );
  const effectiveRenameFrom = renameFrom || uniqueSpeakers[0] || '';

  const resolvedSpeakerVoices = Object.fromEntries(
    uniqueSpeakers.map((sp, idx) => [sp, resolveLatamVoiceId(speakerVoices[sp], idx)])
  );

  const trackById = new Map(project.audio_tracks.map((t) => [t.id, t]));
  const isAnyUploading = uploading || uploadingSegmentId !== null;
  const aiTrackCount = project.audio_tracks.filter((t) => getTrackAiVoiceOption(t) !== null).length;
  const realTrackCount = project.audio_tracks.length - aiTrackCount;

  async function handleClearAiVoices() {
    setUploadError(null);
    setClearingAiVoices(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/audio?scope=ai_tts`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'No se pudieron limpiar las voces IA');
      }
      onProjectUpdate(data.project);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error limpiando voces IA');
    } finally {
      setClearingAiVoices(false);
    }
  }

  function buildStorySpeakers(): string[] {
    const raw = storySpeakersInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (raw.length > 0) return raw;
    if (uniqueSpeakers.length > 0) return uniqueSpeakers;
    return Array.from({ length: Math.max(1, project.narrator_count) }, (_, i) => `Narrador ${i + 1}`);
  }

  async function uploadAudioFile(
    file: File,
    opts: { speaker: string; offset: number; segmentId?: string }
  ) {
    setUploadError(null);
    if (opts.segmentId) {
      setUploadingSegmentId(opts.segmentId);
    } else {
      setUploading(true);
    }

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('speaker_label', opts.speaker);
      formData.append('offset_seconds', String(opts.offset));
      if (opts.segmentId) {
        formData.append('segment_id', opts.segmentId);
      }

      const res = await fetch(`/api/projects/${project.id}/audio`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Error subiendo audio');
      }
      onProjectUpdate(data.project);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al subir';
      setUploadError(msg);
      throw err;
    } finally {
      setUploading(false);
      setUploadingSegmentId(null);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadAudioFile(file, { speaker: speakerLabel, offset: offsetSeconds });
      e.target.value = '';
    } catch {
      // Error handled in uploadError
    }
  }

  async function handleSegmentFileUpload(
    seg: TranscriptSegment,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadAudioFile(file, {
        speaker: seg.speaker,
        offset: seg.start_time,
        segmentId: seg.id,
      });
      e.target.value = '';
    } catch {
      // Error handled in uploadError
    }
  }

  async function handleSplitBySilence(trackId: string) {
    setUploadError(null);
    setSplittingTrackId(trackId);
    try {
      const res = await fetch(`/api/projects/${project.id}/audio/split`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId, minSilenceSeconds: 1.8, replaceOriginal: true }),
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Error al recortar audio por pausas');
      }
      onProjectUpdate(data.project);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al recortar por pausas');
    } finally {
      setSplittingTrackId(null);
    }
  }

  async function handleDeleteTrack(trackId: string) {
    setUploadError(null);
    setDeletingTrackId(trackId);
    try {
      const res = await fetch(
        `/api/projects/${project.id}/audio?trackId=${encodeURIComponent(trackId)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Error al eliminar pista');
      }
      onProjectUpdate(data.project);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al eliminar pista');
    } finally {
      setDeletingTrackId(null);
    }
  }

  function updateSegment(segId: string, patch: Partial<TranscriptSegment>) {
    const nextTranscript = project.transcript.map((s) =>
      s.id === segId ? { ...s, ...patch } : s
    );
    const updatedSeg = nextTranscript.find((s) => s.id === segId);
    const nextTracks =
      patch.speaker && updatedSeg
        ? project.audio_tracks.map((t) =>
            t.id === updatedSeg.track_id ? { ...t, speaker_label: patch.speaker!.trim() || t.speaker_label } : t
          )
        : project.audio_tracks;

    onProjectUpdate(
      syncProjectTimeline({
        ...project,
        audio_tracks: nextTracks,
        transcript: nextTranscript,
      })
    );
  }

  async function applyGlobalSpeakerRename() {
    const from = effectiveRenameFrom.trim();
    const to = renameTo.trim();
    if (!from || !to) return;

    const nextTranscript = project.transcript.map((s) =>
      s.speaker.trim().toLowerCase() === from.toLowerCase() ? { ...s, speaker: to } : s
    );
    const nextTracks = project.audio_tracks.map((t) =>
      t.speaker_label.trim().toLowerCase() === from.toLowerCase() ? { ...t, speaker_label: to } : t
    );

    const synced = syncProjectTimeline({
      ...project,
      audio_tracks: nextTracks,
      transcript: nextTranscript,
    });
    onProjectUpdate(synced);
    setRenameFrom(to);
    setRenameTo('');

    setSavingTranscript(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audio_tracks: synced.audio_tracks,
          transcript: synced.transcript,
          storyboard: synced.storyboard,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: Project };
        onProjectUpdate(data.project);
      }
    } finally {
      setSavingTranscript(false);
    }
  }

  const hasFarewell = project.transcript.some((s) => s.id.startsWith('seg-farewell-'));

  function addFarewellSegments() {
    if (hasFarewell) return;
    const speakers = uniqueSpeakers.length >= 2 ? uniqueSpeakers : [uniqueSpeakers[0] || 'Narrador 1', 'Narrador 2'];
    const lastSeg = project.transcript[project.transcript.length - 1];
    const start1 = lastSeg
      ? Number((lastSeg.end_time + (lastSeg.pause_after_seconds ?? 0.5)).toFixed(2))
      : 0;
    const end1 = Number((start1 + 9).toFixed(2));
    const start2 = Number((end1 + 0.4).toFixed(2));
    const end2 = Number((start2 + 9).toFixed(2));

    const suffix = crypto.randomUUID().slice(0, 8);
    const farewell1: TranscriptSegment = {
      id: `seg-farewell-1-${suffix}`,
      track_id: `unassigned-farewell-1`,
      speaker: speakers[1],
      start_time: start1,
      end_time: end1,
      text: `Gracias por acompañarnos en este episodio sobre ${project.name}.`,
      pause_after_seconds: 0.4,
      section_type: 'conclusion',
    };
    const farewell2: TranscriptSegment = {
      id: `seg-farewell-2-${suffix}`,
      track_id: `unassigned-farewell-2`,
      speaker: speakers[0],
      start_time: start2,
      end_time: end2,
      text: `De parte de ${speakers[1]} y ${speakers[0]}, gracias por ver este video. Que la curiosidad y el aprendizaje iluminen siempre su camino.`,
      pause_after_seconds: 0,
      section_type: 'conclusion',
    };

    const nextTranscript = [...project.transcript, farewell1, farewell2];
    const lastIdx = project.storyboard.length - 1;
    const nextStoryboard = project.storyboard.map((sc, idx) => {
      if (idx !== lastIdx) return sc;
      const refs = sc.audio_segment_reference
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      return {
        ...sc,
        audio_segment_reference: Array.from(
          new Set([...refs, farewell1.id, farewell2.id])
        ).join(','),
      };
    });

    onProjectUpdate(
      syncProjectTimeline({
        ...project,
        transcript: nextTranscript,
        storyboard: nextStoryboard,
      })
    );
  }

  function addSegment() {
    const lastSeg = project.transcript[project.transcript.length - 1];
    const start = lastSeg ? Number((lastSeg.end_time + (lastSeg.pause_after_seconds ?? 0.4)).toFixed(2)) : 0;
    const nextIdx = project.transcript.length + 1;
    const nextSeg: TranscriptSegment = {
      id: `seg-${crypto.randomUUID().slice(0, 8)}-${nextIdx}`,
      track_id: `unassigned-${nextIdx}`,
      speaker: speakerLabel || `Narrador ${(nextIdx % project.narrator_count) + 1}`,
      start_time: start,
      end_time: Number((start + 15).toFixed(2)),
      text: '',
      pause_after_seconds: 0.4,
      section_type: 'development',
    };
    onProjectUpdate({ ...project, transcript: [...project.transcript, nextSeg] });
  }

  function splitSegment(segId: string) {
    const idx = project.transcript.findIndex((s) => s.id === segId);
    if (idx === -1) return;
    const seg = project.transcript[idx];
    const words = seg.text.trim().split(/\s+/);
    if (words.length < 4) return;

    const midWord = Math.floor(words.length / 2);
    const midTime = Number(((seg.start_time + seg.end_time) / 2).toFixed(2));

    const first: TranscriptSegment = {
      ...seg,
      end_time: midTime,
      text: words.slice(0, midWord).join(' '),
    };
    const second: TranscriptSegment = {
      ...seg,
      id: `${seg.id}-b-${crypto.randomUUID().slice(0, 8)}`,
      start_time: midTime,
      text: words.slice(midWord).join(' '),
    };

    const next = [
      ...project.transcript.slice(0, idx),
      first,
      second,
      ...project.transcript.slice(idx + 1),
    ];
    onProjectUpdate({ ...project, transcript: next });
  }

  function removeSegment(segId: string) {
    const next = project.transcript.filter((s) => s.id !== segId);
    onProjectUpdate(syncProjectTimeline({ ...project, transcript: next }));
  }

  async function syncAndSaveTranscript() {
    setSavingTranscript(true);
    try {
      const synced = syncProjectTimeline(project);
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audio_tracks: synced.audio_tracks,
          transcript: synced.transcript,
          storyboard: synced.storyboard,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: Project };
        onProjectUpdate(data.project);
      }
    } finally {
      setSavingTranscript(false);
    }
  }

  const assignedCount = project.transcript.filter((s) => trackById.has(s.track_id)).length;

  return (
    <div className="space-y-6">
      {/* AI Story & Scene Designer Card (Create / Redesign full story with Gemini) */}
      <Card className="p-6 space-y-4 border-violet-500/30 bg-gradient-to-br from-[#0d1221] to-[#131129]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-violet-400" />
              Diseñador de Historias y Escenas con IA (Gemini)
              <Badge tone="violet">Nuevo Guion + Storyboard</Badge>
            </h2>
            <p className="text-xs text-slate-400">
              Crea videos sobre cualquier tema nuevo: la IA escribe los diálogos por narrador,
              diseña las escenas animadas y tú eliges si usar voces latinoamericanas o tu propia voz.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowStoryDesigner((v) => !v)}
          >
            <Wand2 className="h-3.5 w-3.5 text-violet-400" />
            {showStoryDesigner ? 'Ocultar Diseñador IA' : 'Diseñar Nueva Historia con IA'}
          </Button>
        </div>

        {showStoryDesigner && (
          <div className="rounded-xl border border-slate-800 bg-[#060913]/90 p-4 space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2 space-y-1">
                <label htmlFor="story-topic" className="text-xs font-medium text-slate-300">
                  Tema o idea de la nueva historia
                </label>
                <input
                  id="story-topic"
                  value={storyTopic}
                  onChange={(e) => setStoryTopic(e.target.value)}
                  placeholder="Ej. Cómo nacen las auroras boreales y el viento solar"
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="story-style" className="text-xs font-medium text-slate-300">
                  Estilo narrativo
                </label>
                <select
                  id="story-style"
                  value={storyStyle}
                  onChange={(e) => setStoryStyle(e.target.value as StoryStyle)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="documentary">Documental Científico</option>
                  <option value="curiosities">Curiosidades Atrapantes</option>
                  <option value="storytelling">Storytelling / Historia</option>
                  <option value="educational">Educativo Paso a Paso</option>
                  <option value="debate">Diálogo / Preguntas y Respuestas</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="story-speakers" className="text-xs font-medium text-slate-300">
                  Narradores (separados por coma)
                </label>
                <input
                  id="story-speakers"
                  value={storySpeakersInput}
                  onChange={(e) => setStorySpeakersInput(e.target.value)}
                  placeholder={buildStorySpeakers().join(', ')}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-xs text-violet-200 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="story-duration" className="text-xs font-medium text-slate-300">
                  Duración aproximada (seg)
                </label>
                <input
                  id="story-duration"
                  type="number"
                  min={20}
                  max={1200}
                  value={storyDuration}
                  onChange={(e) => setStoryDuration(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="story-voice-mode" className="text-xs font-medium text-slate-300">
                  Voces al generar
                </label>
                <select
                  id="story-voice-mode"
                  value={storyVoiceMode}
                  onChange={(e) => setStoryVoiceMode(e.target.value as 'record_own' | 'ai_latam')}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="ai_latam">Voces IA Latinoamericanas (Listo para ver)</option>
                  <option value="record_own">Solo guion y escenas (Grabar nuestra voz)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={storyAlsoDirect}
                  onChange={(e) => setStoryAlsoDirect(e.target.checked)}
                  className="rounded accent-violet-500"
                />
                Diseñar automáticamente las escenas animadas del Storyboard con Gemini
              </label>

              <Button
                type="button"
                size="sm"
                disabled={busyJob || storyTopic.trim().length < 3}
                onClick={() => {
                  const speakers = buildStorySpeakers();
                  const voiceMap = Object.fromEntries(
                    speakers.map((sp, i) => [sp, resolveLatamVoiceId(speakerVoices[sp], i)])
                  );
                  void onStartJob(`/api/projects/${project.id}/generate-story`, {
                    topic: storyTopic.trim(),
                    style: storyStyle,
                    targetDurationSeconds: Number(storyDuration) || 180,
                    speakerNames: speakers,
                    includeFarewell: true,
                    generateStoryboard: storyAlsoDirect,
                    voiceMode: storyVoiceMode,
                    speakerVoices: voiceMap,
                    rate: voiceRate,
                  });
                }}
              >
                <Wand2 className="h-4 w-4" />
                Generar Historia y Escenas con IA
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Continuous Audio Import / Live Recording Card */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Mic className="h-5 w-5 text-sky-400" />
              Grabaciones de Voz Originales
            </h2>
            <p className="text-xs text-slate-400">
              Graba o sube un audio entero corrido para que la IA lo alinee y corte por escenas, o
              graba tarjeta por tarjeta abajo. Se conservarán las voces reales en el video final.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busyJob || project.audio_tracks.length === 0}
              onClick={() => void onStartJob(`/api/projects/${project.id}/transcribe`)}
            >
              <Sparkles className="h-4 w-4 text-sky-400" />
              Transcribir Todo
            </Button>
            <Button
              size="sm"
              disabled={busyJob || project.transcript.length === 0}
              onClick={() => void onStartJob(`/api/projects/${project.id}/direct`)}
            >
              <Wand2 className="h-4 w-4" />
              Analizar con AI Video Director
            </Button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-4 items-end rounded-xl border border-slate-800 bg-[#060913] p-4">
          <div className="space-y-1">
            <label htmlFor="studio-speaker" className="text-xs font-medium text-slate-300">
              Hablante / Narrador
            </label>
            <input
              id="studio-speaker"
              value={speakerLabel}
              onChange={(e) => setSpeakerLabel(e.target.value)}
              placeholder="Narrador 1"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="studio-offset" className="text-xs font-medium text-slate-300">
              Inicio en timeline (seg)
            </label>
            <input
              id="studio-offset"
              type="number"
              min={0}
              step={0.5}
              value={offsetSeconds}
              onChange={(e) => setOffsetSeconds(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2.5 text-sm font-medium text-white hover:from-violet-500 hover:to-sky-400 transition-all">
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Subir Audio
                </>
              )}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                disabled={uploading}
                onChange={handleFileUpload}
              />
            </label>
          </div>
          <div className="flex justify-end">
            <VoiceRecorderControls
              mode="panel"
              label={speakerLabel || 'Audio continuo'}
              disabled={uploading || isAnyUploading || busyJob}
              onSaveRecording={(file) =>
                uploadAudioFile(file, { speaker: speakerLabel, offset: offsetSeconds })
              }
            />
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
          >
            {uploadError}
          </div>
        )}

        {/* Audio Tracks List + AI Slicing */}
        {project.audio_tracks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
            Aún no hay audios cargados. Puedes subir aquí un audio entero corrido (tuyo o de tu
            compañero) para que la IA lo corte por escenas, o grabar directamente en cada tarjeta
            de narración abajo.
          </div>
        ) : (
          <div className="space-y-3">
            {project.audio_tracks.map((track) => {
              const linkedSegs = project.transcript.filter((s) => s.track_id === track.id);
              const isLinked = linkedSegs.length > 0;

              return (
                <div
                  key={track.id}
                  className="rounded-xl border border-slate-800 bg-[#060913]/90 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <FileAudio className="h-5 w-5 text-violet-400" />
                      <div>
                        <p className="text-sm font-semibold text-white">{track.file_name}</p>
                        <p className="text-xs text-slate-400">
                          {track.speaker_label} · {formatDuration(track.duration_seconds)} ·{' '}
                          {formatBytes(track.size_bytes)} · Offset {track.offset_seconds}s
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isLinked && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyJob}
                          onClick={() =>
                            void onStartJob(`/api/projects/${project.id}/audio/align`, {
                              trackId: track.id,
                              scope: 'all_segments',
                              removeOriginal: true,
                              updateSpokenText: true,
                            })
                          }
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Alinear y Cortar con IA
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={splittingTrackId === track.id || busyJob}
                        onClick={() => void handleSplitBySilence(track.id)}
                      >
                        {splittingTrackId === track.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Recortando...
                          </>
                        ) : (
                          <>
                            <Scissors className="h-3.5 w-3.5 text-sky-400" />
                            Recortar por pausas
                          </>
                        )}
                      </Button>
                      {isLinked ? (
                        <Badge tone="emerald">
                          Vinculado ({linkedSegs.map((s) => s.id).join(', ')})
                        </Badge>
                      ) : (
                        <Badge tone="sky">Pista Continua / Sin asignar</Badge>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deletingTrackId === track.id || busyJob}
                        aria-label={`Eliminar pista ${track.file_name}`}
                        onClick={() => void handleDeleteTrack(track.id)}
                      >
                        {deletingTrackId === track.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Waveform visualization */}
                  <div className="flex h-12 items-end gap-[2px] rounded-lg bg-[#0d1221] px-2 py-1.5 overflow-hidden">
                    {(track.waveform_peaks.length > 0
                      ? track.waveform_peaks
                      : Array.from({ length: 60 }, () => 0.35)
                    ).map((peak, i) => (
                      <div
                        key={i}
                        style={{ height: `${Math.max(12, Math.round(peak * 100))}%` }}
                        className="flex-1 rounded-full bg-gradient-to-t from-violet-600/80 to-sky-400/90"
                      />
                    ))}
                  </div>

                  <audio controls preload="none" src={track.media_url} className="w-full h-9" />
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Transcript & Per-Narration Live Studio */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              Transcripción y Marcas Temporales ({project.transcript.length} segmentos)
              <Badge tone={assignedCount === project.transcript.length && assignedCount > 0 ? 'emerald' : 'default'}>
                {assignedCount}/{project.transcript.length} con audio
              </Badge>
            </h2>
            <p className="text-xs text-slate-400">
              Graba en vivo o importa el audio de cada tarjeta directamente. La duración real se
              sincroniza automáticamente con el editor y el video final.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busyJob || project.audio_tracks.length === 0 || project.transcript.length === 0}
              onClick={() =>
                void onStartJob(`/api/projects/${project.id}/sync-gemini`, { forceAll: true })
              }
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Sincronizar Subtítulos y Escenas (Gemini)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={hasFarewell}
              onClick={addFarewellSegments}
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              {hasFarewell ? 'Despedida incluida' : '+ Despedida (2 Voces)'}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addSegment}>
              <Plus className="h-3.5 w-3.5" />
              Agregar Narración
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingTranscript}
              onClick={() => void syncAndSaveTranscript()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${savingTranscript ? 'animate-spin' : ''}`} />
              {savingTranscript ? 'Sincronizando...' : 'Sincronizar y Guardar'}
            </Button>
          </div>
        </div>

        {/* Global speaker renamer so custom names reflect in subtitles, animated people & outro */}
        {uniqueSpeakers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#060913] p-3">
            <span className="text-xs font-medium text-slate-300">
              Cambiar nombre en todo el video:
            </span>
            <select
              aria-label="Seleccionar narrador a renombrar"
              value={effectiveRenameFrom}
              onChange={(e) => setRenameFrom(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0d1221] px-2.5 py-1.5 text-xs text-violet-300 focus:border-violet-500 focus:outline-none"
            >
              {uniqueSpeakers.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">→</span>
            <input
              aria-label="Nuevo nombre del narrador"
              value={renameTo}
              onChange={(e) => setRenameTo(e.target.value)}
              placeholder="Ej. Tu nombre o compañero"
              className="w-48 rounded-lg border border-slate-700 bg-[#0d1221] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!renameTo.trim() || savingTranscript}
              onClick={() => void applyGlobalSpeakerRename()}
            >
              Aplicar a todo el video
            </Button>
          </div>
        )}

        {/* Voice Studio Mode Switcher: Nuestra Propia Voz vs Voces IA Latinoamericanas */}
        {uniqueSpeakers.length > 0 && (
          <div className="rounded-xl border border-sky-500/25 bg-[#060913]/90 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  Modo del Estudio de Voz
                  <Badge tone="emerald">{realTrackCount} voz real</Badge>
                  <Badge tone="sky">{aiTrackCount} voz IA LATAM</Badge>
                </p>
                <p className="text-[11px] text-slate-400">
                  Cambia cuando quieras entre grabar tu propia voz o usar voces neuronales
                  latinoamericanas en todas o en algunas tarjetas.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-800 bg-[#0d1221] p-1">
                <button
                  type="button"
                  onClick={() => setVoiceStudioMode('ai_latam')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    voiceStudioMode === 'ai_latam'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  Voces IA Latinoamericanas
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceStudioMode('record_own')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    voiceStudioMode === 'record_own'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  Grabar / Subir Nuestra Voz
                </button>
              </div>
            </div>

            {voiceStudioMode === 'ai_latam' ? (
              <div className="space-y-3 pt-1 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    Elige acento y locutor por personaje (Perú, México, Colombia, Argentina, Chile y más):
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Velocidad de voz IA"
                      value={voiceRate}
                      onChange={(e) => setVoiceRate(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-[#0d1221] px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                    >
                      <option value="-10%">Ritmo pausado (-10%)</option>
                      <option value="-4%">Ritmo natural (-4%)</option>
                      <option value="0%">Ritmo estándar (0%)</option>
                      <option value="+6%">Ritmo ágil (+6%)</option>
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={busyJob || project.transcript.length === 0}
                      onClick={() =>
                        void onStartJob(`/api/projects/${project.id}/tts`, {
                          onlyMissing: false,
                          speakerVoices: resolvedSpeakerVoices,
                          rate: voiceRate,
                        })
                      }
                    >
                      <AudioLines className="h-3.5 w-3.5" />
                      Aplicar Voces IA a Todas
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busyJob || assignedCount === project.transcript.length}
                      onClick={() =>
                        void onStartJob(`/api/projects/${project.id}/tts`, {
                          onlyMissing: true,
                          speakerVoices: resolvedSpeakerVoices,
                          rate: voiceRate,
                        })
                      }
                    >
                      Solo Faltantes ({project.transcript.length - assignedCount})
                    </Button>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {uniqueSpeakers.map((sp, idx) => (
                    <div
                      key={sp}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0d1221] px-3 py-2"
                    >
                      <span className="text-xs font-semibold text-violet-300 truncate">{sp}</span>
                      <select
                        aria-label={`Voz IA latinoamericana para ${sp}`}
                        value={resolvedSpeakerVoices[sp] ?? resolveLatamVoiceId(undefined, idx)}
                        onChange={(e) =>
                          setSpeakerVoices((prev) => ({ ...prev, [sp]: e.target.value }))
                        }
                        className="max-w-[205px] rounded-md border border-slate-700 bg-[#060913] px-2 py-1 text-xs text-white focus:border-sky-500 focus:outline-none"
                      >
                        {LATAM_NEURAL_VOICES.map((voice) => (
                          <option key={voice.id} value={voice.id}>
                            {voice.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800/80">
                <p className="text-xs text-slate-300 max-w-2xl">
                  Usa el botón <strong className="text-emerald-300">Grabar</strong> o{' '}
                  <strong className="text-sky-300">Importar</strong> en cada tarjeta abajo para
                  reemplazar cualquier turno con tu voz real, o sube arriba una grabación continua
                  para que la IA la corte automáticamente.
                </p>
                {aiTrackCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyJob || clearingAiVoices}
                    onClick={() => void handleClearAiVoices()}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    {clearingAiVoices
                      ? 'Limpiando...'
                      : `Quitar ${aiTrackCount} voces IA para grabar nosotros`}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
          {project.transcript.map((seg, idx) => {
            const linkedTrack = trackById.get(seg.track_id);
            const aiVoice = getTrackAiVoiceOption(linkedTrack);
            const isUploadingThis = uploadingSegmentId === seg.id;

            return (
              <div
                key={seg.id}
                className="rounded-xl border border-slate-800 bg-[#060913]/85 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-slate-500">#{idx + 1}</span>
                    <input
                      aria-label={`Hablante del segmento ${idx + 1}`}
                      value={seg.speaker}
                      onChange={(e) => updateSegment(seg.id, { speaker: e.target.value })}
                      className="w-32 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2.5 py-1 text-xs font-semibold text-violet-300 focus:border-violet-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1 text-xs text-slate-400">
                      <input
                        aria-label={`Inicio en segundos del segmento ${idx + 1}`}
                        type="number"
                        step={0.1}
                        min={0}
                        value={seg.start_time}
                        onChange={(e) =>
                          updateSegment(seg.id, { start_time: Number(e.target.value) })
                        }
                        className="w-16 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2 py-1 text-xs text-sky-300"
                      />
                      <span>→</span>
                      <input
                        aria-label={`Fin en segundos del segmento ${idx + 1}`}
                        type="number"
                        step={0.1}
                        min={0}
                        value={seg.end_time}
                        onChange={(e) =>
                          updateSegment(seg.id, { end_time: Number(e.target.value) })
                        }
                        className="w-16 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2 py-1 text-xs text-sky-300"
                      />
                      <span>s</span>
                    </div>
                    {seg.section_type && <Badge tone="violet">{seg.section_type}</Badge>}
                    {seg.word_timings && seg.word_timings.length > 0 && (
                      <Badge tone="emerald">Sync exacto ({seg.word_timings.length} pal.)</Badge>
                    )}
                    {linkedTrack ? (
                      aiVoice ? (
                        <Badge tone="sky">
                          <Bot className="h-3 w-3 mr-1 inline" />
                          Voz IA · {aiVoice.label.split('(')[0].trim()} ·{' '}
                          {formatDuration(linkedTrack.duration_seconds)}
                        </Badge>
                      ) : (
                        <Badge tone="emerald">
                          <CheckCircle2 className="h-3 w-3 mr-1 inline" />
                          Voz real · {formatDuration(linkedTrack.duration_seconds)}
                        </Badge>
                      )
                    ) : (
                      <Badge tone="default">Sin audio</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <VoiceRecorderControls
                      mode="compact"
                      label={`${seg.speaker} #${idx + 1}`}
                      disabled={busyJob || isAnyUploading}
                      onSaveRecording={(file) =>
                        uploadAudioFile(file, {
                          speaker: seg.speaker,
                          offset: seg.start_time,
                          segmentId: seg.id,
                        })
                      }
                    />

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1221] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-white transition-colors">
                      {isUploadingThis ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 text-sky-400" />
                      )}
                      Importar
                      <input
                        type="file"
                        accept="audio/*"
                        aria-label={`Importar audio para ${seg.speaker} segmento ${idx + 1}`}
                        className="hidden"
                        disabled={isAnyUploading || busyJob}
                        onChange={(e) => void handleSegmentFileUpload(seg, e)}
                      />
                    </label>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyJob || !seg.text.trim()}
                      aria-label={`Generar voz IA latinoamericana para ${seg.speaker} segmento ${idx + 1}`}
                      onClick={() =>
                        void onStartJob(`/api/projects/${project.id}/tts`, {
                          segmentId: seg.id,
                          speakerVoices: resolvedSpeakerVoices,
                          rate: voiceRate,
                        })
                      }
                    >
                      <AudioLines className="h-3.5 w-3.5 text-amber-400" />
                      Voz IA
                    </Button>

                    {linkedTrack && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyJob}
                        aria-label={`Transcribir y verificar toma con IA para ${seg.speaker} segmento ${idx + 1}`}
                        onClick={() =>
                          void onStartJob(`/api/projects/${project.id}/transcribe`, {
                            segmentId: seg.id,
                          })
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                        Leer con IA
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Dividir segmento ${idx + 1} en dos`}
                      onClick={() => splitSegment(seg.id)}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Eliminar segmento ${idx + 1}`}
                      onClick={() => removeSegment(seg.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                    </Button>
                  </div>
                </div>

                <textarea
                  rows={2}
                  aria-label={`Texto de narración para ${seg.speaker} segmento ${idx + 1}`}
                  value={seg.text}
                  onChange={(e) => updateSegment(seg.id, { text: e.target.value })}
                  placeholder="Escribe o graba el texto que dirá este narrador..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0d1221] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
                />

                {linkedTrack && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800/80 bg-[#0d1221]/70 px-3 py-2">
                    <div className="flex h-6 w-28 items-end gap-[2px]">
                      {(linkedTrack.waveform_peaks.length > 0
                        ? linkedTrack.waveform_peaks.slice(0, 24)
                        : Array.from({ length: 24 }, () => 0.35)
                      ).map((peak, pIdx) => (
                        <div
                          key={pIdx}
                          style={{ height: `${Math.max(15, Math.round(peak * 100))}%` }}
                          className="flex-1 rounded-full bg-gradient-to-t from-emerald-500/80 to-sky-400/90"
                        />
                      ))}
                    </div>
                    <audio
                      controls
                      preload="none"
                      src={linkedTrack.media_url}
                      className="h-8 flex-1 min-w-[200px]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
