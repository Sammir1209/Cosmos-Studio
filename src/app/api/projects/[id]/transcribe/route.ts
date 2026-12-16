import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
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
  let segmentId: string | undefined;
  try {
    const body = (await req.json()) as {
      provider?: 'gemini' | 'whisper';
      segmentId?: string;
    };
    preferredProvider = body?.provider;
    segmentId = body?.segmentId?.trim() || undefined;
  } catch {
    // Optional body
  }

  const targetSegment = segmentId
    ? project.transcript.find((s) => s.id === segmentId)
    : undefined;
  const targetTrack = targetSegment
    ? project.audio_tracks.find((t) => t.id === targetSegment.track_id)
    : undefined;

  if (segmentId && (!targetSegment || !targetTrack)) {
    return NextResponse.json(
      { error: 'Ese segmento no tiene una pista de audio vinculada para transcribir.' },
      { status: 400 }
    );
  }

  const job = createJob(
    project.id,
    'transcribe',
    targetSegment
      ? `Transcribiendo toma de ${targetSegment.speaker}...`
      : 'Iniciando transcripción de audio...'
  );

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
        tracks: targetTrack ? [targetTrack] : project.audio_tracks,
        language: project.language,
      });

      const latest = (await getProject(project.id)) ?? project;

      const updatedTranscript =
        targetSegment && targetTrack
          ? latest.transcript.map((seg) => {
              if (seg.id !== targetSegment.id) return seg;
              const spoken = segments.map((s) => s.text.trim()).filter(Boolean).join(' ');
              return {
                ...seg,
                text: spoken || seg.text,
              };
            })
          : segments;

      const synced = syncProjectTimeline({
        ...latest,
        phase:
          latest.phase === 'draft' || latest.phase === 'audio_imported'
            ? 'transcribed'
            : latest.phase,
        transcript: updatedTranscript,
      });

      const updatedProject = await saveProject(synced);

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: targetSegment
          ? `Toma transcrita y sincronizada para ${targetSegment.speaker}.`
          : `Transcripción completada (${updatedTranscript.length} segmentos).`,
        log: `Segmentos guardados: ${updatedTranscript.length}`,
        result: { segmentsCount: updatedTranscript.length, project: updatedProject },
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
