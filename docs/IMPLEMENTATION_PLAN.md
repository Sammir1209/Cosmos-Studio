# Plan de Implementación: Cosmos Studio AI

## Descripción del Objetivo

Construir **Cosmos Studio AI**, una plataforma funcional de producción y edición audiovisual asistida por IA en `c:\Users\lenar\Videos\cosmos-studio-ai`, capaz de transformar grabaciones de voz reales en videos MP4 1080p @ 30fps mediante un flujo automatizado de 7 fases: **Importar → Transcribir → Analizar (AI Video Director) → Storyboard → Generación Visual → Composición (Remotion) → Exportación**.

El sistema incluirá el proyecto inicial preconfigurado **"La Ciencia detrás de la Estrella de Belén"** (180 segundos, 2 narradores, 4 escenas) basado en la ficha de trabajo proporcionada, presentando las hipótesis astronómicas (triple conjunción Júpiter-Saturno, supernova/nova, cometa) como explicaciones científicas posibles y conservando intactas las voces originales de los narradores.

---

## Revisión Requerida y Decisiones Abiertas

> [!IMPORTANT]
> **Claves API y Proveedores Reales**: La plataforma usará adaptadores intercambiables sin simular integraciones. Si falta una API key, la interfaz mostrará claramente qué módulo está pendiente de configuración y permitirá ingresar o validar el estado desde la configuración del entorno (`.env.local`).
> - `GEMINI_API_KEY`: Impulsa el **AI Video Director** (`@google/genai`), puede actuar como adaptador de **Transcripción + Diarización de audio** y como proveedor de **Generación Visual** (Imagen / Gemini Image).
> - `OPENAI_API_KEY` (opcional): Habilita el adaptador **Whisper** para transcripción y `gpt-image-1` para generación visual.
> - `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (opcionales): Habilitan persistencia y almacenamiento en Supabase; por defecto la app funcionará de inmediato con almacenamiento local seguro en disco (`./data/`).

> [!NOTE]
> **Entorno Windows Detectado**:
> - `node v26.15.0` y `npm.cmd 11.21.3` están disponibles (`npm.ps1` está bloqueado por ExecutionPolicy, por lo que los scripts se ejecutarán con `npm.cmd` / `npx.cmd`).
> - `ffmpeg` no está en el `PATH` global, por lo que incluiremos `ffmpeg-static` y `ffprobe-static` junto con el binario integrado de `@remotion/renderer` para garantizar procesamiento de audio y renderizado MP4 1080p sin instalaciones manuales externas.

### Preguntas Abiertas para Confirmar
1. **Repositorio GitHub**: ¿Tienes ya una URL de repositorio en GitHub donde debamos vincular el código tras inicializar `git`, o prefieres que dejemos el repositorio Git local listo con instrucciones para el `git remote add origin`?
2. **Proveedores iniciales**: ¿Cuentas con `GEMINI_API_KEY` (y/o `OPENAI_API_KEY`, `SUPABASE`) para probar las llamadas reales durante la fase de verificación, o dejamos los adaptadores listos con detección de estado para que agregues tus claves en `.env.local`?

---

## Arquitectura General y Equipo Multiagente

```mermaid
flowchart LR
    A["1. Importar Audio<br/>(Narrador 1 y 2)"] --> B["2. Transcribir<br/>(Whisper / Gemini Audio)"]
    B --> C["3. Analizar<br/>(AI Video Director - Gemini)"]
    C --> D["4. Storyboard<br/>(4+ Escenas Sincronizadas)"]
    D --> E["5. Generación Visual<br/>(Imagen / Gemini / OpenAI)"]
    E --> F["6. Composición<br/>(Remotion Player + Timeline)"]
    F --> G["7. Exportación<br/>(Remotion SSR + FFmpeg -> MP4 1080p30)"]
```

### Distribución de Responsabilidades (7 Agentes)
1. **Agente 1 — Arquitecto de Software**: Estructura modular Next.js App Router, contratos TypeScript estrictos + Zod, patrón Adapter para proveedores y gestor de trabajos asíncronos.
2. **Agente 2 — Frontend y UX/UI**: Interfaz dark mode profesional (`#060913`, superficies `#0D1221`, acentos violeta `#8B5CF6` y azul eléctrico `#38BDF8`), Lucide icons, Framer Motion, shadcn/ui y diseño responsive.
3. **Agente 3 — Audio e IA**: Carga multipista, análisis de duración/picos de waveform, adaptadores de transcripción con marcas temporales y diarización de hablantes.
4. **Agente 4 — Director Audiovisual IA**: Módulo `AI Video Director` con Gemini (`@google/genai`) y salida JSON estructurada que respeta el orden exacto de la narración y el rigor científico.
5. **Agente 5 — Generación Visual**: Adaptadores reales de generación de imágenes por escena, coherencia estilística y reemplazo/regeneración individual.
6. **Agente 6 — Motor de Video**: Composición en Remotion (`CosmosVideo`), sincronización exacta de pistas de audio originales, subtítulos, transiciones, efecto Ken Burns/movimiento y renderizado MP4 1920×1080 @ 30fps con barra de progreso.
7. **Agente 7 — QA y Seguridad**: Validación de rutas de archivos (prevención de path traversal), protección de variables de entorno en servidor, pruebas automatizadas con Vitest, `tsc --noEmit` y verificación end-to-end.

