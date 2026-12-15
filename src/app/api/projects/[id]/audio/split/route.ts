import crypto from 'node:crypto';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { splitAudioBySilence } from '@/lib/media/audio-probe';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import type { AudioTrack } from '@/lib/types/studio';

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

    const body = (await req.json()) as {
      trackId?: string;
      minSilenceSeconds?: number;
      replaceOriginal?: boolean;
    };

    const track = project.audio_tracks.find((t) => t.id === body.trackId);
    if (!track) {
      return NextResponse.json({ error: 'Pista de audio no encontrada' }, { status: 404 });
    }

    const audioDir = path.join(getProjectMediaDir(project.id), 'audio');
    const clips = await splitAudioBySilence(
      track.local_path,
      audioDir,
      `${track.id}-${crypto.randomUUID().slice(0, 4)}`,
      body.minSilenceSeconds ?? 1.8
    );

    const newTracks: AudioTrack[] = clips.map((clip) => ({
      id: `${track.id}-part-${clip.index}-${crypto.randomUUID().slice(0, 4)}`,
      speaker_label: `${track.speaker_label} (Turno ${clip.index})`,
      file_name: clip.fileName,
      media_url: `/api/media/${project.id}/audio/${clip.fileName}`,
      local_path: clip.localPath,
      mime_type: 'audio/mpeg',
      size_bytes: clip.sizeBytes,
      duration_seconds: clip.durationSeconds,
      volume: track.volume,
      offset_seconds: clip.startSeconds,
      waveform_peaks: clip.waveformPeaks,
      uploaded_at: new Date().toISOString(),
    }));

    const remainingTracks =
      body.replaceOriginal === false
        ? project.audio_tracks
        : project.audio_tracks.filter((t) => t.id !== track.id);

    const saved = await saveProject({
      ...project,
      audio_tracks: [...remainingTracks, ...newTracks],
    });

    return NextResponse.json({ clipsCount: newTracks.length, project: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al recortar audio por pausas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
