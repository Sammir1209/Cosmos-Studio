import { describe, expect, it } from 'vitest';
import { createJob, getJob, updateJob } from '@/lib/jobs/job-manager';
import { clampSliceRanges } from '@/lib/media/audio-probe';
import {
  detectAudioOverlaps,
  getProjectSpeakerNames,
  resolveSequentialOffsets,
  syncProjectTimeline,
} from '@/lib/media/timeline-sync';
import { normalizeAlignedCuts } from '@/lib/providers/audio-aligner';
import {
  extractGeminiErrorInfo,
  formatGeminiFriendlyError,
} from '@/lib/providers/gemini-client';
import {
  getTrackAiVoiceOption,
  LATAM_NEURAL_VOICES,
  resolveLatamVoiceId,
} from '@/lib/providers/latam-voices';
import { createEstrellaDeBelenSeed, ESTRELLA_DE_BELEN_PROJECT_ID } from '@/lib/seed/estrella-de-belen';
import {
  computeTransitionTimeline,
  computeWeightedWordTimings,
  resolveActiveWordState,
  resolveVisualSpec,
} from '@/remotion/transition-utils';
import { bundleRemotionProject } from '@/lib/video/remotion-renderer';
import {
  deleteProject,
  ensureSeedProject,
  getProject,
  listProjects,
  resolveSafeMediaPath,
  sanitizeId,
  saveProject,
} from '@/lib/storage/project-store';
import { ProjectSchema, StoryStyleSchema } from '@/lib/types/studio';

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

  it('syncs transcript, audio offsets, and storyboard durations from real audio lengths', () => {
    const seed = createEstrellaDeBelenSeed();
    const now = new Date().toISOString();

    const synced = syncProjectTimeline({
      ...seed,
      audio_tracks: [
        {
          id: 'track-seg-1',
          speaker_label: 'Narrador 1',
          file_name: 'seg1.mp3',
          media_url: '/api/media/demo/audio/seg1.mp3',
          local_path: 'data/media/demo/audio/seg1.mp3',
          mime_type: 'audio/mpeg',
          size_bytes: 12000,
          duration_seconds: 18.5,
          volume: 1,
          offset_seconds: 0,
          waveform_peaks: [0.5],
          uploaded_at: now,
        },
        {
          id: 'track-seg-2',
          speaker_label: 'Narrador 2',
          file_name: 'seg2.mp3',
          media_url: '/api/media/demo/audio/seg2.mp3',
          local_path: 'data/media/demo/audio/seg2.mp3',
          mime_type: 'audio/mpeg',
          size_bytes: 9000,
          duration_seconds: 12.0,
          volume: 1,
          offset_seconds: 0,
          waveform_peaks: [0.5],
          uploaded_at: now,
        },
      ],
      transcript: seed.transcript.map((seg, i) =>
        i === 0
          ? { ...seg, track_id: 'track-seg-1', pause_after_seconds: 0.5 }
          : i === 1
            ? { ...seg, track_id: 'track-seg-2', pause_after_seconds: 0.5 }
            : seg
      ),
    });

    expect(synced.transcript[0].start_time).toBe(0);
    expect(synced.transcript[0].end_time).toBe(18.5);
    expect(synced.transcript[1].start_time).toBe(19);
    expect(synced.transcript[1].end_time).toBe(31);
    expect(synced.audio_tracks[1].offset_seconds).toBe(19);
    expect(synced.storyboard[0].start_time).toBe(0);
    expect(synced.storyboard[0].end_time).toBe(31.5);
    expect(synced.storyboard[1].start_time).toBe(31.5);
  });

  it('normalizes and sorts AI-aligned audio cuts within total duration', () => {
    const cuts = normalizeAlignedCuts(
      [
        {
          segment_id: 'seg-2',
          speaker: 'Narrador 2',
          audio_start: 16,
          audio_end: 45,
          spoken_text: 'Segunda parte',
          pause_after_seconds: 0.5,
        },
        {
          segment_id: 'invalid-short',
          speaker: 'Narrador 1',
          audio_start: 5,
          audio_end: 5.1,
          spoken_text: 'Ruido',
          pause_after_seconds: 0,
        },
        {
          segment_id: 'seg-1',
          speaker: 'Narrador 1',
          audio_start: -1,
          audio_end: 14.2,
          spoken_text: '  Primera parte  ',
          pause_after_seconds: 0.4,
        },
      ],
      30
    );

    expect(cuts).toHaveLength(2);
    expect(cuts[0].segment_id).toBe('seg-1');
    expect(cuts[0].audio_start).toBe(0);
    expect(cuts[0].spoken_text).toBe('Primera parte');
    expect(cuts[1].segment_id).toBe('seg-2');
    expect(cuts[1].audio_end).toBe(30);
  });

  it('classifies Gemini 503 UNAVAILABLE and 429 FreeTier limit:0 errors cleanly', () => {
    const err503 = new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
    );
    const info503 = extractGeminiErrorInfo(err503);
    expect(info503.isUnavailable).toBe(true);
    expect(info503.isZeroFreeTierQuota).toBe(false);
    expect(formatGeminiFriendlyError(err503, 'text')).toContain('503');

    const err429 = new Error(
      '{"error":{"code":429,"message":"You exceeded your current quota... limit: 0, model: gemini-2.5-flash-preview-image ... Free Tier","status":"RESOURCE_EXHAUSTED"}}'
    );
    const info429 = extractGeminiErrorInfo(err429);
    expect(info429.isRateLimit).toBe(true);
    expect(info429.isZeroFreeTierQuota).toBe(true);
    expect(formatGeminiFriendlyError(err429, 'image')).toContain('Free Tier con cuota 0');
  });

  it('keeps exact audio sync when compensating TransitionSeries overlap frames', () => {
    const seed = createEstrellaDeBelenSeed();
    const { items, totalDurationFrames } = computeTransitionTimeline(seed.storyboard, 30);

    expect(items).toHaveLength(4);
    expect(totalDurationFrames).toBe(180 * 30);
    expect(items[0].startFrame).toBe(0);
    expect(items[1].startFrame).toBe(30 * 30);
    expect(items[2].startFrame).toBe(75 * 30);
    expect(items[3].startFrame).toBe(130 * 30);
    expect(items[3].transitionAfterFrames).toBe(0);
    expect(resolveVisualSpec(seed.storyboard[1]).preset).toBe('planet_conjunction');
  });

  it('prevents fast-speech slice boundary invasion and detects/fixes audio overlaps', () => {
    const clamped = clampSliceRanges(
      [
        { startSeconds: 0.02, endSeconds: 10.0, suffix: 'a' },
        { startSeconds: 10.04, endSeconds: 20.0, suffix: 'b' },
      ],
      25,
      0.08
    );
    expect(clamped[0].endSeconds).toBeLessThanOrEqual(clamped[1].startSeconds);

    const now = new Date().toISOString();
    const overlapping = [
      {
        id: 't1',
        speaker_label: 'Narrador 1',
        file_name: 'a.mp3',
        media_url: '/a.mp3',
        local_path: 'a.mp3',
        mime_type: 'audio/mpeg',
        size_bytes: 100,
        duration_seconds: 12,
        volume: 1,
        offset_seconds: 0,
        waveform_peaks: [],
        uploaded_at: now,
      },
      {
        id: 't2',
        speaker_label: 'Narrador 2',
        file_name: 'b.mp3',
        media_url: '/b.mp3',
        local_path: 'b.mp3',
        mime_type: 'audio/mpeg',
        size_bytes: 100,
        duration_seconds: 10,
        volume: 1,
        offset_seconds: 5,
        waveform_peaks: [],
        uploaded_at: now,
      },
    ];
    expect(detectAudioOverlaps(overlapping)).toHaveLength(1);
    const fixed = resolveSequentialOffsets(overlapping, 0.5);
    expect(detectAudioOverlaps(fixed)).toHaveLength(0);
    expect(fixed[1].offset_seconds).toBe(12.5);
  });

  it('selects unique non-repeating presets across individual scenes and syncs speaker names', () => {
    const seed = createEstrellaDeBelenSeed();

    const obs = resolveVisualSpec({
      ...seed.storyboard[0],
      visual_spec: undefined,
      title: '¿Qué fenómeno inspiró el relato?',
      narration_text: '¿Qué fenómeno astronómico pudo haber inspirado ese relato? La astronomía moderna explora varias explicaciones posibles.',
      visual_description: 'Observatorio astronómico.',
    });
    expect(obs.preset).toBe('observatory_question');

    const supernovaOnly = resolveVisualSpec({
      ...seed.storyboard[1],
      visual_spec: undefined,
      title: 'Hipótesis de Supernova',
      narration_text: 'Otra posibilidad es una supernova o nova brillante.',
      visual_description: 'Estallido de estrella masiva.',
    });
    expect(supernovaOnly.preset).toBe('supernova_daylight');
    expect(supernovaOnly.beats[0].kind).toBe('supernova');

    const cometOnly = resolveVisualSpec({
      ...seed.storyboard[1],
      visual_spec: undefined,
      title: 'Hipótesis del Cometa',
      narration_text: 'También se ha propuesto un cometa con coma y cola luminosa.',
      visual_description: 'Cometa viajando por el cielo.',
    });
    expect(cometOnly.preset).toBe('comet_chronicle');

    const fusionOnly = resolveVisualSpec({
      ...seed.storyboard[2],
      visual_spec: undefined,
      title: 'Fusión Estelar',
      narration_text: 'En su núcleo, núcleos de hidrógeno se fusionan para formar helio.',
      visual_description: 'Interior estelar.',
    });
    expect(fusionOnly.preset).toBe('stellar_fusion');

    const quantumOnly = resolveVisualSpec({
      ...seed.storyboard[2],
      visual_spec: undefined,
      title: 'Fotones Cuánticos',
      narration_text: 'Los electrones emiten fotones según E = h por f.',
      visual_description: 'Salto de electrón en órbita.',
    });
    expect(quantumOnly.preset).toBe('quantum_photons');
    expect(quantumOnly.beats[0].kind).toBe('quantum');

    const wonderVsAds = resolveVisualSpec({
      ...seed.storyboard[3],
      visual_spec: undefined,
      title: 'Asombro vs Consumismo',
      narration_text: 'Nos invita a mirar el cielo con asombro frente a las compras impulsivas y la saturación publicitaria.',
      visual_description: 'Publicidad eclipsada.',
    });
    expect(wonderVsAds.preset).toBe('cosmic_wonder_vs_ads');

    // Speaker name sync across transcript, audio tracks, and storyboard
    const renamed = syncProjectTimeline({
      ...seed,
      transcript: seed.transcript.map((seg, i) =>
        i === 0 ? { ...seg, speaker: 'Danilo' } : i === 1 ? { ...seg, speaker: 'Samuel' } : seg
      ),
    });
    expect(renamed.storyboard[0].speaker).toBe('Danilo & Samuel');
    expect(getProjectSpeakerNames(renamed.transcript, renamed.audio_tracks).slice(0, 2)).toEqual([
      'Danilo',
      'Samuel',
    ]);
  });

  it('resolves natural Latin American neural voices with safe fallbacks and identifies track source', () => {
    expect(LATAM_NEURAL_VOICES.length).toBeGreaterThanOrEqual(12);
    expect(resolveLatamVoiceId('es-CO-SalomeNeural', 1)).toBe('es-CO-SalomeNeural');
    expect(resolveLatamVoiceId('invalid-voice', 0)).toBe('es-PE-AlexNeural');
    expect(resolveLatamVoiceId(undefined, 1)).toBe('es-MX-JorgeNeural');

    expect(
      getTrackAiVoiceOption({ id: 'tts-1234', file_name: 'seg-1-es-PE-AlexNeural.mp3' })?.id
    ).toBe('es-PE-AlexNeural');
    expect(
      getTrackAiVoiceOption({ id: 'track-abcd', file_name: 'grabacion-danilo.mp3' })
    ).toBeNull();
    expect(StoryStyleSchema.parse('curiosities')).toBe('curiosities');
  });

  it('aligns word-level subtitles accurately via word_timings, persists them, and bundles Remotion without alias errors', async () => {
    const exactState = resolveActiveWordState(
      'Hola mundo cósmico',
      4,
      2.3,
      [
        { word: 'Hola', start: 0.1, end: 0.6 },
        { word: 'mundo', start: 2.0, end: 2.6 },
        { word: 'cósmico', start: 2.8, end: 3.6 },
      ]
    );
    expect(exactState.activeWordIdx).toBe(1);
    expect(exactState.wordLocalProgress).toBeCloseTo(0.5, 2);

    const weighted = computeWeightedWordTimings('Uno electrodinámica.', 3);
    expect(weighted).toHaveLength(2);
    expect(weighted[1].end - weighted[1].start).toBeGreaterThan(weighted[0].end - weighted[0].start);

    const seed = createEstrellaDeBelenSeed();
    expect(seed.fps).toBe(60);

    const serveUrl = await bundleRemotionProject();
    expect(typeof serveUrl).toBe('string');
    expect(serveUrl.length).toBeGreaterThan(0);
  }, 60000);
});
