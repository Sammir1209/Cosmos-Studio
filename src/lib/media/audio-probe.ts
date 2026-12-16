import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

const execFileAsync = promisify(execFile);

export interface AudioProbeResult {
  durationSeconds: number;
  waveformPeaks: number[];
}

/**
 * Obtiene la duración real y genera 80 picos normalizados de waveform usando ffprobe + ffmpeg.
 */
export async function probeAudioFile(filePath: string): Promise<AudioProbeResult> {
  let durationSeconds = 30;

  try {
    const probeBin = ffprobeStatic.path;
    const { stdout } = await execFileAsync(probeBin, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const parsed = parseFloat(stdout.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      durationSeconds = Number(parsed.toFixed(2));
    }
  } catch {
    // Fallback if ffprobe cannot inspect format
  }

  const waveformPeaks = await extractWaveformPeaks(filePath, 80);
  return { durationSeconds, waveformPeaks };
}

async function extractWaveformPeaks(filePath: string, sampleCount: number): Promise<number[]> {
  if (!ffmpegPath) {
    return Array.from({ length: sampleCount }, (_, i) =>
      Number((0.25 + 0.5 * Math.abs(Math.sin(i * 0.35))).toFixed(2))
    );
  }

  try {
    const { stdout } = await execFileAsync(
      ffmpegPath,
      ['-i', filePath, '-ac', '1', '-ar', '800', '-f', 's16le', '-'],
      { encoding: 'buffer', maxBuffer: 10 * 1024 * 1024 }
    );

    const buf = stdout as unknown as Buffer;
    const totalSamples = Math.floor(buf.length / 2);
    if (totalSamples < sampleCount) {
      return Array.from({ length: sampleCount }, () => 0.35);
    }

    const bucketSize = Math.floor(totalSamples / sampleCount);
    const peaks: number[] = [];

    for (let i = 0; i < sampleCount; i++) {
      let maxAmp = 0;
      const start = i * bucketSize;
      const end = Math.min(totalSamples, start + bucketSize);
      for (let j = start; j < end; j++) {
        const sample = Math.abs(buf.readInt16LE(j * 2)) / 32768;
        if (sample > maxAmp) maxAmp = sample;
      }
      peaks.push(Number(Math.max(0.08, Math.min(1, maxAmp)).toFixed(2)));
    }

    return peaks;
  } catch {
    return Array.from({ length: sampleCount }, (_, i) =>
      Number((0.25 + 0.5 * Math.abs(Math.sin(i * 0.35))).toFixed(2))
    );
  }
}

export interface SpeechClip {
  index: number;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  fileName: string;
  localPath: string;
  sizeBytes: number;
  waveformPeaks: number[];
}

export interface AudioSliceRange {
  startSeconds: number;
  endSeconds: number;
  suffix?: string;
}

/**
 * Convierte grabaciones del navegador (.webm/.ogg) a MP3 estándar (192 kbps)
 * para garantizar duración exacta con ffprobe y compatibilidad total en Gemini y Remotion.
 */
export async function convertAudioToMp3(inputPath: string, outputPath: string): Promise<void> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static no está disponible para convertir el audio.');
  }

  await execFileAsync(ffmpegPath, [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-acodec',
    'libmp3lame',
    '-b:a',
    '192k',
    outputPath,
  ]);
}

/**
 * Normaliza una pista TTS/voz a MP3 CBR 48kHz estandarizando encabezados de búsqueda
 * y recortando únicamente silencio muerto al final sin desplazar t=0.00s.
 */
export async function normalizeSpeechMp3(inputPath: string, outputPath: string): Promise<void> {
  if (!ffmpegPath) {
    await fs.copyFile(inputPath, outputPath);
    return;
  }

  await execFileAsync(ffmpegPath, [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-af',
    'areverse,silenceremove=start_periods=1:start_duration=0.08:start_threshold=-48dB,areverse',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-acodec',
    'libmp3lame',
    '-b:a',
    '192k',
    outputPath,
  ]);
}

async function exportClipsFromRanges(
  inputPath: string,
  outputDir: string,
  baseName: string,
  ranges: AudioSliceRange[]
): Promise<SpeechClip[]> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static no está disponible para recortar el audio.');
  }

  await fs.mkdir(outputDir, { recursive: true });
  const clips: SpeechClip[] = [];

  for (let i = 0; i < ranges.length; i++) {
    const range = ranges[i];
    const start = Math.max(0, Number(range.startSeconds.toFixed(2)));
    const duration = Math.max(0.35, Number((range.endSeconds - start).toFixed(2)));
    const suffix = range.suffix ? `-${range.suffix.replace(/[^a-zA-Z0-9_-]/g, '')}` : `-clip-${i + 1}`;
    const fileName = `${baseName}${suffix}.mp3`;
    const localPath = path.join(outputDir, fileName);

    await execFileAsync(ffmpegPath, [
      '-y',
      '-ss',
      String(start),
      '-t',
      String(duration),
      '-i',
      inputPath,
      '-vn',
      '-acodec',
      'libmp3lame',
      '-b:a',
      '192k',
      localPath,
    ]);

    const stat = await fs.stat(localPath);
    const clipProbe = await probeAudioFile(localPath);
    clips.push({
      index: i + 1,
      startSeconds: start,
      endSeconds: Number((start + clipProbe.durationSeconds).toFixed(2)),
      durationSeconds: clipProbe.durationSeconds,
      fileName,
      localPath,
      sizeBytes: stat.size,
      waveformPeaks: clipProbe.waveformPeaks,
    });
  }

  return clips;
}

