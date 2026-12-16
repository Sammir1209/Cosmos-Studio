import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Trail } from '@remotion/motion-blur';
import { noise2D } from '@remotion/noise';
import { centerPath, evolvePath, getLength, getPointAtLength } from '@remotion/paths';
import { makePolygon, makeSpark, makeStar } from '@remotion/shapes';
import { arc as d3Arc, curveBasis, line as d3Line } from 'd3-shape';
import { SceneStage } from '@/remotion/SceneStage';
import type { SceneVisualSpec, StoryboardScene, VisualBeat } from '@/lib/types/studio';

const BACKDROPS: Record<SceneVisualSpec['backdrop'], string> = {
  'deep-cosmos': 'radial-gradient(circle at 38% 38%, #172554 0%, #090d1f 60%, #03050a 100%)',
  'warm-night': 'radial-gradient(circle at 42% 35%, #1e1b4b 0%, #0c1226 60%, #04060d 100%)',
  'nebula-violet': 'radial-gradient(circle at 42% 40%, #3b0764 0%, #111827 62%, #04060d 100%)',
  'solar-core': 'radial-gradient(circle at 38% 45%, #431407 0%, #1e1b4b 48%, #050711 100%)',
};

// Centered vector primitives using @remotion/shapes + @remotion/paths centerPath()
const CENTERED_STAR_4 = centerPath(
  makeStar({ points: 4, outerRadius: 54, innerRadius: 15 }).path
);
const CENTERED_SPARK = centerPath(makeSpark({ width: 26, height: 26 }).path);
const CENTERED_OCTAGON = centerPath(makePolygon({ points: 8, radius: 118 }).path);
const CENTERED_HEX = centerPath(makePolygon({ points: 6, radius: 52 }).path);

// Mathematically smooth D3 paths for 1280x720 stage
const PHOTON_WAVE_PATH =
  d3Line<[number, number]>()
    .x((d) => d[0])
    .y((d) => d[1])
    .curve(curveBasis)(
    Array.from({ length: 17 }, (_, i) => [
      i * 15,
      i === 0 || i === 16 ? 0 : Math.sin(i * 1.15) * 24,
    ])
  ) ?? 'M 0 0 L 240 0';

const COMET_PATH =
  d3Line<[number, number]>()
    .x((d) => d[0])
    .y((d) => d[1])
    .curve(curveBasis)([
    [140, 210],
    [430, 175],
    [760, 255],
    [1080, 385],
  ]) ?? 'M 140 210 L 1080 385';

const COMET_PATH_LEN = getLength(COMET_PATH);

const OBSERVATORY_ARC =
  d3Line<[number, number]>()
    .x((d) => d[0])
    .y((d) => d[1])
    .curve(curveBasis)([
    [220, 405],
    [440, 215],
    [640, 170],
    [840, 215],
    [1060, 405],
  ]) ?? 'M 220 405 L 1060 405';

const DEGREE_SECTOR_PATH =
  d3Arc()({
    innerRadius: 150,
    outerRadius: 310,
    startAngle: Math.PI * 0.44,
    endAngle: Math.PI * 0.52,
  }) ?? '';

const STARS = Array.from({ length: 68 }, (_, i) => ({
  x: ((i * 173 + 37) % 1200) + 40,
  y: ((i * 113 + 29) % 520) + 25,
  r: (i % 3) * 0.8 + 1.1,
  color: i % 5 === 0 ? '#38BDF8' : i % 7 === 0 ? '#C4B5FD' : i % 11 === 0 ? '#FDE68A' : '#F8FAFC',
}));

const CONSTELLATION_PATH = `M ${STARS[1].x} ${STARS[1].y} L ${STARS[5].x} ${STARS[5].y} L ${STARS[9].x} ${STARS[9].y} L ${STARS[13].x} ${STARS[13].y} M ${STARS[20].x} ${STARS[20].y} L ${STARS[24].x} ${STARS[24].y} L ${STARS[29].x} ${STARS[29].y}`;

/**
 * Fondo celeste limpio para el viewport 1280x720.
 */
const ViewportCosmosBg: React.FC<{
  frame: number;
  progress: number;
  accentColor: string;
}> = ({ frame, progress, accentColor }) => {
  const nebX = noise2D('vp-x', frame * 0.005, 0) * 45;
  const nebY = noise2D('vp-y', 0, frame * 0.005) * 30;
  const evo = evolvePath(Math.min(1, progress * 1.6), CONSTELLATION_PATH);

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <defs>
        <radialGradient id="vpNebA" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.18" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="vpNebB" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx={360 + nebX} cy={220 + nebY} rx={360} ry={210} fill="url(#vpNebA)" />
      <ellipse cx={940 - nebX} cy={310 - nebY} rx={340} ry={200} fill="url(#vpNebB)" />

      {/* Precision celestial grid */}
      <g transform={`translate(640, 355) rotate(${frame * 0.03})`} opacity={0.11}>
        <circle cx={0} cy={0} r={160} fill="none" stroke="#94A3B8" strokeWidth={1.2} strokeDasharray="5 8" />
        <circle cx={0} cy={0} r={270} fill="none" stroke="#94A3B8" strokeWidth={1.2} strokeDasharray="8 12" />
        <circle cx={0} cy={0} r={390} fill="none" stroke="#94A3B8" strokeWidth={1} strokeDasharray="4 12" />
      </g>

      <path
        d={CONSTELLATION_PATH}
        fill="none"
        stroke="rgba(148, 163, 184, 0.2)"
        strokeWidth={1.3}
        strokeDasharray={evo.strokeDasharray}
        strokeDashoffset={evo.strokeDashoffset}
      />

      {STARS.map((s, idx) => {
        const twinkle = 0.35 + 0.65 * Math.abs(noise2D(`st-${idx}`, frame * 0.02, idx * 0.12));
        return <circle key={idx} cx={s.x} cy={s.y} r={s.r} fill={s.color} opacity={twinkle} />;
      })}
    </svg>
  );
};

/**
 * Personaje vectorial estilo flat-vector moderno (proporciones armónicas, gradiente suave, sombra y placa de nombre).
 */
const StylizedCharacter: React.FC<{
  x: number;
  y: number;
  scale?: number;
  frame: number;
  phaseOffset?: number;
  primaryColor: string;
  secondaryColor: string;
  walking?: boolean;
  waving?: boolean;
  holdingLantern?: boolean;
  lookingUp?: boolean;
  label?: string;
}> = ({
  x,
  y,
  scale = 1,
  frame,
  phaseOffset = 0,
  primaryColor,
  secondaryColor,
  walking = true,
  waving = false,
  holdingLantern = false,
  lookingUp = false,
  label,
}) => {
  const walkCycle = walking ? Math.sin(frame * 0.14 + phaseOffset) : 0;
  const bob = walking ? Math.abs(Math.cos(frame * 0.14 + phaseOffset)) * 4 : Math.sin(frame * 0.06 + phaseOffset) * 1.5;
  const legAngle = walkCycle * 22;
  const armAngle = walkCycle * 18;
  const waveAngle = waving ? -128 + Math.sin(frame * 0.25 + phaseOffset) * 18 : holdingLantern ? -42 : armAngle;

  return (
    <g transform={`translate(${x}, ${y - bob}) scale(${scale})`}>
      {/* Soft ground shadow */}
      <ellipse cx={0} cy={128 + bob} rx={36} ry={9} fill="rgba(0,0,0,0.48)" />

      {/* Back Leg */}
      <g transform={`translate(-8, 72) rotate(${-legAngle})`}>
        <rect x={-7} y={0} width={14} height={52} rx={7} fill={secondaryColor} opacity={0.8} />
        <ellipse cx={3} cy={51} rx={11} ry={5.5} fill="#0F172A" />
      </g>

      {/* Back Arm */}
      <g transform={`translate(-16, 20) rotate(${-armAngle})`}>
        <rect x={-6} y={0} width={12} height={44} rx={6} fill={secondaryColor} opacity={0.85} />
        <circle cx={0} cy={45} r={6} fill="#FCD34D" />
      </g>

      {/* Hoodie / Jacket Torso */}
      <path
        d="M -22 18 C -22 6, 22 6, 22 18 L 26 74 C 26 82, -26 82, -26 74 Z"
        fill={primaryColor}
      />
      <path d="M -14 14 Q 0 26 14 14" fill="none" stroke={secondaryColor} strokeWidth={5} strokeLinecap="round" />

      {/* Front Leg */}
      <g transform={`translate(8, 72) rotate(${legAngle})`}>
        <rect x={-7} y={0} width={14} height={52} rx={7} fill="#E2E8F0" />
        <ellipse cx={4} cy={51} rx={11} ry={5.5} fill="#1E293B" />
      </g>

      {/* Head & Hair */}
      <g transform={`translate(0, -14) rotate(${lookingUp ? -8 : 0})`}>
        <circle cx={0} cy={0} r={22} fill="#FDE68A" />
        {/* Stylized modern hair cap */}
        <path
          d="M -22 -4 C -22 -24, 22 -24, 22 -4 C 14 -12, -10 -12, -22 -4 Z"
          fill="#1E293B"
        />
        <circle cx={8} cy={-2} r={2.6} fill="#0F172A" />
        <path d="M 3 7 Q 8 10 12 7" fill="none" stroke="#92400E" strokeWidth={2} strokeLinecap="round" />
      </g>

      {/* Front Arm (waving / lantern / walking) */}
      <g transform={`translate(18, 20) rotate(${waveAngle})`}>
        <rect x={-6} y={0} width={12} height={44} rx={6} fill={primaryColor} stroke="rgba(255,255,255,0.22)" strokeWidth={1.5} />
        <circle cx={0} cy={45} r={6} fill="#FDE68A" />
        {holdingLantern && (
          <g transform="translate(0, 48) rotate(42)">
            <circle cx={0} cy={12} r={30} fill="rgba(251, 191, 36, 0.22)" />
            <rect x={-7} y={2} width={14} height={20} rx={4} fill="#FBBF24" stroke="#FEF3C7" strokeWidth={2} />
          </g>
        )}
      </g>

      {/* Crisp Pill Name Badge above head */}
      {label && (
        <g transform="translate(0, -56)">
          <rect
            x={-68}
            y={-15}
            width={136}
            height={30}
            rx={15}
            fill="rgba(13, 18, 33, 0.92)"
            stroke={primaryColor}
            strokeWidth={2}
          />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize={15}
            fontWeight={800}
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            {label}
          </text>
        </g>
      )}
    </g>
  );
};

