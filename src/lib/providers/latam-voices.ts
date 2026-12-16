export interface LatamVoiceOption {
  id: string;
  label: string;
  country: string;
  gender: 'Hombre' | 'Mujer';
}

export const LATAM_NEURAL_VOICES: LatamVoiceOption[] = [
  { id: 'es-PE-AlexNeural', label: 'Alex · Perú (Cálida)', country: 'Perú', gender: 'Hombre' },
  { id: 'es-PE-CamilaNeural', label: 'Camila · Perú (Clara)', country: 'Perú', gender: 'Mujer' },
  { id: 'es-MX-JorgeNeural', label: 'Jorge · México (Documental)', country: 'México', gender: 'Hombre' },
  { id: 'es-MX-DaliaNeural', label: 'Dalia · México (Natural)', country: 'México', gender: 'Mujer' },
  { id: 'es-CO-GonzaloNeural', label: 'Gonzalo · Colombia (Expresiva)', country: 'Colombia', gender: 'Hombre' },
  { id: 'es-CO-SalomeNeural', label: 'Salomé · Colombia (Suave)', country: 'Colombia', gender: 'Mujer' },
  { id: 'es-AR-TomasNeural', label: 'Tomás · Argentina (Cercana)', country: 'Argentina', gender: 'Hombre' },
  { id: 'es-AR-ElenaNeural', label: 'Elena · Argentina (Natural)', country: 'Argentina', gender: 'Mujer' },
  { id: 'es-CL-LorenzoNeural', label: 'Lorenzo · Chile (Serena)', country: 'Chile', gender: 'Hombre' },
  { id: 'es-CL-CatalinaNeural', label: 'Catalina · Chile (Clara)', country: 'Chile', gender: 'Mujer' },
  { id: 'es-EC-LuisNeural', label: 'Luis · Ecuador (Natural)', country: 'Ecuador', gender: 'Hombre' },
  { id: 'es-EC-AndreaNeural', label: 'Andrea · Ecuador (Natural)', country: 'Ecuador', gender: 'Mujer' },
  { id: 'es-VE-SebastianNeural', label: 'Sebastián · Venezuela (Dinámica)', country: 'Venezuela', gender: 'Hombre' },
  { id: 'es-VE-PaolaNeural', label: 'Paola · Venezuela (Cálida)', country: 'Venezuela', gender: 'Mujer' },
  { id: 'es-BO-MarceloNeural', label: 'Marcelo · Bolivia (Natural)', country: 'Bolivia', gender: 'Hombre' },
  { id: 'es-UY-MateoNeural', label: 'Mateo · Uruguay (Natural)', country: 'Uruguay', gender: 'Hombre' },
];

const VALID_VOICE_IDS = new Set(LATAM_NEURAL_VOICES.map((v) => v.id));

export function resolveLatamVoiceId(voiceId?: string, speakerIndex = 0): string {
  if (voiceId && VALID_VOICE_IDS.has(voiceId)) {
    return voiceId;
  }
  return speakerIndex % 2 === 0 ? 'es-PE-AlexNeural' : 'es-MX-JorgeNeural';
}

export function getTrackAiVoiceOption(
  track?: { id: string; file_name: string } | null
): LatamVoiceOption | null {
  if (!track) return null;
  for (const voice of LATAM_NEURAL_VOICES) {
    if (track.file_name.includes(voice.id)) {
      return voice;
    }
  }
  if (track.id.startsWith('tts-')) {
    return {
      id: 'ai-neural',
      label: 'Voz IA Neuronal',
      country: 'LATAM',
      gender: 'Hombre',
    };
  }
  return null;
}
