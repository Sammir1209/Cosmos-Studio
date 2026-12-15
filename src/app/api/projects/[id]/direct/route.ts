import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { getDirectorProvider } from '@/lib/providers/director';
import { getProject, saveProject } from '@/lib/storage/project-store';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  if (project.transcript.length === 0) {
    return NextResponse.json(
      { error: 'El proyecto necesita una transcripción antes de generar el storyboard.' },
      { status: 400 }
    );
  }

  const job = createJob(project.id, 'direct', 'Ejecutando AI Video Director (Gemini)...');

  void (async () => {
    try {
      const director = getDirectorProvider();
      updateJob(job.id, {
        state: 'running',
        progress: 30,
        message: 'Analizando narrativa y diseñando escenas científicas...',
        log: `Director activo: ${director.name}`,
      });

      const scenes = await director.generateStoryboard({
        projectName: project.name,
        projectDescription: project.description,
        targetDurationSeconds: project.target_duration_seconds,
        language: project.language,
        transcript: project.transcript,
      });

      const latest = (await getProject(project.id)) ?? project;
      const updated = await saveProject({
        ...latest,
        phase: 'directed',
        storyboard: scenes,
      });

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: `Storyboard generado con ${scenes.length} escenas.`,
        log: `Escenas creadas: ${scenes.length}`,
        result: { scenesCount: scenes.length, project: updated },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error en AI Video Director';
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
