import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { createJob, updateJob } from '@/lib/jobs/job-manager';
import { syncProjectTimeline } from '@/lib/media/timeline-sync';
import { resolveLatamVoiceId, synthesizeLatamVoice } from '@/lib/providers/latam-tts';
import { getProject, getProjectMediaDir, saveProject } from '@/lib/storage/project-store';
import type { AudioTrack, WordTiming } from '@/lib/types/studio';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }

  let body: {
    segmentId?: string;
    onlyMissing?: boolean;
    speakerVoices?: Record<string, string>;
    rate?: string;
  } = {};

  try {
    body = (await req.json()) as typeof body;
  } catch {
    // Optional body
  }

  const existingTrackIds = new Set(project.audio_tracks.map((t) => t.id));
  const targetSegments = body.segmentId
    ? project.transcript.filter((s) => s.id === body.segmentId)
    : body.onlyMissing !== false
      ? project.transcript.filter((s) => !existingTrackIds.has(s.track_id))
      : project.transcript;

  if (targetSegments.length === 0) {
    return NextResponse.json(
      { error: 'Todos los segmentos ya tienen voz asignada o no hay segmentos para sintetizar.' },
      { status: 400 }
    );
  }

  const job = createJob(
    project.id,
    'tts',
    `Generando ${targetSegments.length} voz(es) IA latinoamericanas...`
  );

  void (async () => {
    try {
      const audioDir = path.resolve(getProjectMediaDir(project.id), 'audio');
      const speakerOrder = Array.from(
        new Set(project.transcript.map((s) => s.speaker.trim()).filter(Boolean))
      );

      const generatedBySegmentId = new Map<
        string,
        { track: AudioTrack; wordTimings: WordTiming[] }
      >();

      for (let i = 0; i < targetSegments.length; i++) {
        const seg = targetSegments[i];
        const spkIndex = Math.max(0, speakerOrder.indexOf(seg.speaker.trim()));
        const requestedVoice =
          body.speakerVoices?.[seg.speaker] ??
          body.speakerVoices?.[seg.speaker.trim()];
        const voiceId = resolveLatamVoiceId(requestedVoice, spkIndex);

        const pct = Math.round(((i + 0.3) / targetSegments.length) * 90);
        updateJob(job.id, {
          state: 'running',
          progress: pct,
          message: `Sintetizando voz (${voiceId}) para ${seg.speaker}...`,
          log: `Segmento ${seg.id} -> ${voiceId}`,
        });

        const synthesized = await synthesizeLatamVoice({
          projectId: project.id,
          segmentId: seg.id,
          speakerLabel: seg.speaker,
          text: seg.text,
          voiceId,
          rate: body.rate,
          offsetSeconds: seg.start_time,
        });

        generatedBySegmentId.set(seg.id, synthesized);
      }

      const latest = (await getProject(project.id)) ?? project;
      const tracksToRemove = new Set<string>();
      const nextTranscript = latest.transcript.map((seg) => {
        const gen = generatedBySegmentId.get(seg.id);
        if (!gen) return seg;

        const usedElsewhere = latest.transcript.some(
          (other) => other.id !== seg.id && other.track_id === seg.track_id
        );
        if (!usedElsewhere) {
          tracksToRemove.add(seg.track_id);
        }
        return {
          ...seg,
          track_id: gen.track.id,
          word_timings: gen.wordTimings.length > 0 ? gen.wordTimings : undefined,
        };
      });

      for (const oldId of tracksToRemove) {
        const oldTrack = latest.audio_tracks.find((t) => t.id === oldId);
        if (oldTrack) {
          const resolved = path.resolve(oldTrack.local_path);
          const rel = path.relative(audioDir, resolved);
          if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
            await fs.rm(resolved, { force: true });
          }
        }
      }

      const survivingTracks = latest.audio_tracks.filter((t) => !tracksToRemove.has(t.id));
      const newTracks = Array.from(generatedBySegmentId.values()).map((item) => item.track);

      const synced = syncProjectTimeline({
        ...latest,
        phase: latest.phase === 'draft' ? 'audio_imported' : latest.phase,
        audio_tracks: [...survivingTracks, ...newTracks],
        transcript: nextTranscript,
      });

      const saved = await saveProject(synced);

      updateJob(job.id, {
        state: 'completed',
        progress: 100,
        message: `Voces IA generadas y sincronizadas (${newTracks.length} pistas).`,
        log: `Pistas LATAM generadas: ${newTracks.length}`,
        result: { tracksCount: newTracks.length, project: saved },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error generando voces IA';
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
