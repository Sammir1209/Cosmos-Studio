import fs from 'node:fs/promises';
import path from 'node:path';
import { bundle, type WebpackOverrideFn } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { computeTransitionTimeline } from '@/remotion/transition-utils';
import { getProjectMediaDir } from '@/lib/storage/project-store';
import type { Project, RenderOutput } from '@/lib/types/studio';

let cachedServeUrl: string | null = null;

/**
 * Configura el alias `@/* -> src/*` dentro del bundler Webpack interno de Remotion
 * para evitar errores `Can't resolve '@/...'` durante la exportación MP4.
 */
export const remotionWebpackOverride: WebpackOverrideFn = (currentConfiguration) => ({
  ...currentConfiguration,
  resolve: {
    ...currentConfiguration.resolve,
    alias: {
      ...(currentConfiguration.resolve?.alias ?? {}),
      '@': path.resolve(process.cwd(), 'src'),
    },
  },
});

function parseResolution(res: Project['resolution']): { width: number; height: number } {
  const [w, h] = res.split('x').map((n) => parseInt(n, 10));
  return {
    width: Number.isFinite(w) ? w : 1920,
    height: Number.isFinite(h) ? h : 1080,
  };
}

export async function bundleRemotionProject(
  onProgress?: (progress: number) => void
): Promise<string> {
  if (cachedServeUrl) {
    return cachedServeUrl;
  }

  const entryPoint = path.resolve(process.cwd(), 'src', 'remotion', 'index.ts');
  try {
    cachedServeUrl = await bundle({
      entryPoint,
      webpackOverride: remotionWebpackOverride,
      onProgress: (p) => onProgress?.(p),
    });
    return cachedServeUrl;
  } catch (err) {
    cachedServeUrl = null;
    throw err;
  }
}

export async function renderProjectWithRemotion(
  project: Project,
  jobId: string,
  mediaBaseUrl: string,
  onProgress: (progress: number, message: string) => void
): Promise<RenderOutput> {
  if (project.storyboard.length === 0) {
    throw new Error('El proyecto no tiene escenas en el storyboard para exportar.');
  }

  onProgress(5, 'Empaquetando composición Remotion (60 FPS)...');

  const serveUrl = await bundleRemotionProject((p) => {
    onProgress(5 + Math.round(p * 20), `Empaquetando Remotion (${Math.round(p * 100)}%)...`);
  });

  const fps = project.fps || 60;
  const { totalDurationFrames: storyboardFrames } = computeTransitionTimeline(
    project.storyboard,
    fps
  );
  const totalAudioDuration = project.audio_tracks.reduce(
    (max, t) => Math.max(max, (t.offset_seconds ?? 0) + t.duration_seconds),
    0
  );
  const durationInFrames = Math.max(
    fps * 5,
    storyboardFrames,
    Math.round(totalAudioDuration * fps)
  );
  const durationSeconds = Number((durationInFrames / fps).toFixed(2));

  const { width, height } = parseResolution(project.resolution);

  const inputProps = {
    projectName: project.name,
    scenes: project.storyboard,
    audioTracks: project.audio_tracks,
    transcript: project.transcript,
    mediaBaseUrl,
  };

  onProgress(28, 'Seleccionando composición y preparando frames...');
  let composition;
  try {
    composition = await selectComposition({
      serveUrl,
      id: 'CosmosVideo',
      inputProps,
    });
  } catch (err) {
    cachedServeUrl = null;
    throw err;
  }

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
    serveUrl,
    codec: 'h264',
    audioCodec: 'aac',
    crf: 18,
    outputLocation,
    inputProps,
    onProgress: ({ progress }) => {
      const pct = 30 + Math.round(progress * 68);
      onProgress(
        pct,
        `Renderizando MP4 ${project.resolution} @ ${fps}fps (${Math.round(progress * 100)}%)...`
      );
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
