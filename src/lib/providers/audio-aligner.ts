import fs from 'node:fs/promises';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { probeAudioFile } from '@/lib/media/audio-probe';
import { callGeminiWithFallback, getTextFallbackModels } from '@/lib/providers/gemini-client';
import type { AudioTrack, TranscriptSegment } from '@/lib/types/studio';

export const AlignedCutSchema = z.object({
  segment_id: z.string().nullable().optional(),
  speaker: z.string().min(1),
  audio_start: z.number().min(0),
  audio_end: z.number().min(0),
  spoken_text: z.string().min(1),
  pause_after_seconds: z.number().min(0).default(0.4),
  section_type: z
    .enum(['introduction', 'development', 'scientific_explanation', 'conclusion'])
    .optional(),
});

export type AlignedCut = z.infer<typeof AlignedCutSchema>;

const AlignResponseSchema = z.object({
  cuts: z.array(AlignedCutSchema),
});

/**
 * Valida, acota al rango real del audio y ordena los cortes propuestos por la IA.
 */
export function normalizeAlignedCuts(
  cuts: AlignedCut[],
  totalDurationSeconds: number
): AlignedCut[] {
  const maxDur = Math.max(0.5, totalDurationSeconds);
  const valid: AlignedCut[] = [];

  for (const cut of cuts) {
    const start = Math.max(0, Math.min(maxDur - 0.35, Number(cut.audio_start.toFixed(2))));
    const end = Math.min(maxDur, Number(cut.audio_end.toFixed(2)));
    if (end - start < 0.35) continue;

    valid.push({
      ...cut,
      audio_start: start,
      audio_end: end,
      spoken_text: cut.spoken_text.trim(),
      pause_after_seconds: Math.max(0, Number((cut.pause_after_seconds ?? 0.4).toFixed(2))),
    });
  }

  return valid.sort((a, b) => a.audio_start - b.audio_start);
}

export interface AudioAlignInput {
  track: AudioTrack;
  language: string;
  existingSegments: TranscriptSegment[];
  scope?: 'track_speaker' | 'all_segments';
}

export class GeminiAudioAligner {
  public readonly name = 'gemini-audio-aligner';

  async analyzeCuts(input: AudioAlignInput): Promise<AlignedCut[]> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Falta GEMINI_API_KEY. Configúrala en .env.local para usar el corte inteligente con IA.'
      );
    }

    const probe = await probeAudioFile(input.track.local_path);
    const totalDuration = input.track.duration_seconds || probe.durationSeconds;

    const candidateSegments =
      input.scope === 'track_speaker' && input.existingSegments.length > 0
        ? (() => {
            const normalizedLabel = input.track.speaker_label.trim().toLowerCase();
            const matching = input.existingSegments.filter((s) =>
              s.speaker.trim().toLowerCase().includes(normalizedLabel) ||
              normalizedLabel.includes(s.speaker.trim().toLowerCase())
            );
            return matching.length > 0 ? matching : input.existingSegments;
          })()
        : input.existingSegments;

    const audioBytes = await fs.readFile(input.track.local_path);
    const base64Audio = audioBytes.toString('base64');

    const ai = new GoogleGenAI({ apiKey });

    const prompt =
      candidateSegments.length > 0
        ? `Analiza esta grabación continua de voz (duración total aproximada: ${totalDuration} segundos, idioma "${input.language}", etiqueta de pista "${input.track.speaker_label}").

El proyecto ya tiene estas narraciones / escenas esperadas:
${candidateSegments
  .map(
    (seg) =>
      `- segment_id: "${seg.id}" | speaker: "${seg.speaker}" | sección: "${seg.section_type ?? 'development'}" | texto esperado: "${seg.text}"`
  )
  .join('\n')}

Instrucciones estrictas para cortar el audio:
1. Escucha todo el archivo de principio a fin e identifica exactamente en qué segundos (audio_start -> audio_end) se pronuncia cada narración de la lista.
2. Si este archivo pertenece solo a un narrador y solo contiene algunas de las narraciones de la lista, devuelve ÚNICAMENTE los cuts que realmente aparecen en el audio (no inventes ni fuerces los que no están).
3. Si el hablante se equivocó, hizo pausas largas o repitió una toma, selecciona únicamente la toma válida limpia y omite las tomas fallidas o silencios muertos.
4. Devuelve en spoken_text el texto literal pronunciado en esa toma (respetando términos científicos e hipótesis astronómicas como explicaciones posibles, sin inventar palabras).
5. Asegúrate de que 0 <= audio_start < audio_end <= ${totalDuration}.`
        : `Transcribe y segmenta esta grabación continua de voz (duración total: ${totalDuration} segundos, idioma "${input.language}", hablante por defecto "${input.track.speaker_label}").

Instrucciones estrictas:
1. Divide la grabación en segmentos narrativos claros (cambiando de segmento cuando cambia de hablante o de idea/escena).
2. Devuelve marcas temporales exactas (audio_start -> audio_end en segundos dentro de este archivo), dejando fuera silencios muertos largos o tomas fallidas repetidas.
3. Deja segment_id en null, indica el speaker, spoken_text literal sin inventar contenido, pause_after_seconds y section_type.`;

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
                { text: prompt },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                cuts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      segment_id: { type: Type.STRING, nullable: true },
                      speaker: { type: Type.STRING },
                      audio_start: { type: Type.NUMBER },
                      audio_end: { type: Type.NUMBER },
                      spoken_text: { type: Type.STRING },
                      pause_after_seconds: { type: Type.NUMBER },
                      section_type: {
                        type: Type.STRING,
                        enum: [
                          'introduction',
                          'development',
                          'scientific_explanation',
                          'conclusion',
                        ],
                      },
                    },
                    required: ['speaker', 'audio_start', 'audio_end', 'spoken_text'],
                  },
                },
              },
              required: ['cuts'],
            },
          },
        }),
    });

    const rawText = response.text ?? '{"cuts":[]}';
    const parsed = AlignResponseSchema.parse(JSON.parse(rawText));
    return normalizeAlignedCuts(parsed.cuts, totalDuration);
  }
}
