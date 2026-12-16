import type { AudioTrack, Project, StoryboardScene, TranscriptSegment } from '@/lib/types/studio';

export interface AudioOverlap {
  firstTrackId: string;
  secondTrackId: string;
  overlapSeconds: number;
}

/**
 * Detecta si dos pistas de audio se solapan en el timeline por más de 50ms.
 */
export function detectAudioOverlaps(tracks: AudioTrack[]): AudioOverlap[] {
  const sorted = [...tracks].sort((a, b) => a.offset_seconds - b.offset_seconds);
  const overlaps: AudioOverlap[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const current = sorted[i];
    const next = sorted[i + 1];
    const currentEnd = current.offset_seconds + current.duration_seconds;
    const overlap = Number((currentEnd - next.offset_seconds).toFixed(2));
    if (overlap > 0.05) {
      overlaps.push({
        firstTrackId: current.id,
        secondTrackId: next.id,
        overlapSeconds: overlap,
      });
    }
  }

  return overlaps;
}

/**
 * Ordena pistas de audio secuencialmente sin traslapes manteniendo un respiro mínimo.
 */
export function resolveSequentialOffsets(
  tracks: AudioTrack[],
  gapSeconds = 0.35
): AudioTrack[] {
  const sorted = [...tracks].sort((a, b) => a.offset_seconds - b.offset_seconds);
  let cursor = 0;

  return sorted.map((track) => {
    const offset = Number(Math.max(cursor, track.offset_seconds).toFixed(2));
    cursor = Number((offset + track.duration_seconds + gapSeconds).toFixed(2));
    return {
      ...track,
      offset_seconds: offset,
    };
  });
}

/**
 * Sincroniza marcas temporales de segmentos, offsets de pistas de audio vinculadas
 * y duraciones de escenas del storyboard usando las duraciones reales de los audios.
 */
export function syncProjectTimeline(project: Project): Project {
  const trackById = new Map<string, AudioTrack>();
  for (const track of project.audio_tracks) {
    trackById.set(track.id, { ...track });
  }

  const segmentRefsPerTrack = new Map<string, number>();
  for (const seg of project.transcript) {
    segmentRefsPerTrack.set(seg.track_id, (segmentRefsPerTrack.get(seg.track_id) ?? 0) + 1);
  }

  const linkedTrackIds = new Set<string>();
  let cursor = 0;
  const syncedTranscript: TranscriptSegment[] = project.transcript.map((seg) => {
    const linkedTrack = trackById.get(seg.track_id);
    const isExclusiveTrack =
      Boolean(linkedTrack) && (segmentRefsPerTrack.get(seg.track_id) ?? 0) === 1;

    const plannedDuration = Math.max(0.4, Number((seg.end_time - seg.start_time).toFixed(2)) || 5);
    const segmentDuration =
      isExclusiveTrack && linkedTrack && linkedTrack.duration_seconds > 0
        ? Math.max(0.4, Number(linkedTrack.duration_seconds.toFixed(2)))
        : plannedDuration;

    const startTime = Number(cursor.toFixed(2));
    const endTime = Number((startTime + segmentDuration).toFixed(2));
    const pause = Math.max(0, Number((seg.pause_after_seconds ?? 0).toFixed(2)));

    if (isExclusiveTrack && linkedTrack) {
      linkedTrack.offset_seconds = startTime;
      if (seg.speaker.trim()) {
        linkedTrack.speaker_label = seg.speaker.trim();
      }
      linkedTrackIds.add(linkedTrack.id);
    }

    cursor = endTime + pause;

    return {
      ...seg,
      start_time: startTime,
      end_time: endTime,
    };
  });

  const segmentById = new Map<string, TranscriptSegment>();
  for (const seg of syncedTranscript) {
    segmentById.set(seg.id, seg);
  }

  let sceneCursor = 0;
  const syncedStoryboard: StoryboardScene[] = project.storyboard.map((scene) => {
    const refs = scene.audio_segment_reference
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    const matched = refs
      .map((id) => segmentById.get(id))
      .filter((s): s is TranscriptSegment => Boolean(s));

    if (matched.length > 0) {
      const lastSeg = matched[matched.length - 1];
      const maxSegEnd = Math.max(...matched.map((s) => s.end_time));
      const trailingPause = Math.max(0, lastSeg.pause_after_seconds ?? 0);
      const startTime = Number(sceneCursor.toFixed(2));
      const endTime = Number(Math.max(startTime + 0.5, maxSegEnd + trailingPause).toFixed(2));
      const duration = Number(Math.max(0.5, endTime - startTime).toFixed(2));
      sceneCursor = endTime;

      const matchedSpeakers = Array.from(
        new Set(matched.map((s) => s.speaker.trim()).filter(Boolean))
      );

      return {
        ...scene,
        speaker: matchedSpeakers.length > 0 ? matchedSpeakers.join(' & ') : scene.speaker,
        start_time: startTime,
        end_time: endTime,
        duration,
      };
    }

    const startTime = Number(sceneCursor.toFixed(2));
    const duration = Math.max(1, Number(scene.duration.toFixed(2)));
    const endTime = Number((startTime + duration).toFixed(2));
    sceneCursor = endTime;

    return {
      ...scene,
      start_time: startTime,
      end_time: endTime,
      duration,
    };
  });

  // Mantener pistas ordenadas cronológicamente y evitar traslapes en pistas sin segmento
  const linkedList = project.audio_tracks
    .filter((t) => linkedTrackIds.has(t.id))
    .map((t) => trackById.get(t.id)!)
    .sort((a, b) => a.offset_seconds - b.offset_seconds);

  let unlinkedCursor = linkedList.reduce(
    (max, t) => Math.max(max, t.offset_seconds + t.duration_seconds + 0.35),
    0
  );
  const unlinkedList = project.audio_tracks
    .filter((t) => !linkedTrackIds.has(t.id))
    .map((orig) => {
      const t = trackById.get(orig.id) ?? orig;
      if (linkedList.length > 0 && t.offset_seconds < unlinkedCursor - 0.05) {
        const nextOffset = Number(unlinkedCursor.toFixed(2));
        unlinkedCursor = nextOffset + t.duration_seconds + 0.35;
        return { ...t, offset_seconds: nextOffset };
      }
      return t;
    });

  const syncedTracks = [...linkedList, ...unlinkedList].sort(
    (a, b) => a.offset_seconds - b.offset_seconds
  );

  return {
    ...project,
    audio_tracks: syncedTracks,
    transcript: syncedTranscript,
    storyboard: syncedStoryboard,
  };
}

/**
 * Obtiene los nombres reales únicos de los narradores activos del proyecto en orden de aparición.
 */
export function getProjectSpeakerNames(
  transcript: TranscriptSegment[],
  audioTracks: AudioTrack[] = []
): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const pushName = (raw?: string) => {
    const clean = raw?.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(clean);
    }
  };

  for (const seg of transcript) pushName(seg.speaker);
  for (const track of audioTracks) pushName(track.speaker_label);

  if (names.length === 0) return ['Narrador 1', 'Narrador 2'];
  if (names.length === 1) return [names[0], 'Narrador 2'];
  return names;
}
