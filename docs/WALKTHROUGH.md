# Walkthrough — Cosmos Studio AI

Se ha construido la plataforma funcional **Cosmos Studio AI** en `c:\Users\lenar\Videos\cosmos-studio-ai`, con arquitectura modular en Next.js (App Router), TypeScript estricto, Tailwind CSS, Framer Motion, Remotion, FFmpeg (`ffmpeg-static` + `ffprobe-static`) y adaptadores reales para Gemini, OpenAI Whisper y Supabase.

---

## Lo que se implementó

### 1. Arquitectura, Tipos y Almacenamiento
- [studio.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/types/studio.ts): Esquemas Zod y contratos estrictos para `Project`, `AudioTrack`, `TranscriptSegment`, `StoryboardScene`, `RenderOutput`, `JobRecord` y `ProviderHealth`.
- [project-store.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/storage/project-store.ts): Persistencia local segura en `./data/` (con soporte opcional para Supabase) y protección contra *path traversal* (`resolveSafeMediaPath`).
- [job-manager.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/jobs/job-manager.ts): Seguimiento asíncrono de trabajos de transcripción, dirección IA, generación visual y renderizado.
- [estrella-de-belen.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/seed/estrella-de-belen.ts): Proyecto semilla de **180 segundos**, **2 narradores** y **4 escenas** basado en la ficha de trabajo proporcionada (*Introducción 30s*, *Hipótesis Astronómicas posibles 45s*, *Fusión Estelar y Luz Cuántica 55s*, *Reflexión Final 50s*).

### 2. Adaptadores Reales de IA y Audio
- [transcription.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/providers/transcription.ts): `GeminiTranscriptionAdapter` (`@google/genai`) y `WhisperTranscriptionAdapter` (OpenAI).
- [director.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/providers/director.ts): Módulo **AI Video Director** con Gemini y salida JSON estructurada, respetando el orden narrativo y el rigor científico.
- [image-gen.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/providers/image-gen.ts): `GeminiImageAdapter` (Imagen 4 / Gemini Flash Image) y `OpenAIImageAdapter` (`gpt-image-1`).
- [audio-probe.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/media/audio-probe.ts): Extracción de duración real y picos de waveform con `ffprobe-static` y `ffmpeg-static`.

### 3. Motor de Video Remotion y API Routes
- [CosmosVideo.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/remotion/CosmosVideo.tsx) y [remotion-renderer.ts](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/lib/video/remotion-renderer.ts): Composición 1920×1080 @ 30fps con transiciones, movimiento Ken Burns, subtítulos sincronizados y pistas `<Audio>` originales intactas.
- Endpoints REST en `src/app/api/`: proyectos, carga de audio, transcripción, AI Video Director, generación visual, renderizado MP4, progreso de trabajos, salud de proveedores y streaming seguro de medios con soporte `Range`.

### 4. Interfaz Studio Dark Mode
- **Dashboard**: [page.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/app/page.tsx)
- **Nuevo Proyecto**: [page.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/app/projects/new/page.tsx)
- **Estudio de Producción**: [page.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/app/projects/%5Bid%5D/page.tsx) con [AudioStudio.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/components/studio/AudioStudio.tsx), [StoryboardView.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/components/studio/StoryboardView.tsx), [TimelineEditor.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/components/studio/TimelineEditor.tsx) (con `@remotion/player`) y [ExportPanel.tsx](file:///C:/Users/lenar/Videos/cosmos-studio-ai/src/components/studio/ExportPanel.tsx).

---

## Verificación Ejecutada

| Verificación | Comando | Resultado |
| :--- | :--- | :--- |
| TypeScript estricto | `npx.cmd tsc --noEmit` | Pasó (0 errores) |
| Pruebas unitarias y seguridad | `npm.cmd test` (`vitest run`) | 4/4 pruebas pasaron (`studio.test.ts`) |
| Build de producción | `npm.cmd run build` (`next build --webpack`) | Compilación exitosa de todas las rutas y páginas |
| Repositorio Git | `git init` + commit inicial | Commit `1d79f6a` creado en rama `master` |

---

## Cómo Ejecutar y Configurar Claves API

1. Copia `.env.example` a `.env.local` dentro de `c:\Users\lenar\Videos\cosmos-studio-ai` y añade tu `GEMINI_API_KEY` (y opcionalmente `OPENAI_API_KEY` / `SUPABASE_*`).
2. Inicia la aplicación:
   ```powershell
   cd c:\Users\lenar\Videos\cosmos-studio-ai
   npm.cmd run dev
   ```
3. Abre `http://localhost:3000` en tu navegador.
4. Para conectar con GitHub:
   ```powershell
   git remote add origin https://github.com/TU_USUARIO/cosmos-studio-ai.git
   git push -u origin master
   ```
