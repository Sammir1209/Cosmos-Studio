import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { callGeminiWithFallback, getTextFallbackModels } from '@/lib/providers/gemini-client';
import type { StoryStyle, TranscriptSegment } from '@/lib/types/studio';

export interface StoryGeneratorInput {
  topic: string;
  projectName: string;
  projectDescription?: string;
  targetDurationSeconds: number;
  language: string;
  speakerNames: string[];
  style: StoryStyle;
  includeFarewell?: boolean;
}

export interface GeneratedStoryResult {
  refinedTitle: string;
  refinedDescription: string;
  segments: TranscriptSegment[];
}

const RawStorySegmentSchema = z.object({
  speaker: z.string().min(1),
  text: z.string().min(3),
  estimated_seconds: z.number().min(3).max(90),
  pause_after_seconds: z.number().min(0).max(3).default(0.4),
  section_type: z
    .enum(['introduction', 'development', 'scientific_explanation', 'conclusion'])
    .default('development'),
});

const RawStoryResponseSchema = z.object({
  refined_title: z.string().min(2),
  refined_description: z.string().min(4),
  segments: z.array(RawStorySegmentSchema).min(3).max(24),
});

const STYLE_INSTRUCTIONS: Record<StoryStyle, string> = {
  documentary:
    'Tono de documental científico riguroso pero cercano (estilo Cosmos / Veritasium en español latino). Explica mecanismos con claridad y cita hipótesis posibles sin exagerar.',
  curiosities:
    'Tono ágil de curiosidades atrapantes para YouTube. Abre con un gancho fuerte y alterna preguntas entre narradores con datos sorprendentes verificables.',
  storytelling:
    'Tono narrativo cinematográfico que cuenta una historia atrapante con contexto histórico o humano, manteniendo precisión conceptual.',
  educational:
    'Tono didáctico paso a paso, ideal para aprender desde cero usando analogías visuales claras y ejemplos concretos.',
  debate:
    'Diálogo dinámico de preguntas y respuestas entre los narradores, contrastando puntos de vista o hipótesis antes de llegar a una síntesis.',
};

/**
 * Diseña una historia completa multi-narrador usando Gemini API con marcas temporales
 * listas para grabar voz propia o sintetizar voces IA latinoamericanas.
 */
