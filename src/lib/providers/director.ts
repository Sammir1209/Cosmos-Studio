import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import {
  StoryboardSceneSchema,
  type StoryboardScene,
  type TranscriptSegment,
} from '@/lib/types/studio';

export interface DirectorInput {
  projectName: string;
  projectDescription: string;
  targetDurationSeconds: number;
  language: string;
  transcript: TranscriptSegment[];
}

export interface DirectorProvider {
  name: string;
  generateStoryboard(input: DirectorInput): Promise<StoryboardScene[]>;
}

const DirectorResponseSchema = z.object({
  scenes: z.array(
    StoryboardSceneSchema.omit({ image_url: true, status: true }).extend({
      image_url: z.string().nullable().optional(),
      status: z.enum(['pending', 'generating_visual', 'ready', 'error']).optional(),
    })
  ),
});

export class GeminiDirectorAdapter implements DirectorProvider {
  public readonly name = 'gemini-ai-video-director';

  async generateStoryboard(input: DirectorInput): Promise<StoryboardScene[]> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Falta GEMINI_API_KEY. Configúrala en .env.local para ejecutar el módulo AI Video Director.'
      );
    }

    if (input.transcript.length === 0) {
      throw new Error('No hay segmentos de transcripción para analizar.');
    }

    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

    const transcriptText = input.transcript
      .map(
        (seg) =>
          `[${seg.id}] (${seg.start_time}s -> ${seg.end_time}s) ${seg.speaker}: "${seg.text}"`
      )
      .join('\n');

    const systemInstruction = `Eres el Director Audiovisual IA de Cosmos Studio AI.
Reglas estrictas:
1. Respeta exactamente el orden cronológico de la narración y las marcas temporales originales de las voces.
2. NO inventes frases ni alteres el contenido científico.
3. Si se mencionan hipótesis históricas o astronómicas (por ejemplo sobre la Estrella de Belén), preséntalas siempre como explicaciones posibles y nunca como hechos históricos demostrados.
4. Genera prompts de imagen (image_prompt) en inglés detallados, coherentes entre escenas, sin texto incrustado ("no text") y científicamente rigurosos.
5. Asegúrate de que start_time y end_time cubran la duración de los segmentos asignados y duration = end_time - start_time.`;

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Proyecto: ${input.projectName}
Descripción: ${input.projectDescription}
Duración objetivo: ${input.targetDurationSeconds} segundos
Idioma: ${input.language}

Transcripción con marcas temporales:
${transcriptText}

Genera un storyboard estructurado agrupando los segmentos en escenas claras (ej. Introducción, Desarrollo/Hipótesis, Explicación Científica, Reflexión/Conclusión).`,
            },
          ],
        },
      ],
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  scene_id: { type: Type.STRING },
                  scene_number: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  start_time: { type: Type.NUMBER },
                  end_time: { type: Type.NUMBER },
                  duration: { type: Type.NUMBER },
                  narration_text: { type: Type.STRING },
                  speaker: { type: Type.STRING },
                  visual_description: { type: Type.STRING },
                  image_prompt: { type: Type.STRING },
                  motion_prompt: { type: Type.STRING },
                  on_screen_text: { type: Type.STRING },
                  transition: {
                    type: Type.STRING,
                    enum: ['fade', 'crossfade', 'zoom', 'slide', 'none'],
                  },
                  audio_segment_reference: { type: Type.STRING },
                },
                required: [
                  'scene_id',
                  'scene_number',
                  'title',
                  'start_time',
                  'end_time',
                  'duration',
                  'narration_text',
                  'speaker',
                  'visual_description',
                  'image_prompt',
                  'motion_prompt',
                  'on_screen_text',
                  'transition',
                  'audio_segment_reference',
                ],
              },
            },
          },
          required: ['scenes'],
        },
      },
    });

    const rawText = response.text ?? '{"scenes":[]}';
    const parsed = DirectorResponseSchema.parse(JSON.parse(rawText));

    return parsed.scenes.map((scene, idx) => ({
      ...scene,
      scene_id: scene.scene_id || `scene-${idx + 1}`,
      scene_number: scene.scene_number || idx + 1,
      duration: Math.max(1, Number((scene.end_time - scene.start_time).toFixed(2)) || scene.duration),
      image_url: null,
      status: 'pending' as const,
    }));
  }
}

export function getDirectorProvider(): DirectorProvider {
  return new GeminiDirectorAdapter();
}
