import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { sliceAudioByRanges } from '@/lib/media/audio-probe';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import { GeminiAudioAligner } from '@/lib/providers/audio-aligner';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import type { AudioTrack, TranscriptSegment } from '@/lib/types/studio';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  const body = (await req.json()) as {
    trackId?: string;
    scope?: 'track_speaker' | 'all_segments';
    removeOriginal?: boolean;
    updateSpokenText?: boolean;
  };

  const track = project.audio_tracks.find((t) => t.id === body.trackId);
  if (!track) {
    return NextResponse.json({ error: 'Pista de audio no encontrada' }, { status: 404 });
  }

  const job = createJob(
    project.id,
    'align',
    `Analizando "${track.file_name}" para corte inteligente con IA...`
  );

  void (async () => {
    try {
      const aligner = new GeminiAudioAligner();
      updateJob(job.id, {
        state: 'running',
        progress: 20,
        message: 'IA escuchando audio y ubicando transcripciones...',
        log: `Alineando pista ${track.id} (${track.speaker_label})`,
      });

      const cuts = await aligner.analyzeCuts({
        track,
        language: project.language,
        existingSegments: project.transcript,
        scope: body.scope ?? 'all_segments',
      });

      if (cuts.length === 0) {
        throw new Error(
          'La IA no detectó fragmentos válidos de voz para cortar en esta pista.'
        );
      }

      updateJob(job.id, {
        state: 'running',
        progress: 60,
        message: `Recortando ${cuts.length} clips independientes con FFmpeg...`,
        log: `Cortes detectados por IA: ${cuts.length}`,
      });

      const audioDir = path.join(getProjectMediaDir(project.id), 'audio');
      const batchId = `${track.id}-${crypto.randomUUID().slice(0, 4)}`;
      const clips = await sliceAudioByRanges(
        track.local_path,
        audioDir,
        batchId,
        cuts.map((c, idx) => ({
          startSeconds: c.audio_start,
          endSeconds: c.audio_end,
          suffix: c.segment_id || `part-${idx + 1}`,
        }))
      );

      updateJob(job.id, {
        state: 'running',
        progress: 85,
        message: 'Vinculando clips al guion y sincronizando escenas...',
      });

      const latest = (await getProject(project.id)) ?? project;
      const newTracks: AudioTrack[] = [];
      let nextTranscript = [...latest.transcript];
      const tracksToRemove = new Set<string>();
      const updateSpokenText = body.updateSpokenText !== false;

      if (body.removeOriginal !== false) {
        tracksToRemove.add(track.id);
      }

      cuts.forEach((cut, idx) => {
        const clip = clips[idx];
        const newTrackId = `${track.id}-cut-${idx + 1}-${crypto.randomUUID().slice(0, 4)}`;
        const matchedSeg = cut.segment_id
          ? nextTranscript.find((s) => s.id === cut.segment_id)
          : undefined;

        const speakerName = matchedSeg?.speaker || cut.speaker || track.speaker_label;
        const newTrack: AudioTrack = {
          id: newTrackId,
          speaker_label: speakerName,
          file_name: clip.fileName,
          media_url: `/api/media/${latest.id}/audio/${clip.fileName}`,
          local_path: clip.localPath,
          mime_type: 'audio/mpeg',
          size_bytes: clip.sizeBytes,
          duration_seconds: clip.durationSeconds,
          volume: track.volume,
          offset_seconds: matchedSeg?.start_time ?? clip.startSeconds,
          waveform_peaks: clip.waveformPeaks,
          uploaded_at: new Date().toISOString(),
        };
        newTracks.push(newTrack);

        if (matchedSeg) {
          if (matchedSeg.track_id !== track.id) {
            const oldTrackUsedElsewhere = nextTranscript.some(
              (s) => s.id !== matchedSeg.id && s.track_id === matchedSeg.track_id
            );
            if (!oldTrackUsedElsewhere) {
              tracksToRemove.add(matchedSeg.track_id);
            }
          }

          nextTranscript = nextTranscript.map((s) =>
            s.id === matchedSeg.id
              ? {
                  ...s,
                  track_id: newTrackId,
                  speaker: speakerName,
                  text: updateSpokenText && cut.spoken_text ? cut.spoken_text : s.text,
                  pause_after_seconds: cut.pause_after_seconds ?? s.pause_after_seconds,
                }
              : s
          );
        } else {
          const newSeg: TranscriptSegment = {
            id: `seg-${newTrackId}`,
            track_id: newTrackId,
            speaker: speakerName,
            start_time: clip.startSeconds,
            end_time: clip.endSeconds,
            text: cut.spoken_text,
            pause_after_seconds: cut.pause_after_seconds ?? 0.4,
            section_type: cut.section_type,
          };
          nextTranscript.push(newSeg);
        }
      });

      for (const rmId of tracksToRemove) {
        const oldTrack = latest.audio_tracks.find((t) => t.id === rmId);
        if (oldTrack) {
          const resolved = path.resolve(oldTrack.local_path);
          const rel = path.relative(path.resolve(audioDir), resolved);
          if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
            await fs.rm(resolved, { force: true });
          }
        }
      }

      const survivingTracks = latest.audio_tracks.filter((t) => !tracksToRemove.has(t.id));
      const synced = syncProjectTimeline({
        ...latest,
        phase: latest.phase === 'draft' || latest.phase === 'audio_imported' ? 'transcribed' : latest.phase,
        audio_tracks: [...survivingTracks, ...newTracks],
        transcript: nextTranscript,
      });

      const saved = await saveProject(synced);

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: `Corte inteligente completado: ${newTracks.length} narraciones cortadas y sincronizadas.`,
        log: `Clips generados y sincronizados: ${newTracks.length}`,
        result: { clipsCount: newTracks.length, project: saved },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error en corte inteligente con IA';
      updateJob(job.id, {
        state: 'failed',
        progress: 100,
        message,
        error: message,
        log: `ERROR: ${message}`,
      });
    }
  })();

  return NextResponse.json({ job }, { status: 202 });
}
