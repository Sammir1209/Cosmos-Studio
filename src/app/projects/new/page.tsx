'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AudioLines, FolderPlus, Loader2, Mic, Sparkles, Wand2 } from 'lucide-react';
import { StudioHeader } from '@/components/layout/StudioHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LATAM_NEURAL_VOICES, resolveLatamVoiceId } from '@/lib/providers/latam-voices';
import type { StoryStyle, VideoFormat, VideoResolution } from '@/lib/types/studio';

export default function NewProjectPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetDuration, setTargetDuration] = useState(180);
  const [language, setLanguage] = useState('es');
  const [narratorCount, setNarratorCount] = useState(2);
  const [resolution, setResolution] = useState<VideoResolution>('1920x1080');
  const [format, setFormat] = useState<VideoFormat>('landscape-16-9');
  const [fps, setFps] = useState(60);

  // AI Story & Scene Designer options
  const [autoGenerateAi, setAutoGenerateAi] = useState(true);
  const [storyTopic, setStoryTopic] = useState('');
  const [storyStyle, setStoryStyle] = useState<StoryStyle>('documentary');
  const [speakerNames, setSpeakerNames] = useState<string[]>(['Narrador 1', 'Narrador 2']);
  const [voiceMode, setVoiceMode] = useState<'record_own' | 'ai_latam'>('ai_latam');
  const [speakerVoices, setSpeakerVoices] = useState<Record<number, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveSpeakers = Array.from({ length: Math.max(1, narratorCount) }, (_, idx) => {
    const custom = speakerNames[idx]?.trim();
    return custom || `Narrador ${idx + 1}`;
  });

  function updateSpeakerName(idx: number, value: string) {
    setSpeakerNames((prev) => {
      const next = [...prev];
      next[idx] = value;
      return next;
    });
  }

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
          description: description || storyTopic,
          target_duration_seconds: Number(targetDuration),
          language,
          narrator_count: Number(narratorCount),
          resolution,
          format,
          fps: Number(fps),
        }),
      });
      const data = (await res.json()) as { project?: { id: string }; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'No se pudo crear el proyecto');
      }

      if (autoGenerateAi) {
        const speakerVoiceMap: Record<string, string> = {};
        effectiveSpeakers.forEach((sp, idx) => {
          speakerVoiceMap[sp] = resolveLatamVoiceId(speakerVoices[idx], idx);
        });

        const storyRes = await fetch(`/api/projects/${data.project.id}/generate-story`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: (storyTopic || description || name).trim(),
            style: storyStyle,
            targetDurationSeconds: Number(targetDuration),
            speakerNames: effectiveSpeakers,
            includeFarewell: true,
            generateStoryboard: true,
            voiceMode,
            speakerVoices: speakerVoiceMap,
            rate: '-4%',
          }),
        });
        const storyData = (await storyRes.json()) as { job?: { id: string } };
        if (storyRes.ok && storyData.job?.id) {
          router.push(`/projects/${data.project.id}?jobId=${encodeURIComponent(storyData.job.id)}`);
          return;
        }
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
              Crea un video sobre cualquier tema: Gemini IA puede diseñar la historia y las escenas
              animadas por ti, y tú decides si usar voces latinoamericanas o grabar tu propia voz.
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
                placeholder="Ej. El misterio de los agujeros negros supermasivos"
                className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-200">
                Descripción o idea central
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="¿De qué trata tu historia, qué quieres explicar y qué enfoque te gustaría?"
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
                  min={20}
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
                  <option value="es">Español Latinoamericano (es)</option>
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
                  onChange={(e) => setNarratorCount(Math.max(1, Math.min(6, Number(e.target.value))))}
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

            <div className="grid gap-4 sm:grid-cols-2">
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
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-200">Fluidez (FPS)</label>
                <select
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value={60}>60 FPS (Fluido · Recomendado)</option>
                  <option value={30}>30 FPS (Estándar)</option>
                </select>
              </div>
            </div>

            {/* AI Story + Scenes + Voice Mode Section */}
            <div className="rounded-2xl border border-violet-500/35 bg-violet-500/5 p-5 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateAi}
                  onChange={(e) => setAutoGenerateAi(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded accent-violet-500"
                />
                <div>
                  <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-violet-400" />
                    Diseñar historia, guion y escenas automáticamente con Gemini IA
                  </span>
                  <p className="text-xs text-slate-400 mt-0.5">
                    La IA creará los diálogos entre narradores, los datos curiosos, las escenas
                    animadas y la despedida final. Luego podrás editar todo en el Estudio.
                  </p>
                </div>
              </label>

              {autoGenerateAi && (
                <div className="space-y-4 pt-2 border-t border-slate-800/80">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-300">
                        Prompt / Tema exacto de la historia
                      </label>
                      <input
                        value={storyTopic}
                        onChange={(e) => setStoryTopic(e.target.value)}
                        placeholder={name || 'Ej. Cómo funciona la memoria humana y los sueños'}
                        className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-300">Estilo narrativo</label>
                      <select
                        value={storyStyle}
                        onChange={(e) => setStoryStyle(e.target.value as StoryStyle)}
                        className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                      >
                        <option value="documentary">Documental Científico</option>
                        <option value="curiosities">Curiosidades Atrapantes (YouTube)</option>
                        <option value="storytelling">Storytelling / Narrativa Histórica</option>
                        <option value="educational">Educativo Paso a Paso</option>
                        <option value="debate">Conversación / Preguntas y Respuestas</option>
                      </select>
                    </div>
                  </div>

                  {/* Narrator Names */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">
                      Nombres de los narradores (aparecerán en subtítulos y despedida)
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {effectiveSpeakers.map((sp, idx) => (
                        <input
                          key={idx}
                          value={speakerNames[idx] ?? `Narrador ${idx + 1}`}
                          onChange={(e) => updateSpeakerName(idx, e.target.value)}
                          placeholder={`Narrador ${idx + 1}`}
                          aria-label={`Nombre del narrador ${idx + 1}`}
                          className="w-full rounded-xl border border-slate-700/80 bg-[#060913] px-3 py-2 text-xs text-violet-200 focus:border-violet-500 focus:outline-none"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Initial Voice Choice */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">
                      ¿Cómo quieres las voces al empezar? (Puedes cambiarlo luego en Estudio de Voz)
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setVoiceMode('ai_latam')}
                        className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                          voiceMode === 'ai_latam'
                            ? 'border-sky-500 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-[#060913] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <AudioLines className="h-4 w-4 text-sky-400" />
                          Voces IA Latinoamericanas
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Genera voces naturales de Perú, México, Colombia o Argentina listas para ver.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVoiceMode('record_own')}
                        className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                          voiceMode === 'record_own'
                            ? 'border-emerald-500 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-[#060913] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Mic className="h-4 w-4 text-emerald-400" />
                          Grabar / Subir nuestra propia voz
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Crea guion y escenas; tú y tu compañero graban su voz real en el Estudio.
                        </p>
                      </button>
                    </div>

                    {voiceMode === 'ai_latam' && (
                      <div className="grid gap-2 sm:grid-cols-2 pt-1">
                        {effectiveSpeakers.map((sp, idx) => (
                          <div
                            key={`${sp}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#060913] px-3 py-2"
                          >
                            <span className="text-xs font-medium text-sky-300 truncate">{sp}</span>
                            <select
                              aria-label={`Voz LATAM inicial para ${sp}`}
                              value={resolveLatamVoiceId(speakerVoices[idx], idx)}
                              onChange={(e) =>
                                setSpeakerVoices((prev) => ({ ...prev, [idx]: e.target.value }))
                              }
                              className="max-w-[185px] rounded-md border border-slate-700 bg-[#0d1221] px-2 py-1 text-xs text-white"
                            >
                              {LATAM_NEURAL_VOICES.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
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
                    {autoGenerateAi ? 'Creando historia con IA...' : 'Creando...'}
                  </>
                ) : autoGenerateAi ? (
                  <>
                    <Wand2 className="h-4 w-4" />
                    Crear y Diseñar con IA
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