function computeBeatEnvelope(
  progress: number,
  beat: VisualBeat,
  fadeSpan = 0.06
): { active: boolean; opacity: number; localProgress: number } {
  if (progress < beat.start_ratio || progress > beat.end_ratio) {
    return { active: false, opacity: 0, localProgress: 0 };
  }
  const span = Math.max(0.05, beat.end_ratio - beat.start_ratio);
  const localProgress = Math.max(0, Math.min(1, (progress - beat.start_ratio) / span));
  const fadeRatio = Math.min(0.18, fadeSpan / span);
  const opacity = interpolate(
    localProgress,
    [0, fadeRatio, 1 - fadeRatio, 1],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  return { active: true, opacity, localProgress };
}

/**
 * ESCENA 1: Ciudad moderna (izquierda) vs Belén antiguo (derecha) + Caminantes centrados bajo la estrella.
 */
const NightWalkCityScene: React.FC<{
  frame: number;
  fps: number;
  progress: number;
  speakerNames: string[];
}> = ({ frame, fps, progress, speakerNames }) => {
  const starScale = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 14 } });
  const cityOpacity = interpolate(progress, [0, 0.45, 0.78], [0.95, 0.72, 0.28], {
    extrapolateRight: 'clamp',
  });
  const walkX1 = interpolate(progress, [0, 1], [320, 760]);
  const walkX2 = interpolate(progress, [0, 1], [210, 650]);

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Light cone from Bethlehem Star */}
      <g opacity={0.35 + 0.18 * Math.sin(frame * 0.05)}>
        <polygon points="960,155 720,575 1170,575" fill="rgba(254, 240, 138, 0.08)" />
      </g>

      {/* Guiding Star (strictly centered with centerPath) */}
      <g transform={`translate(960, 155) scale(${0.75 + 0.35 * starScale})`}>
        <circle cx={0} cy={0} r={96} fill="rgba(56, 189, 248, 0.14)" />
        <circle cx={0} cy={0} r={54} fill="rgba(250, 204, 21, 0.24)" />
        <path d={CENTERED_STAR_4} fill="#FEF08A" transform={`rotate(${Math.sin(frame * 0.03) * 6})`} />
        <circle cx={0} cy={0} r={12} fill="#FFFFFF" />
        <g transform="translate(0, -76)">
          <rect x={-96} y={-17} width={192} height={34} rx={17} fill="rgba(13,18,33,0.9)" stroke="#38BDF8" strokeWidth={2} />
          <text x={0} y={5} textAnchor="middle" fill="#E0F2FE" fontSize={16} fontWeight={800} fontFamily="system-ui, sans-serif">
            Estrella sobre Belén
          </text>
        </g>
      </g>

      {/* Left City Skyline */}
      <g opacity={cityOpacity}>
        {[
          { x: 55, w: 86, h: 220, c: '#F472B6', sign: 'OFERTAS' },
          { x: 155, w: 78, h: 270, c: '#38BDF8', sign: 'SHOP' },
          { x: 248, w: 94, h: 195, c: '#A78BFA', sign: 'VENTAS' },
        ].map((b) => (
          <g key={b.sign}>
            <rect x={b.x} y={580 - b.h} width={b.w} height={b.h} rx={8} fill="#0F172A" stroke={b.c} strokeOpacity={0.55} strokeWidth={2} />
            {[0, 1, 2, 3].map((r) =>
              [0, 1].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={b.x + 14 + c * 30}
                  y={600 - b.h + r * 34}
                  width={18}
                  height={20}
                  rx={3}
                  fill={b.c}
                  opacity={(r + c + Math.floor(frame / 22)) % 3 === 0 ? 0.78 : 0.2}
                />
              ))
            )}
            <g transform={`translate(${b.x + b.w / 2}, ${565 - b.h})`}>
              <rect x={-38} y={-13} width={76} height={22} rx={6} fill="rgba(15,23,42,0.95)" stroke={b.c} strokeWidth={1.8} />
              <text x={0} y={3} textAnchor="middle" fill={b.c} fontSize={11} fontWeight={800} fontFamily="system-ui, sans-serif">
                {b.sign}
              </text>
            </g>
          </g>
        ))}
      </g>

      {/* Right Ancient Village */}
      <g transform="translate(860, 495)">
        {[
          { x: 0, w: 86, h: 64 },
          { x: 102, w: 106, h: 80 },
          { x: 224, w: 82, h: 58 },
        ].map((h, i) => (
          <g key={i} transform={`translate(${h.x}, ${80 - h.h})`}>
            <rect x={0} y={0} width={h.w} height={h.h} rx={6} fill="#1E293B" stroke="#334155" strokeWidth={2} />
            <path d={`M ${h.w * 0.15} 0 Q ${h.w * 0.5} -18 ${h.w * 0.85} 0`} fill="#334155" />
            <rect x={h.w * 0.4} y={h.h * 0.42} width={16} height={24} rx={8} fill="#FBBF24" opacity={0.85} />
          </g>
        ))}
      </g>

      {/* Ground Hills */}
      <path d="M 0 570 Q 420 510 860 565 T 1280 545 L 1280 720 L 0 720 Z" fill="#0B132B" />
      <path d="M 0 605 Q 520 565 1280 600 L 1280 720 L 0 720 Z" fill="#060913" />

      <StylizedCharacter
        x={walkX2}
        y={465}
        scale={0.95}
        frame={frame}
        phaseOffset={1.2}
        primaryColor="#8B5CF6"
        secondaryColor="#6D28D9"
        lookingUp
        label={speakerNames[1]}
      />
      <StylizedCharacter
        x={walkX1}
        y={470}
        scale={1.04}
        frame={frame}
        primaryColor="#0EA5E9"
        secondaryColor="#0369A1"
        holdingLantern
        lookingUp
        label={speakerNames[0]}
      />
    </svg>
  );
};

/**
 * ESCENA 2: Observatorio con astrolabio geométrico (@remotion/shapes) y 3 hipótesis conectadas por arco D3.
 */
