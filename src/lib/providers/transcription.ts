import fs from 'node:fs/promises';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { callGeminiWithFallback, getTextFallbackModels } from '@/lib/providers/gemini-client';
import type { AudioTrack, TranscriptSegment } from '@/lib/types/studio';

export interface TranscriptionRequest {
  tracks: AudioTrack[];
  language: string;
}

export interface TranscriptionProvider {
  name: string;
  transcribe(request: TranscriptionRequest): Promise<TranscriptSegment[]>;
}

const GeminiTranscriptResponseSchema = z.object({
  segments: z.array(
    z.object({
      start_time: z.number().min(0),
      end_time: z.number().min(0),
      text: z.string(),
      pause_after_seconds: z.number().min(0).default(0),
      section_type: z
        .enum(['introduction', 'development', 'scientific_explanation', 'conclusion'])
        .optional(),
    })
  ),
});

export class GeminiTranscriptionAdapter implements TranscriptionProvider {
  public readonly name = 'gemini-audio';

  async transcribe(request: TranscriptionRequest): Promise<TranscriptSegment[]> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Falta GEMINI_API_KEY. Configúrala en .env.local para transcribir grabaciones de voz con Gemini.'
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const allSegments: TranscriptSegment[] = [];

    for (const track of request.tracks) {
      const audioBytes = await fs.readFile(track.local_path);
      const base64Audio = audioBytes.toString('base64');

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
                      mimeType: track.mime_type || 'audio/mpeg',
                      data: base64Audio,
                    },
                  },
                  {
                    text: `Transcribe fielmente este audio en idioma "${request.language}" del hablante "${track.speaker_label}".
Devuelve los segmentos con marcas temporales exactas (en segundos, considerando offset inicial 0 dentro de este archivo), texto literal sin inventar ni alterar palabras científicas, pausas aproximadas después de cada segmento y el tipo de sección narrativa (introduction, development, scientific_explanation, conclusion).`,
                  },
                ],
              },
            ],
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  segments: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        start_time: { type: Type.NUMBER },
                        end_time: { type: Type.NUMBER },
                        text: { type: Type.STRING },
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
                      required: ['start_time', 'end_time', 'text'],
                    },
                  },
                },
                required: ['segments'],
              },
            },
          }),
      });

      const rawText = response.text ?? '{"segments":[]}';
      const parsed = GeminiTranscriptResponseSchema.parse(JSON.parse(rawText));

      parsed.segments.forEach((seg, idx) => {
        const offset = track.offset_seconds ?? 0;
        allSegments.push({
          id: `seg-${track.id}-${idx + 1}`,
          track_id: track.id,
          speaker: track.speaker_label,
          start_time: Number((seg.start_time + offset).toFixed(2)),
          end_time: Number((seg.end_time + offset).toFixed(2)),
          text: seg.text.trim(),
          pause_after_seconds: seg.pause_after_seconds ?? 0,
          section_type: seg.section_type,
        });
      });
    }

    return allSegments.sort((a, b) => a.start_time - b.start_time);
  }
}

export class WhisperTranscriptionAdapter implements TranscriptionProvider {
  public readonly name = 'openai-whisper';

  async transcribe(request: TranscriptionRequest): Promise<TranscriptSegment[]> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Falta OPENAI_API_KEY. Configúrala en .env.local para usar Whisper.'
      );
    }

    const allSegments: TranscriptSegment[] = [];

    for (const track of request.tracks) {
      const buffer = await fs.readFile(track.local_path);
      const formData = new FormData();
      const blob = new Blob([buffer], { type: track.mime_type || 'audio/mpeg' });
      formData.append('file', blob, track.file_name);
      formData.append('model', 'whisper-1');
      formData.append('language', request.language);
      formData.append('response_format', 'verbose_json');

      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Whisper API error (${res.status}): ${errBody}`);
      }

      const data = (await res.json()) as {
        segments?: Array<{ start: number; end: number; text: string }>;
        text?: string;
      };

      const segments = data.segments ?? [
        { start: 0, end: track.duration_seconds || 10, text: data.text ?? '' },
      ];

      const offset = track.offset_seconds ?? 0;
      segments.forEach((seg, idx) => {
        const nextSeg = segments[idx + 1];
        const pause = nextSeg ? Math.max(0, Number((nextSeg.start - seg.end).toFixed(2))) : 0;
        allSegments.push({
          id: `seg-${track.id}-${idx + 1}`,
          track_id: track.id,
          speaker: track.speaker_label,
          start_time: Number((seg.start + offset).toFixed(2)),
          end_time: Number((seg.end + offset).toFixed(2)),
          text: seg.text.trim(),
          pause_after_seconds: pause,
        });
      });
    }

    return allSegments.sort((a, b) => a.start_time - b.start_time);
  }
}

export function getTranscriptionProvider(preferred?: 'gemini' | 'whisper'): TranscriptionProvider {
  if (preferred === 'whisper' || (!process.env.GEMINI_API_KEY && process.env.OPENAI_API_KEY)) {
    return new WhisperTranscriptionAdapter();
  }
  return new GeminiTranscriptionAdapter();
}
