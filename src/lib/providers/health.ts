import type { ProviderHealth } from '@/lib/types/studio';

export function getProviderHealth(): ProviderHealth {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );

  return {
    gemini: {
      configured: geminiConfigured,
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
      capabilities: ['AI Video Director', 'Transcripción + Diarización', 'Generación Visual'],
    },
    openai: {
      configured: openaiConfigured,
      capabilities: ['Whisper Transcripción', 'Generación Visual (gpt-image-1)'],
    },
    supabase: {
      configured: supabaseConfigured,
      mode: supabaseConfigured ? 'supabase' : 'local',
    },
    ffmpeg: {
      available: true,
      source: 'ffmpeg-static + @remotion/renderer',
    },
  };
}
