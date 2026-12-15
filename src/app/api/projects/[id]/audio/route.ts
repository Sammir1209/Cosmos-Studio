import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { probeAudioFile } from '@/lib/media/audio-probe';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import type { AudioTrack } from '@/lib/types/studio';

const ALLOWED_AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.aac', '.flac']);
const MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProject(id);
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const speakerLabel = String(formData.get('speaker_label') || 'Narrador 1').trim();
    const offsetSeconds = Math.max(0, Number(formData.get('offset_seconds') || 0));

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Archivo de audio requerido' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'El archivo debe pesar entre 1 byte y 100 MB' },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase() || '.mp3';
    if (!ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `Formato de audio no soportado: ${ext}` },
        { status: 400 }
      );
    }

    const audioDir = path.join(getProjectMediaDir(project.id), 'audio');
    await fs.mkdir(audioDir, { recursive: true });

    const trackId = `track-${crypto.randomUUID().slice(0, 8)}`;
    const safeFileName = `${trackId}${ext}`;
    const localPath = path.join(audioDir, safeFileName);

    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(localPath, Buffer.from(arrayBuffer));

    const probe = await probeAudioFile(localPath);

    const newTrack: AudioTrack = {
      id: trackId,
      speaker_label: speakerLabel,
      file_name: file.name,
      media_url: `/api/media/${project.id}/audio/${safeFileName}`,
      local_path: localPath,
      mime_type: file.type || 'audio/mpeg',
      size_bytes: file.size,
      duration_seconds: probe.durationSeconds,
      volume: 1,
      offset_seconds: Number.isFinite(offsetSeconds) ? offsetSeconds : 0,
      waveform_peaks: probe.waveformPeaks,
      uploaded_at: new Date().toISOString(),
    };

    const saved = await saveProject({
      ...project,
      phase: project.phase === 'draft' ? 'audio_imported' : project.phase,
      audio_tracks: [...project.audio_tracks, newTrack],
    });

    return NextResponse.json({ track: newTrack, project: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al subir audio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
