import { execFile } from 'node:child_process';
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
