import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { getProject, saveProject } from '@/lib/storage/project-store';
import { renderProjectWithRemotion } from '@/lib/video/remotion-renderer';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  if (project.storyboard.length === 0) {
    return NextResponse.json(
      { error: 'El proyecto necesita escenas en el storyboard para exportar.' },
      { status: 400 }
    );
  }

  const origin = new URL(req.url).origin;
  const job = createJob(project.id, 'render', 'Preparando exportación MP4 1080p...');

  void (async () => {
    try {
      updateJob(job.id, {
        state: 'running',
        progress: 3,
        message: 'Iniciando motor Remotion...',
        log: `Resolución: ${project.resolution} @ ${project.fps}fps`,
      });

      const output = await renderProjectWithRemotion(
        project,
        job.id,
        origin,
        (progress, message) => {
          updateJob(job.id, { progress, message });
        }
      );

      const latest = (await getProject(project.id)) ?? project;
      const updated = await saveProject({
        ...latest,
        phase: 'rendered',
        render_output: output,
      });

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: 'Video MP4 1080p listo para descargar.',
        log: `Archivo exportado: ${output.video_url} (${output.size_bytes} bytes)`,
        result: { render_output: output, project: updated },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error durante el renderizado Remotion';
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
