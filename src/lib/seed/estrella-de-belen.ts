import type { Project } from '@/lib/types/studio';

export const ESTRELLA_DE_BELEN_PROJECT_ID = 'estrella-de-belen-demo';

/**
 * Proyecto semilla de 180 segundos (3 minutos) narrado por 2 personas,
 * basado en la ficha de trabajo:
 * "La ciencia detrás de la Estrella de Belén: Ciencia, fe y guion audiovisual".
 */
export function createEstrellaDeBelenSeed(): Project {
  const now = new Date().toISOString();

  return {
    id: ESTRELLA_DE_BELEN_PROJECT_ID,
    name: 'La Ciencia detrás de la Estrella de Belén',
    description:
      'Video científico de 3 minutos narrado por dos personas sobre las hipótesis astronómicas posibles de la Estrella de Belén (triple conjunción Júpiter-Saturno, supernova y cometa), la fusión estelar, la luz cuántica (fotones) y una reflexión crítica frente al consumismo navideño.',
    target_duration_seconds: 180,
    language: 'es',
    narrator_count: 2,
    resolution: '1920x1080',
    format: 'landscape-16-9',
    fps: 60,
    phase: 'directed',
    audio_tracks: [],
    transcript: [
      {
        id: 'seg-1',
        track_id: 'narrator-1-placeholder',
        speaker: 'Narrador 1',
        start_time: 0,
        end_time: 15,
        text: 'Cada diciembre nuestras calles se llenan de vitrinas, anuncios y luces artificiales que nos invitan a comprar sin parar. Pero hace más de dos mil años, un relato antiguo hablaba de una luz muy distinta en el cielo nocturno sobre Belén.',
        pause_after_seconds: 0.4,
        section_type: 'introduction',
      },
      {
        id: 'seg-2',
        track_id: 'narrator-2-placeholder',
        speaker: 'Narrador 2',
        start_time: 15,
        end_time: 30,
        text: '¿Qué fenómeno astronómico real pudo haber inspirado esa historia? Más allá del mito o de las postales actuales, la astronomía moderna explora varias explicaciones posibles con rigor científico.',
        pause_after_seconds: 0.6,
        section_type: 'introduction',
      },
      {
        id: 'seg-3',
        track_id: 'narrator-1-placeholder',
        speaker: 'Narrador 1',
        start_time: 30,
        end_time: 46,
        text: 'Una explicación posible es la triple conjunción de Júpiter y Saturno en el año siete antes de Cristo: un evento predecible donde ambos planetas parecieron acercarse tres veces, aunque a simple vista siguen separados por casi un grado angular.',
        pause_after_seconds: 0.4,
        section_type: 'development',
      },
      {
        id: 'seg-4',
        track_id: 'narrator-2-placeholder',
        speaker: 'Narrador 2',
        start_time: 46,
        end_time: 61,
        text: 'Otra posibilidad es una supernova o nova: la explosión violenta de una estrella capaz de brillar durante semanas, incluso de día. Sin embargo, faltan registros chinos o coreanos coincidentes en esa fecha exacta.',
        pause_after_seconds: 0.4,
        section_type: 'development',
      },
      {
        id: 'seg-5',
        track_id: 'narrator-1-placeholder',
        speaker: 'Narrador 1',
        start_time: 61,
        end_time: 75,
        text: 'También se ha propuesto un cometa con su coma y cola luminosa visibles durante semanas; pero las crónicas históricas no describen una cola cometaria ni solían asociar los cometas con una guía pacífica.',
        pause_after_seconds: 0.5,
        section_type: 'development',
      },
      {
        id: 'seg-6',
        track_id: 'narrator-2-placeholder',
        speaker: 'Narrador 2',
        start_time: 75,
        end_time: 102,
        text: 'Más allá de cuál haya sido ese fenómeno, la historia física de toda luz empieza en el corazón mismo de las estrellas. Allí, bajo presiones y temperaturas extremas, ocurre la fusión nuclear: núcleos de hidrógeno se unen para formar helio, liberando enormes cantidades de energía.',
        pause_after_seconds: 0.5,
        section_type: 'scientific_explanation',
      },
      {
        id: 'seg-7',
        track_id: 'narrator-1-placeholder',
        speaker: 'Narrador 1',
        start_time: 102,
        end_time: 130,
        text: 'Y desde la física cuántica, esa energía viaja en paquetes discretos llamados fotones. Cuando un electrón dentro de un átomo salta de un nivel de energía mayor a uno menor, emite un fotón cuya energía sigue exactamente la relación E igual a h por f.',
        pause_after_seconds: 0.6,
        section_type: 'scientific_explanation',
      },
      {
        id: 'seg-8',
        track_id: 'narrator-2-placeholder',
        speaker: 'Narrador 2',
        start_time: 130,
        end_time: 155,
        text: 'Comprender el origen cósmico de la luz estelar nos invita a mirar el cielo con asombro, en enorme contraste con el consumismo navideño, donde las compras impulsivas y la saturación publicitaria eclipsan lo esencial.',
        pause_after_seconds: 0.4,
        section_type: 'conclusion',
      },
      {
        id: 'seg-9',
        track_id: 'narrator-1-placeholder',
        speaker: 'Narrador 1',
        start_time: 155,
        end_time: 180,
        text: 'Porque la verdadera luz que merece guiarnos no se compra en un centro comercial: vive en la solidaridad, la unión familiar, la reflexión y la esperanza compartida.',
        pause_after_seconds: 0,
        section_type: 'conclusion',
      },
    ],
    storyboard: [
      {
        scene_id: 'scene-1',
        scene_number: 1,
        title: 'Introducción — El Misterio en el Cielo de Belén',
        start_time: 0,
        end_time: 30,
        duration: 30,
        narration_text:
          'Cada diciembre nuestras ciudades se llenan de luces artificiales y escaparates brillantes. Pero hace más de dos mil años, un relato antiguo hablaba de una luz muy distinta en el cielo nocturno sobre Belén. ¿Qué fenómeno astronómico pudo haber inspirado ese relato?',
        speaker: 'Narrador 1 & Narrador 2',
        visual_description:
          'Cielo nocturno profundo y estrellado sobre las colinas áridas y siluetas antiguas de Belén, con una luz celestial sutil en el horizonte contrastando brevemente con neones modernos difuminados.',
        image_prompt:
          'Cinematic wide shot of an ancient Middle Eastern desert hill landscape of Bethlehem under a breathtaking deep indigo night sky filled with crisp stars and a bright celestial beacon, atmospheric volumetric light, photorealistic astronomy documentary style, 16:9, no text',
        motion_prompt: 'Slow cinematic zoom-in toward the starry horizon with subtle starlight twinkle',
        on_screen_text: '¿Qué fue realmente la Estrella de Belén?',
        transition: 'crossfade',
        audio_segment_reference: 'seg-1,seg-2',
        image_url: null,
        status: 'ready',
        visual_spec: {
          preset: 'night_walk_city',
          backdrop: 'warm-night',
          accent_color: '#38BDF8',
          beats: [
            {
              id: 'beat-1a',
              label: 'Luces artificiales de diciembre',
              subtitle: 'Contraste urbano frente al cielo nocturno antiguo',
              curious_fact:
                'En una ciudad moderna iluminada solo vemos decenas de estrellas, mientras que en un cielo antiguo sin polución lumínica brillaban más de 2,500 a simple vista.',
              kind: 'walk',
              start_ratio: 0,
              end_ratio: 0.48,
            },
            {
              id: 'beat-1b',
              label: 'Un relato bajo el cielo de Belén',
              subtitle: '¿Qué fenómeno astronómico pudo inspirar esa luz?',
              curious_fact:
                'La palabra "planeta" proviene del griego "planētēs" (estrella errante) porque los antiguos notaban que se desplazaban entre las constelaciones.',
              kind: 'walk',
              start_ratio: 0.48,
              end_ratio: 1,
            },
          ],
          entities: [
            { label: 'Ciudad moderna', kind: 'card', color: '#F472B6' },
            { label: 'Caminantes', kind: 'person', color: '#FBBF24' },
            { label: 'Estrella de Belén', kind: 'star', color: '#38BDF8' },
          ],
        },
      },
      {
        scene_id: 'scene-2',
        scene_number: 2,
        title: 'Hipótesis Astronómicas Posibles',
        start_time: 30,
        end_time: 75,
        duration: 45,
        narration_text:
          'Triple conjunción de Júpiter y Saturno (evento predecible pero separado visualmente), supernova o nova (brillo extraordinario sin registros orientales coincidentes) y cometa con cola luminosa (sin descripción típica en crónicas). Presentadas como explicaciones posibles, no hechos demostrados.',
        speaker: 'Narrador 1 & Narrador 2',
        visual_description:
          'Composición astronómica científica que muestra la alineación orbital de Júpiter y Saturno, una supernova radiante en el espacio profundo y un cometa helado con su cola luminosa.',
        image_prompt:
          'Scientific space illustration triptych showing Jupiter and Saturn in close orbital conjunction, a luminous expanding supernova remnant nebula, and an icy comet with a glowing ion tail against deep space, NASA observatory aesthetic, ultra detailed, 16:9, no text',
        motion_prompt: 'Smooth horizontal pan across orbital bodies with gentle parallax depth',
        on_screen_text: 'Explicaciones posibles: Conjunción · Supernova · Cometa',
        transition: 'slide',
        audio_segment_reference: 'seg-3,seg-4,seg-5',
        image_url: null,
        status: 'ready',
        visual_spec: {
          preset: 'planet_conjunction',
          backdrop: 'deep-cosmos',
          accent_color: '#FBBF24',
          beats: [
            {
              id: 'beat-2a',
              label: 'Triple conjunción Júpiter–Saturno (7 a. C.)',
              subtitle: 'Alineación orbital repetitiva (~1° de separación visual)',
              curious_fact:
                'En el 7 a. C. Júpiter y Saturno se acercaron 3 veces en el cielo; Johannes Kepler estudió este raro evento en 1603.',
              kind: 'conjunction',
              start_ratio: 0,
              end_ratio: 0.35,
            },
            {
              id: 'beat-2b',
              label: 'Supernova o Nova',
              subtitle: 'Estallido estelar brillante (sin registros orientales exactos)',
              curious_fact:
                'Una supernova puede brillar más que toda su galaxia junta y ser visible incluso a plena luz del día durante semanas.',
              kind: 'supernova',
              start_ratio: 0.35,
              end_ratio: 0.68,
            },
            {
              id: 'beat-2c',
              label: 'Cometa luminoso',
              subtitle: 'Coma y cola visibles durante semanas',
              curious_fact:
                'La cola iónica de un cometa siempre apunta en dirección contraria al Sol debido a la presión del viento solar.',
              kind: 'comet',
              start_ratio: 0.68,
              end_ratio: 1,
            },
          ],
          entities: [
            { label: 'Júpiter', kind: 'planet', color: '#F59E0B', sublabel: 'Planeta gigante' },
            { label: 'Saturno', kind: 'planet', color: '#FDE047', sublabel: 'Con anillos' },
            { label: 'Supernova', kind: 'star', color: '#38BDF8', sublabel: 'Hipótesis posible' },
            { label: 'Cometa', kind: 'comet', color: '#A78BFA', sublabel: 'Cola luminosa' },
          ],
        },
      },
      {
        scene_id: 'scene-3',
        scene_number: 3,
        title: 'Fusión Estelar y Luz Cuántica',
        start_time: 75,
        end_time: 130,
        duration: 55,
        narration_text:
          'En el interior de las estrellas, núcleos de hidrógeno se fusionan para formar helio liberando energía. Desde la física cuántica, los electrones emiten fotones al descender de nivel energético (E = h·f).',
        speaker: 'Narrador 2 & Narrador 1',
        visual_description:
          'Corte transversal del núcleo ardiente de una estrella con fusión de núcleos de hidrógeno en helio y visualización cuántica elegante de transiciones electrónicas emitiendo fotones luminosos.',
        image_prompt:
          'Scientific visualization of a star core cross-section showing hydrogen nuclei fusing into helium plasma alongside quantum atomic orbitals with glowing blue-violet photon wavepackets emitted during electron energy level transitions, sleek dark astrophysics style, 16:9, no text',
        motion_prompt: 'Dynamic radial pulse from stellar core outward to quantum photon waves',
        on_screen_text: 'Fusión Estelar (H → He) · Fotones (E = h·f)',
        transition: 'zoom',
        audio_segment_reference: 'seg-6,seg-7',
        image_url: null,
        status: 'ready',
        visual_spec: {
          preset: 'stellar_fusion_quantum',
          backdrop: 'solar-core',
          accent_color: '#8B5CF6',
          beats: [
            {
              id: 'beat-3a',
              label: 'Fusión estelar en el núcleo',
              subtitle: 'Núcleos de Hidrógeno (H) se fusionan en Helio (He)',
              curious_fact:
                'Cada segundo, el Sol fusiona cerca de 600 millones de toneladas de hidrógeno en helio en su núcleo a ~15 millones de °C.',
              kind: 'fusion',
              start_ratio: 0,
              end_ratio: 0.48,
            },
            {
              id: 'beat-3b',
              label: 'Emisión cuántica de fotones',
              subtitle: 'Salto de electrones entre niveles: E = h · f',
              curious_fact:
                'Un fotón emitido en el núcleo de una estrella puede tardar miles de años en alcanzar su superficie antes de viajar hacia nuestros ojos.',
              kind: 'quantum',
              start_ratio: 0.48,
              end_ratio: 1,
            },
          ],
          entities: [
            { label: 'Hidrógeno (H)', kind: 'atom', color: '#38BDF8' },
            { label: 'Helio (He)', kind: 'atom', color: '#FBBF24' },
            { label: 'Fotón (E = h·f)', kind: 'circle', color: '#A78BFA' },
          ],
        },
      },
      {
        scene_id: 'scene-4',
        scene_number: 4,
        title: 'Reflexión Final — Unión y Esperanza',
        start_time: 130,
        end_time: 180,
        duration: 50,
        narration_text:
          'Frente al consumismo comercial de fin de año y la saturación publicitaria, la verdadera luz está en la solidaridad, la unión familiar, la reflexión y la esperanza.',
        speaker: 'Narrador 2 & Narrador 1',
        visual_description:
          'Escena cálida y humana de una familia y comunidad compartiendo bajo un cielo estrellado sereno, lejos de los neones comerciales, transmitiendo solidaridad, unión y esperanza.',
        image_prompt:
          'Warm cinematic scene of a diverse family gathered together outdoors on a peaceful evening sharing a meal and warm lantern light under a vast clear starry night sky, emotional, hopeful, solidarity and human connection, photorealistic, 16:9, no text',
        motion_prompt: 'Gentle slow zoom-out revealing the vast starry sky above the gathering',
        on_screen_text: 'Solidaridad · Unión · Esperanza',
        transition: 'fade',
        audio_segment_reference: 'seg-8,seg-9',
        image_url: null,
        status: 'ready',
        visual_spec: {
          preset: 'family_reflection',
          backdrop: 'nebula-violet',
          accent_color: '#34D399',
          beats: [
            {
              id: 'beat-4a',
              label: 'Más allá del consumismo',
              subtitle: 'Dejar atrás el ruido comercial y mirar el cielo',
              curious_fact:
                'El calcio de nuestros huesos y el hierro de nuestra sangre se forjaron dentro de estrellas que brillaron hace miles de millones de años.',
              kind: 'family',
              start_ratio: 0,
              end_ratio: 0.45,
            },
            {
              id: 'beat-4b',
              label: 'Solidaridad · Unión · Esperanza',
              subtitle: 'La verdadera luz compartida en familia',
              curious_fact:
                'Compartir tiempo y apoyo comunitario reduce el estrés y fortalece los vínculos humanos mucho más que cualquier compra material.',
              kind: 'family',
              start_ratio: 0.45,
              end_ratio: 1,
            },
          ],
          entities: [
            { label: 'Familia unida', kind: 'person', color: '#34D399' },
            { label: 'Solidaridad', kind: 'circle', color: '#FBBF24' },
            { label: 'Esperanza', kind: 'star', color: '#38BDF8' },
          ],
        },
      },
    ],
    render_output: null,
    created_at: now,
    updated_at: now,
  };
}
