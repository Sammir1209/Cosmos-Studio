import type { SceneVisualSpec, StoryboardScene, VisualBeat, WordTiming } from '@/lib/types/studio';

/**
 * Interpolación determinística ponderada por longitud de palabra y pausas de puntuación
 * como respaldo cuando un segmento aún no tiene word_timings exactos.
 */
export function computeWeightedWordTimings(text: string, durationSeconds: number): WordTiming[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const safeDur = Math.max(0.4, durationSeconds);

  const weights = words.map((w) => {
    const base = Math.max(2, w.replace(/[.,;:¡!¿?"'()]/g, '').length);
    const pauseBonus = /[.,;:!?]/.test(w.slice(-1)) ? 3.5 : 0;
    return base + pauseBonus;
  });
  const totalWeight = Math.max(1, weights.reduce((a, b) => a + b, 0));

  let cursor = 0;
  return words.map((word, idx) => {
    const share = (weights[idx] / totalWeight) * safeDur;
    const start = Number(cursor.toFixed(3));
    const end = Number(Math.min(safeDur, cursor + share).toFixed(3));
    cursor = end;
    return { word, start, end: Math.max(start + 0.04, end) };
  });
}

/**
 * Calcula qué palabra se está pronunciando exactamente en `relativeTimeSec` usando
 * `word_timings` reales (TTS WordBoundary / Gemini Audio) o interpolación ponderada.
 */
export function resolveActiveWordState(
  text: string,
  segmentDurationSec: number,
  relativeTimeSec: number,
  wordTimings?: WordTiming[]
): { activeWordIdx: number; wordLocalProgress: number } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return { activeWordIdx: 0, wordLocalProgress: 0 };
  }

  const clampedTime = Math.max(0, relativeTimeSec);
  const timings =
    wordTimings && wordTimings.length > 0
      ? wordTimings
      : computeWeightedWordTimings(text, segmentDurationSec);

  if (timings.length === words.length) {
    for (let i = 0; i < timings.length; i++) {
      const t = timings[i];
      if (clampedTime < t.start) {
        return { activeWordIdx: i, wordLocalProgress: 0 };
      }
      if (clampedTime <= t.end) {
        const span = Math.max(0.05, t.end - t.start);
        return {
          activeWordIdx: i,
          wordLocalProgress: Math.max(0, Math.min(1, (clampedTime - t.start) / span)),
        };
      }
    }
    return { activeWordIdx: words.length - 1, wordLocalProgress: 1 };
  }

  // Diferente cantidad de tokens (p. ej. guiones o abreviaturas): mapeo proporcional exacto en el tiempo real
  let tIdx = timings.length - 1;
  let sub = 1;
  for (let i = 0; i < timings.length; i++) {
    const t = timings[i];
    if (clampedTime < t.start) {
      tIdx = i;
      sub = 0;
      break;
    }
    if (clampedTime <= t.end) {
      tIdx = i;
      sub = Math.max(0, Math.min(1, (clampedTime - t.start) / Math.max(0.05, t.end - t.start)));
      break;
    }
  }

  const exactFloat = ((tIdx + sub) / Math.max(1, timings.length)) * words.length;
  const activeWordIdx = Math.max(0, Math.min(words.length - 1, Math.floor(exactFloat)));
  const wordLocalProgress = Math.max(0, Math.min(1, exactFloat - activeWordIdx));
  return { activeWordIdx, wordLocalProgress };
}

export interface SceneTransitionTiming {
  scene: StoryboardScene;
  baseFrames: number;
  transitionAfterFrames: number;
  sequenceDurationFrames: number;
  startFrame: number;
}

/**
 * Calcula las duraciones compensadas para TransitionSeries de modo que los
 * solapamientos entre escenas no adelanten ni desfasen el audio ni los subtítulos.
 */
export function computeTransitionTimeline(
  scenes: StoryboardScene[],
  fps: number
): {
  items: SceneTransitionTiming[];
  totalDurationFrames: number;
} {
  if (scenes.length === 0) {
    return { items: [], totalDurationFrames: Math.max(1, fps) };
  }

  const defaultTransitionFrames = Math.max(8, Math.round(fps * 0.65)); // ~20 frames @ 30fps
  const baseFramesList = scenes.map((s) => Math.max(15, Math.round(s.duration * fps)));

  let cursor = 0;
  const items: SceneTransitionTiming[] = scenes.map((scene, idx) => {
    const baseFrames = baseFramesList[idx];
    const hasNext = idx < scenes.length - 1;
    const nextBase = hasNext ? baseFramesList[idx + 1] : 0;

    const rawTransition =
      hasNext && scene.transition !== 'none'
        ? Math.min(
            defaultTransitionFrames,
            Math.floor(baseFrames / 3),
            Math.floor(nextBase / 3)
          )
        : 0;
    const transitionAfterFrames = Math.max(0, rawTransition);
    const sequenceDurationFrames = baseFrames + transitionAfterFrames;

    const item: SceneTransitionTiming = {
      scene,
      baseFrames,
      transitionAfterFrames,
      sequenceDurationFrames,
      startFrame: cursor,
    };
    cursor += baseFrames;
    return item;
  });

  return {
    items,
    totalDurationFrames: Math.max(1, cursor),
  };
}

function distributeBeatRatios(
  beats: Array<Omit<VisualBeat, 'start_ratio' | 'end_ratio'>>
): VisualBeat[] {
  const n = Math.max(1, beats.length);
  return beats.map((b, idx) => ({
    ...b,
    start_ratio: Number((idx / n).toFixed(3)),
    end_ratio: Number(((idx + 1) / n).toFixed(3)),
  }));
}

/**
 * Infiere un SceneVisualSpec único e innovador adaptado al texto real de la escena
 * para que ninguna escena repita la animación de otra.
 */
export function resolveVisualSpec(scene: StoryboardScene): SceneVisualSpec {
  if (scene.visual_spec) {
    return scene.visual_spec;
  }

  const text = `${scene.title} ${scene.narration_text} ${scene.visual_description}`.toLowerCase();

  // Escena 2 (Pregunta astronómica / observatorio vs mito)
  if (/qu[eé]\s+fen[oó]meno|astron[oó]mic.*inspir|explora\s+varias\s+explicaciones/.test(text) && !/conjun|supernova|cometa/.test(text)) {
    return {
      preset: 'observatory_question',
      backdrop: 'deep-cosmos',
      accent_color: '#38BDF8',
      beats: [
        {
          id: 'auto-obs',
          label: 'Astronomía Moderna vs. Mito',
          subtitle: 'Tres explicaciones posibles bajo estudio científico',
          curious_fact:
            'La astronomía moderna combina efemérides planetarias por computadora con tablillas babilónicas de hace más de 2,000 años.',
          kind: 'observatory',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Observatorio', kind: 'star', color: '#38BDF8' },
        { label: '3 Hipótesis', kind: 'circle', color: '#FBBF24' },
      ],
    };
  }

  const hasConjunction = /conjun|j[uú]piter|saturno/.test(text);
  const hasSupernova = /supernova|\bnova\b|explosi[oó]n/.test(text);
  const hasComet = /cometa|cola luminosa|coma/.test(text);

  // Escena multi-hipótesis (ej. seed de 4 escenas) vs Escenas individuales 3, 4, 5
  if (hasConjunction && !hasSupernova && !hasComet) {
    return {
      preset: 'planet_conjunction',
      backdrop: 'deep-cosmos',
      accent_color: '#FBBF24',
      beats: [
        {
          id: 'auto-conj',
          label: 'Triple Conjunción Júpiter–Saturno (7 a. C.)',
          subtitle: 'Alineación orbital (~1° de separación visual)',
          curious_fact:
            'En el 7 a. C. Júpiter y Saturno se acercaron 3 veces en el cielo; Johannes Kepler estudió este fenómeno en 1603.',
          kind: 'conjunction',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Júpiter', kind: 'planet', color: '#F59E0B' },
        { label: 'Saturno', kind: 'planet', color: '#FDE047' },
      ],
    };
  }

  if (hasSupernova && !hasConjunction && !hasComet) {
    return {
      preset: 'supernova_daylight',
      backdrop: 'deep-cosmos',
      accent_color: '#38BDF8',
      beats: [
        {
          id: 'auto-nova',
          label: 'Supernova o Nova',
          subtitle: 'Capaz de brillar incluso de día · Sin registro chino/coreano',
          curious_fact:
            'Una supernova puede brillar más que toda su galaxia junta y ser visible incluso a plena luz del día durante semanas.',
          kind: 'supernova',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [{ label: 'Supernova', kind: 'star', color: '#38BDF8' }],
    };
  }

  if (hasComet && !hasConjunction && !hasSupernova) {
    return {
      preset: 'comet_chronicle',
      backdrop: 'nebula-violet',
      accent_color: '#A78BFA',
      beats: [
        {
          id: 'auto-comet',
          label: 'Cometa con Coma y Cola',
          subtitle: 'Crónicas históricas no lo describen como guía pacífica',
          curious_fact:
            'La cola iónica de un cometa siempre apunta en dirección contraria al Sol debido a la fuerza del viento solar.',
          kind: 'comet',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [{ label: 'Cometa', kind: 'comet', color: '#A78BFA' }],
    };
  }

  if (hasConjunction || hasSupernova || hasComet) {
    const rawBeats: Array<Omit<VisualBeat, 'start_ratio' | 'end_ratio'>> = [];
    const entities: SceneVisualSpec['entities'] = [];

    if (hasConjunction) {
      rawBeats.push({
        id: 'auto-conj',
        label: 'Triple Conjunción Júpiter–Saturno',
        subtitle: 'Alineación orbital (~1° · Explicación posible)',
        curious_fact:
          'En el 7 a. C. Júpiter y Saturno se acercaron 3 veces en el cielo; Johannes Kepler calculó esta triple conjunción en 1603.',
        kind: 'conjunction',
      });
      entities.push(
        { label: 'Júpiter', kind: 'planet', color: '#F59E0B' },
        { label: 'Saturno', kind: 'planet', color: '#FDE047' }
      );
    }
    if (hasSupernova) {
      rawBeats.push({
        id: 'auto-nova',
        label: 'Supernova o Nova',
        subtitle: 'Estallido estelar luminoso (sin registros coincidentes)',
        curious_fact:
          'Una supernova puede brillar más que toda su galaxia junta y llegar a ser visible incluso a plena luz del día.',
        kind: 'supernova',
      });
      entities.push({ label: 'Supernova', kind: 'star', color: '#38BDF8' });
    }
    if (hasComet) {
      rawBeats.push({
        id: 'auto-comet',
        label: 'Cometa Luminoso',
        subtitle: 'Coma brillante y cola en el cielo',
        curious_fact:
          'La cola iónica de un cometa siempre apunta en dirección contraria al Sol porque es empujada por el viento solar.',
        kind: 'comet',
      });
      entities.push({ label: 'Cometa', kind: 'comet', color: '#A78BFA' });
    }

    return {
      preset: 'planet_conjunction',
      backdrop: 'deep-cosmos',
      accent_color: '#FBBF24',
      beats: distributeBeatRatios(rawBeats),
      entities,
    };
  }

  const hasFusion = /fusi[oó]n|hidr[oó]geno|helio|coraz[oó]n mismo de las estrellas/.test(text);
  const hasQuantum = /fot[oó]n|cu[aá]nt|electr[oó]n|e\s*=\s*h/.test(text);

  if (hasFusion && !hasQuantum) {
    return {
      preset: 'stellar_fusion',
      backdrop: 'solar-core',
      accent_color: '#F59E0B',
      beats: [
        {
          id: 'auto-fusion',
          label: 'Fusión Estelar en el Núcleo (H → He)',
          subtitle: 'Altas temperaturas y presiones liberan energía',
          curious_fact:
            'El Sol fusiona cerca de 600 millones de toneladas de hidrógeno en helio cada segundo a unos 15 millones de °C.',
          kind: 'fusion',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Hidrógeno (H)', kind: 'atom', color: '#38BDF8' },
        { label: 'Helio (He)', kind: 'atom', color: '#FBBF24' },
      ],
    };
  }

  if (hasQuantum && !hasFusion) {
    return {
      preset: 'quantum_photons',
      backdrop: 'deep-cosmos',
      accent_color: '#A78BFA',
      beats: [
        {
          id: 'auto-quantum',
          label: 'Física Cuántica y Fotones (E = h·f)',
          subtitle: 'Salto de electrones entre niveles de energía',
          curious_fact:
            'La luz estelar viaja en paquetes discretos llamados fotones, cuya energía depende directamente de su frecuencia (E = h·f).',
          kind: 'quantum',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [{ label: 'Fotón (E = h·f)', kind: 'circle', color: '#A78BFA' }],
    };
  }

  if (hasFusion || hasQuantum) {
    return {
      preset: 'stellar_fusion_quantum',
      backdrop: 'solar-core',
      accent_color: '#8B5CF6',
      beats: distributeBeatRatios([
        {
          id: 'auto-fusion',
          label: 'Fusión Estelar (H → He)',
          subtitle: 'Núcleos de hidrógeno formando helio',
          curious_fact:
            'En su núcleo, una estrella como el Sol fusiona cerca de 600 millones de toneladas de hidrógeno en helio cada segundo.',
          kind: 'fusion',
        },
        {
          id: 'auto-quantum',
          label: 'Fotones y Luz Cuántica',
          subtitle: 'Salto de electrón · E = h · f',
          curious_fact:
            'La luz estelar viaja en paquetes de energía llamados fotones, cuya energía depende directamente de su frecuencia (E = h·f).',
          kind: 'quantum',
        },
      ]),
      entities: [
        { label: 'Hidrógeno (H)', kind: 'atom', color: '#38BDF8' },
        { label: 'Helio (He)', kind: 'atom', color: '#FBBF24' },
        { label: 'Fotón (E = h·f)', kind: 'circle', color: '#A78BFA' },
      ],
    };
  }

  // Escena 8: Asombro cósmico vs saturación publicitaria
  if (/asombro|compras impulsivas|saturaci[oó]n publicitaria|eclipsan/.test(text) && !/solidaridad|esperanza compartida|gracias/.test(text)) {
    return {
      preset: 'cosmic_wonder_vs_ads',
      backdrop: 'warm-night',
      accent_color: '#F472B6',
      beats: [
        {
          id: 'auto-wonder-ads',
          label: 'Asombro Cósmico vs. Saturación Publicitaria',
          subtitle: 'Cuando el consumismo eclipsa lo verdaderamente esencial',
          curious_fact:
            'Contemplar el cielo estrellado activa regiones cerebrales ligadas al asombro, reduciendo el impulso consumista inmediato.',
          kind: 'wonder_ads',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Asombro', kind: 'star', color: '#38BDF8' },
        { label: 'Consumismo', kind: 'card', color: '#FB7185' },
      ],
    };
  }

  // Escena 9 (y despedidas)
  if (/familia|solidaridad|esperanza|reflexi[oó]n|uni[oó]n|centro comercial|gracias/.test(text)) {
    return {
      preset: 'family_reflection',
      backdrop: 'nebula-violet',
      accent_color: '#34D399',
      beats: [
        {
          id: 'auto-family',
          label: 'Solidaridad · Unión · Esperanza',
          subtitle: scene.on_screen_text || 'La verdadera luz compartida',
          curious_fact:
            'El calcio de nuestros huesos y el hierro de nuestra sangre se forjaron dentro de estrellas antiguas antes de formar la Tierra.',
          kind: 'family',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Familia', kind: 'person', color: '#34D399' },
        { label: 'Solidaridad', kind: 'circle', color: '#FBBF24' },
        { label: 'Esperanza', kind: 'star', color: '#38BDF8' },
      ],
    };
  }

  if (/bel[eé]n|cielo|introducci[oó]n|escaparate|ciudad|noche|relato antiguo/.test(text)) {
    return {
      preset: 'night_walk_city',
      backdrop: 'warm-night',
      accent_color: '#38BDF8',
      beats: [
        {
          id: 'auto-walk',
          label: scene.title,
          subtitle: scene.on_screen_text || 'Observando el cielo nocturno',
          curious_fact:
            'En una ciudad moderna iluminada vemos decenas de estrellas, pero en un cielo antiguo sin polución brillaban más de 2,500 a simple vista.',
          kind: 'walk',
          start_ratio: 0,
          end_ratio: 1,
        },
      ],
      entities: [
        { label: 'Caminantes', kind: 'person', color: '#FBBF24' },
        { label: 'Estrella guía', kind: 'star', color: '#38BDF8' },
      ],
    };
  }

  return {
    preset: 'science_diagram',
    backdrop: 'deep-cosmos',
    accent_color: '#38BDF8',
    beats: [
      {
        id: 'auto-diag',
        label: scene.title,
        subtitle: scene.on_screen_text,
        kind: 'diagram',
        start_ratio: 0,
        end_ratio: 1,
      },
    ],
    entities: [
      { label: scene.title, kind: 'star', color: '#38BDF8' },
      { label: scene.speaker, kind: 'person', color: '#A78BFA' },
    ],
  };
}