const ObservatoryQuestionScene: React.FC<{
  frame: number;
  fps: number;
  progress: number;
}> = ({ frame, fps, progress }) => {
  const arcEvo = evolvePath(Math.min(1, progress * 1.4), OBSERVATORY_ARC);
  const cards = [
    { label: '1. Conjunción', sub: 'Júpiter & Saturno', x: 260, y: 205, color: '#FBBF24', delay: 6 },
    { label: '2. Supernova', sub: 'Estallido estelar', x: 640, y: 155, color: '#38BDF8', delay: 18 },
    { label: '3. Cometa', sub: 'Órbita con cola', x: 1020, y: 205, color: '#A78BFA', delay: 30 },
  ];

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <path
        d={OBSERVATORY_ARC}
        fill="none"
        stroke="rgba(56, 189, 248, 0.45)"
        strokeWidth={3}
        strokeDasharray={arcEvo.strokeDasharray}
        strokeDashoffset={arcEvo.strokeDashoffset}
      />

      {cards.map((c) => {
        const s = spring({ frame: Math.max(0, frame - c.delay), fps, config: { damping: 14 } });
        const floatY = Math.sin(frame * 0.05 + c.delay) * 8;
        return (
          <g key={c.label} transform={`translate(${c.x}, ${c.y + floatY}) scale(${s})`}>
            <line x1={0} y1={46} x2={640 - c.x} y2={480 - (c.y + floatY)} stroke={`${c.color}44`} strokeWidth={2} strokeDasharray="6 6" />
            <rect x={-125} y={-46} width={250} height={92} rx={20} fill="rgba(13, 18, 33, 0.92)" stroke={c.color} strokeWidth={2.5} />
            <text x={0} y={-6} textAnchor="middle" fill={c.color} fontSize={23} fontWeight={800} fontFamily="system-ui, sans-serif">
              {c.label}
            </text>
            <text x={0} y={24} textAnchor="middle" fill="#CBD5E1" fontSize={15} fontWeight={600} fontFamily="system-ui, sans-serif">
              {c.sub}
            </text>
          </g>
        );
      })}

      {/* Centered Rotating Astrolabe & Telescope */}
      <g transform="translate(640, 495)">
        <path d={CENTERED_OCTAGON} fill="rgba(13, 18, 33, 0.8)" stroke="#FBBF24" strokeWidth={2.5} transform={`rotate(${frame * 0.35})`} />
        <circle cx={0} cy={0} r={80} fill="none" stroke="#38BDF8" strokeWidth={2} strokeDasharray="7 6" />
        <g transform="rotate(-24)">
          <rect x={-72} y={-14} width={144} height={28} rx={9} fill="#1E293B" stroke="#38BDF8" strokeWidth={2.5} />
          <circle cx={72} cy={0} r={16} fill="#0EA5E9" opacity={0.85} />
        </g>
        <line x1={0} y1={14} x2={-38} y2={98} stroke="#94A3B8" strokeWidth={5.5} strokeLinecap="round" />
        <line x1={0} y1={14} x2={38} y2={98} stroke="#94A3B8" strokeWidth={5.5} strokeLinecap="round" />
      </g>
    </svg>
  );
};

/**
 * ESCENA 3: Triple Conjunción Júpiter–Saturno con arco D3 (~1°), 4 lunas y encuentros cronológicos alineados.
 */
const ConjunctionVisual: React.FC<{
  frame: number;
  localProgress: number;
  opacity: number;
}> = ({ frame, localProgress, opacity }) => {
  const conjWave = Math.sin(localProgress * Math.PI * 3);
  const jupiterX = 680 - 155 + (1 - Math.abs(conjWave)) * 95;
  const jupiterY = 330 - Math.sin(localProgress * Math.PI) * 20;
  const saturnX = 680 + 170 - (1 - Math.abs(conjWave)) * 100;
  const saturnY = 330 + Math.sin(localProgress * Math.PI) * 18;
  const alignedGlow = Math.max(0, 1 - Math.abs(saturnX - jupiterX) / 260);
  const moonAngle = frame * 0.06;
  const activePass = localProgress < 0.33 ? 1 : localProgress < 0.66 ? 2 : 3;

  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id="jupGrad" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="65%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </radialGradient>
        <radialGradient id="satGrad" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="65%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#854D0E" />
        </radialGradient>
      </defs>

      {/* Sun + Earth Observation Perspective (Left) */}
      <g transform="translate(130, 480)">
        <circle cx={0} cy={0} r={68} fill="rgba(251, 191, 36, 0.14)" />
        <circle cx={0} cy={0} r={34} fill="#F59E0B" />
        <text x={0} y={58} textAnchor="middle" fill="#FDE68A" fontSize={14} fontWeight={700} fontFamily="system-ui, sans-serif">
          Sol
        </text>
      </g>
      <g transform="translate(260, 445)">
        <path d={DEGREE_SECTOR_PATH} fill="rgba(56, 189, 248, 0.12)" stroke="rgba(56, 189, 248, 0.35)" strokeWidth={1.5} />
        <circle cx={0} cy={0} r={18} fill="#0284C7" stroke="#34D399" strokeWidth={2.5} />
        <text x={0} y={40} textAnchor="middle" fill="#BAE6FD" fontSize={14} fontWeight={700} fontFamily="system-ui, sans-serif">
          Tierra (7 a. C.)
        </text>
        <polygon
          points={`0,0 ${jupiterX - 260},${jupiterY - 445} ${saturnX - 260},${saturnY - 445}`}
          fill="rgba(56, 189, 248, 0.08)"
          stroke="rgba(56, 189, 248, 0.25)"
          strokeDasharray="6 6"
        />
      </g>

      {/* Concentric Orbits */}
      <ellipse cx={680} cy={335} rx={390} ry={130} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth={2} strokeDasharray="8 8" />
      <ellipse cx={680} cy={335} rx={265} ry={88} fill="none" stroke="rgba(251,191,36,0.28)" strokeWidth={2} strokeDasharray="6 6" />

      <circle cx={(jupiterX + saturnX) / 2} cy={(jupiterY + saturnY) / 2} r={130 + alignedGlow * 70} fill={`rgba(253, 224, 71, ${0.15 * alignedGlow})`} />
      <line x1={jupiterX} y1={jupiterY} x2={saturnX} y2={saturnY} stroke="#FDE047" strokeWidth={2.5} strokeDasharray="6 6" opacity={0.45 + 0.55 * alignedGlow} />

      {/* JÚPITER */}
      <g transform={`translate(${jupiterX}, ${jupiterY})`}>
        <ellipse cx={0} cy={0} rx={92} ry={24} fill="none" stroke="rgba(251,191,36,0.2)" strokeWidth={1.2} />
        {[0, 1.6, 3.2, 4.8].map((off, idx) => (
          <circle
            key={idx}
            cx={Math.cos(moonAngle + off) * (78 + idx * 5)}
            cy={Math.sin(moonAngle + off) * (16 + idx * 2.5)}
            r={idx === 2 ? 4.5 : 3.5}
            fill={idx % 2 === 0 ? '#E0F2FE' : '#FDE68A'}
          />
        ))}
        <circle cx={0} cy={0} r={60} fill="url(#jupGrad)" />
        <ellipse cx={0} cy={-18} rx={54} ry={7} fill="#F59E0B" opacity={0.75} />
        <ellipse cx={0} cy={2} rx={59} ry={10} fill="#FEF3C7" opacity={0.4} />
        <ellipse cx={0} cy={20} rx={50} ry={7} fill="#92400E" opacity={0.65} />
        <circle cx={20} cy={14} r={9} fill="#EA580C" />

        <g transform="translate(0, -96)">
          <line x1={0} y1={18} x2={0} y2={34} stroke="#F59E0B" strokeWidth={2} />
          <rect x={-70} y={-18} width={140} height={36} rx={18} fill="rgba(13,18,33,0.92)" stroke="#F59E0B" strokeWidth={2} />
          <text x={0} y={6} textAnchor="middle" fill="#FEF3C7" fontSize={19} fontWeight={800} fontFamily="system-ui, sans-serif">
            Júpiter
          </text>
        </g>
      </g>

      {/* SATURNO */}
      <g transform={`translate(${saturnX}, ${saturnY})`}>
        <ellipse cx={0} cy={0} rx={104} ry={24} transform="rotate(-16)" fill="none" stroke="#FDE047" strokeWidth={12} opacity={0.45} />
        <circle cx={0} cy={0} r={46} fill="url(#satGrad)" />
        <path d="M -100 0 A 100 23 0 0 0 100 0" transform="rotate(-16)" fill="none" stroke="#FEF08A" strokeWidth={7} opacity={0.92} />
        <g transform="translate(0, -90)">
          <line x1={0} y1={18} x2={0} y2={42} stroke="#FDE047" strokeWidth={2} />
          <rect x={-70} y={-18} width={140} height={36} rx={18} fill="rgba(13,18,33,0.92)" stroke="#FDE047" strokeWidth={2} />
          <text x={0} y={6} textAnchor="middle" fill="#FEF9C3" fontSize={19} fontWeight={800} fontFamily="system-ui, sans-serif">
            Saturno
          </text>
        </g>
      </g>

      {/* Top banner & bottom 3 passes aligned symmetrically inside 1280x720 */}
      <g transform="translate(640, 82)">
        <rect x={-230} y={-20} width={460} height={40} rx={20} fill="rgba(13,18,33,0.92)" stroke="rgba(251,191,36,0.6)" strokeWidth={2} />
        <text x={0} y={6} textAnchor="middle" fill="#FDE68A" fontSize={17} fontWeight={700} fontFamily="system-ui, sans-serif">
          Separación aparente ~1° (≈ 2 Lunas llenas)
        </text>
      </g>

      <g transform="translate(640, 620)">
        {[
          { step: 1, label: '1.º Encuentro · Mayo', x: -230 },
          { step: 2, label: '2.º Encuentro · Oct', x: 0 },
          { step: 3, label: '3.º Encuentro · Dic', x: 230 },
        ].map((p) => {
          const active = activePass >= p.step;
          return (
            <g key={p.step} transform={`translate(${p.x}, 0)`}>
              <rect
                x={-98}
                y={-18}
                width={196}
                height={36}
                rx={18}
                fill={active ? 'rgba(251, 191, 36, 0.25)' : 'rgba(13, 18, 33, 0.85)'}
                stroke={active ? '#FBBF24' : '#334155'}
                strokeWidth={1.8}
              />
              <text x={0} y={5} textAnchor="middle" fill={active ? '#FEF08A' : '#94A3B8'} fontSize={14} fontWeight={700} fontFamily="system-ui, sans-serif">
                {p.label}
              </text>
            </g>
          );
        })}
      </g>
    </g>
  );
};

