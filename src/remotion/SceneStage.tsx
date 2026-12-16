import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import {
  Atom,
  Compass,
  Flame,
  HeartHandshake,
  Lightbulb,
  Mic,
  Orbit,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import type { AnimationPreset, SceneVisualSpec, StoryboardScene, VisualBeat } from '@/lib/types/studio';

interface PresetTelemetry {
  tag: string;
  metrics: Array<{ label: string; value: string }>;
  icon: React.ReactNode;
}

function getPresetTelemetry(preset: AnimationPreset): PresetTelemetry {
  switch (preset) {
    case 'night_walk_city':
      return {
        tag: 'Contexto Histórico',
        metrics: [
          { label: 'Contraste', value: 'Ciudad moderna vs. Belén' },
          { label: 'Estrellas visibles', value: '> 2,500 sin polución' },
        ],
        icon: <Star size={18} color="#38BDF8" />,
      };
    case 'observatory_question':
      return {
        tag: 'Método Científico',
        metrics: [
          { label: 'Hipótesis en estudio', value: '3 explicaciones posibles' },
          { label: 'Fuentes', value: 'Efemérides + crónicas' },
        ],
        icon: <Compass size={18} color="#38BDF8" />,
      };
    case 'planet_conjunction':
      return {
        tag: 'Mecánica Orbital',
        metrics: [
          { label: 'Fecha estimada', value: 'Año 7 a. C. (3 encuentros)' },
          { label: 'Separación visual', value: '~1° angular (predecible)' },
        ],
        icon: <Orbit size={18} color="#FBBF24" />,
      };
    case 'supernova_daylight':
      return {
        tag: 'Astrofísica Estelar',
        metrics: [
          { label: 'Luminosidad', value: 'Visible incluso de día' },
          { label: 'Limitación', value: 'Sin registro chino/coreano' },
        ],
        icon: <Sparkles size={18} color="#38BDF8" />,
      };
    case 'comet_chronicle':
      return {
        tag: 'Cuerpo Menor Solar',
        metrics: [
          { label: 'Estructura', value: 'Coma + doble cola iónica' },
          { label: 'Limitación', value: 'Sin mención de cola ni guía' },
        ],
        icon: <Sparkles size={18} color="#A78BFA" />,
      };
    case 'stellar_fusion':
      return {
        tag: 'Física Nuclear',
        metrics: [
          { label: 'Reacción', value: '4 H⁺ → He + Energía' },
          { label: 'Temperatura núcleo', value: '~15,000,000 °C' },
        ],
        icon: <Flame size={18} color="#F59E0B" />,
      };
    case 'quantum_photons':
      return {
        tag: 'Mecánica Cuántica',
        metrics: [
          { label: 'Ecuación clave', value: 'E = h · f (Fotón)' },
          { label: 'Mecanismo', value: 'Salto electrónico (n₃ → n₂)' },
        ],
        icon: <Atom size={18} color="#A78BFA" />,
      };
    case 'stellar_fusion_quantum':
      return {
        tag: 'Fusión & Cuántica',
        metrics: [
          { label: 'Núcleo estelar', value: 'H → He + Fotones' },
          { label: 'Energía radiante', value: 'E = h · f' },
        ],
        icon: <Atom size={18} color="#8B5CF6" />,
      };
    case 'cosmic_wonder_vs_ads':
      return {
        tag: 'Reflexión Social',
        metrics: [
          { label: 'Perspectiva', value: 'Asombro vs. consumismo' },
          { label: 'Crítica', value: 'Compras impulsivas y ruido' },
        ],
        icon: <ShoppingBag size={18} color="#F472B6" />,
      };
    case 'family_reflection':
      return {
        tag: 'Valores & Cierre',
        metrics: [
          { label: 'Esencia', value: 'Solidaridad, unión y paz' },
          { label: 'Mensaje', value: 'Reflexión y esperanza' },
        ],
        icon: <HeartHandshake size={18} color="#34D399" />,
      };
    default:
      return {
        tag: 'Ciencia & Narrativa',
        metrics: [{ label: 'Formato', value: 'Visualización documental' }],
        icon: <Sparkles size={18} color="#38BDF8" />,
      };
  }
}

export const SceneStage: React.FC<{
  scene: StoryboardScene;
  spec: SceneVisualSpec;
  activeBeat?: VisualBeat;
  children: React.ReactNode;
}> = ({ scene, spec, activeBeat, children }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const headerEnter = spring({ frame, fps, config: { damping: 16 } });
  const exitFrames = Math.min(18, Math.floor(durationInFrames / 5));
  const stageOpacity = interpolate(
    frame,
    [0, 12, Math.max(13, durationInFrames - exitFrames), durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const sidebarEnter = spring({ frame: Math.max(0, frame - 8), fps, config: { damping: 15 } });
  const telemetry = getPresetTelemetry(spec.preset);
  const progressPct = Math.round(
    Math.max(0, Math.min(1, frame / Math.max(1, durationInFrames))) * 100
  );

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '28px 48px 186px 48px',
        gap: 18,
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        boxSizing: 'border-box',
      }}
    >
      {/* Top Progress Strip */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          height: 4,
          width: `${progressPct}%`,
          background: `linear-gradient(90deg, #8B5CF6, ${spec.accent_color || '#38BDF8'})`,
        }}
      />

      {/* ZONE 1: Non-Overlapping Flexbox Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 24,
          minHeight: 92,
          opacity: stageOpacity,
          transform: `translateY(${(1 - headerEnter) * -14}px)`,
        }}
      >
        {/* Left: Scene Badge + On-Screen Scientific Highlight */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 1120 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                padding: '7px 16px',
                borderRadius: 999,
                backgroundColor: 'rgba(13, 18, 33, 0.88)',
                border: '1px solid rgba(139, 92, 246, 0.45)',
                fontSize: 16,
                fontWeight: 800,
                letterSpacing: '0.03em',
                color: '#F8FAFC',
              }}
            >
              <span style={{ color: '#38BDF8' }}>ESCENA {scene.scene_number}</span>
              <span style={{ opacity: 0.35 }}>·</span>
              <span>{scene.title}</span>
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 14px',
                borderRadius: 999,
                backgroundColor: 'rgba(13, 18, 33, 0.78)',
                border: '1px solid rgba(148, 163, 184, 0.22)',
                fontSize: 14,
                fontWeight: 600,
                color: '#CBD5E1',
              }}
            >
              <Mic size={14} color="#A78BFA" />
              <span>{scene.speaker}</span>
            </div>
          </div>

          {scene.on_screen_text && (
            <div
              style={{
                fontSize: 25,
                fontWeight: 800,
                color: '#F8FAFC',
                letterSpacing: '-0.01em',
                textShadow: '0 2px 16px rgba(0, 0, 0, 0.75)',
              }}
            >
              {scene.on_screen_text}
            </div>
          )}
        </div>

        {/* Right: Active Beat Pill */}
        {activeBeat && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '10px 18px',
              borderRadius: 16,
              backgroundColor: 'rgba(13, 18, 33, 0.9)',
              border: `1px solid ${spec.accent_color}55`,
              boxShadow: '0 10px 26px rgba(0,0,0,0.35)',
              maxWidth: 480,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: `${spec.accent_color}22`,
                border: `1px solid ${spec.accent_color}55`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {telemetry.icon}
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#F8FAFC' }}>
                {activeBeat.label}
              </div>
              {activeBeat.subtitle && (
                <div style={{ fontSize: 12.5, color: '#94A3B8', marginTop: 2 }}>
                  {activeBeat.subtitle}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ZONE 2: Aligned 2-Column Stage Grid (Left Visual Viewport + Right Info Sidebar) */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 390px',
          gap: 24,
          alignItems: 'stretch',
          opacity: stageOpacity,
        }}
      >
        {/* Left Main Visual Stage Frame (bounded 1280x720 coordinate system) */}
        <div
          style={{
            position: 'relative',
            borderRadius: 24,
            overflow: 'hidden',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            backgroundColor: 'rgba(6, 9, 19, 0.52)',
            boxShadow: 'inset 0 0 60px rgba(0,0,0,0.45), 0 18px 40px rgba(0,0,0,0.35)',
          }}
        >
          {children}
        </div>

        {/* Right Fixed Sidebar (Telemetry + Curious Fact — Zero Overlaps!) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 16,
            transform: `translateX(${(1 - sidebarEnter) * 24}px)`,
            opacity: sidebarEnter,
          }}
        >
          {/* Scientific Telemetry Card */}
          <div
            style={{
              borderRadius: 20,
              padding: '20px 22px',
              backgroundColor: 'rgba(13, 18, 33, 0.88)',
              border: '1px solid rgba(148, 163, 184, 0.18)',
              boxShadow: '0 14px 30px rgba(0,0,0,0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                {telemetry.icon}
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: '#E2E8F0',
                  }}
                >
                  {telemetry.tag}
                </span>
              </div>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: spec.accent_color || '#38BDF8',
                  backgroundColor: `${spec.accent_color || '#38BDF8'}18`,
                  padding: '3px 10px',
                  borderRadius: 999,
                }}
              >
                {scene.duration.toFixed(1)}s
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {telemetry.metrics.map((m) => (
                <div
                  key={m.label}
                  style={{
                    borderRadius: 12,
                    padding: '10px 14px',
                    backgroundColor: 'rgba(6, 9, 19, 0.75)',
                    border: '1px solid rgba(51, 65, 85, 0.55)',
                  }}
                >
                  <div style={{ fontSize: 11.5, color: '#94A3B8', fontWeight: 600 }}>
                    {m.label}
                  </div>
                  <div style={{ fontSize: 15, color: '#F8FAFC', fontWeight: 700, marginTop: 2 }}>
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Curious Fact Card */}
          {activeBeat?.curious_fact && (
            <div
              style={{
                borderRadius: 20,
                padding: '20px 22px',
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid rgba(251, 191, 36, 0.35)',
                borderLeft: '5px solid #FBBF24',
                boxShadow: '0 14px 32px rgba(0, 0, 0, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  color: '#FBBF24',
                }}
              >
                <Lightbulb size={16} color="#FBBF24" />
                <span>DATO CURIOSO</span>
              </div>
              <div
                style={{
                  fontSize: 15.5,
                  lineHeight: 1.5,
                  color: '#F1F5F9',
                  fontWeight: 500,
                }}
              >
                {activeBeat.curious_fact}
              </div>
            </div>
          )}

          {/* Scene Key Entities Legend */}
          {spec.entities.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              {spec.entities.map((ent, idx) => (
                <div
                  key={`${ent.label}-${idx}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 12px',
                    borderRadius: 999,
                    backgroundColor: 'rgba(13, 18, 33, 0.85)',
                    border: `1px solid ${ent.color}55`,
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: '#E2E8F0',
                  }}
                >
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      backgroundColor: ent.color,
                    }}
                  />
                  <span>{ent.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
