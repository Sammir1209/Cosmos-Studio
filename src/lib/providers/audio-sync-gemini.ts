import fs from 'node:fs/promises';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { probeAudioFile } from '@/lib/media/audio-probe';
import { callGeminiWithFallback, getTextFallbackModels } from '@/lib/providers/gemini-client';
import { normalizeWordTimings } from '@/lib/providers/latam-tts';
import { computeWeightedWordTimings } from '@/remotion/transition-utils';
import type {
  AudioTrack,
  Project,
  StoryboardScene,
  TranscriptSegment,
  WordTiming,
} from '@/lib/types/studio';

const GeminiWordSyncSchema = z.object({
  word_timings: z.array(
    z.object({
      word: z.string(),
      start: z.number().min(0),
      end: z.number().min(0),
    })
  ),
});

const GeminiBeatSyncSchema = z.object({
  beats: z.array(
    z.object({
      id: z.string(),
      start_ratio: z.number().min(0).max(1),
      end_ratio: z.number().min(0).max(1),
    })
  ),
});

/**
 * Usa Gemini Audio para obtener timestamps palabra-por-palabra reales de grabaciones humanas
 * y alinea los sub-momentos (beats) de cada escena con el discurso hablado.
 */
export async function syncSegmentWithGeminiAudio(input: {
  segment: TranscriptSegment;
  track: AudioTrack;
  language: string;
}): Promise<WordTiming[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Falta GEMINI_API_KEY. Configúrala en .env.local para sincronizar voces con Gemini.'
    );
  }

  const probe = await probeAudioFile(input.track.local_path);
  const duration = input.track.duration_seconds || probe.durationSeconds;
  const audioBytes = await fs.readFile(input.track.local_path);
  const base64Audio = audioBytes.toString('base64');

  const ai = new GoogleGenAI({ apiKey });
  const wordsList = input.segment.text.trim().split(/\s+/).filter(Boolean);

  const { result: response } = await callGeminiWithFallback({
    models: getTextFallbackModels(),
    purpose: 'audio',
    run: (model) =>
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: input.track.mime_type || 'audio/mpeg',
                  data: base64Audio,
                },
              },
              {
                text: `Escucha este audio de ${duration}s en idioma "${input.language}" del locutor "${input.segment.speaker}".
Debes devolver exactamente las marcas temporales (en segundos, desde 0.00 hasta ${duration}) para cada palabra del texto:
"${input.segment.text}"

Reglas estrictas:
1. Detecta silencios iniciales, pausas de respiración y cambios de velocidad reales en la voz.
2. Devuelve una entrada por cada palabra en orden secuencial (${wordsList.length} palabras).
3. Cada "start" y "end" debe reflejar el momento exacto en que se pronuncia la palabra dentro de [0, ${duration}].`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              word_timings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    word: { type: Type.STRING },
                    start: { type: Type.NUMBER },
                    end: { type: Type.NUMBER },
                  },
                  required: ['word', 'start', 'end'],
                },
              },
            },
            required: ['word_timings'],
          },
        },
      }),
  });

  const raw = response.text ?? '{"word_timings":[]}';
  const parsed = GeminiWordSyncSchema.parse(JSON.parse(raw));
  const normalized = normalizeWordTimings(parsed.word_timings, duration);
  return normalized.length > 0
    ? normalized
    : computeWeightedWordTimings(input.segment.text, duration);
}

/**
 * Recalibra los ratios start_ratio / end_ratio de los beats de una escena usando
 * los timestamps reales palabra-por-palabra de sus segmentos narrados.
 */
