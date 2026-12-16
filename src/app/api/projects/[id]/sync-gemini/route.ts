import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import { runFullGeminiAudioAndAnimationSync } from '@/lib/providers/audio-sync-gemini';
import { getProject, saveProject } from '@/lib/storage/project-store';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  if (project.audio_tracks.length === 0 || project.transcript.length === 0) {
    return NextResponse.json(
      { error: 'Necesitas tener audios y segmentos en el proyecto antes de sincronizar con Gemini.' },
      { status: 400 }
    );
  }

  let forceAll = false;
  try {
    const body = (await req.json()) as { forceAll?: boolean };
    forceAll = Boolean(body.forceAll);
  } catch {
    // Optional JSON body
  }

  const job = createJob(
    project.id,
    'sync',
    'Calibrando voces, subtítulos palabra por palabra y animaciones con Gemini IA...'
  );

  void (async () => {
    try {
      updateJob(job.id, {
        state: 'running',
        progress: 8,
        message: 'Analizando audios reales con Gemini Audio...',
      });

      const { transcript, storyboard, syncedSegmentsCount, syncedScenesCount } =
        await runFullGeminiAudioAndAnimationSync(project, {
          forceAll,
          onProgress: (progress, message) => {
            updateJob(job.id, { state: 'running', progress, message });
          },
        });

      const latest = (await getProject(project.id)) ?? project;
      const synced = syncProjectTimeline({
        ...latest,
        transcript,
        storyboard,
      });
      const saved = await saveProject(synced);

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: `Sincronización completada (${syncedSegmentsCount} audios calibrados · ${syncedScenesCount} escenas ajustadas).`,
        log: `Word-sync: ${syncedSegmentsCount} segmentos, ${syncedScenesCount} escenas`,
        result: { syncedSegmentsCount, syncedScenesCount, project: saved },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error sincronizando audio con Gemini';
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
