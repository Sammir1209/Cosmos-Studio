import fs from 'node:fs/promises';
import path from 'node:path';
import { asc, desc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import {
  audioTracksTable,
  projectsTable,
  renderOutputsTable,
  storyboardScenesTable,
  transcriptSegmentsTable,
} from '@/lib/db/schema';
import { createEstrellaDeBelenSeed, ESTRELLA_DE_BELEN_PROJECT_ID } from '@/lib/seed/estrella-de-belen';
import {
  ProjectSchema,
  SceneVisualSpecSchema,
  type AudioTrack,
  type Project,
  type RenderOutput,
  type StoryboardScene,
  type TranscriptSegment,
} from '@/lib/types/studio';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const MEDIA_DIR = path.join(DATA_ROOT, 'media');

export function getMediaRootDir(): string {
  return MEDIA_DIR;
}

export function getProjectMediaDir(projectId: string): string {
  const safeId = sanitizeId(projectId);
  return path.join(MEDIA_DIR, safeId);
}

export function sanitizeId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new Error('Identificador inválido');
  }
  return cleaned;
}

/**
 * Resuelve de forma segura una ruta dentro de DATA_ROOT/media previniendo path traversal.
 */
export function resolveSafeMediaPath(segments: string[]): string {
  const mediaRoot = path.resolve(MEDIA_DIR);
  const candidate = path.resolve(mediaRoot, ...segments);
  const relative = path.relative(mediaRoot, candidate);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Acceso denegado: ruta fuera del directorio multimedia');
  }
  return candidate;
}

