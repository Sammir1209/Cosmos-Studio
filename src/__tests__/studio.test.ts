import { describe, expect, it } from 'vitest';
import { createJob, getJob, updateJob } from '@/lib/jobs/job-manager';
import { createEstrellaDeBelenSeed, ESTRELLA_DE_BELEN_PROJECT_ID } from '@/lib/seed/estrella-de-belen';
import {
  deleteProject,
  ensureSeedProject,
  getProject,
  listProjects,
  resolveSafeMediaPath,
  sanitizeId,
  saveProject,
} from '@/lib/storage/project-store';
import { ProjectSchema } from '@/lib/types/studio';

describe('Cosmos Studio AI — Core & Security', () => {
  it('validates the Estrella de Belén 180s seed project schema', () => {
    const seed = createEstrellaDeBelenSeed();
    const parsed = ProjectSchema.parse(seed);

    expect(parsed.target_duration_seconds).toBe(180);
    expect(parsed.narrator_count).toBe(2);
    expect(parsed.storyboard).toHaveLength(4);

    const totalStoryboardDuration = parsed.storyboard.reduce((sum, s) => sum + s.duration, 0);
    expect(totalStoryboardDuration).toBe(180);
    expect(parsed.storyboard[1].narration_text).toContain('explicaciones posibles');
  });

  it('prevents path traversal in resolveSafeMediaPath', () => {
    expect(() => resolveSafeMediaPath(['..', '..', 'etc', 'passwd'])).toThrow(
      /Acceso denegado/
    );
    expect(() => resolveSafeMediaPath(['demo', '..', '..', '.env.local'])).toThrow(
      /Acceso denegado/
    );
    const valid = resolveSafeMediaPath(['estrella-de-belen-demo', 'audio', 'track-1.mp3']);
    expect(valid).toContain('estrella-de-belen-demo');
  });

  it('sanitizes project and scene IDs', () => {
    expect(sanitizeId('abc-123_XYZ')).toBe('abc-123_XYZ');
    expect(() => sanitizeId('///')).toThrow();
  });

  it('tracks async job progress and completion in SQLite', async () => {
    await ensureSeedProject();
    const seed = createEstrellaDeBelenSeed();
    expect(seed.id).toBe(ESTRELLA_DE_BELEN_PROJECT_ID);
    const job = createJob(ESTRELLA_DE_BELEN_PROJECT_ID, 'render', 'Starting');
    expect(job.state).toBe('queued');

    updateJob(job.id, { state: 'running', progress: 55, message: 'Rendering' });
    const mid = getJob(job.id);
    expect(mid?.progress).toBe(55);
    expect(mid?.state).toBe('running');

    updateJob(job.id, { state: 'completed', progress: 100, message: 'Done' });
    const done = getJob(job.id);
    expect(done?.state).toBe('completed');
    expect(done?.progress).toBe(100);
  });

  it('persists, hydrates, and cascades deletes in SQLite + Drizzle', async () => {
    const projects = await listProjects();
    expect(projects.some((p) => p.id === ESTRELLA_DE_BELEN_PROJECT_ID)).toBe(true);

    const tempId = `test-db-${Date.now()}`;
    const now = new Date().toISOString();
    await saveProject({
      id: tempId,
      name: 'Proyecto Prueba SQLite',
      description: 'Validación relacional',
      target_duration_seconds: 60,
      language: 'es',
      narrator_count: 1,
      resolution: '1920x1080',
      format: 'landscape-16-9',
      fps: 30,
      phase: 'draft',
      audio_tracks: [],
      transcript: [],
      storyboard: [],
      render_output: null,
      created_at: now,
      updated_at: now,
    });

    const loaded = await getProject(tempId);
    expect(loaded?.name).toBe('Proyecto Prueba SQLite');

    const deleted = await deleteProject(tempId);
    expect(deleted).toBe(true);
    expect(await getProject(tempId)).toBeNull();
  });
});
