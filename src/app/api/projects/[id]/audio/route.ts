import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { convertAudioToMp3, probeAudioFile } from '@/lib/media/audio-probe';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import type { AudioTrack } from '@/lib/types/studio';

const ALLOWED_AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.aac', '.flac']);
const CONVERT_TO_MP3_EXTENSIONS = new Set(['.webm', '.ogg']);
const MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB

async function removeTrackFileIfUnused(projectId: string, localPath: string): Promise<void> {
  const projectAudioDir = path.resolve(getProjectMediaDir(projectId), 'audio');
  const resolved = path.resolve(localPath);
  const rel = path.relative(projectAudioDir, resolved);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
    await fs.rm(resolved, { force: true });
  }
}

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
    const segmentId = String(formData.get('segment_id') || '').trim();
    const targetSegment = segmentId
      ? project.transcript.find((seg) => seg.id === segmentId)
      : undefined;

    if (segmentId && !targetSegment) {
      return NextResponse.json({ error: 'Segmento de narración no encontrado' }, { status: 404 });
    }

    const speakerLabel = String(
      formData.get('speaker_label') || targetSegment?.speaker || 'Narrador 1'
    ).trim();
    const rawOffset = Number(formData.get('offset_seconds') ?? targetSegment?.start_time ?? 0);
    const lastTrackEnd = project.audio_tracks.reduce(
      (max, t) => Math.max(max, (t.offset_seconds ?? 0) + t.duration_seconds),
      0
    );
    const offsetSeconds =
      !targetSegment && rawOffset === 0 && project.audio_tracks.length > 0
        ? Number((lastTrackEnd + 0.4).toFixed(2))
        : Math.max(0, rawOffset);

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Archivo de audio requerido' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'El archivo debe pesar entre 1 byte y 100 MB' },
        { status: 400 }
      );
    }

    const rawExt = path.extname(file.name).toLowerCase() || '.mp3';
    if (!ALLOWED_AUDIO_EXTENSIONS.has(rawExt)) {
      return NextResponse.json(
        { error: `Formato de audio no soportado: ${rawExt}` },
        { status: 400 }
      );
    }

    const audioDir = path.join(getProjectMediaDir(project.id), 'audio');
    await fs.mkdir(audioDir, { recursive: true });

    const trackId = `track-${crypto.randomUUID().slice(0, 8)}`;
    const rawFileName = `${trackId}${rawExt}`;
    const rawLocalPath = path.join(audioDir, rawFileName);

    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(rawLocalPath, Buffer.from(arrayBuffer));

    let finalFileName = rawFileName;
    let finalLocalPath = rawLocalPath;
    let finalMimeType = file.type || 'audio/mpeg';
    let finalSizeBytes = file.size;

    if (CONVERT_TO_MP3_EXTENSIONS.has(rawExt)) {
      finalFileName = `${trackId}.mp3`;
      finalLocalPath = path.join(audioDir, finalFileName);
      await convertAudioToMp3(rawLocalPath, finalLocalPath);
      await fs.rm(rawLocalPath, { force: true });
      const mp3Stat = await fs.stat(finalLocalPath);
      finalMimeType = 'audio/mpeg';
      finalSizeBytes = mp3Stat.size;
    }

    const probe = await probeAudioFile(finalLocalPath);

    const newTrack: AudioTrack = {
      id: trackId,
      speaker_label: speakerLabel,
      file_name: file.name.replace(/\.(webm|ogg)$/i, '.mp3'),
      media_url: `/api/media/${project.id}/audio/${finalFileName}`,
      local_path: finalLocalPath,
      mime_type: finalMimeType,
      size_bytes: finalSizeBytes,
      duration_seconds: probe.durationSeconds,
      volume: 1,
      offset_seconds: Number.isFinite(offsetSeconds) ? offsetSeconds : 0,
      waveform_peaks: probe.waveformPeaks,
      uploaded_at: new Date().toISOString(),
    };

    let nextTracks = [...project.audio_tracks, newTrack];
    let nextTranscript = [...project.transcript];

    if (targetSegment) {
      const prevTrackId = targetSegment.track_id;
      nextTranscript = project.transcript.map((seg) =>
        seg.id === targetSegment.id
          ? { ...seg, track_id: newTrack.id, speaker: speakerLabel, word_timings: undefined }
          : seg
      );

      const stillReferenced = nextTranscript.some((seg) => seg.track_id === prevTrackId);
      if (!stillReferenced) {
        const prevTrack = project.audio_tracks.find((t) => t.id === prevTrackId);
        if (prevTrack) {
          await removeTrackFileIfUnused(project.id, prevTrack.local_path);
          nextTracks = nextTracks.filter((t) => t.id !== prevTrackId);
        }
      }
    }

    const synced = syncProjectTimeline({
      ...project,
      phase: project.phase === 'draft' ? 'audio_imported' : project.phase,
      audio_tracks: nextTracks,
      transcript: nextTranscript,
    });

    const saved = await saveProject(synced);
    return NextResponse.json({ track: newTrack, project: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al subir audio';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProject(id);
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    }

    const url = new URL(req.url);
    const scope = url.searchParams.get('scope')?.trim();

    if (scope === 'ai_tts') {
      const aiTracks = project.audio_tracks.filter(
        (t) => t.id.startsWith('tts-') || /-es-[A-Z]{2}-[A-Za-z]+Neural\.mp3$/i.test(t.file_name)
      );
      const aiTrackIds = new Set(aiTracks.map((t) => t.id));
      for (const track of aiTracks) {
        await removeTrackFileIfUnused(project.id, track.local_path);
      }

      const remainingTracks = project.audio_tracks.filter((t) => !aiTrackIds.has(t.id));
      const updatedTranscript = project.transcript.map((seg) =>
        aiTrackIds.has(seg.track_id)
          ? { ...seg, track_id: `${seg.id}-unassigned`, word_timings: undefined }
          : seg
      );

      const synced = syncProjectTimeline({
        ...project,
        audio_tracks: remainingTracks,
        transcript: updatedTranscript,
      });
      const saved = await saveProject(synced);
      return NextResponse.json({ project: saved, removedCount: aiTracks.length });
    }

    const trackId = url.searchParams.get('trackId')?.trim();
    if (!trackId) {
      return NextResponse.json({ error: 'Falta trackId' }, { status: 400 });
    }

    const track = project.audio_tracks.find((t) => t.id === trackId);
    if (!track) {
      return NextResponse.json({ error: 'Pista de audio no encontrada' }, { status: 404 });
    }

    await removeTrackFileIfUnused(project.id, track.local_path);

    const remainingTracks = project.audio_tracks.filter((t) => t.id !== trackId);
    const updatedTranscript = project.transcript.map((seg) =>
      seg.track_id === trackId ? { ...seg, track_id: `${seg.id}-unassigned` } : seg
    );

    const synced = syncProjectTimeline({
      ...project,
      audio_tracks: remainingTracks,
      transcript: updatedTranscript,
    });

    const saved = await saveProject(synced);
    return NextResponse.json({ project: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al eliminar pista';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
