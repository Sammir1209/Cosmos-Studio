import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { getImageGenProvider } from '@/lib/providers/image-gen';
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

  if (project.storyboard.length === 0) {
    return NextResponse.json(
      { error: 'Genera primero el storyboard antes de crear recursos visuales.' },
      { status: 400 }
    );
  }

  let targetSceneId: string | undefined;
  let preferredProvider: 'gemini' | 'openai' | undefined;
  try {
    const body = (await req.json()) as { sceneId?: string; provider?: 'gemini' | 'openai' };
    targetSceneId = body?.sceneId;
    preferredProvider = body?.provider;
  } catch {
    // Optional body
  }

  const scenesToGenerate = targetSceneId
    ? project.storyboard.filter((s) => s.scene_id === targetSceneId)
    : project.storyboard;

  if (scenesToGenerate.length === 0) {
    return NextResponse.json({ error: 'Escena no encontrada' }, { status: 404 });
  }

  const job = createJob(
    project.id,
    'visuals',
    `Generando ${scenesToGenerate.length} recurso(s) visuales...`
  );

  void (async () => {
    try {
      const provider = getImageGenProvider(preferredProvider);
      updateJob(job.id, {
        state: 'running',
        progress: 10,
        message: `Conectando con ${provider.name}...`,
        log: `Proveedor visual: ${provider.name}`,
      });

      const aspectRatio =
        project.format === 'portrait-9-16'
          ? '9:16'
          : project.format === 'square-1-1'
            ? '1:1'
            : '16:9';

      for (let i = 0; i < scenesToGenerate.length; i++) {
        const target = scenesToGenerate[i];
        const pct = Math.round(((i + 0.3) / scenesToGenerate.length) * 90);
        updateJob(job.id, {
          progress: pct,
          message: `Generando visual para Escena ${target.scene_number}: ${target.title}...`,
          log: `Prompt Escena ${target.scene_number}: ${target.image_prompt.slice(0, 90)}...`,
        });

        const result = await provider.generate({
          projectId: project.id,
          sceneId: target.scene_id,
          prompt: target.image_prompt,
          aspectRatio,
        });

        const latest = (await getProject(project.id)) ?? project;
        const nextStoryboard = latest.storyboard.map((s) =>
          s.scene_id === target.scene_id
            ? { ...s, image_url: result.mediaUrl, status: 'ready' as const }
            : s
        );

        await saveProject({
          ...latest,
          storyboard: nextStoryboard,
        });
      }

      const finalProject = (await getProject(project.id)) ?? project;
      const allReady = finalProject.storyboard.every((s) => Boolean(s.image_url));
      const savedFinal = await saveProject({
        ...finalProject,
        phase: allReady ? 'visuals_ready' : finalProject.phase,
      });

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: 'Generación visual completada.',
        log: 'Todas las escenas solicitadas tienen imagen generada.',
        result: { project: savedFinal },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error generando imágenes';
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
