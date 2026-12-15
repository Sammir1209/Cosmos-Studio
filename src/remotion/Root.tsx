import React from 'react';
import { Composition } from 'remotion';
import { CosmosVideo, type CosmosVideoProps } from './CosmosVideo';
import { createEstrellaDeBelenSeed } from '@/lib/seed/estrella-de-belen';

const seed = createEstrellaDeBelenSeed();

export const RemotionRoot: React.FC = () => {
  const defaultProps: CosmosVideoProps = {
    projectName: seed.name,
    scenes: seed.storyboard,
    audioTracks: seed.audio_tracks,
    transcript: seed.transcript,
  };

  return (
    <Composition
      id="CosmosVideo"
      component={CosmosVideo as unknown as React.ComponentType<Record<string, unknown>>}
      durationInFrames={Math.max(30, Math.round(seed.target_duration_seconds * seed.fps))}
      fps={seed.fps}
      width={1920}
      height={1080}
      defaultProps={defaultProps as unknown as Record<string, unknown>}
    />
  );
};
