import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { getTranscriptionProvider } from '@/lib/providers/transcription';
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

  if (project.audio_tracks.length === 0) {
    return NextResponse.json(
      { error: 'Sube al menos una grabación de audio antes de transcribir.' },
      { status: 400 }
    );
  }

  let preferredProvider: 'gemini' | 'whisper' | undefined;
  try {
    const body = (await req.json()) as { provider?: 'gemini' | 'whisper' };
    preferredProvider = body?.provider;
  } catch {
    // Optional body
  }

  const job = createJob(project.id, 'transcribe', 'Iniciando transcripción de audio...');

  void (async () => {
    try {
      const provider = getTranscriptionProvider(preferredProvider);
      updateJob(job.id, {
        state: 'running',
        progress: 25,
        message: `Transcribiendo con ${provider.name}...`,
        log: `Proveedor seleccionado: ${provider.name}`,
      });

      const segments = await provider.transcribe({
        tracks: project.audio_tracks,
        language: project.language,
      });

      const latest = (await getProject(project.id)) ?? project;
      const updatedProject = await saveProject({
        ...latest,
        phase: latest.phase === 'draft' || latest.phase === 'audio_imported' ? 'transcribed' : latest.phase,
        transcript: segments,
      });

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: `Transcripción completada (${segments.length} segmentos).`,
        log: `Segmentos guardados: ${segments.length}`,
        result: { segmentsCount: segments.length, project: updatedProject },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error en transcripción';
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
