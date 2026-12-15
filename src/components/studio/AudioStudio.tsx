'use client';

import { useState } from 'react';
import {
  FileAudio,
  Loader2,
  Mic,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatBytes, formatDuration } from '@/lib/utils';
import type { Project, TranscriptSegment } from '@/lib/types/studio';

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
  const [splittingTrackId, setSplittingTrackId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingTranscript, setSavingTranscript] = useState(false);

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

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('speaker_label', speakerLabel);
      formData.append('offset_seconds', String(offsetSeconds));

      const res = await fetch(`/api/projects/${project.id}/audio`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Error subiendo audio');
      }
      onProjectUpdate(data.project);
      e.target.value = '';
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error inesperado al subir');
    } finally {
      setUploading(false);
    }
  }

  async function updateSegment(segId: string, patch: Partial<TranscriptSegment>) {
    const nextTranscript = project.transcript.map((s) =>
      s.id === segId ? { ...s, ...patch } : s
    );
    onProjectUpdate({ ...project, transcript: nextTranscript });
  }

  async function splitSegment(segId: string) {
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
      id: `${seg.id}-b-${Date.now().toString(36)}`,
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

  async function removeSegment(segId: string) {
    const next = project.transcript.filter((s) => s.id !== segId);
    onProjectUpdate({ ...project, transcript: next });
  }

  async function persistTranscript() {
    setSavingTranscript(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: project.transcript }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: Project };
        onProjectUpdate(data.project);
      }
    } finally {
      setSavingTranscript(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Mic className="h-5 w-5 text-sky-400" />
              Grabaciones de Voz Originales
            </h2>
            <p className="text-xs text-slate-400">
              Sube las pistas de los narradores (MP3, WAV, M4A, OGG). Se conservarán intactas en el
              video final.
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
              Transcribir Audio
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

        <div className="grid gap-3 sm:grid-cols-3 items-end rounded-xl border border-slate-800 bg-[#060913] p-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Hablante / Narrador</label>
            <input
              value={speakerLabel}
              onChange={(e) => setSpeakerLabel(e.target.value)}
              placeholder="Narrador 1"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Inicio en timeline (seg)</label>
            <input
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
                  Subir Grabación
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
        </div>

        {uploadError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {uploadError}
          </div>
        )}

        {/* Audio Tracks List + Waveform */}
        {project.audio_tracks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
            Aún no has subido grabaciones de audio. Sube las voces de Narrador 1 y Narrador 2 o
            trabaja directamente con la transcripción semilla del proyecto.
          </div>
        ) : (
          <div className="space-y-3">
            {project.audio_tracks.map((track) => (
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
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={splittingTrackId === track.id}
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
                    <Badge tone="sky">Pista Original</Badge>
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

                <audio controls src={track.media_url} className="w-full h-9" />
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Transcript Editor */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Transcripción y Marcas Temporales ({project.transcript.length} segmentos)
            </h2>
            <p className="text-xs text-slate-400">
              Edita el texto, asigna hablantes, ajusta marcas temporales o divide segmentos antes de
              enviar al AI Video Director.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={savingTranscript}
            onClick={() => void persistTranscript()}
          >
            {savingTranscript ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
        </div>

        <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
          {project.transcript.map((seg) => (
            <div
              key={seg.id}
              className="rounded-xl border border-slate-800 bg-[#060913]/80 p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={seg.speaker}
                    onChange={(e) => void updateSegment(seg.id, { speaker: e.target.value })}
                    className="w-32 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2.5 py-1 text-xs font-semibold text-violet-300 focus:border-violet-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      value={seg.start_time}
                      onChange={(e) =>
                        void updateSegment(seg.id, { start_time: Number(e.target.value) })
                      }
                      className="w-16 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2 py-1 text-xs text-sky-300"
                    />
                    <span>→</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      value={seg.end_time}
                      onChange={(e) =>
                        void updateSegment(seg.id, { end_time: Number(e.target.value) })
                      }
                      className="w-16 rounded-lg border border-slate-700/70 bg-[#0d1221] px-2 py-1 text-xs text-sky-300"
                    />
                    <span>s</span>
                  </div>
                  {seg.section_type && <Badge tone="violet">{seg.section_type}</Badge>}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Dividir segmento en dos"
                    onClick={() => void splitSegment(seg.id)}
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title="Eliminar segmento"
                    onClick={() => void removeSegment(seg.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                  </Button>
                </div>
              </div>

              <textarea
                rows={2}
                value={seg.text}
                onChange={(e) => void updateSegment(seg.id, { text: e.target.value })}
                className="w-full rounded-lg border border-slate-800 bg-[#0d1221] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
