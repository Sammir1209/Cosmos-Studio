import crypto from 'node:crypto';
import type { JobRecord, JobState, JobType } from '@/lib/types/studio';

declare global {
  var __cosmosJobs: Map<string, JobRecord> | undefined;
}

const jobStore: Map<string, JobRecord> = globalThis.__cosmosJobs ?? new Map<string, JobRecord>();
if (!globalThis.__cosmosJobs) {
  globalThis.__cosmosJobs = jobStore;
}

export function createJob(projectId: string, type: JobType, initialMessage = 'Iniciando trabajo...'): JobRecord {
  const now = new Date().toISOString();
  const job: JobRecord = {
    id: `job_${crypto.randomUUID().slice(0, 12)}`,
    project_id: projectId,
    type,
    state: 'queued',
    progress: 0,
    message: initialMessage,
    logs: [`[${now}] ${initialMessage}`],
    created_at: now,
    updated_at: now,
  };
  jobStore.set(job.id, job);
  return job;
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<JobRecord, 'state' | 'progress' | 'message' | 'error' | 'result'>> & { log?: string }
): JobRecord | null {
  const existing = jobStore.get(jobId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextLogs = [...existing.logs];
  if (patch.log) {
    nextLogs.push(`[${now}] ${patch.log}`);
  }

  const updated: JobRecord = {
    ...existing,
    state: (patch.state ?? existing.state) as JobState,
    progress: Math.max(0, Math.min(100, patch.progress ?? existing.progress)),
    message: patch.message ?? existing.message,
    error: patch.error ?? existing.error,
    result: patch.result !== undefined ? patch.result : existing.result,
    logs: nextLogs.slice(-80),
    updated_at: now,
  };

  jobStore.set(jobId, updated);
  return updated;
}

export function getJob(jobId: string): JobRecord | null {
  return jobStore.get(jobId) ?? null;
}

export function listProjectJobs(projectId: string): JobRecord[] {
  return Array.from(jobStore.values())
    .filter((j) => j.project_id === projectId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}
