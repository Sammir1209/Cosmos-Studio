import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT, ProsodyOptions } from 'msedge-tts';
import { normalizeSpeechMp3, probeAudioFile } from '@/lib/media/audio-probe';
import { resolveLatamVoiceId } from '@/lib/providers/latam-voices';
import { getProjectMediaDir, sanitizeId } from '@/lib/storage/project-store';
import type { AudioTrack, WordTiming } from '@/lib/types/studio';

export { LATAM_NEURAL_VOICES, resolveLatamVoiceId, type LatamVoiceOption } from '@/lib/providers/latam-voices';

export interface SynthesizeLatamVoiceInput {
  projectId: string;
  segmentId: string;
  speakerLabel: string;
  text: string;
  voiceId?: string;
  rate?: string;
  offsetSeconds?: number;
}

export interface SynthesizeLatamVoiceResult {
  track: AudioTrack;
  wordTimings: WordTiming[];
}

interface EdgeMetadataItem {
  Type?: string;
  Data?: {
    Offset?: number;
    Duration?: number;
    text?: {
      Text?: string;
    };
  };
}

/**
 * Normaliza timestamps palabra-por-palabra asegurando orden monótono y acotado a [0, durationSeconds].
 */
export function normalizeWordTimings(
  timings: WordTiming[],
  durationSeconds: number
): WordTiming[] {
  const maxDur = Math.max(0.2, durationSeconds);
  const cleaned: WordTiming[] = [];

  for (const item of timings) {
    const word = item.word.trim();
    if (!word) continue;
    const rawStart = Number.isFinite(item.start) ? item.start : 0;
    const rawEnd = Number.isFinite(item.end) ? item.end : rawStart + 0.18;
    const prevEnd = cleaned.length > 0 ? cleaned[cleaned.length - 1].end : 0;
    const start = Number(Math.max(prevEnd, Math.min(maxDur - 0.04, rawStart)).toFixed(3));
    const end = Number(Math.max(start + 0.04, Math.min(maxDur, rawEnd)).toFixed(3));
    cleaned.push({ word, start, end });
  }

  return cleaned;
}

/**
 * Sintetiza una narración con voces neuronales latinoamericanas naturales (sin coste de API),
 * captura las marcas exactas palabra-por-palabra (WordBoundary) y normaliza a MP3 CBR 48kHz
 * para reproducción fluida a 60 FPS sin trabas.
 */
export async function synthesizeLatamVoice(
  input: SynthesizeLatamVoiceInput
): Promise<SynthesizeLatamVoiceResult> {
  const cleanText = input.text.trim();
  if (!cleanText) {
    throw new Error('El segmento no tiene texto para generar voz IA.');
  }

  const chosenVoice = resolveLatamVoiceId(input.voiceId);
  const safeProjectId = sanitizeId(input.projectId);
  const audioDir = path.join(getProjectMediaDir(safeProjectId), 'audio');
  await fs.mkdir(audioDir, { recursive: true });

  const trackId = `tts-${crypto.randomUUID().slice(0, 8)}`;
  const rawPath = path.join(audioDir, `${trackId}.raw.mp3`);
  const fileName = `${trackId}.mp3`;
  const localPath = path.join(audioDir, fileName);

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15000, synthesisTimeoutMs: 60000 });
  const rawMetadataItems: EdgeMetadataItem[] = [];

  try {
    await tts.setMetadata(chosenVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: true,
      sentenceBoundaryEnabled: false,
    });

    const prosody = new ProsodyOptions();
    if (input.rate && /^[+-]?\d+%$/.test(input.rate.trim())) {
      prosody.rate = input.rate.trim();
    } else {
      prosody.rate = '-4%';
    }

    const { audioStream, metadataStream } = tts.toStream(cleanText, prosody);

    if (metadataStream) {
      metadataStream.on('data', (chunk: Buffer | string) => {
        try {
          const parsed = JSON.parse(chunk.toString()) as { Metadata?: EdgeMetadataItem[] };
          if (Array.isArray(parsed.Metadata)) {
            rawMetadataItems.push(...parsed.Metadata);
          }
        } catch {
          // Ignore malformed chunk
        }
      });
    }

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const audioBuffer = Buffer.concat(chunks);
    if (audioBuffer.length < 256) {
      throw new Error('El motor de voz neuronal devolvió un audio vacío.');
    }

    await fs.writeFile(rawPath, audioBuffer);
  } finally {
    tts.close();
  }

  try {
    await normalizeSpeechMp3(rawPath, localPath);
  } finally {
    await fs.rm(rawPath, { force: true });
  }

  const stat = await fs.stat(localPath);
  const probe = await probeAudioFile(localPath);

  const rawWordTimings: WordTiming[] = [];
  for (const item of rawMetadataItems) {
    if (item.Type !== 'WordBoundary' || !item.Data) continue;
    const word = item.Data.text?.Text?.trim();
    if (!word) continue;
    const startSec = (item.Data.Offset ?? 0) / 10_000_000;
    const durSec = Math.max(0.06, (item.Data.Duration ?? 1800000) / 10_000_000);
    rawWordTimings.push({
      word,
      start: startSec,
      end: startSec + durSec,
    });
  }

  const wordTimings = normalizeWordTimings(rawWordTimings, probe.durationSeconds);

  return {
    track: {
      id: trackId,
      speaker_label: input.speakerLabel,
      file_name: `${sanitizeId(input.segmentId)}-${chosenVoice}.mp3`,
      media_url: `/api/media/${safeProjectId}/audio/${fileName}`,
      local_path: localPath,
      mime_type: 'audio/mpeg',
      size_bytes: stat.size,
      duration_seconds: probe.durationSeconds,
      volume: 1,
      offset_seconds: input.offsetSeconds ?? 0,
      waveform_peaks: probe.waveformPeaks,
      uploaded_at: new Date().toISOString(),
    },
    wordTimings,
  };
}