/**
 * ESCENA 4: Supernova centrada en 1280x720 con destello diurno y contraste de registros.
 */
const SupernovaVisual: React.FC<{
  frame: number;
  localProgress: number;
  opacity: number;
}> = ({ frame, localProgress, opacity }) => {
  const novaPulse = 1 + Math.sin(localProgress * Math.PI) * 1.1;
  const novaRing = interpolate(localProgress, [0, 1], [36, 265]);
  const daylightGlow = interpolate(localProgress, [0.15, 0.4, 0.65], [0, 0.28, 0.04], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const sparks = Array.from({ length: 18 }, (_, i) => (i * Math.PI * 2) / 18);

  return (
    <g opacity={opacity}>
      <rect x={0} y={0} width={1280} height={720} fill="#38BDF8" opacity={daylightGlow} />

      <g transform="translate(640, 345)">
        <ellipse cx={0} cy={0} rx={170 * novaPulse} ry={105 * novaPulse} transform="rotate(28)" fill="rgba(168, 85, 247, 0.16)" />
        <ellipse cx={0} cy={0} rx={170 * novaPulse} ry={105 * novaPulse} transform="rotate(-32)" fill="rgba(56, 189, 248, 0.16)" />

        <circle cx={0} cy={0} r={novaRing} fill="none" stroke="#38BDF8" strokeWidth={5} opacity={1 - localProgress} />
        <circle cx={0} cy={0} r={novaRing * 0.68} fill="none" stroke="#F472B6" strokeWidth={7} opacity={(1 - localProgress) * 0.85} />
        <circle cx={0} cy={0} r={115 * novaPulse} fill="rgba(56, 189, 248, 0.2)" />

        {sparks.map((ang, i) => {
          const dist = 55 + localProgress * (175 + (i % 3) * 28);
          return (
            <circle
              key={i}
              cx={Math.cos(ang + frame * 0.01) * dist}
              cy={Math.sin(ang + frame * 0.01) * dist}
              r={i % 3 === 0 ? 5.5 : 3.5}
              fill={i % 2 === 0 ? '#7DD3FC' : '#FDE047'}
              opacity={1 - localProgress * 0.65}
            />
          );
        })}

        <g transform={`rotate(${frame * 2})`} opacity={0.55}>
          <polygon points="0,0 -14,-155 14,-155" fill="rgba(224, 242, 254, 0.35)" />
          <polygon points="0,0 -14,155 14,155" fill="rgba(224, 242, 254, 0.35)" />
        </g>

        <path d={CENTERED_STAR_4} transform={`scale(${0.8 + novaPulse * 0.4}) rotate(${frame * 0.45})`} fill="#E0F2FE" />
        <circle cx={0} cy={0} r={26} fill="#FFFFFF" />

        <g transform="translate(0, -245)">
          <rect x={-185} y={-20} width={370} height={40} rx={20} fill="rgba(13,18,33,0.92)" stroke="#38BDF8" strokeWidth={2} />
          <text x={0} y={6} textAnchor="middle" fill="#E0F2FE" fontSize={18} fontWeight={800} fontFamily="system-ui, sans-serif">
            Supernova / Nova · Visible incluso de día
          </text>
        </g>

        <g transform="translate(0, 265)">
          <rect x={-265} y={-20} width={530} height={40} rx={20} fill="rgba(15,23,42,0.92)" stroke="rgba(148,163,184,0.45)" strokeWidth={1.8} />
          <text x={0} y={6} textAnchor="middle" fill="#CBD5E1" fontSize={16} fontWeight={600} fontFamily="system-ui, sans-serif">
            Sin registros astronómicos chinos o coreanos en el 7 a. C.
          </text>
        </g>
      </g>
    </g>
  );
};

/**
 * ESCENA 5: Cometa con curva D3 suave + <Trail> de @remotion/motion-blur.
 */
const CometFlybyLayer: React.FC<{
  localProgress: number;
  opacity: number;
}> = ({ localProgress, opacity }) => {
  const pathEvo = evolvePath(localProgress, COMET_PATH);
  const pt = getPointAtLength(COMET_PATH, localProgress * COMET_PATH_LEN) ?? { x: 140, y: 210 };

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity }}>
      <path
        d={COMET_PATH}
        fill="none"
        stroke="rgba(167, 139, 250, 0.4)"
        strokeWidth={3}
        strokeDasharray={pathEvo.strokeDasharray}
        strokeDashoffset={pathEvo.strokeDashoffset}
      />

      {/* Sun + Solar Wind reference */}
      <g transform="translate(150, 520)">
        <circle cx={0} cy={0} r={38} fill="#F59E0B" />
        <text x={0} y={60} textAnchor="middle" fill="#FDE68A" fontSize={15} fontWeight={700} fontFamily="system-ui, sans-serif">
          Viento Solar ↗
        </text>
      </g>

      <g transform={`translate(${pt.x}, ${pt.y}) rotate(14)`}>
        <polygon points="0,0 -390,-75 -330,-16" fill="rgba(56, 189, 248, 0.42)" />
        <polygon points="0,0 -320,-28 -305,34" fill="rgba(253, 224, 71, 0.32)" />
        <circle cx={0} cy={0} r={42} fill="rgba(167, 139, 250, 0.36)" />
        <polygon points="-14,-10 9,-15 19,2 7,17 -15,12" fill="#E0F2FE" />
        <g transform="translate(0, -70) rotate(-14)">
          <rect x={-120} y={-18} width={240} height={36} rx={18} fill="rgba(13,18,33,0.92)" stroke="#A78BFA" strokeWidth={2} />
          <text x={0} y={6} textAnchor="middle" fill="#EDE9FE" fontSize={17} fontWeight={800} fontFamily="system-ui, sans-serif">
            Cometa (Coma y Cola)
          </text>
        </g>
      </g>

      <g transform="translate(640, 625)">
        <rect x={-260} y={-20} width={520} height={40} rx={20} fill="rgba(15,23,42,0.92)" stroke="rgba(167,139,250,0.48)" strokeWidth={1.8} />
        <text x={0} y={6} textAnchor="middle" fill="#CBD5E1" fontSize={16} fontWeight={600} fontFamily="system-ui, sans-serif">
          Crónicas antiguas: no describen cola ni guía pacífica
        </text>
      </g>
    </svg>
  );
};

