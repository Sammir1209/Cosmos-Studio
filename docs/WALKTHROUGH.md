# Walkthrough — Cosmos Studio AI

Se ha construido y actualizado la plataforma funcional **Cosmos Studio AI** en `c:\Users\Danilo\Downloads\Cosmos-Studio`, con arquitectura modular en Next.js (App Router), TypeScript estricto, Tailwind CSS, Framer Motion, SQLite (`node:sqlite` + Drizzle ORM), Remotion, FFmpeg (`ffmpeg-static` + `ffprobe-static`) y adaptadores reales para Gemini, OpenAI Whisper y Supabase.

---

## Lo que se implementó

### 1. Arquitectura, Tipos y Almacenamiento
- [studio.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/types/studio.ts): Esquemas Zod y contratos estrictos para `Project`, `AudioTrack`, `TranscriptSegment`, `StoryboardScene`, `RenderOutput`, `JobRecord` y `ProviderHealth`.
- [index.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/db/index.ts), [node-sqlite.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/db/node-sqlite.ts) y [schema.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/db/schema.ts): Base de datos local SQLite (`data/cosmos.db`) con Drizzle ORM usando el módulo nativo `node:sqlite` (sin compilación nativa en Windows).
- [project-store.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/storage/project-store.ts): Persistencia relacional en SQLite + almacenamiento seguro de medios en `./data/media/` con protección contra *path traversal* (`resolveSafeMediaPath`).
- [job-manager.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/jobs/job-manager.ts): Seguimiento asíncrono de trabajos de transcripción, dirección IA, generación visual y renderizado.
- [estrella-de-belen.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/seed/estrella-de-belen.ts): Proyecto semilla de **180 segundos**, **2 narradores** y **4 escenas** basado en la ficha de trabajo proporcionada (*Introducción 30s*, *Hipótesis Astronómicas posibles 45s*, *Fusión Estelar y Luz Cuántica 55s*, *Reflexión Final 50s*).

### 2. Adaptadores Reales de IA y Audio
- [transcription.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/providers/transcription.ts): `GeminiTranscriptionAdapter` (`@google/genai`) y `WhisperTranscriptionAdapter` (OpenAI).
- [director.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/providers/director.ts): Módulo **AI Video Director** con Gemini y salida JSON estructurada, respetando el orden narrativo y el rigor científico.
- [image-gen.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/providers/image-gen.ts): `GeminiImageAdapter` (`gemini-3.1-flash-image` + fallbacks) y `OpenAIImageAdapter` (`gpt-image-1`).
- [audio-probe.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/media/audio-probe.ts): Extracción de duración real, picos de waveform y recorte automático por pausas con `ffprobe-static` y `ffmpeg-static`.

### 3. Motor de Video Remotion y API Routes
- [CosmosVideo.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/remotion/CosmosVideo.tsx) y [remotion-renderer.ts](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/lib/video/remotion-renderer.ts): Composición 1920×1080 @ 30fps con transiciones, movimiento Ken Burns, subtítulos sincronizados y pistas `<Audio>` originales intactas.
- Endpoints REST en `src/app/api/`: proyectos, carga y división de audio por silencios, transcripción, AI Video Director, generación visual, renderizado MP4, progreso de trabajos, salud de proveedores y streaming seguro de medios con soporte `Range`.

### 4. Interfaz Studio Dark Mode
- **Dashboard**: [page.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/app/page.tsx)
- **Nuevo Proyecto**: [page.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/app/projects/new/page.tsx)
- **Estudio de Producción**: [page.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/app/projects/%5Bid%5D/page.tsx) con [AudioStudio.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/components/studio/AudioStudio.tsx), [StoryboardView.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/components/studio/StoryboardView.tsx), [TimelineEditor.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/components/studio/TimelineEditor.tsx) (con `@remotion/player`) y [ExportPanel.tsx](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/src/components/studio/ExportPanel.tsx).

---

## Verificación Ejecutada

| Verificación | Comando | Resultado |
| :--- | :--- | :--- |
| TypeScript estricto | `npx.cmd tsc --noEmit` | Pasó (0 errores) |
| Pruebas unitarias y seguridad | `npm.cmd test` (`vitest run`) | 5/5 pruebas pasaron (`studio.test.ts`) |
| ESLint | `npm.cmd run lint` | Pasó (0 errores) |
| Build de producción | `npm.cmd run build` (`next build --webpack`) | Compilación exitosa de todas las rutas y páginas |

---

## Cómo Ejecutar y Configurar Claves API

1. Verifica [.env.local](file:///c:/Users/Danilo/Downloads/Cosmos-Studio/.env.local) en `c:\Users\Danilo\Downloads\Cosmos-Studio` y añade tu `GEMINI_API_KEY` (y opcionalmente `OPENAI_API_KEY` / `SUPABASE_*`).
2. Inicia la aplicación:
   ```powershell
   cd c:\Users\Danilo\Downloads\Cosmos-Studio
   npm.cmd run dev
   ```
3. Abre `http://localhost:3000` en tu navegador.