export async function alignSceneBeatsWithGemini(input: {
  scene: StoryboardScene;
  sceneSegments: TranscriptSegment[];
}): Promise<StoryboardScene> {
  if (!input.scene.visual_spec || input.scene.visual_spec.beats.length <= 1) {
    return input.scene;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return input.scene;

  const beatsSummary = input.scene.visual_spec.beats
    .map((b) => `- ${b.id}: "${b.label}" (${b.subtitle})`)
    .join('\n');

  const sceneDur = Math.max(1, input.scene.end_time - input.scene.start_time);
  const wordsPreview = input.sceneSegments
    .map((seg) => {
      const relOffset = seg.start_time - input.scene.start_time;
      if (seg.word_timings && seg.word_timings.length > 0) {
        return seg.word_timings
          .map(
            (w) =>
              `${w.word}@${Math.max(0, Math.min(1, (relOffset + w.start) / sceneDur)).toFixed(2)}`
          )
          .join(' ');
      }
      return `[${Math.max(0, relOffset / sceneDur).toFixed(2)}..${Math.min(1, (seg.end_time - input.scene.start_time) / sceneDur).toFixed(2)}] ${seg.text}`;
    })
    .join('\n');

  const ai = new GoogleGenAI({ apiKey });
  const { result: response } = await callGeminiWithFallback({
    models: getTextFallbackModels(),
    purpose: 'text',
    run: (model) =>
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Ajusta el tiempo exacto en que entra cada animación ("beats") de la escena "${input.scene.title}" (duración ${sceneDur}s).
Beats a sincronizar (start_ratio y end_ratio en rango [0, 1] cubriendo de 0 a 1 en orden cronológico sin huecos):
${beatsSummary}

Discurso hablado con fracción de tiempo exacta (palabra@ratio):
${wordsPreview}

Devuelve los mismos id de beat con start_ratio y end_ratio calibrados al instante en que la voz menciona cada tema.`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              beats: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    start_ratio: { type: Type.NUMBER },
                    end_ratio: { type: Type.NUMBER },
                  },
                  required: ['id', 'start_ratio', 'end_ratio'],
                },
              },
            },
            required: ['beats'],
          },
        },
      }),
  });

  const parsed = GeminiBeatSyncSchema.parse(JSON.parse(response.text ?? '{"beats":[]}'));
  if (parsed.beats.length === 0) return input.scene;

  const beatById = new Map(parsed.beats.map((b) => [b.id, b]));
  const updatedBeats = input.scene.visual_spec.beats.map((orig, idx, arr) => {
    const match = beatById.get(orig.id);
    if (!match) return orig;
    const startRatio =
      idx === 0 ? 0 : Math.max(0, Math.min(0.95, Number(match.start_ratio.toFixed(3))));
    const endRatio =
      idx === arr.length - 1
        ? 1
        : Math.max(startRatio + 0.05, Math.min(1, Number(match.end_ratio.toFixed(3))));
    return {
      ...orig,
      start_ratio: startRatio,
      end_ratio: endRatio,
    };
  });

  return {
    ...input.scene,
    visual_spec: {
      ...input.scene.visual_spec,
      beats: updatedBeats,
    },
  };
}

export async function runFullGeminiAudioAndAnimationSync(
  project: Project,
  opts: { forceAll?: boolean; onProgress?: (pct: number, message: string) => void } = {}
): Promise<{
  transcript: TranscriptSegment[];
  storyboard: StoryboardScene[];
  syncedSegmentsCount: number;
  syncedScenesCount: number;
}> {
  const trackById = new Map(project.audio_tracks.map((t) => [t.id, t]));
  const nextTranscript: TranscriptSegment[] = [];
  let syncedSegmentsCount = 0;

  const candidates = project.transcript.filter((seg) => {
    const tr = trackById.get(seg.track_id);
    if (!tr) return false;
    return opts.forceAll || !seg.word_timings || seg.word_timings.length === 0;
  });

  let processed = 0;
  for (const seg of project.transcript) {
    const tr = trackById.get(seg.track_id);
    const shouldSync =
      Boolean(tr) && (opts.forceAll || !seg.word_timings || seg.word_timings.length === 0);

    if (shouldSync && tr) {
      processed++;
      const pct = Math.round((processed / Math.max(1, candidates.length)) * 65);
      opts.onProgress?.(
        pct,
        `Sincronizando palabra por palabra con Gemini (${processed}/${candidates.length}): ${seg.speaker}...`
      );
      const timings = await syncSegmentWithGeminiAudio({
        segment: seg,
        track: tr,
        language: project.language,
      });
      nextTranscript.push({ ...seg, word_timings: timings });
      syncedSegmentsCount++;
    } else {
      nextTranscript.push(seg);
    }
  }

  let syncedScenesCount = 0;
  const nextStoryboard: StoryboardScene[] = [];
  for (let i = 0; i < project.storyboard.length; i++) {
    const sc = project.storyboard[i];
    if (sc.visual_spec && sc.visual_spec.beats.length > 1) {
      opts.onProgress?.(
        Math.round(68 + ((i + 1) / Math.max(1, project.storyboard.length)) * 28),
        `Ajustando animaciones de Escena ${sc.scene_number} con la narración real...`
      );
      const refs = new Set(
        sc.audio_segment_reference
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
      );
      const sceneSegs = nextTranscript.filter(
        (s) =>
          refs.has(s.id) ||
          (s.start_time < sc.end_time && s.end_time > sc.start_time)
      );
      const updatedScene = await alignSceneBeatsWithGemini({ scene: sc, sceneSegments: sceneSegs });
      nextStoryboard.push(updatedScene);
      syncedScenesCount++;
    } else {
      nextStoryboard.push(sc);
    }
  }

  return {
    transcript: nextTranscript,
    storyboard: nextStoryboard,
    syncedSegmentsCount,
    syncedScenesCount,
  };
}
