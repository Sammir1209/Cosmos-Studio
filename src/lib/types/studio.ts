import { z } from 'zod';

export const VideoResolutionSchema = z.enum(['1920x1080', '1280x720', '1080x1920']);
export type VideoResolution = z.infer<typeof VideoResolutionSchema>;

export const VideoFormatSchema = z.enum(['landscape-16-9', 'portrait-9-16', 'square-1-1']);
export type VideoFormat = z.infer<typeof VideoFormatSchema>;

export const TransitionTypeSchema = z.enum(['fade', 'crossfade', 'zoom', 'slide', 'none']);
export type TransitionType = z.infer<typeof TransitionTypeSchema>;

export const SceneStatusSchema = z.enum(['pending', 'generating_visual', 'ready', 'error']);
export type SceneStatus = z.infer<typeof SceneStatusSchema>;

export const ProjectPhaseSchema = z.enum([
  'draft',
  'audio_imported',
  'transcribed',
  'directed',
  'visuals_ready',
  'rendered',
]);
export type ProjectPhase = z.infer<typeof ProjectPhaseSchema>;

export const AudioTrackSchema = z.object({
  id: z.string(),
  speaker_label: z.string().min(1),
  file_name: z.string(),
  media_url: z.string(),
  local_path: z.string(),
  mime_type: z.string(),
  size_bytes: z.number().nonnegative(),
  duration_seconds: z.number().nonnegative(),
  volume: z.number().min(0).max(2).default(1),
  offset_seconds: z.number().min(0).default(0),
  waveform_peaks: z.array(z.number().min(0).max(1)).default([]),
  uploaded_at: z.string(),
});
export type AudioTrack = z.infer<typeof AudioTrackSchema>;

export const WordTimingSchema = z.object({
  word: z.string(),
  start: z.number().min(0),
  end: z.number().min(0),
});
export type WordTiming = z.infer<typeof WordTimingSchema>;

export const TranscriptSegmentSchema = z.object({
  id: z.string(),
  track_id: z.string(),
  speaker: z.string(),
  start_time: z.number().min(0),
  end_time: z.number().min(0),
  text: z.string(),
  pause_after_seconds: z.number().min(0).default(0),
  section_type: z
    .enum(['introduction', 'development', 'scientific_explanation', 'conclusion'])
    .optional(),
  word_timings: z.array(WordTimingSchema).optional(),
});
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const AnimationPresetSchema = z.enum([
  'night_walk_city',
  'observatory_question',
  'planet_conjunction',
  'supernova_daylight',
  'comet_chronicle',
  'stellar_fusion',
  'quantum_photons',
  'stellar_fusion_quantum',
  'cosmic_wonder_vs_ads',
  'family_reflection',
  'science_diagram',
]);
export type AnimationPreset = z.infer<typeof AnimationPresetSchema>;

export const VisualBeatSchema = z.object({
  id: z.string(),
  label: z.string(),
  subtitle: z.string().default(''),
  curious_fact: z.string().optional(),
  kind: z
    .enum([
      'walk',
      'observatory',
      'conjunction',
      'supernova',
      'comet',
      'fusion',
      'quantum',
      'wonder_ads',
      'family',
      'diagram',
    ])
    .default('diagram'),
  start_ratio: z.number().min(0).max(1).default(0),
  end_ratio: z.number().min(0).max(1).default(1),
});
export type VisualBeat = z.infer<typeof VisualBeatSchema>;

export const VisualEntitySchema = z.object({
  label: z.string(),
  kind: z.enum(['planet', 'star', 'person', 'atom', 'comet', 'card', 'circle']).default('circle'),
  color: z.string().default('#38BDF8'),
  sublabel: z.string().optional(),
});
export type VisualEntity = z.infer<typeof VisualEntitySchema>;

export const SceneVisualSpecSchema = z.object({
  preset: AnimationPresetSchema.default('science_diagram'),
  backdrop: z.enum(['deep-cosmos', 'warm-night', 'nebula-violet', 'solar-core']).default('deep-cosmos'),
  accent_color: z.string().default('#8B5CF6'),
  beats: z.array(VisualBeatSchema).default([]),
  entities: z.array(VisualEntitySchema).default([]),
});
export type SceneVisualSpec = z.infer<typeof SceneVisualSpecSchema>;

export const StoryboardSceneSchema = z.object({
  scene_id: z.string(),
  scene_number: z.number().int().positive(),
  title: z.string().min(1),
  start_time: z.number().min(0),
  end_time: z.number().min(0),
  duration: z.number().positive(),
  narration_text: z.string(),
  speaker: z.string(),
  visual_description: z.string(),
  image_prompt: z.string(),
  motion_prompt: z.string(),
  on_screen_text: z.string(),
  transition: TransitionTypeSchema,
  audio_segment_reference: z.string(),
  image_url: z.string().nullable().default(null),
  status: SceneStatusSchema.default('pending'),
  visual_spec: SceneVisualSpecSchema.optional(),
});
export type StoryboardScene = z.infer<typeof StoryboardSceneSchema>;

export const RenderOutputSchema = z.object({
  job_id: z.string(),
  video_url: z.string(),
  local_path: z.string(),
  resolution: VideoResolutionSchema,
  fps: z.number().int().positive(),
  duration_seconds: z.number().positive(),
  size_bytes: z.number().nonnegative(),
  rendered_at: z.string(),
});
export type RenderOutput = z.infer<typeof RenderOutputSchema>;

export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  description: z.string(),
  target_duration_seconds: z.number().positive().default(180),
  language: z.string().default('es'),
  narrator_count: z.number().int().min(1).max(6).default(2),
  resolution: VideoResolutionSchema.default('1920x1080'),
  format: VideoFormatSchema.default('landscape-16-9'),
  fps: z.number().int().default(60),
  phase: ProjectPhaseSchema.default('draft'),
  audio_tracks: z.array(AudioTrackSchema).default([]),
  transcript: z.array(TranscriptSegmentSchema).default([]),
  storyboard: z.array(StoryboardSceneSchema).default([]),
  render_output: RenderOutputSchema.nullable().default(null),
  created_at: z.string(),
  updated_at: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectInputSchema = z.object({
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  description: z.string().default(''),
  target_duration_seconds: z.number().min(10).max(3600).default(180),
  language: z.string().min(2).default('es'),
  narrator_count: z.number().int().min(1).max(6).default(2),
  resolution: VideoResolutionSchema.default('1920x1080'),
  format: VideoFormatSchema.default('landscape-16-9'),
  fps: z.number().int().min(24).max(120).default(60),
});
export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

export type JobType =
  | 'story'
  | 'transcribe'
  | 'align'
  | 'sync'
  | 'tts'
  | 'direct'
  | 'visuals'
  | 'render';
export type JobState = 'queued' | 'running' | 'completed' | 'failed';

export const StoryStyleSchema = z.enum([
  'documentary',
  'curiosities',
  'storytelling',
  'educational',
  'debate',
]);
export type StoryStyle = z.infer<typeof StoryStyleSchema>;

export interface JobRecord {
  id: string;
  project_id: string;
  type: JobType;
  state: JobState;
  progress: number; // 0-100
  message: string;
  logs: string[];
  error?: string;
  result?: unknown;
  created_at: string;
  updated_at: string;
}

export interface ProviderHealth {
  gemini: { configured: boolean; model: string; capabilities: string[] };
  openai: { configured: boolean; capabilities: string[] };
  supabase: { configured: boolean; mode: 'supabase' | 'local' };
  ffmpeg: { available: boolean; source: string };
}
