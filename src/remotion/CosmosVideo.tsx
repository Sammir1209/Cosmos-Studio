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
import type { AudioTrack, StoryboardScene, TranscriptSegment } from '@/lib/types/studio';

export interface CosmosVideoProps {
  projectName: string;
  scenes: StoryboardScene[];
  audioTracks: AudioTrack[];
  transcript: TranscriptSegment[];
  mediaBaseUrl?: string;
}

const SCENE_GRADIENTS = [
  'radial-gradient(circle at 30% 30%, #1e1b4b 0%, #090d1f 65%, #03050a 100%)',
  'radial-gradient(circle at 70% 25%, #172554 0%, #0b1120 60%, #03050a 100%)',
  'radial-gradient(circle at 50% 45%, #3b0764 0%, #0f172a 65%, #03050a 100%)',
  'radial-gradient(circle at 40% 60%, #1e293b 0%, #090d1f 65%, #03050a 100%)',
];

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

const SceneSlide: React.FC<{
  scene: StoryboardScene;
  index: number;
  mediaBaseUrl?: string;
}> = ({ scene, index, mediaBaseUrl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(1, Math.round(scene.duration * fps));

  const fadeFrames = Math.min(18, Math.floor(durationFrames / 4));
  const opacity =
    scene.transition === 'none'
      ? 1
      : interpolate(
          frame,
          [0, fadeFrames, durationFrames - fadeFrames, durationFrames],
          [0, 1, 1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

  const scale =
    scene.transition === 'zoom'
      ? interpolate(frame, [0, durationFrames], [1.0, 1.12], { extrapolateRight: 'clamp' })
      : interpolate(frame, [0, durationFrames], [1.02, 1.07], { extrapolateRight: 'clamp' });

  const translateX =
    scene.transition === 'slide'
      ? interpolate(frame, [0, fadeFrames], [60, 0], { extrapolateRight: 'clamp' })
      : 0;

  const imgSrc = resolveUrl(scene.image_url, mediaBaseUrl);
  const gradient = SCENE_GRADIENTS[index % SCENE_GRADIENTS.length];

  return (
    <AbsoluteFill
      style={{
        opacity,
        background: gradient,
        overflow: 'hidden',
      }}
    >
      {imgSrc ? (
        <Img
          src={imgSrc}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${scale}) translateX(${translateX}px)`,
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background: gradient,
            transform: `scale(${scale})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'radial-gradient(2px 2px at 20% 30%, rgba(255,255,255,0.6), transparent), radial-gradient(2px 2px at 75% 20%, rgba(56,189,248,0.7), transparent), radial-gradient(1.5px 1.5px at 55% 75%, rgba(167,139,250,0.7), transparent)',
              opacity: 0.75,
            }}
          />
        </AbsoluteFill>
      )}

      {/* Subtle cinematic vignette */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,19,0.55) 0%, rgba(6,9,19,0.05) 35%, rgba(6,9,19,0.15) 65%, rgba(6,9,19,0.88) 100%)',
        }}
      />

      {/* Scene header badge */}
      <div
        style={{
          position: 'absolute',
          top: 44,
          left: 56,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 18px',
          borderRadius: 999,
          backgroundColor: 'rgba(13, 18, 33, 0.78)',
          border: '1px solid rgba(139, 92, 246, 0.45)',
          color: '#E2E8F0',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: 20,
          fontWeight: 600,
          letterSpacing: '0.02em',
        }}
      >
        <span style={{ color: '#38BDF8' }}>ESCENA {scene.scene_number}</span>
        <span style={{ opacity: 0.4 }}>·</span>
        <span>{scene.title}</span>
      </div>

      {/* On-screen scientific highlight */}
      {scene.on_screen_text && (
        <div
          style={{
            position: 'absolute',
            bottom: 135,
            left: 56,
            right: 56,
            textAlign: 'center',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: 38,
            fontWeight: 700,
            color: '#F8FAFC',
            textShadow: '0 4px 24px rgba(0, 0, 0, 0.85)',
          }}
        >
          {scene.on_screen_text}
        </div>
      )}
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
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  const activeSegment = transcript.find(
    (seg) => currentTime >= seg.start_time && currentTime <= seg.end_time
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#060913' }}>
      {scenes.map((scene, index) => {
        const from = Math.max(0, Math.round(scene.start_time * fps));
        const durationInFrames = Math.max(1, Math.round(scene.duration * fps));
        return (
          <Sequence key={scene.scene_id} from={from} durationInFrames={durationInFrames}>
            <SceneSlide scene={scene} index={index} mediaBaseUrl={mediaBaseUrl} />
          </Sequence>
        );
      })}

      {/* Original narrator audio tracks (preserved, never replaced with TTS) */}
      {audioTracks.map((track) => {
        const src = resolveUrl(track.media_url, mediaBaseUrl);
        if (!src) return null;
        const from = Math.max(0, Math.round((track.offset_seconds ?? 0) * fps));
        return (
          <Sequence key={track.id} from={from}>
            <Audio src={src} volume={track.volume ?? 1} />
          </Sequence>
        );
      })}

      {/* Synchronized subtitles bar */}
      {activeSegment && (
        <div
          style={{
            position: 'absolute',
            bottom: 42,
            left: 96,
            right: 96,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(6, 9, 19, 0.84)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: 14,
              padding: '12px 24px',
              maxWidth: 1440,
              textAlign: 'center',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: 24,
              lineHeight: 1.4,
              color: '#F1F5F9',
            }}
          >
            <span style={{ color: '#A78BFA', fontWeight: 700, marginRight: 10 }}>
              {activeSegment.speaker}:
            </span>
            {activeSegment.text}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
