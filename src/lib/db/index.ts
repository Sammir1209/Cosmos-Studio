import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzleNodeSqlite, type NodeSQLiteDatabase } from './node-sqlite';
import * as schema from './schema';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_ROOT, 'cosmos.db');

declare global {
  var __cosmosDb: NodeSQLiteDatabase<typeof schema> | undefined;
  var __cosmosSqlite: DatabaseSync | undefined;
}

function initializeTables(sqlite: DatabaseSync): void {
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      target_duration_seconds INTEGER NOT NULL DEFAULT 180,
      language TEXT NOT NULL DEFAULT 'es',
      narrator_count INTEGER NOT NULL DEFAULT 2,
      resolution TEXT NOT NULL DEFAULT '1920x1080',
      format TEXT NOT NULL DEFAULT 'landscape-16-9',
      fps INTEGER NOT NULL DEFAULT 30,
      phase TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audio_tracks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      speaker_label TEXT NOT NULL,
      file_name TEXT NOT NULL,
      media_url TEXT NOT NULL,
      local_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      duration_seconds REAL NOT NULL,
      volume REAL NOT NULL DEFAULT 1,
      offset_seconds REAL NOT NULL DEFAULT 0,
      waveform_peaks_json TEXT NOT NULL DEFAULT '[]',
      uploaded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audio_tracks_project ON audio_tracks(project_id);

    CREATE TABLE IF NOT EXISTS transcript_segments (
      uid TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      track_id TEXT NOT NULL,
      speaker TEXT NOT NULL,
      start_time REAL NOT NULL,
      end_time REAL NOT NULL,
      text TEXT NOT NULL,
      pause_after_seconds REAL NOT NULL DEFAULT 0,
      section_type TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_transcript_project ON transcript_segments(project_id);

    CREATE TABLE IF NOT EXISTS storyboard_scenes (
      uid TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      scene_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      start_time REAL NOT NULL,
      end_time REAL NOT NULL,
      duration REAL NOT NULL,
      narration_text TEXT NOT NULL,
      speaker TEXT NOT NULL,
      visual_description TEXT NOT NULL,
      image_prompt TEXT NOT NULL,
      motion_prompt TEXT NOT NULL,
      on_screen_text TEXT NOT NULL,
      transition TEXT NOT NULL DEFAULT 'crossfade',
      audio_segment_reference TEXT NOT NULL,
      image_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      visual_spec_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_storyboard_project ON storyboard_scenes(project_id);

    CREATE TABLE IF NOT EXISTS render_outputs (
      job_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      video_url TEXT NOT NULL,
      local_path TEXT NOT NULL,
      resolution TEXT NOT NULL,
      fps INTEGER NOT NULL,
      duration_seconds REAL NOT NULL,
      size_bytes INTEGER NOT NULL,
      rendered_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_renders_project ON render_outputs(project_id);

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      state TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL,
      logs_json TEXT NOT NULL DEFAULT '[]',
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_project ON jobs(project_id);
  `);

  const columns = sqlite
    .prepare('PRAGMA table_info(storyboard_scenes)')
    .all() as Array<{ name: string }>;
  if (!columns.some((col) => col.name === 'visual_spec_json')) {
    sqlite.exec('ALTER TABLE storyboard_scenes ADD COLUMN visual_spec_json TEXT;');
  }

  const transcriptCols = sqlite
    .prepare('PRAGMA table_info(transcript_segments)')
    .all() as Array<{ name: string }>;
  if (!transcriptCols.some((col) => col.name === 'word_timings_json')) {
    sqlite.exec('ALTER TABLE transcript_segments ADD COLUMN word_timings_json TEXT;');
  }

  const versionRow = sqlite.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  if ((versionRow?.user_version ?? 0) < 2) {
    sqlite.exec('UPDATE projects SET fps = 60 WHERE fps = 30;');
    sqlite.exec('PRAGMA user_version = 2;');
  }
}

export function getDb(): NodeSQLiteDatabase<typeof schema> {
  if (globalThis.__cosmosDb) {
    return globalThis.__cosmosDb;
  }

  fs.mkdirSync(DATA_ROOT, { recursive: true });
  const sqlite = new DatabaseSync(DB_PATH);
  initializeTables(sqlite);

  const db = drizzleNodeSqlite(sqlite, { schema });
  globalThis.__cosmosSqlite = sqlite;
  globalThis.__cosmosDb = db;
  return db;
}

export function getDbPath(): string {
  return DB_PATH;
}