---

## Cambios Propuestos

### 1. Base del Proyecto, Tipos y Almacenamiento
Ubicación: `c:\Users\lenar\Videos\cosmos-studio-ai\`

#### [NEW] package.json / tsconfig.json / next.config.ts
- Next.js (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS, `lucide-react`, `framer-motion`, `zod`, `@google/genai`, `remotion`, `@remotion/player`, `@remotion/renderer`, `@remotion/bundler`, `ffmpeg-static`, `ffprobe-static`, `@supabase/supabase-js`.

#### [NEW] src/lib/types/studio.ts
Contratos estrictos para `Project`, `AudioTrack`, `TranscriptSegment`, `StoryboardScene` (`scene_id`, `title`, `start_time`, `end_time`, `duration`, `narration_text`, `speaker`, `visual_description`, `image_prompt`, `motion_prompt`, `on_screen_text`, `transition`, `audio_segment_reference`, `image_url`, `status`) y `JobStatus`.

#### [NEW] src/lib/storage/project-store.ts
Persistencia modular con adaptador local en `./data/projects/` (y soporte opcional para Supabase) + utilidades seguras de archivos multimedia en `./data/media/[projectId]/`.

#### [NEW] src/lib/seed/estrella-de-belen.ts
Proyecto inicial pre-cargado **"La Ciencia detrás de la Estrella de Belén"** (180s):
- **Escena 1 — Introducción (0s–30s)**: Gancho visual, cielo nocturno sobre paisaje de Belén y contraste inicial frente al consumismo comercial.
- **Escena 2 — Hipótesis Astronómicas (30s–75s, 45s)**: Triple conjunción Júpiter–Saturno, supernova/nova y cometa presentados como explicaciones astronómicas posibles (con fortalezas y limitaciones históricas/observacionales).
- **Escena 3 — Fusión Estelar y Luz Cuántica (75s–130s, 55s)**: Interior estelar (fusión de hidrógeno en helio) y emisión de fotones por transiciones electrónicas ($E = h f$).
- **Escena 4 — Reflexión Final (130s–180s, 50s)**: Familia compartiendo, solidaridad, unión y esperanza frente al gasto impulsivo.

---

### 2. Adaptadores de Proveedores IA y Procesamiento Multimedia

#### [NEW] src/lib/providers/transcription.ts
- Interfaz `TranscriptionProvider`.
- `WhisperTranscriptionAdapter` (OpenAI `/v1/audio/transcriptions` con `verbose_json` y timestamps).
- `GeminiTranscriptionAdapter` (`@google/genai` multimodal audio con marcas temporales e identificación de Narrador 1 / Narrador 2).

#### [NEW] src/lib/providers/director.ts
- Módulo **AI Video Director** usando `@google/genai` con `responseSchema` estructurado.
- Recibe transcripción + timestamps + duración objetivo y genera el storyboard respetando el orden narrativo y el rigor científico.

#### [NEW] src/lib/providers/image-gen.ts
- Interfaz `ImageGenProvider`.
- `GeminiImageAdapter` (Imagen / Gemini Image Generation via `@google/genai`) y `OpenAIImageAdapter`, guardando PNGs en `./data/media/[projectId]/scenes/`.

#### [NEW] src/lib/jobs/job-manager.ts & src/lib/media/audio-probe.ts
- Seguimiento asíncrono de trabajos (`transcribe`, `direct`, `visuals`, `render`) con porcentaje de avance, logs y manejo de errores.
- Extracción de duración real y picos de waveform con `ffprobe-static` / `ffmpeg-static`.

---

### 3. API Routes (Backend Next.js)

- #### [NEW] src/app/api/projects/route.ts & src/app/api/projects/[id]/route.ts
  CRUD de proyectos e inicialización automática del proyecto semilla *Estrella de Belén*.
- #### [NEW] src/app/api/projects/[id]/audio/route.ts
  Carga multipista de grabaciones de narradores, validación de tipo/tamaño y cálculo de waveform.
- #### [NEW] src/app/api/projects/[id]/transcribe/route.ts
  Ejecución de transcripción y diarización con marcas temporales.
- #### [NEW] src/app/api/projects/[id]/direct/route.ts
  Ejecución del módulo **AI Video Director** para generar/actualizar el storyboard.
- #### [NEW] src/app/api/projects/[id]/generate-visuals/route.ts
  Generación de imágenes por escena (todas o una escena individual).
- #### [NEW] src/app/api/projects/[id]/render/route.ts & src/app/api/jobs/[jobId]/route.ts
  Renderizado real con `@remotion/bundler` + `@remotion/renderer` a MP4 1920×1080 @ 30fps y consulta de progreso.
- #### [NEW] src/app/api/media/[...path]/route.ts & src/app/api/health/providers/route.ts
  Servicio seguro de archivos multimedia con soporte de HTTP `Range` (para scrubbing de audio y video) y diagnóstico de API keys configuradas.

---

### 4. Motor de Video Remotion

#### [NEW] src/remotion/Root.tsx & src/remotion/CosmosVideo.tsx
- Composición `CosmosVideo` (1920×1080, 30fps) con duración dinámica según el proyecto.
- Capas: fondo visual con movimiento suave (`motion_prompt`), transiciones entre escenas (`fade`, `crossfade`, `zoom`, `slide`), subtítulos y texto en pantalla (`on_screen_text`), y pistas `<Audio>` originales de los narradores sincronizadas con sus marcas temporales y control de volumen.

---

### 5. Frontend Profesional (Dashboard, Estudio de Audio, Storyboard, Editor y Exportación)

- #### [NEW] src/app/page.tsx (Dashboard)
  Proyectos recientes, estado de procesamiento, acceso directo a *Estrella de Belén*, biblioteca multimedia, estado de proveedores IA y botón de Nuevo Proyecto.
- #### [NEW] src/app/projects/new/page.tsx (Nuevo Proyecto)
  Formulario completo: nombre, descripción, duración objetivo, idioma, cantidad de narradores, resolución y formato de video.
- #### [NEW] src/app/projects/[id]/page.tsx (Workspace de Producción)
  Navegación por pestañas de las fases:
  1. **Estudio de Audio** (`src/components/studio/AudioStudio.tsx`): carga de pistas por narrador, reproductor, waveform interactivo, botón Transcribir, edición inline de texto y timestamps, división de segmentos.
  2. **Storyboard Inteligente** (`src/components/studio/StoryboardView.tsx`): tarjetas de escena con tiempos, narración, hablante, prompt visual editable, imagen generada, texto en pantalla, transición y estado.
  3. **Editor Audiovisual** (`src/components/studio/TimelineEditor.tsx`): vista previa con Remotion `<Player>`, timeline horizontal multipista (video, audio narradores, waveform, subtítulos, transiciones), ajuste de volumen, duración y reemplazo de imágenes.
  4. **Exportación** (`src/components/studio/ExportPanel.tsx`): configuración MP4 1920×1080 @ 30fps, botón de renderizado real, barra de progreso en vivo y descarga directa del MP4.

---

### 6. Documentación y Git/GitHub

- #### [NEW] .env.example & README.md
  Guía completa de arquitectura, configuración de variables de entorno (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_*`), comandos de desarrollo y flujo de uso.
- Inicialización de repositorio Git en `cosmos-studio-ai` con `.gitignore` seguro (excluyendo `.env.local`, `node_modules`, `data/media`, `.next`).

---

## Plan de Verificación

### Pruebas Automatizadas
1. **Validación de tipos y build**:
   - `npx.cmd tsc --noEmit`
   - `npm.cmd run build`
2. **Pruebas unitarias y de seguridad (Vitest)**:
   - `npm.cmd test`: validación de esquemas Zod del *AI Video Director*, lógica de cálculo de tiempos del storyboard, verificación de rechazo de *path traversal* en `/api/media`, y transiciones de estado del `JobManager`.

### Verificación Manual / End-to-End
1. Iniciar el servidor (`npm.cmd run dev`) y verificar en navegador:
   - Dashboard con el proyecto semilla **Estrella de Belén** (180s, 4 escenas).
   - Flujo de creación de proyecto nuevo.
   - Carga de audio en el Estudio de Audio y visualización de waveform.
   - Edición de Storyboard y vista previa en el Editor Audiovisual con Remotion `<Player>`.
   - Ejecución de exportación MP4 1080p y verificación de que el archivo `.mp4` resultante es válido y reproducible.
