import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import { getDirectorProvider } from '@/lib/providers/director';
import { resolveLatamVoiceId, synthesizeLatamVoice } from '@/lib/providers/latam-tts';
import { generateStoryWithGemini } from '@/lib/providers/story-writer';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import { StoryStyleSchema, type AudioTrack, type StoryboardScene, type WordTiming } from '@/lib/types/studio';

const GenerateStoryBodySchema = z.object({
  topic: z.string().optional(),
  style: StoryStyleSchema.default('documentary'),
  targetDurationSeconds: z.number().min(20).max(1200).optional(),
  speakerNames: z.array(z.string()).optional(),
  includeFarewell: z.boolean().default(true),
  generateStoryboard: z.boolean().default(true),
  voiceMode: z.enum(['record_own', 'ai_latam']).default('record_own'),
  speakerVoices: z.record(z.string(), z.string()).optional(),
  rate: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  let rawBody: unknown = {};
  try {
    rawBody = await req.json();
  } catch {
    // Allow defaults from project metadata
  }

  const parsed = GenerateStoryBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Parámetros inválidos' },
      { status: 400 }
    );
  }

  const opts = parsed.data;
  const topic = (opts.topic?.trim() || project.description.trim() || project.name).trim();
  if (topic.length < 3) {
    return NextResponse.json(
      { error: 'Describe brevemente el tema o historia para que Gemini IA pueda diseñarla.' },
      { status: 400 }
    );
  }

  const requestedSpeakers = (opts.speakerNames ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const speakerNames =
    requestedSpeakers.length > 0
      ? requestedSpeakers
      : Array.from({ length: Math.max(1, project.narrator_count) }, (_, i) => `Narrador ${i + 1}`);

  const targetDurationSeconds = opts.targetDurationSeconds ?? project.target_duration_seconds;

  const job = createJob(
    project.id,
    'story',
    `Diseñando nueva historia con Gemini IA: "${topic.slice(0, 60)}"...`
  );

  void (async () => {
    try {
      updateJob(job.id, {
        state: 'running',
        progress: 18,
        message: 'Escribiendo guion multi-narrador y estructura narrativa con Gemini...',
        log: `Tema: ${topic} | Estilo: ${opts.style} | Voces: ${speakerNames.join(', ')}`,
      });

      const story = await generateStoryWithGemini({
        topic,
        projectName: project.name,
        projectDescription: project.description,
        targetDurationSeconds,
        language: project.language,
        speakerNames,
        style: opts.style,
        includeFarewell: opts.includeFarewell,
      });

      let segments = story.segments;
      let storyboard: StoryboardScene[] = [];

      if (opts.generateStoryboard) {
        updateJob(job.id, {
          state: 'running',
          progress: 48,
          message: `Guion listo (${segments.length} turnos). Diseñando escenas y animaciones con AI Video Director...`,
          log: `Segmentos creados: ${segments.length}`,
        });

        const director = getDirectorProvider();
        storyboard = await director.generateStoryboard({
          projectName: story.refinedTitle || project.name,
          projectDescription: story.refinedDescription || project.description || topic,
          targetDurationSeconds,
          language: project.language,
          transcript: segments,
        });
      }

      const newTracks: AudioTrack[] = [];
      if (opts.voiceMode === 'ai_latam') {
        updateJob(job.id, {
          state: 'running',
          progress: 70,
          message: `Sintetizando ${segments.length} voces IA latinoamericanas naturales...`,
          log: 'Modo de voz seleccionado: ai_latam',
        });

        const generatedMap = new Map<string, { track: AudioTrack; wordTimings: WordTiming[] }>();
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          const spkIndex = Math.max(
            0,
            speakerNames.findIndex((s) => s.toLowerCase() === seg.speaker.toLowerCase())
          );
          const requestedVoice =
            opts.speakerVoices?.[seg.speaker] ??
            opts.speakerVoices?.[seg.speaker.trim()];
          const voiceId = resolveLatamVoiceId(requestedVoice, spkIndex);

          const pct = Math.round(70 + ((i + 0.5) / segments.length) * 24);
          updateJob(job.id, {
            state: 'running',
            progress: pct,
            message: `Generando voz (${voiceId}) · Turno ${i + 1}/${segments.length}...`,
          });

          const synthesized = await synthesizeLatamVoice({
            projectId: project.id,
            segmentId: seg.id,
            speakerLabel: seg.speaker,
            text: seg.text,
            voiceId,
            rate: opts.rate,
            offsetSeconds: seg.start_time,
          });
          generatedMap.set(seg.id, synthesized);
          newTracks.push(synthesized.track);
        }

        segments = segments.map((seg) => {
          const gen = generatedMap.get(seg.id);
          return gen
            ? {
                ...seg,
                track_id: gen.track.id,
                word_timings: gen.wordTimings.length > 0 ? gen.wordTimings : undefined,
              }
            : seg;
        });
      }

      const latest = (await getProject(project.id)) ?? project;
      const audioDir = path.resolve(getProjectMediaDir(project.id), 'audio');
      for (const oldTrack of latest.audio_tracks) {
        const resolved = path.resolve(oldTrack.local_path);
        const rel = path.relative(audioDir, resolved);
        if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
          await fs.rm(resolved, { force: true });
        }
      }

      const synced = syncProjectTimeline({
        ...latest,
        description: latest.description.trim() ? latest.description : story.refinedDescription,
        narrator_count: speakerNames.length,
        target_duration_seconds: targetDurationSeconds,
        phase: opts.generateStoryboard ? 'directed' : 'transcribed',
        audio_tracks: newTracks,
        transcript: segments,
        storyboard: opts.generateStoryboard ? storyboard : latest.storyboard,
      });

      const saved = await saveProject(synced);

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message:
          opts.voiceMode === 'ai_latam'
            ? `Historia, ${storyboard.length} escenas y ${newTracks.length} voces LATAM listas.`
            : `Historia y ${storyboard.length} escenas diseñadas. Ya puedes grabar o activar voces LATAM.`,
        log: `Completado: ${segments.length} segmentos, ${storyboard.length} escenas, ${newTracks.length} voces IA.`,
        result: {
          segmentsCount: segments.length,
          scenesCount: storyboard.length,
          tracksCount: newTracks.length,
          project: saved,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error diseñando historia con IA';
      updateJob(job.id, {
        state: 'failed',
        progress: 100,
        message,
        error: message,
        log: `ERROR: ${message}`,
      });
    }
  })();

  return NextResponse.json({ job }, { status: 202 });
}
