import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { TransitionSeries, linearTiming, type TransitionPresentation } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { iris } from '@remotion/transitions/iris';
import { slide } from '@remotion/transitions/slide';
import { getProjectSpeakerNames } from '@/lib/media/timeline-sync';
import { MotionSceneCanvas } from '@/remotion/MotionScenes';
import {
  computeTransitionTimeline,
  resolveActiveWordState,
  resolveVisualSpec,
} from '@/remotion/transition-utils';
import type { AudioTrack, StoryboardScene, TranscriptSegment } from '@/lib/types/studio';

export interface CosmosVideoProps {
  projectName: string;
  scenes: StoryboardScene[];
  audioTracks: AudioTrack[];
  transcript: TranscriptSegment[];
  mediaBaseUrl?: string;
}

const KEYWORD_REGEX =
  /^(j[uú]piter|saturno|supernova|nova|cometa|fusi[oó]n|hidr[oó]geno|helio|fotones?|cu[aá]ntica|bel[eé]n|solidaridad|esperanza|uni[oó]n|consumismo|estrella|luz|energ[ií]a|electrones|fot[oó]n|gracias)$/i;

const SPEAKER_PALETTE = ['#A78BFA', '#38BDF8', '#34D399', '#FBBF24', '#F472B6', '#FB923C'];

