import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { jobsTable } from '@/lib/db/schema';
import type { JobRecord, JobState, JobType } from '@/lib/types/studio';

declare global {
  var __cosmosJobResults: Map<string, unknown> | undefined;
}

const resultStore: Map<string, unknown> =
  globalThis.__cosmosJobResults ?? new Map<string, unknown>();
if (!globalThis.__cosmosJobResults) {
  globalThis.__cosmosJobResults = resultStore;
}

function rowToJob(row: typeof jobsTable.$inferSelect): JobRecord {
  return {
    id: row.id,
    project_id: row.projectId,
    type: row.type as JobType,
    state: row.state as JobState,
    progress: row.progress,
    message: row.message,
    logs: JSON.parse(row.logsJson) as string[],
    error: row.error ?? undefined,
    result: resultStore.get(row.id),
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export function createJob(
  projectId: string,
  type: JobType,
  initialMessage = 'Iniciando trabajo...'
): JobRecord {
  const now = new Date().toISOString();
  const id = `job_${crypto.randomUUID().slice(0, 12)}`;
  const logs = [`[${now}] ${initialMessage}`];

  const db = getDb();
  db.insert(jobsTable)
    .values({
      id,
      projectId,
      type,
      state: 'queued',
      progress: 0,
      message: initialMessage,
      logsJson: JSON.stringify(logs),
      error: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return {
    id,
    project_id: projectId,
    type,
    state: 'queued',
    progress: 0,
    message: initialMessage,
    logs,
    created_at: now,
    updated_at: now,
  };
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<JobRecord, 'state' | 'progress' | 'message' | 'error' | 'result'>> & {
    log?: string;
  }
): JobRecord | null {
  const db = getDb();
  const existing = db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).get();
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextLogs = JSON.parse(existing.logsJson) as string[];
  if (patch.log) {
    nextLogs.push(`[${now}] ${patch.log}`);
  }

  const nextState = (patch.state ?? existing.state) as JobState;
  const nextProgress = Math.max(0, Math.min(100, patch.progress ?? existing.progress));
  const nextMessage = patch.message ?? existing.message;
  const nextError = patch.error !== undefined ? patch.error : existing.error;

  if (patch.result !== undefined) {
    resultStore.set(jobId, patch.result);
  }

  db.update(jobsTable)
    .set({
      state: nextState,
      progress: nextProgress,
      message: nextMessage,
      logsJson: JSON.stringify(nextLogs.slice(-80)),
      error: nextError ?? null,
      updatedAt: now,
    })
    .where(eq(jobsTable.id, jobId))
    .run();

  const updated = db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).get();
  return updated ? rowToJob(updated) : null;
}

export function getJob(jobId: string): JobRecord | null {
  const db = getDb();
  const row = db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).get();
  return row ? rowToJob(row) : null;
}

export function listProjectJobs(projectId: string): JobRecord[] {
  const db = getDb();
  const rows = db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.projectId, projectId))
    .orderBy(desc(jobsTable.updatedAt))
    .all();
  return rows.map(rowToJob);
}
