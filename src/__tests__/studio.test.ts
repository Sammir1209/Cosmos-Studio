import { describe, expect, it } from 'vitest';
import { createJob, getJob, updateJob } from '@/lib/jobs/job-manager';
import { createEstrellaDeBelenSeed } from '@/lib/seed/estrella-de-belen';
import { resolveSafeMediaPath, sanitizeId } from '@/lib/storage/project-store';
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

  it('tracks async job progress and completion', () => {
    const job = createJob('proj-1', 'render', 'Starting');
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
});