function isKeyword(word: string): boolean {
  const clean = word.replace(/[.,;:¡!¿?"'()]/g, '');
  return KEYWORD_REGEX.test(clean);
}

function resolveUrl(url: string | null, mediaBaseUrl?: string): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  if (mediaBaseUrl) {
    return `${mediaBaseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return url;
}

function getTransitionPresentation(
  transition: StoryboardScene['transition'],
  width: number,
  height: number
): TransitionPresentation<Record<string, unknown>> {
  switch (transition) {
    case 'slide':
      return slide({ direction: 'from-right' }) as unknown as TransitionPresentation<
        Record<string, unknown>
      >;
    case 'zoom':
      return iris({ width, height }) as unknown as TransitionPresentation<
        Record<string, unknown>
      >;
    case 'crossfade':
    case 'fade':
    default:
      return fade() as unknown as TransitionPresentation<Record<string, unknown>>;
  }
}

const SceneSlide: React.FC<{
  scene: StoryboardScene;
  speakerNames: string[];
  isLastScene: boolean;
  mediaBaseUrl?: string;
}> = ({ scene, speakerNames, isLastScene, mediaBaseUrl }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const spec = resolveVisualSpec(scene);
  const imgSrc = resolveUrl(scene.image_url, mediaBaseUrl);

  const bgScale = interpolate(frame, [0, durationInFrames], [1.0, 1.08], {
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ backgroundColor: '#060913', overflow: 'hidden' }}>
      <MotionSceneCanvas
        scene={scene}
        spec={spec}
        hasReferenceImage={Boolean(imgSrc)}
        speakerNames={speakerNames}
        isLastScene={isLastScene}
        backgroundImage={
          imgSrc ? (
            <Img
              src={imgSrc}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: 0.34,
                transform: `scale(${bgScale})`,
              }}
            />
          ) : undefined
        }
      />
    </AbsoluteFill>
  );
};

export const CosmosVideo: React.FC<CosmosVideoProps> = ({
  scenes,
  audioTracks,
  transcript,
  mediaBaseUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const currentTime = frame / fps;

  const { items } = computeTransitionTimeline(scenes, fps);
  const speakerNames = getProjectSpeakerNames(transcript, audioTracks);

  const speakerColorMap = new Map<string, string>();
  speakerNames.forEach((name, idx) => {
    speakerColorMap.set(name.toLowerCase(), SPEAKER_PALETTE[idx % SPEAKER_PALETTE.length]);
  });

  const linkedTrackIds = new Set(transcript.map((s) => s.track_id));
  const hasLinkedTracks = audioTracks.some((t) => linkedTrackIds.has(t.id));
  const playableTracks = (
    hasLinkedTracks
      ? audioTracks.filter((t) => linkedTrackIds.has(t.id))
      : audioTracks
  )
    .slice()
    .sort((a, b) => (a.offset_seconds ?? 0) - (b.offset_seconds ?? 0));

  const activeSegment = transcript.find(
    (seg) => currentTime >= seg.start_time && currentTime <= seg.end_time
  );

  const speakerColor = activeSegment
    ? speakerColorMap.get(activeSegment.speaker.trim().toLowerCase()) ?? SPEAKER_PALETTE[0]
    : SPEAKER_PALETTE[0];

  const subtitleFade = activeSegment
    ? interpolate(
        currentTime,
        [
          activeSegment.start_time,
          Math.min(activeSegment.end_time, activeSegment.start_time + 0.16),
          Math.max(activeSegment.start_time, activeSegment.end_time - 0.12),
          activeSegment.end_time,
        ],
        [0, 1, 1, 0.88],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      )
    : 0;

  const words = activeSegment ? activeSegment.text.trim().split(/\s+/).filter(Boolean) : [];
  const segDuration = activeSegment
    ? Math.max(0.4, activeSegment.end_time - activeSegment.start_time)
    : 1;
  const relSegTime = activeSegment ? Math.max(0, currentTime - activeSegment.start_time) : 0;
  const { activeWordIdx, wordLocalProgress: activeWordProgress } = activeSegment
    ? resolveActiveWordState(
        activeSegment.text,
        segDuration,
        relSegTime,
        activeSegment.word_timings
      )
    : { activeWordIdx: 0, wordLocalProgress: 0 };

  const dynamicKeywordSet = new Set<string>();
  const currentSceneForSubs = items.find(
    (it) => frame >= it.startFrame && frame < it.startFrame + it.baseFrames
  )?.scene;
  if (currentSceneForSubs) {
    const tokensFromScene = [
      currentSceneForSubs.on_screen_text,
      ...(currentSceneForSubs.visual_spec?.entities.map((e) => e.label) ?? []),
      ...(currentSceneForSubs.visual_spec?.beats.map((b) => b.label) ?? []),
    ]
      .join(' ')
      .toLowerCase()
      .split(/[\s.,;:¡!¿?"'()—-]+/)
      .filter((w) => w.length >= 4);
    for (const tok of tokensFromScene) {
      dynamicKeywordSet.add(tok);
    }
  }

  const isDynamicKeyword = (rawWord: string): boolean => {
    const clean = rawWord.replace(/[.,;:¡!¿?"'()]/g, '').toLowerCase();
    return isKeyword(rawWord) || (clean.length >= 4 && dynamicKeywordSet.has(clean));
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#060913' }}>
      <TransitionSeries>
        {items.map((item, idx) => (
          <React.Fragment key={item.scene.scene_id}>
            <TransitionSeries.Sequence durationInFrames={item.sequenceDurationFrames}>
              <SceneSlide
                scene={item.scene}
                speakerNames={speakerNames}
                isLastScene={idx === items.length - 1}
                mediaBaseUrl={mediaBaseUrl}
              />
            </TransitionSeries.Sequence>

            {item.transitionAfterFrames > 0 && idx < items.length - 1 && (
              <TransitionSeries.Transition
                presentation={getTransitionPresentation(item.scene.transition, width, height)}
                timing={linearTiming({ durationInFrames: item.transitionAfterFrames })}
              />
            )}
          </React.Fragment>
        ))}
      </TransitionSeries>

      {playableTracks.map((track, idx) => {
        const src = resolveUrl(track.media_url, mediaBaseUrl);
        if (!src) return null;
        const from = Math.max(0, Math.round((track.offset_seconds ?? 0) * fps));
        const nextTrack = playableTracks[idx + 1];
        const maxDurationBeforeNext = nextTrack
          ? Math.max(0.4, (nextTrack.offset_seconds ?? 0) - (track.offset_seconds ?? 0))
          : track.duration_seconds;
        const boundedSeconds = Math.min(track.duration_seconds || 10, maxDurationBeforeNext);
        const audioDurationInFrames = Math.max(1, Math.round(boundedSeconds * fps));

        return (
          <Sequence key={track.id} from={from} durationInFrames={audioDurationInFrames}>
            <Audio src={src} volume={track.volume ?? 1} />
          </Sequence>
        );
      })}

      {/* Dynamic Wave-Pop Subtitles in Reserved Bottom Safe Zone */}
      {activeSegment && (
        <div
          style={{
            position: 'absolute',
            bottom: 24,
            left: 72,
            right: 72,
            display: 'flex',
            justifyContent: 'center',
            opacity: subtitleFade,
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(6, 9, 19, 0.93)',
              border: `1.5px solid ${speakerColor}77`,
              borderRadius: 18,
              padding: '15px 28px',
              maxWidth: 1540,
              textAlign: 'center',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: 25,
              lineHeight: 1.5,
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.6)',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                marginRight: 14,
                padding: '2px 13px',
                borderRadius: 999,
                backgroundColor: `${speakerColor}24`,
                border: `1px solid ${speakerColor}77`,
                color: speakerColor,
                fontWeight: 800,
                fontSize: 20,
                verticalAlign: 'middle',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, height: 16 }}>
                {[0, 1, 2].map((b) => (
                  <span
                    key={b}
                    style={{
                      width: 3,
                      height: Math.round(6 + 9 * Math.abs(Math.sin(frame * 0.35 + b * 1.1))),
                      backgroundColor: speakerColor,
                      borderRadius: 2,
                    }}
                  />
                ))}
              </span>
              {activeSegment.speaker}
            </span>

            {words.map((word, wIdx) => {
              const spoken = wIdx < activeWordIdx;
              const isCurrent = wIdx === activeWordIdx;
              const wordLocalProgress = isCurrent ? activeWordProgress : 0;
              // Wave-pop: lifts smoothly (-8px, scale 1.14) and returns to 0 before the next word
              const liftCurve = isCurrent ? Math.sin(wordLocalProgress * Math.PI) : 0;
              const translateY = -(liftCurve * 8);
              const scale = 1 + liftCurve * 0.14;

              const keyword = isDynamicKeyword(word);
              const color = isCurrent
                ? '#FFFFFF'
                : keyword
                  ? '#FDE047'
                  : spoken
                    ? '#F1F5F9'
                    : 'rgba(203, 213, 225, 0.56)';

              return (
                <span
                  key={`${wIdx}-${word}`}
                  style={{
                    color,
                    fontWeight: keyword || isCurrent ? 800 : 500,
                    textShadow: isCurrent
                      ? `0 2px 16px ${speakerColor}cc`
                      : keyword
                        ? '0 0 10px rgba(253, 224, 71, 0.4)'
                        : 'none',
                    marginRight: 7.5,
                    display: 'inline-block',
                    transform: `translateY(${translateY.toFixed(2)}px) scale(${scale.toFixed(3)})`,
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
