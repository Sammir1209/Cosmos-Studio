import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const projectsTable = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  targetDurationSeconds: integer('target_duration_seconds').notNull().default(180),
  language: text('language').notNull().default('es'),
  narratorCount: integer('narrator_count').notNull().default(2),
  resolution: text('resolution').notNull().default('1920x1080'),
  format: text('format').notNull().default('landscape-16-9'),
  fps: integer('fps').notNull().default(60),
  phase: text('phase').notNull().default('draft'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const audioTracksTable = sqliteTable(
  'audio_tracks',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    speakerLabel: text('speaker_label').notNull(),
    fileName: text('file_name').notNull(),
    mediaUrl: text('media_url').notNull(),
    localPath: text('local_path').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    durationSeconds: real('duration_seconds').notNull(),
    volume: real('volume').notNull().default(1),
    offsetSeconds: real('offset_seconds').notNull().default(0),
    waveformPeaksJson: text('waveform_peaks_json').notNull().default('[]'),
    uploadedAt: text('uploaded_at').notNull(),
  },
  (t) => [index('idx_audio_tracks_project').on(t.projectId)]
);

export const transcriptSegmentsTable = sqliteTable(
  'transcript_segments',
  {
    uid: text('uid').primaryKey(),
    id: text('id').notNull(),
    projectId: text('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    trackId: text('track_id').notNull(),
    speaker: text('speaker').notNull(),
    startTime: real('start_time').notNull(),
    endTime: real('end_time').notNull(),
    text: text('text').notNull(),
    pauseAfterSeconds: real('pause_after_seconds').notNull().default(0),
    sectionType: text('section_type'),
    wordTimingsJson: text('word_timings_json'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('idx_transcript_project').on(t.projectId)]
);

export const storyboardScenesTable = sqliteTable(
  'storyboard_scenes',
  {
    uid: text('uid').primaryKey(),
    sceneId: text('scene_id').notNull(),
    projectId: text('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    sceneNumber: integer('scene_number').notNull(),
    title: text('title').notNull(),
    startTime: real('start_time').notNull(),
    endTime: real('end_time').notNull(),
    duration: real('duration').notNull(),
    narrationText: text('narration_text').notNull(),
    speaker: text('speaker').notNull(),
    visualDescription: text('visual_description').notNull(),
    imagePrompt: text('image_prompt').notNull(),
    motionPrompt: text('motion_prompt').notNull(),
    onScreenText: text('on_screen_text').notNull(),
    transition: text('transition').notNull().default('crossfade'),
    audioSegmentReference: text('audio_segment_reference').notNull(),
    imageUrl: text('image_url'),
    status: text('status').notNull().default('pending'),
    visualSpecJson: text('visual_spec_json'),
  },
  (t) => [index('idx_storyboard_project').on(t.projectId)]
);

export const renderOutputsTable = sqliteTable(
  'render_outputs',
  {
    jobId: text('job_id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    videoUrl: text('video_url').notNull(),
    localPath: text('local_path').notNull(),
    resolution: text('resolution').notNull(),
    fps: integer('fps').notNull(),
    durationSeconds: real('duration_seconds').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    renderedAt: text('rendered_at').notNull(),
  },
  (t) => [index('idx_renders_project').on(t.projectId)]
);

export const jobsTable = sqliteTable(
  'jobs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    state: text('state').notNull(),
    progress: integer('progress').notNull().default(0),
    message: text('message').notNull(),
    logsJson: text('logs_json').notNull().default('[]'),
    error: text('error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('idx_jobs_project').on(t.projectId)]
);
