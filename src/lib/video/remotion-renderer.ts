import fs from 'node:fs/promises';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { getProjectMediaDir } from '@/lib/storage/project-store';
import type { Project, RenderOutput } from '@/lib/types/studio';

let cachedServeUrl: string | null = null;

function parseResolution(res: Project['resolution']): { width: number; height: number } {
  const [w, h] = res.split('x').map((n) => parseInt(n, 10));
  return {
    width: Number.isFinite(w) ? w : 1920,
    height: Number.isFinite(h) ? h : 1080,
  };
}

export async function renderProjectWithRemotion(
  project: Project,
  jobId: string,
  mediaBaseUrl: string,
  onProgress: (progress: number, message: string) => void
): Promise<RenderOutput> {
  if (project.storyboard.length === 0) {
    throw new Error('El proyecto no tiene escenas en el storyboard para renderizar.');
  }

  onProgress(5, 'Empaquetando composición Remotion...');

  if (!cachedServeUrl) {
    const entryPoint = path.resolve(process.cwd(), 'src', 'remotion', 'index.ts');
    cachedServeUrl = await bundle({
      entryPoint,
      onProgress: (p) => {
        onProgress(5 + Math.round(p * 20), `Empaquetando Remotion (${Math.round(p * 100)}%)...`);
      },
    });
  }

  const totalSceneDuration = project.storyboard.reduce((max, s) => Math.max(max, s.end_time), 0);
  const totalAudioDuration = project.audio_tracks.reduce(
    (max, t) => Math.max(max, (t.offset_seconds ?? 0) + t.duration_seconds),
    0
  );
  const durationSeconds = Math.max(
    5,
    totalSceneDuration || totalAudioDuration || project.target_duration_seconds
  );

  const fps = project.fps || 30;
  const { width, height } = parseResolution(project.resolution);
  const durationInFrames = Math.max(fps, Math.round(durationSeconds * fps));

  const inputProps = {
    projectName: project.name,
    scenes: project.storyboard,
    audioTracks: project.audio_tracks,
    transcript: project.transcript,
    mediaBaseUrl,
  };

  onProgress(28, 'Seleccionando composición y preparando frames...');
  const composition = await selectComposition({
    serveUrl: cachedServeUrl,
    id: 'CosmosVideo',
    inputProps,
  });

  const rendersDir = path.join(getProjectMediaDir(project.id), 'renders');
  await fs.mkdir(rendersDir, { recursive: true });
  const fileName = `${project.id}-${jobId}.mp4`;
  const outputLocation = path.join(rendersDir, fileName);

  await renderMedia({
    composition: {
      ...composition,
      width,
      height,
      fps,
      durationInFrames,
    },
    serveUrl: cachedServeUrl,
    codec: 'h264',
    outputLocation,
    inputProps,
    onProgress: ({ progress }) => {
      const pct = 30 + Math.round(progress * 68);
      onProgress(pct, `Renderizando MP4 1080p (${Math.round(progress * 100)}%)...`);
    },
  });

  const stats = await fs.stat(outputLocation);
  onProgress(100, 'Renderizado MP4 completado.');

  return {
    job_id: jobId,
    video_url: `/api/media/${project.id}/renders/${fileName}`,
    local_path: outputLocation,
    resolution: project.resolution,
    fps,
    duration_seconds: durationSeconds,
    size_bytes: stats.size,
    rendered_at: new Date().toISOString(),
  };
}