/**
 * ESCENA 6: Fusión Estelar con plasma orgánico (@remotion/noise) perfectamente centrado.
 */
const FusionVisual: React.FC<{
  frame: number;
  localProgress: number;
  opacity: number;
}> = ({ frame, localProgress, opacity }) => {
  const approach = Math.sin(localProgress * Math.PI);
  const hOffset = 185 * (1 - approach * 0.78);
  const flash = Math.max(0, approach - 0.68) * 3.1;
  const flares = Array.from({ length: 14 }, (_, i) => (i * Math.PI * 2) / 14);

  return (
    <g opacity={opacity} transform="translate(640, 355)">
      {flares.map((ang, i) => {
        const n = noise2D(`fl-${i}`, frame * 0.03, i);
        const r = 215 + n * 18;
        return (
          <circle
            key={i}
            cx={Math.cos(ang + frame * 0.004) * r}
            cy={Math.sin(ang + frame * 0.004) * r}
            r={18 + Math.abs(n) * 9}
            fill="rgba(249, 115, 22, 0.25)"
          />
        );
      })}

      <circle cx={0} cy={0} r={212} fill="rgba(234, 88, 12, 0.16)" stroke="rgba(251, 146, 60, 0.55)" strokeWidth={3} />
      <circle cx={0} cy={0} r={155} fill="rgba(245, 158, 11, 0.14)" stroke="rgba(251, 191, 36, 0.35)" strokeWidth={2} strokeDasharray="8 8" />
      <circle cx={0} cy={0} r={110} fill="rgba(254, 240, 138, 0.16)" />
      <circle cx={0} cy={0} r={105 * (0.6 + flash)} fill={`rgba(254, 240, 138, ${0.5 * flash})`} />

      {[
        { x: -hOffset, y: -42 },
        { x: hOffset, y: 42 },
        { x: -hOffset * 0.72, y: 46 },
        { x: hOffset * 0.72, y: -46 },
      ].map((pos, idx) => (
        <g key={idx} transform={`translate(${pos.x}, ${pos.y})`}>
          <circle cx={0} cy={0} r={28} fill="#0284C7" stroke="#7DD3FC" strokeWidth={3.5} />
          <text x={0} y={8} textAnchor="middle" fill="#FFFFFF" fontSize={19} fontWeight={800} fontFamily="system-ui, sans-serif">
            H⁺
          </text>
        </g>
      ))}

      <g opacity={Math.min(1, flash * 1.4)} transform={`scale(${0.85 + flash * 0.35})`}>
        <circle cx={-13} cy={-8} r={22} fill="#F59E0B" />
        <circle cx={13} cy={8} r={22} fill="#FBBF24" />
        <circle cx={11} cy={-11} r={18} fill="#FEF08A" />
        <circle cx={-11} cy={11} r={18} fill="#D97706" />
        <text x={0} y={7} textAnchor="middle" fill="#0F172A" fontSize={20} fontWeight={900} fontFamily="system-ui, sans-serif">
          He
        </text>
      </g>

      <g transform="translate(0, -260)">
        <rect x={-195} y={-20} width={390} height={40} rx={20} fill="rgba(13,18,33,0.92)" stroke="#F59E0B" strokeWidth={2} />
        <text x={0} y={6} textAnchor="middle" fill="#FEF3C7" fontSize={18} fontWeight={800} fontFamily="system-ui, sans-serif">
          Fusión Nuclear: 4 H⁺ → He + Energía
        </text>
      </g>

      <g transform="translate(0, 270)">
        <rect x={-160} y={-18} width={320} height={36} rx={18} fill="rgba(13,18,33,0.9)" stroke="#FB923C" strokeWidth={1.8} />
        <text x={0} y={5} textAnchor="middle" fill="#FED7AA" fontSize={15} fontWeight={700} fontFamily="system-ui, sans-serif">
          Núcleo estelar · ~15,000,000 °C
        </text>
      </g>
    </g>
  );
};

/**
 * ESCENA 7: Niveles cuánticos + átomo orbital + onda D3 del fotón (E = h·f).
 */
const QuantumVisual: React.FC<{
  frame: number;
  localProgress: number;
  opacity: number;
}> = ({ frame, localProgress, opacity }) => {
  const jumpProgress = (localProgress * 2) % 1;
  const electronOrbit = jumpProgress < 0.4 ? 175 : 98;
  const angle = frame * 0.08;
  const photonTravel = jumpProgress >= 0.4 ? (jumpProgress - 0.4) / 0.6 : 0;
  const waveEvo = evolvePath(Math.min(1, photonTravel * 1.4), PHOTON_WAVE_PATH);

  return (
    <g opacity={opacity}>
      {/* Left: Energy Levels Card */}
      <g transform="translate(210, 360)">
        <rect x={-130} y={-130} width={260} height={260} rx={20} fill="rgba(13,18,33,0.9)" stroke="rgba(139,92,246,0.45)" strokeWidth={2} />
        <text x={0} y={-92} textAnchor="middle" fill="#C4B5FD" fontSize={16} fontWeight={800} fontFamily="system-ui, sans-serif">
          Niveles de Energía
        </text>
        <line x1={-80} y1={-42} x2={80} y2={-42} stroke="#A78BFA" strokeWidth={4} />
        <text x={0} y={-56} textAnchor="middle" fill="#DDD6FE" fontSize={13} fontFamily="system-ui, sans-serif">
          Nivel mayor (n=3)
        </text>
        <line x1={-80} y1={48} x2={80} y2={48} stroke="#38BDF8" strokeWidth={4} />
        <text x={0} y={72} textAnchor="middle" fill="#BAE6FD" fontSize={13} fontFamily="system-ui, sans-serif">
          Nivel menor (n=2)
        </text>
        <line x1={0} y1={-32} x2={0} y2={36} stroke="#FDE047" strokeWidth={4} strokeDasharray="6 4" />
        <polygon points="-7,30 7,30 0,43" fill="#FDE047" />
      </g>

      {/* Center-Right: Atom & Emitted D3 Photon Wave */}
      <g transform="translate(670, 360)">
        <ellipse cx={0} cy={0} rx={185} ry={68} transform="rotate(28)" fill="none" stroke="rgba(139,92,246,0.28)" strokeWidth={2} />
        <ellipse cx={0} cy={0} rx={185} ry={68} transform="rotate(-28)" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth={2} />
        <circle cx={0} cy={0} r={175} fill="none" stroke="rgba(139, 92, 246, 0.55)" strokeWidth={2.5} strokeDasharray="9 7" />
        <circle cx={0} cy={0} r={98} fill="none" stroke="rgba(56, 189, 248, 0.65)" strokeWidth={2.5} />
        <circle cx={0} cy={0} r={30} fill="#8B5CF6" stroke="#DDD6FE" strokeWidth={3.5} />
        <text x={0} y={6} textAnchor="middle" fill="#FFFFFF" fontSize={15} fontWeight={800} fontFamily="system-ui, sans-serif">
          Átomo
        </text>

        <g transform={`translate(${Math.cos(angle) * electronOrbit}, ${Math.sin(angle) * electronOrbit})`}>
          <circle cx={0} cy={0} r={15} fill="#38BDF8" />
          <text x={0} y={-22} textAnchor="middle" fill="#BAE6FD" fontSize={16} fontWeight={700} fontFamily="system-ui, sans-serif">
            e⁻
          </text>
        </g>

        {photonTravel > 0 && (
          <g transform={`translate(${105 + photonTravel * 220}, ${-28 - photonTravel * 45})`}>
            <path
              d={PHOTON_WAVE_PATH}
              fill="none"
              stroke="#FDE047"
              strokeWidth={6}
              strokeLinecap="round"
              strokeDasharray={waveEvo.strokeDasharray}
              strokeDashoffset={waveEvo.strokeDashoffset}
            />
            <path d={CENTERED_SPARK} transform="translate(245, 0)" fill="#FEF08A" />
            <g transform="translate(120, -48)">
              <rect x={-96} y={-18} width={192} height={36} rx={18} fill="rgba(13,18,33,0.92)" stroke="#FDE047" strokeWidth={2} />
              <text x={0} y={6} textAnchor="middle" fill="#FEF9C3" fontSize={17} fontWeight={800} fontFamily="system-ui, sans-serif">
                Fotón · E = h·f
              </text>
            </g>
          </g>
        )}
      </g>
    </g>
  );
};