/**
 * Ajusta los rangos de corte respetando el punto medio entre frases vecinas
 * para evitar que dos clips invadan sus bordes al hablar rápido.
 */
export function clampSliceRanges(
  ranges: AudioSliceRange[],
  totalDurationSeconds: number,
  paddingSeconds = 0.08
): AudioSliceRange[] {
  const maxDur = Math.max(0.5, totalDurationSeconds);
  const sorted = [...ranges].sort((a, b) => a.startSeconds - b.startSeconds);

  return sorted.map((r, idx) => {
    const prevEnd = idx > 0 ? Math.min(maxDur, sorted[idx - 1].endSeconds) : 0;
    const nextStart =
      idx < sorted.length - 1 ? Math.max(r.endSeconds, sorted[idx + 1].startSeconds) : maxDur;

    const gapBefore = Math.max(0, r.startSeconds - prevEnd);
    const gapAfter = Math.max(0, nextStart - r.endSeconds);
    const leadPad = idx === 0 ? Math.min(paddingSeconds, r.startSeconds) : Math.min(paddingSeconds, gapBefore / 2);
    const tailPad =
      idx === sorted.length - 1
        ? Math.min(paddingSeconds, Math.max(0, maxDur - r.endSeconds))
        : Math.min(paddingSeconds, gapAfter / 2);

    const start = Math.max(
      idx > 0 ? prevEnd : 0,
      Number((r.startSeconds - leadPad).toFixed(2))
    );
    const rawEnd = Math.min(maxDur, Number((r.endSeconds + tailPad).toFixed(2)));
    const end = Math.min(maxDur, Math.max(start + 0.35, rawEnd));

    return {
      startSeconds: start,
      endSeconds: end,
      suffix: r.suffix,
    };
  });
}

/**
 * Recorta un audio continuo en clips independientes según rangos temporales exactos (por ejemplo, de IA).
 */
export async function sliceAudioByRanges(
  inputPath: string,
  outputDir: string,
  baseName: string,
  ranges: AudioSliceRange[],
  paddingSeconds = 0.08
): Promise<SpeechClip[]> {
  const probe = await probeAudioFile(inputPath);
  const normalized = clampSliceRanges(ranges, probe.durationSeconds, paddingSeconds);
  return exportClipsFromRanges(inputPath, outputDir, baseName, normalized);
}

/**
 * Detecta silencios largos en una grabación continua y recorta cada bloque de voz en un archivo MP3 independiente.
 */
export async function splitAudioBySilence(
  inputPath: string,
  outputDir: string,
  baseName: string,
  minSilenceSeconds = 1.8,
  noiseDb = -30
): Promise<SpeechClip[]> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static no está disponible para recortar el audio.');
  }

  await fs.mkdir(outputDir, { recursive: true });
  const probe = await probeAudioFile(inputPath);
  const totalDuration = probe.durationSeconds;

  const res = spawnSync(
    ffmpegPath,
    [
      '-i',
      inputPath,
      '-af',
      `silencedetect=noise=${noiseDb}dB:d=${minSilenceSeconds}`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' }
  );

  const stderr = res.stderr || '';
  const silences: Array<{ start: number; end: number }> = [];
  let currentStart: number | null = null;

  for (const line of stderr.split('\n')) {
    const startMatch = /silence_start:\s*([0-9.]+)/.exec(line);
    if (startMatch) {
      currentStart = parseFloat(startMatch[1]);
      continue;
    }
    const endMatch = /silence_end:\s*([0-9.]+)/.exec(line);
    if (endMatch) {
      const end = parseFloat(endMatch[1]);
      silences.push({ start: currentStart ?? 0, end });
      currentStart = null;
    }
  }
  if (currentStart !== null) {
    silences.push({ start: currentStart, end: totalDuration });
  }

  // Convert silence intervals into speech intervals
  const speechRanges: AudioSliceRange[] = [];
  let cursor = 0;

  for (const s of silences) {
    if (s.start - cursor > 0.6) {
      speechRanges.push({
        startSeconds: Math.max(0, Number((cursor - 0.15).toFixed(2))),
        endSeconds: Math.min(totalDuration, Number((s.start + 0.2).toFixed(2))),
      });
    }
    cursor = Math.max(cursor, s.end);
  }
  if (totalDuration - cursor > 0.6) {
    speechRanges.push({
      startSeconds: Math.max(0, Number((cursor - 0.15).toFixed(2))),
      endSeconds: totalDuration,
    });
  }

  if (speechRanges.length === 0) {
    speechRanges.push({ startSeconds: 0, endSeconds: totalDuration });
  }

  return exportClipsFromRanges(inputPath, outputDir, baseName, speechRanges);
}