function hydrateProject(projectId: string): Project | null {
  const db = getDb();
  const row = db.select().from(projectsTable).where(eq(projectsTable.id, projectId)).get();
  if (!row) return null;

  const trackRows = db
    .select()
    .from(audioTracksTable)
    .where(eq(audioTracksTable.projectId, projectId))
    .all();

  const segmentRows = db
    .select()
    .from(transcriptSegmentsTable)
    .where(eq(transcriptSegmentsTable.projectId, projectId))
    .orderBy(asc(transcriptSegmentsTable.sortOrder), asc(transcriptSegmentsTable.startTime))
    .all();

  const sceneRows = db
    .select()
    .from(storyboardScenesTable)
    .where(eq(storyboardScenesTable.projectId, projectId))
    .orderBy(asc(storyboardScenesTable.sceneNumber))
    .all();

  const renderRow = db
    .select()
    .from(renderOutputsTable)
    .where(eq(renderOutputsTable.projectId, projectId))
    .orderBy(desc(renderOutputsTable.renderedAt))
    .get();

  const audio_tracks: AudioTrack[] = trackRows.map((t) => ({
    id: t.id,
    speaker_label: t.speakerLabel,
    file_name: t.fileName,
    media_url: t.mediaUrl,
    local_path: t.localPath,
    mime_type: t.mimeType,
    size_bytes: t.sizeBytes,
    duration_seconds: t.durationSeconds,
    volume: t.volume,
    offset_seconds: t.offsetSeconds,
    waveform_peaks: JSON.parse(t.waveformPeaksJson) as number[],
    uploaded_at: t.uploadedAt,
  }));

  const transcript: TranscriptSegment[] = segmentRows.map((s) => ({
    id: s.id,
    track_id: s.trackId,
    speaker: s.speaker,
    start_time: s.startTime,
    end_time: s.endTime,
    text: s.text,
    pause_after_seconds: s.pauseAfterSeconds,
    section_type: (s.sectionType as TranscriptSegment['section_type']) ?? undefined,
    word_timings: s.wordTimingsJson
      ? (JSON.parse(s.wordTimingsJson) as TranscriptSegment['word_timings'])
      : undefined,
  }));

  const storyboard: StoryboardScene[] = sceneRows.map((sc) => ({
    scene_id: sc.sceneId,
    scene_number: sc.sceneNumber,
    title: sc.title,
    start_time: sc.startTime,
    end_time: sc.endTime,
    duration: sc.duration,
    narration_text: sc.narrationText,
    speaker: sc.speaker,
    visual_description: sc.visualDescription,
    image_prompt: sc.imagePrompt,
    motion_prompt: sc.motionPrompt,
    on_screen_text: sc.onScreenText,
    transition: sc.transition as StoryboardScene['transition'],
    audio_segment_reference: sc.audioSegmentReference,
    image_url: sc.imageUrl ?? null,
    status: sc.status as StoryboardScene['status'],
    visual_spec: sc.visualSpecJson
      ? SceneVisualSpecSchema.parse(JSON.parse(sc.visualSpecJson))
      : undefined,
  }));

  const render_output: RenderOutput | null = renderRow
    ? {
        job_id: renderRow.jobId,
        video_url: renderRow.videoUrl,
        local_path: renderRow.localPath,
        resolution: renderRow.resolution as RenderOutput['resolution'],
        fps: renderRow.fps,
        duration_seconds: renderRow.durationSeconds,
        size_bytes: renderRow.sizeBytes,
        rendered_at: renderRow.renderedAt,
      }
    : null;

  return ProjectSchema.parse({
    id: row.id,
    name: row.name,
    description: row.description,
    target_duration_seconds: row.targetDurationSeconds,
    language: row.language,
    narrator_count: row.narratorCount,
    resolution: row.resolution,
    format: row.format,
    fps: row.fps,
    phase: row.phase,
    audio_tracks,
    transcript,
    storyboard,
    render_output,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

export async function ensureSeedProject(): Promise<void> {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const db = getDb();
  const existing = db
    .select({ id: projectsTable.id })
    .from(projectsTable)
    .where(eq(projectsTable.id, ESTRELLA_DE_BELEN_PROJECT_ID))
    .get();

  if (!existing) {
    const seed = createEstrellaDeBelenSeed();
    await saveProject(seed);
  } else {
    const current = hydrateProject(ESTRELLA_DE_BELEN_PROJECT_ID);
    if (current && current.storyboard.some((s) => !s.visual_spec)) {
      const seed = createEstrellaDeBelenSeed();
      const seedById = new Map(seed.storyboard.map((s) => [s.scene_id, s]));
      await saveProject({
        ...current,
        storyboard: current.storyboard.map((sc) => ({
          ...sc,
          visual_spec: sc.visual_spec ?? seedById.get(sc.scene_id)?.visual_spec,
        })),
      });
    }
  }
}

export async function listProjects(): Promise<Project[]> {
  await ensureSeedProject();
  const db = getDb();
  const rows = db
    .select({ id: projectsTable.id })
    .from(projectsTable)
    .orderBy(desc(projectsTable.updatedAt))
    .all();

  return rows
    .map((r) => hydrateProject(r.id))
    .filter((p): p is Project => p !== null);
}

export async function getProject(id: string): Promise<Project | null> {
  await ensureSeedProject();
  const safeId = sanitizeId(id);
  return hydrateProject(safeId);
}

export async function saveProject(project: Project): Promise<Project> {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const safeId = sanitizeId(project.id);
  const updated: Project = ProjectSchema.parse({
    ...project,
    id: safeId,
    updated_at: new Date().toISOString(),
  });

  const db = getDb();
  db.transaction((tx) => {
    tx.insert(projectsTable)
      .values({
        id: updated.id,
        name: updated.name,
        description: updated.description,
        targetDurationSeconds: updated.target_duration_seconds,
        language: updated.language,
        narratorCount: updated.narrator_count,
        resolution: updated.resolution,
        format: updated.format,
        fps: updated.fps,
        phase: updated.phase,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      })
      .onConflictDoUpdate({
        target: projectsTable.id,
        set: {
          name: updated.name,
          description: updated.description,
          targetDurationSeconds: updated.target_duration_seconds,
          language: updated.language,
          narratorCount: updated.narrator_count,
          resolution: updated.resolution,
          format: updated.format,
          fps: updated.fps,
          phase: updated.phase,
          updatedAt: updated.updated_at,
        },
      })
      .run();

    tx.delete(audioTracksTable).where(eq(audioTracksTable.projectId, updated.id)).run();
    for (const track of updated.audio_tracks) {
      tx.insert(audioTracksTable)
        .values({
          id: track.id,
          projectId: updated.id,
          speakerLabel: track.speaker_label,
          fileName: track.file_name,
          mediaUrl: track.media_url,
          localPath: track.local_path,
          mimeType: track.mime_type,
          sizeBytes: track.size_bytes,
          durationSeconds: track.duration_seconds,
          volume: track.volume,
          offsetSeconds: track.offset_seconds,
          waveformPeaksJson: JSON.stringify(track.waveform_peaks),
          uploadedAt: track.uploaded_at,
        })
        .run();
    }

    tx.delete(transcriptSegmentsTable).where(eq(transcriptSegmentsTable.projectId, updated.id)).run();
    updated.transcript.forEach((seg, idx) => {
      tx.insert(transcriptSegmentsTable)
        .values({
          uid: `${updated.id}:${seg.id}:${idx}`,
          id: seg.id,
          projectId: updated.id,
          trackId: seg.track_id,
          speaker: seg.speaker,
          startTime: seg.start_time,
          endTime: seg.end_time,
          text: seg.text,
          pauseAfterSeconds: seg.pause_after_seconds,
          sectionType: seg.section_type ?? null,
          wordTimingsJson: seg.word_timings ? JSON.stringify(seg.word_timings) : null,
          sortOrder: idx,
        })
        .run();
    });

    tx.delete(storyboardScenesTable).where(eq(storyboardScenesTable.projectId, updated.id)).run();
    for (const scene of updated.storyboard) {
      tx.insert(storyboardScenesTable)
        .values({
          uid: `${updated.id}:${scene.scene_id}`,
          sceneId: scene.scene_id,
          projectId: updated.id,
          sceneNumber: scene.scene_number,
          title: scene.title,
          startTime: scene.start_time,
          endTime: scene.end_time,
          duration: scene.duration,
          narrationText: scene.narration_text,
          speaker: scene.speaker,
          visualDescription: scene.visual_description,
          imagePrompt: scene.image_prompt,
          motionPrompt: scene.motion_prompt,
          onScreenText: scene.on_screen_text,
          transition: scene.transition,
          audioSegmentReference: scene.audio_segment_reference,
          imageUrl: scene.image_url,
          status: scene.status,
          visualSpecJson: scene.visual_spec ? JSON.stringify(scene.visual_spec) : null,
        })
        .run();
    }

    if (updated.render_output) {
      tx.insert(renderOutputsTable)
        .values({
          jobId: updated.render_output.job_id,
          projectId: updated.id,
          videoUrl: updated.render_output.video_url,
          localPath: updated.render_output.local_path,
          resolution: updated.render_output.resolution,
          fps: updated.render_output.fps,
          durationSeconds: updated.render_output.duration_seconds,
          sizeBytes: updated.render_output.size_bytes,
          renderedAt: updated.render_output.rendered_at,
        })
        .onConflictDoUpdate({
          target: renderOutputsTable.jobId,
          set: {
            videoUrl: updated.render_output.video_url,
            localPath: updated.render_output.local_path,
            sizeBytes: updated.render_output.size_bytes,
            renderedAt: updated.render_output.rendered_at,
          },
        })
        .run();
    }
  });

  return updated;
}

export async function deleteProject(id: string): Promise<boolean> {
  const safeId = sanitizeId(id);
  const db = getDb();
  const res = db.delete(projectsTable).where(eq(projectsTable.id, safeId)).run();
  await fs.rm(getProjectMediaDir(safeId), { recursive: true, force: true });
  return res.changes > 0;
}