/**
 * ESCENA 8: Balanza limpia — Asombro por el cielo vs. ruido publicitario.
 */
const CosmicWonderVsAdsScene: React.FC<{
  frame: number;
  progress: number;
  speakerNames: string[];
}> = ({ frame, progress, speakerNames }) => {
  const adsFade = interpolate(progress, [0.25, 0.65, 0.92], [0.95, 0.55, 0.14], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const wonderScale = 0.9 + interpolate(progress, [0.4, 0.95], [0, 0.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Divider */}
      <line x1={640} y1={110} x2={640} y2={610} stroke="rgba(148,163,184,0.22)" strokeWidth={2} strokeDasharray="8 8" />

      {/* Left Column: Cosmic Wonder */}
      <g transform={`translate(340, 260) scale(${wonderScale})`}>
        <circle cx={0} cy={0} r={120} fill="rgba(56, 189, 248, 0.14)" />
        <path d={CENTERED_STAR_4} fill="#FEF08A" />
        <g transform="translate(0, 130)">
          <rect x={-120} y={-18} width={240} height={36} rx={18} fill="rgba(13,18,33,0.92)" stroke="#38BDF8" strokeWidth={2} />
          <text x={0} y={6} textAnchor="middle" fill="#E0F2FE" fontSize={16} fontWeight={800} fontFamily="system-ui, sans-serif">
            Asombro Cósmico
          </text>
        </g>
      </g>

      <StylizedCharacter
        x={340}
        y={525}
        scale={0.86}
        frame={frame}
        primaryColor="#0EA5E9"
        secondaryColor="#0369A1"
        walking={false}
        lookingUp
        label={speakerNames[1]}
      />

      {/* Right Column: Commercial Noise fading */}
      <g transform="translate(940, 355)" opacity={adsFade}>
        {[
          { text: 'COMPRAS YA', y: -120, rot: -5, c: '#FB7185' },
          { text: 'OFERTA -70%', y: -35, rot: 4, c: '#F472B6' },
          { text: 'PUBLICIDAD', y: 50, rot: -3, c: '#FBBF24' },
          { text: 'CONSUMISMO', y: 135, rot: 3, c: '#FB7185' },
        ].map((ad) => (
          <g key={ad.text} transform={`translate(0, ${ad.y}) rotate(${ad.rot})`}>
            <rect x={-115} y={-24} width={230} height={48} rx={12} fill="rgba(15, 23, 42, 0.92)" stroke={ad.c} strokeWidth={2.5} />
            <text x={0} y={7} textAnchor="middle" fill={ad.c} fontSize={18} fontWeight={800} fontFamily="system-ui, sans-serif">
              {ad.text}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
};

/**
 * ESCENA 9 + DESPEDIDA FINAL DE 2 PERSONAS centrada en 1280x720.
 */
const FamilyReflectionScene: React.FC<{
  frame: number;
  fps: number;
  progress: number;
  speakerNames: string[];
  isLastScene: boolean;
}> = ({ frame, fps, progress, speakerNames, isLastScene }) => {
  const showFarewell = isLastScene && progress >= 0.5;
  const familyFade = showFarewell
    ? interpolate(progress, [0.48, 0.56], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    : 1;
  const farewellEnter = showFarewell
    ? spring({ frame: Math.max(0, Math.round((progress - 0.5) * 180)), fps, config: { damping: 14 } })
    : 0;

  const familyApproach = interpolate(progress, [0.1, 0.42], [90, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const embers = Array.from({ length: 10 }, (_, i) => i);

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      {/* Warm Light Garland */}
      <path d="M 220 355 Q 640 280 1060 355" fill="none" stroke="rgba(253, 224, 71, 0.35)" strokeWidth={3} />
      {[-320, -210, -105, 0, 105, 210, 320].map((dx, i) => (
        <circle
          key={i}
          cx={640 + dx}
          cy={320 + (dx * dx) / 2800}
          r={7}
          fill={i % 2 === 0 ? '#FBBF24' : '#38BDF8'}
          opacity={0.7 + 0.3 * Math.sin(frame * 0.1 + i)}
        />
      ))}

      <path d="M 0 580 Q 640 530 1280 580 L 1280 720 L 0 720 Z" fill="#0B132B" />

      {/* Part 1: Family & Solidarity */}
      <g opacity={familyFade}>
        <circle cx={640} cy={530} r={195} fill="rgba(251, 191, 36, 0.15)" />
        {embers.map((i) => {
          const cy = 540 - ((frame * 2 + i * 24) % 160);
          const cx = 640 + noise2D(`emb-${i}`, frame * 0.04, i) * 34;
          return <circle key={i} cx={cx} cy={cy} r={3} fill="#FDE047" opacity={0.72} />;
        })}

        <StylizedCharacter
          x={440 - familyApproach}
          y={455}
          scale={0.96}
          frame={frame}
          primaryColor="#0EA5E9"
          secondaryColor="#0369A1"
          walking={familyApproach > 2}
          holdingLantern
          label="Unión"
        />
        <StylizedCharacter
          x={640}
          y={465}
          scale={0.86}
          frame={frame}
          primaryColor="#10B981"
          secondaryColor="#047857"
          walking={false}
          lookingUp
          label="Esperanza"
        />
        <StylizedCharacter
          x={840 + familyApproach}
          y={455}
          scale={0.96}
          frame={frame}
          phaseOffset={1}
          primaryColor="#8B5CF6"
          secondaryColor="#6D28D9"
          walking={familyApproach > 2}
          label="Solidaridad"
        />
      </g>

      {/* Part 2: Warm 2-Person Farewell & Credits */}
      {showFarewell && (
        <g opacity={farewellEnter}>
          <g transform={`translate(640, 175) scale(${0.9 + 0.1 * farewellEnter})`}>
            <rect
              x={-350}
              y={-92}
              width={700}
              height={176}
              rx={24}
              fill="rgba(13, 18, 33, 0.94)"
              stroke="#FBBF24"
              strokeWidth={2.5}
            />
            <path d={CENTERED_STAR_4} transform="translate(-295, -40) scale(0.42)" fill="#FDE047" />
            <path d={CENTERED_STAR_4} transform="translate(295, -40) scale(0.42)" fill="#38BDF8" />

            <text x={0} y={-28} textAnchor="middle" fill="#FDE047" fontSize={31} fontWeight={900} fontFamily="system-ui, sans-serif">
              ¡Gracias por acompañarnos!
            </text>
            <text x={0} y={14} textAnchor="middle" fill="#E2E8F0" fontSize={18} fontWeight={600} fontFamily="system-ui, sans-serif">
              Ciencia, astronomía y reflexión compartida bajo las estrellas
            </text>
            <text x={0} y={54} textAnchor="middle" fill="#38BDF8" fontSize={21} fontWeight={800} fontFamily="system-ui, sans-serif">
              {speakerNames[0]}  ✦  {speakerNames[1]}
            </text>
          </g>

          <StylizedCharacter
            x={470}
            y={460}
            scale={1}
            frame={frame}
            primaryColor="#8B5CF6"
            secondaryColor="#6D28D9"
            walking={false}
            waving
            holdingLantern
            label={speakerNames[0]}
          />
          <StylizedCharacter
            x={810}
            y={460}
            scale={1}
            frame={frame}
            phaseOffset={1.5}
            primaryColor="#0EA5E9"
            secondaryColor="#0369A1"
            walking={false}
            waving
            label={speakerNames[1]}
          />
        </g>
      )}
    </svg>
  );
};

const GenericEntityArtwork: React.FC<{
  kind: SceneVisualSpec['entities'][number]['kind'];
  color: string;
  label: string;
  sublabel?: string;
  frame: number;
  progress: number;
}> = ({ kind, color, label, sublabel, frame, progress }) => {
  const outerRing =
    d3Arc()({
      innerRadius: 74,
      outerRadius: 79,
      startAngle: 0,
      endAngle: Math.PI * 1.45,
    }) ?? '';

  if (kind === 'person') {
    return (
      <g>
        <circle cx={0} cy={12} r={82} fill={`${color}18`} stroke={color} strokeWidth={2} strokeDasharray="6 6" />
        <StylizedCharacter
          x={0}
          y={-22}
          scale={0.86}
          frame={frame}
          primaryColor={color}
          secondaryColor="#1E293B"
          walking={progress < 0.85}
          lookingUp={progress >= 0.85}
        />
      </g>
    );
  }

  if (kind === 'planet') {
    return (
      <g>
        <circle cx={0} cy={0} r={76} fill={`${color}18`} />
        <ellipse
          cx={0}
          cy={0}
          rx={78}
          ry={22}
          transform="rotate(-18)"
          fill="none"
          stroke={color}
          strokeWidth={3.5}
          opacity={0.75}
        />
        <circle cx={0} cy={0} r={44} fill={color} stroke="rgba(255,255,255,0.45)" strokeWidth={2} />
        <circle cx={-12} cy={-12} r={14} fill="rgba(255,255,255,0.22)" />
        <circle
          cx={Math.cos(frame * 0.06) * 70}
          cy={Math.sin(frame * 0.06) * 20}
          r={6}
          fill="#E2E8F0"
        />
      </g>
    );
  }

  if (kind === 'atom') {
    return (
      <g>
        <circle cx={0} cy={0} r={78} fill={`${color}14`} />
        {[0, 60, 120].map((deg, idx) => {
          const a = frame * 0.09 + idx * 2.1;
          return (
            <g key={deg} transform={`rotate(${deg + frame * 0.35})`}>
              <ellipse cx={0} cy={0} rx={68} ry={24} fill="none" stroke={color} strokeWidth={2.4} opacity={0.75} />
              <circle cx={Math.cos(a) * 68} cy={Math.sin(a) * 24} r={5.5} fill="#F8FAFC" />
            </g>
          );
        })}
        <circle cx={0} cy={0} r={18} fill={color} stroke="#FFFFFF" strokeWidth={2} />
      </g>
    );
  }

  if (kind === 'comet') {
    return (
      <g>
        <circle cx={0} cy={0} r={74} fill={`${color}14`} />
        <path d="M 16 0 L -74 -28 L -54 0 L -74 28 Z" fill={color} opacity={0.45} />
        <path d="M 18 0 L -48 -14 L -36 0 L -48 14 Z" fill="#F8FAFC" opacity={0.75} />
        <circle cx={20} cy={0} r={18} fill={color} stroke="#FFFFFF" strokeWidth={2.5} />
      </g>
    );
  }

  if (kind === 'card') {
    return (
      <g>
        <rect x={-96} y={-52} width={192} height={104} rx={18} fill="rgba(13, 18, 33, 0.94)" stroke={color} strokeWidth={2.4} />
        <rect x={-96} y={-52} width={192} height={12} rx={6} fill={color} opacity={0.85} />
        <text x={0} y={2} textAnchor="middle" fill="#F8FAFC" fontSize={18} fontWeight={800} fontFamily="system-ui, sans-serif">
          {label.slice(0, 18)}
        </text>
        <text x={0} y={28} textAnchor="middle" fill={color} fontSize={14} fontWeight={700} fontFamily="system-ui, sans-serif">
          {(sublabel || 'Dato clave').slice(0, 22)}
        </text>
      </g>
    );
  }

  if (kind === 'star') {
    return (
      <g>
        <circle cx={0} cy={0} r={78} fill={`${color}1A`} />
        <path d={outerRing} transform={`rotate(${frame * 1.4})`} fill={color} opacity={0.75} />
        <path d={CENTERED_STAR_4} transform={`rotate(${frame * 0.9}) scale(1.15)`} fill={color} />
        <circle cx={0} cy={0} r={18} fill="#FFFFFF" opacity={0.88} />
      </g>
    );
  }

  // 'circle'
  return (
    <g>
      <circle cx={0} cy={0} r={76} fill={`${color}1A`} stroke={`${color}66`} strokeWidth={2} />
      <path d={outerRing} transform={`rotate(${-frame * 1.1})`} fill={color} opacity={0.85} />
      <path d={CENTERED_HEX} transform={`rotate(${frame * 0.5}) scale(0.88)`} fill={`${color}44`} stroke={color} strokeWidth={2} />
      <circle cx={0} cy={0} r={24} fill={color} opacity={0.92} />
    </g>
  );
};

const GenericScienceScene: React.FC<{
  frame: number;
  fps: number;
  progress: number;
  spec: SceneVisualSpec;
  speakerNames: string[];
  isLastScene: boolean;
}> = ({ frame, fps, progress, spec, speakerNames, isLastScene }) => {
  const showFarewell = isLastScene && progress >= 0.58 && speakerNames.length >= 2;
  const stageFade = showFarewell
    ? interpolate(progress, [0.56, 0.64], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    : 1;
  const farewellEnter = showFarewell
    ? spring({ frame: Math.max(0, Math.round((progress - 0.58) * 180)), fps, config: { damping: 14 } })
    : 0;

  const entities = (
    spec.entities.length > 0
      ? spec.entities
      : [
          { label: 'Concepto Central', kind: 'star' as const, color: spec.accent_color || '#38BDF8' },
          { label: 'Mecanismo', kind: 'atom' as const, color: '#A78BFA' },
        ]
  ).slice(0, 4);

  const count = entities.length;
  const leftMargin = 175;
  const rightMargin = 1105;
  const stepX = count === 1 ? 0 : (rightMargin - leftMargin) / (count - 1);

  const nodes = entities.map((ent, idx) => {
    const cx = count === 1 ? 640 : leftMargin + stepX * idx;
    const waveOffset = count > 2 ? (idx % 2 === 0 ? -42 : 42) : 0;
    const bob = Math.sin(frame * 0.045 + idx * 1.35) * 11;
    return {
      ent,
      idx,
      cx,
      cy: 345 + waveOffset + bob,
    };
  });

  const connectorLine =
    d3Line<{ cx: number; cy: number }>()
      .x((d) => d.cx)
      .y((d) => d.cy)
      .curve(curveBasis)(nodes) ?? '';

  const connectorEvo = evolvePath(Math.min(1, progress * 2.2), connectorLine);

  const activeBeatIdx = Math.max(
    0,
    spec.beats.findIndex((b) => progress >= b.start_ratio && progress <= b.end_ratio)
  );

  return (
    <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <g opacity={stageFade}>
        {/* Smooth D3 Curved Flow Connecting All Concept Nodes */}
        {nodes.length > 1 && connectorLine && (
          <>
            <path
              d={connectorLine}
              fill="none"
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth={4}
              strokeDasharray="10 10"
            />
            <path
              d={connectorLine}
              fill="none"
              stroke={spec.accent_color || '#38BDF8'}
              strokeWidth={3.5}
              strokeDasharray={connectorEvo.strokeDasharray}
              strokeDashoffset={connectorEvo.strokeDashoffset}
              opacity={0.78}
            />
          </>
        )}

        {/* Active Beat Progress Pills at Bottom of SVG Canvas */}
        {spec.beats.length > 1 && (
          <g transform="translate(640, 650)">
            {spec.beats.map((b, bIdx) => {
              const offsetX = (bIdx - (spec.beats.length - 1) / 2) * 235;
              const isAct = bIdx === activeBeatIdx;
              return (
                <g key={b.id} transform={`translate(${offsetX}, 0)`}>
                  <rect
                    x={-105}
                    y={-18}
                    width={210}
                    height={34}
                    rx={17}
                    fill={isAct ? `${spec.accent_color}33` : 'rgba(13,18,33,0.82)'}
                    stroke={isAct ? spec.accent_color : 'rgba(148,163,184,0.3)'}
                    strokeWidth={isAct ? 2.2 : 1.2}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={isAct ? '#FFFFFF' : '#94A3B8'}
                    fontSize={13}
                    fontWeight={isAct ? 800 : 600}
                    fontFamily="system-ui, sans-serif"
                  >
                    {`${bIdx + 1}. ${b.label.slice(0, 22)}`}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Symmetric Non-Overlapping Entity Nodes */}
        {nodes.map(({ ent, idx, cx, cy }) => {
          const enter = spring({ frame: Math.max(0, frame - idx * 9), fps, config: { damping: 14 } });
          const spotlightBoost =
            spec.beats.length > 1 && idx === activeBeatIdx % count ? 1.07 : 1;

          return (
            <g
              key={`${ent.label}-${idx}`}
              transform={`translate(${cx}, ${cy}) scale(${(enter * spotlightBoost).toFixed(3)})`}
            >
              <GenericEntityArtwork
                kind={ent.kind}
                color={ent.color}
                label={ent.label}
                sublabel={ent.sublabel}
                frame={frame}
                progress={progress}
              />

              {ent.kind !== 'card' && (
                <g transform="translate(0, -112)">
                  <rect
                    x={-114}
                    y={-20}
                    width={228}
                    height={38}
                    rx={19}
                    fill="rgba(13, 18, 33, 0.94)"
                    stroke={ent.color}
                    strokeWidth={2.2}
                  />
                  <text
                    x={0}
                    y={5}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize={16}
                    fontWeight={800}
                    fontFamily="system-ui, sans-serif"
                  >
                    {ent.label.slice(0, 24)}
                  </text>
                </g>
              )}

              {ent.kind !== 'card' && ent.sublabel && (
                <g transform="translate(0, 108)">
                  <rect
                    x={-92}
                    y={-14}
                    width={184}
                    height={26}
                    rx={13}
                    fill="rgba(13, 18, 33, 0.88)"
                    stroke="rgba(148,163,184,0.35)"
                    strokeWidth={1.2}
                  />
                  <text
                    x={0}
                    y={4}
                    textAnchor="middle"
                    fill={ent.color}
                    fontSize={13}
                    fontWeight={700}
                    fontFamily="system-ui, sans-serif"
                  >
                    {ent.sublabel.slice(0, 22)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* Universal 2-Person Farewell Ending for New Stories */}
      {showFarewell && (
        <g opacity={farewellEnter}>
          <g transform={`translate(640, 175) scale(${0.9 + 0.1 * farewellEnter})`}>
            <rect
              x={-350}
              y={-92}
              width={700}
              height={176}
              rx={24}
              fill="rgba(13, 18, 33, 0.94)"
              stroke={spec.accent_color || '#38BDF8'}
              strokeWidth={2.5}
            />
            <path d={CENTERED_STAR_4} transform="translate(-295, -40) scale(0.42)" fill="#FDE047" />
            <path d={CENTERED_STAR_4} transform="translate(295, -40) scale(0.42)" fill="#38BDF8" />

            <text x={0} y={-28} textAnchor="middle" fill="#FDE047" fontSize={31} fontWeight={900} fontFamily="system-ui, sans-serif">
              ¡Gracias por acompañarnos!
            </text>
            <text x={0} y={14} textAnchor="middle" fill="#E2E8F0" fontSize={18} fontWeight={600} fontFamily="system-ui, sans-serif">
              Nos vemos en la próxima historia en Cosmos Studio AI
            </text>
            <text x={0} y={54} textAnchor="middle" fill="#38BDF8" fontSize={21} fontWeight={800} fontFamily="system-ui, sans-serif">
              {speakerNames[0]}  ✦  {speakerNames[1]}
            </text>
          </g>

          <StylizedCharacter
            x={470}
            y={460}
            scale={1}
            frame={frame}
            primaryColor="#8B5CF6"
            secondaryColor="#6D28D9"
            walking={false}
            waving
            holdingLantern
            label={speakerNames[0]}
          />
          <StylizedCharacter
            x={810}
            y={460}
            scale={1}
            frame={frame}
            phaseOffset={1.5}
            primaryColor="#0EA5E9"
            secondaryColor="#0369A1"
            walking={false}
            waving
            label={speakerNames[1]}
          />
        </g>
      )}
    </svg>
  );
};

export const MotionSceneCanvas: React.FC<{
  scene: StoryboardScene;
  spec: SceneVisualSpec;
  hasReferenceImage: boolean;
  speakerNames: string[];
  isLastScene: boolean;
  backgroundImage?: React.ReactNode;
}> = ({ scene, spec, hasReferenceImage, speakerNames, isLastScene, backgroundImage }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const progress = Math.max(0, Math.min(1, frame / Math.max(1, durationInFrames)));
  const backdrop = BACKDROPS[spec.backdrop] ?? BACKDROPS['deep-cosmos'];

  const activeBeat = spec.beats.find(
    (b) => progress >= b.start_ratio && progress <= b.end_ratio
  );

  return (
    <AbsoluteFill style={{ background: backdrop }}>
      {backgroundImage}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          background: hasReferenceImage
            ? 'linear-gradient(180deg, rgba(6,9,19,0.68) 0%, rgba(6,9,19,0.45) 50%, rgba(6,9,19,0.88) 100%)'
            : 'linear-gradient(180deg, rgba(6,9,19,0.35) 0%, rgba(6,9,19,0.02) 35%, rgba(6,9,19,0.12) 70%, rgba(6,9,19,0.72) 100%)',
        }}
      />

      <SceneStage scene={scene} spec={spec} activeBeat={activeBeat}>
        <ViewportCosmosBg frame={frame} progress={progress} accentColor={spec.accent_color} />

        {spec.preset === 'night_walk_city' && (
          <NightWalkCityScene frame={frame} fps={fps} progress={progress} speakerNames={speakerNames} />
        )}
        {spec.preset === 'observatory_question' && (
          <ObservatoryQuestionScene frame={frame} fps={fps} progress={progress} />
        )}
        {spec.preset === 'planet_conjunction' && (
          <>
            {(spec.beats.length > 0 ? spec.beats : [{ id: 'b1', label: '', subtitle: '', kind: 'conjunction' as const, start_ratio: 0, end_ratio: 1 }]).map((beat) => {
              const env = computeBeatEnvelope(progress, beat);
              if (!env.active) return null;
              if (beat.kind === 'comet') {
                return (
                  <Trail key={beat.id} layers={3} lagInFrames={0.8} trailOpacity={0.32}>
                    <CometFlybyLayer localProgress={env.localProgress} opacity={env.opacity} />
                  </Trail>
                );
              }
              return (
                <svg
                  key={beat.id}
                  viewBox="0 0 1280 720"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                >
                  {beat.kind === 'supernova' ? (
                    <SupernovaVisual frame={frame} localProgress={env.localProgress} opacity={env.opacity} />
                  ) : (
                    <ConjunctionVisual frame={frame} localProgress={env.localProgress} opacity={env.opacity} />
                  )}
                </svg>
              );
            })}
          </>
        )}
        {spec.preset === 'supernova_daylight' && (
          <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            <SupernovaVisual frame={frame} localProgress={progress} opacity={1} />
          </svg>
        )}
        {spec.preset === 'comet_chronicle' && (
          <Trail layers={3} lagInFrames={0.8} trailOpacity={0.32}>
            <CometFlybyLayer localProgress={progress} opacity={1} />
          </Trail>
        )}
        {spec.preset === 'stellar_fusion' && (
          <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            <FusionVisual frame={frame} localProgress={progress} opacity={1} />
          </svg>
        )}
        {spec.preset === 'quantum_photons' && (
          <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            <QuantumVisual frame={frame} localProgress={progress} opacity={1} />
          </svg>
        )}
        {spec.preset === 'stellar_fusion_quantum' && (
          <svg viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            {(spec.beats.length > 0 ? spec.beats : [{ id: 'f1', label: '', subtitle: '', kind: 'fusion' as const, start_ratio: 0, end_ratio: 1 }]).map((beat) => {
              const env = computeBeatEnvelope(progress, beat);
              if (!env.active) return null;
              if (beat.kind === 'quantum') {
                return <QuantumVisual key={beat.id} frame={frame} localProgress={env.localProgress} opacity={env.opacity} />;
              }
              return <FusionVisual key={beat.id} frame={frame} localProgress={env.localProgress} opacity={env.opacity} />;
            })}
          </svg>
        )}
        {spec.preset === 'cosmic_wonder_vs_ads' && (
          <CosmicWonderVsAdsScene frame={frame} progress={progress} speakerNames={speakerNames} />
        )}
        {spec.preset === 'family_reflection' && (
          <FamilyReflectionScene
            frame={frame}
            fps={fps}
            progress={progress}
            speakerNames={speakerNames}
            isLastScene={isLastScene}
          />
        )}
        {spec.preset === 'science_diagram' && (
          <GenericScienceScene
            frame={frame}
            fps={fps}
            progress={progress}
            spec={spec}
            speakerNames={speakerNames}
            isLastScene={isLastScene}
          />
        )}
      </SceneStage>
    </AbsoluteFill>
  );
};