export async function generateStoryWithGemini(
  input: StoryGeneratorInput
): Promise<GeneratedStoryResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Falta GEMINI_API_KEY. Configúrala en .env.local para diseñar historias nuevas con Gemini.'
    );
  }

  const cleanSpeakers = input.speakerNames
    .map((s) => s.trim())
    .filter(Boolean);
  const speakers = cleanSpeakers.length > 0 ? cleanSpeakers : ['Narrador 1', 'Narrador 2'];
  const includeFarewell = input.includeFarewell !== false;

  const minSegments = Math.max(4, Math.min(14, Math.round(input.targetDurationSeconds / 18)));
  const maxSegments = Math.max(minSegments + 2, Math.min(18, Math.round(input.targetDurationSeconds / 11)));

  const ai = new GoogleGenAI({ apiKey });

  const farewellRule =
    includeFarewell && speakers.length >= 2
      ? `Los últimos 2 segmentos ("conclusion") DEBEN ser una despedida cálida compartida entre ${speakers[0]} y ${speakers[1]} agradeciendo explícitamente a la audiencia e invitándola a seguir explorando el tema.`
      : includeFarewell
        ? `El último segmento ("conclusion") debe cerrar con una reflexión memorable y agradecimiento de ${speakers[0]}.`
        : 'Cierra con una conclusión sólida del tema.';

  const systemInstruction = `Eres Guionista Principal y Divulgador Audiovisual de Cosmos Studio AI.
Tu misión es escribir un guion completo multi-narrador listo para grabarse en voz humana o sintetizarse con voces neuronales latinoamericanas.

Reglas estrictas:
1. Idioma del guion: ${input.language === 'en' ? 'Inglés' : input.language === 'pt' ? 'Portugués' : 'Español latinoamericano natural (sin modismos forzados ni lenguaje robótico)'}.
2. Estilo narrativo: ${STYLE_INSTRUCTIONS[input.style]}
3. Usa EXCLUSIVAMENTE estos nombres de hablantes en el campo "speaker": ${speakers.map((s) => `"${s}"`).join(', ')}. Alterna turnos de forma natural para que la historia se sienta viva.
4. Genera entre ${minSegments} y ${maxSegments} segmentos cronológicos cuya suma de "estimated_seconds" se acerque a ${input.targetDurationSeconds} segundos (habla natural ~135-150 palabras por minuto).
5. Estructura clara en "section_type":
   - "introduction": gancho inicial y planteamiento de la pregunta o historia.
   - "development": contexto, antecedentes o casos clave.
   - "scientific_explanation": explicación profunda, datos curiosos concretos y rigor factual (las hipótesis abiertas se presentan como posibles explicaciones, nunca como certezas absolutas).
   - "conclusion": síntesis final y despedida.
6. ${farewellRule}
7. Cada segmento debe tener texto limpio listo para leer en voz alta (sin acotaciones entre corchetes como [música] o [pausa], ni emojis).`;

  const prompt = `Proyecto: ${input.projectName}
Tema o historia solicitada: ${input.topic}
${input.projectDescription ? `Contexto adicional: ${input.projectDescription}` : ''}
Duración objetivo total: ${input.targetDurationSeconds} segundos
Narradores participantes (${speakers.length}): ${speakers.join(', ')}

Diseña el título refinado, una breve descripción y el guion segmentado completo.`;

  const { result: response } = await callGeminiWithFallback({
    models: getTextFallbackModels(),
    purpose: 'text',
    run: (model) =>
      ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              refined_title: { type: Type.STRING },
              refined_description: { type: Type.STRING },
              segments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                    estimated_seconds: { type: Type.NUMBER },
                    pause_after_seconds: { type: Type.NUMBER },
                    section_type: {
                      type: Type.STRING,
                      enum: ['introduction', 'development', 'scientific_explanation', 'conclusion'],
                    },
                  },
                  required: [
                    'speaker',
                    'text',
                    'estimated_seconds',
                    'pause_after_seconds',
                    'section_type',
                  ],
                },
              },
            },
            required: ['refined_title', 'refined_description', 'segments'],
          },
        },
      }),
  });

  const rawText = response.text ?? '{}';
  const parsed = RawStoryResponseSchema.parse(JSON.parse(rawText));

  const speakerMap = new Map(speakers.map((s) => [s.toLowerCase(), s]));
  const totalEstimated = parsed.segments.reduce((acc, s) => acc + s.estimated_seconds, 0);
  const scaleFactor =
    totalEstimated > 0
      ? Math.max(0.65, Math.min(1.5, input.targetDurationSeconds / totalEstimated))
      : 1;

  let cursor = 0;
  const segments: TranscriptSegment[] = parsed.segments.map((seg, idx) => {
    const matchedSpeaker =
      speakerMap.get(seg.speaker.trim().toLowerCase()) ?? speakers[idx % speakers.length];
    const dur = Math.max(4, Number((seg.estimated_seconds * scaleFactor).toFixed(2)));
    const pause = Math.max(0.2, Math.min(1.5, Number((seg.pause_after_seconds ?? 0.4).toFixed(2))));
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number((startTime + dur).toFixed(2));
    cursor = Number((endTime + pause).toFixed(2));

    const isConclusionFarewell =
      idx >= parsed.segments.length - 2 && seg.section_type === 'conclusion';
    const idPrefix = isConclusionFarewell ? 'seg-farewell' : 'seg-story';

    return {
      id: `${idPrefix}-${idx + 1}-${Date.now().toString(36)}`,
      track_id: `unassigned-${idx + 1}`,
      speaker: matchedSpeaker,
      start_time: startTime,
      end_time: endTime,
      text: seg.text.trim(),
      pause_after_seconds: idx === parsed.segments.length - 1 ? 0 : pause,
      section_type: seg.section_type,
    };
  });

  return {
    refinedTitle: parsed.refined_title.trim(),
    refinedDescription: parsed.refined_description.trim(),
    segments,
  };
}
