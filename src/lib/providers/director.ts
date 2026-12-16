import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { callGeminiWithFallback, getTextFallbackModels } from '@/lib/providers/gemini-client';
import {
  SceneVisualSpecSchema,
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
      visual_spec: SceneVisualSpecSchema.optional(),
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

    const transcriptText = input.transcript
      .map(
        (seg) =>
          `[${seg.id}] (${seg.start_time}s -> ${seg.end_time}s) ${seg.speaker}: "${seg.text}"`
      )
      .join('\n');

    const systemInstruction = `Eres el Director Audiovisual y de Animación 2D de Cosmos Studio AI.
Reglas estrictas:
1. Respeta exactamente el orden cronológico de la narración y las marcas temporales originales de las voces.
2. NO inventes frases ni alteres el contenido científico o histórico.
3. Si se mencionan hipótesis históricas o científicas abiertas, preséntalas siempre como explicaciones posibles y nunca como hechos demostrados.
4. Para CUALQUIER temática (ciencia, historia, tecnología, biología, espacio, arte, sociedad, curiosidades, etc.), diseña para cada escena un objeto "visual_spec" único para nuestro motor de animación vectorial 2D en Remotion:
   - "preset":
     * Usa "science_diagram" como motor visual universal adaptable para temas nuevos y variados (inteligencia artificial, biología, física, historia, economía, tecnología, medicina, etc.), variando "backdrop" y "accent_color" en cada escena para que ninguna se repita.
     * Solo usa los presets especializados ("night_walk_city", "observatory_question", "planet_conjunction", "supernova_daylight", "comet_chronicle", "stellar_fusion", "quantum_photons", "cosmic_wonder_vs_ads", "family_reflection") cuando el contenido de esa escena trate literalmente de ese fenómeno concreto (caminata nocturna, conjunción planetaria, supernova, cometa, fusión nuclear H→He, fotones cuánticos o unión/despedida). Nunca repitas el mismo preset en escenas seguidas.
   - "backdrop": alterna entre "deep-cosmos", "warm-night", "nebula-violet" y "solar-core" para dar identidad visual única a cada escena.
   - "accent_color": color hex vibrante distinto en cada escena (ej. "#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#F472B6", "#FB923C").
   - "beats": 1 a 3 sub-momentos cronológicos dentro de la escena (con start_ratio y end_ratio entre 0 y 1 cubriendo [0..1] sin huecos, label corto de máximo 55 caracteres, subtitle explicativo de máximo 75 caracteres, y curious_fact con un dato curioso real y llamativo de 1-2 frases). IMPORTANTE: no repitas fenómenos de otras escenas.
   - "entities": 2 a 4 figuras animadas específicas del tema de la escena:
     * kind: elige el ícono visual más representativo ("atom" para moléculas/partículas/tecnología/energía, "planet" para mundos/sistemas/entornos, "star" para ideas centrales/hitos/energía, "comet" para vectores/velocidad/viajes, "person" para protagonistas/humanos/narradores, "card" para métricas/datos/conceptos clave, "circle" para nodos/conceptos).
     * label: etiqueta corta y exacta en español (máx 22 caracteres).
     * sublabel: dato breve opcional (máx 20 caracteres, ej. "100M °C" o "1969").
     * color: hex vibrante contrastante sobre fondo oscuro.
5. Asegúrate de que start_time y end_time cubran exactamente los segmentos asignados y duration = end_time - start_time.`;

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
                  text: `Proyecto: ${input.projectName}
Descripción: ${input.projectDescription}
Duración objetivo: ${input.targetDurationSeconds} segundos
Idioma: ${input.language}

Transcripción con marcas temporales:
${transcriptText}

Genera un storyboard estructurado agrupando los segmentos en escenas claras con su animación vectorial "visual_spec" sincronizada con lo que se narra.`,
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
                      visual_spec: {
                        type: Type.OBJECT,
                        properties: {
                          preset: {
                            type: Type.STRING,
                            enum: [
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
                            ],
                          },
                          backdrop: {
                            type: Type.STRING,
                            enum: ['deep-cosmos', 'warm-night', 'nebula-violet', 'solar-core'],
                          },
                          accent_color: { type: Type.STRING },
                          beats: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                id: { type: Type.STRING },
                                label: { type: Type.STRING },
                                subtitle: { type: Type.STRING },
                                curious_fact: { type: Type.STRING },
                                kind: {
                                  type: Type.STRING,
                                  enum: [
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
                                  ],
                                },
                                start_ratio: { type: Type.NUMBER },
                                end_ratio: { type: Type.NUMBER },
                              },
                              required: ['id', 'label', 'kind', 'start_ratio', 'end_ratio'],
                            },
                          },
                          entities: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                kind: {
                                  type: Type.STRING,
                                  enum: [
                                    'planet',
                                    'star',
                                    'person',
                                    'atom',
                                    'comet',
                                    'card',
                                    'circle',
                                  ],
                                },
                                color: { type: Type.STRING },
                                sublabel: { type: Type.STRING },
                              },
                              required: ['label', 'kind', 'color'],
                            },
                          },
                        },
                        required: ['preset', 'backdrop', 'beats', 'entities'],
                      },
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
                      'visual_spec',
                    ],
                  },
                },
              },
              required: ['scenes'],
            },
          },
        }),
    });

    const rawText = response.text ?? '{"scenes":[]}';
    const parsed = DirectorResponseSchema.parse(JSON.parse(rawText));

    return parsed.scenes.map((scene, idx) => ({
      ...scene,
      scene_id: scene.scene_id || `scene-${idx + 1}`,
      scene_number: scene.scene_number || idx + 1,
      duration: Math.max(
        1,
        Number((scene.end_time - scene.start_time).toFixed(2)) || scene.duration
      ),
      image_url: null,
      status: 'ready' as const,
    }));
  }
}

export function getDirectorProvider(): DirectorProvider {
  return new GeminiDirectorAdapter();
}
