# AGENTS.md — Contexto para Google Antigravity (`Cosmos Studio AI`)

Este repositorio contiene **Cosmos Studio AI**, una plataforma funcional de producción y edición audiovisual asistida por IA construida con Next.js App Router, TypeScript estricto, Tailwind CSS, Framer Motion, SQLite + Drizzle ORM, Gemini API (`@google/genai`), FFmpeg (`ffmpeg-static` / `ffprobe-static`) y Remotion.

## 1. Flujo de Producción de 7 Fases
1. **Importar**: Carga multipista de grabaciones de voz reales (`/api/projects/[id]/audio`), análisis de duración y picos de waveform (`ffprobe-static` + `ffmpeg-static`), y recorte automático por pausas (`/api/projects/[id]/audio/split`).
2. **Transcribir**: Adaptadores reales en `src/lib/providers/transcription.ts` (`GeminiTranscriptionAdapter` y `WhisperTranscriptionAdapter`).
3. **Analizar (AI Video Director)**: `src/lib/providers/director.ts` usa `@google/genai` con `responseSchema` estricto para estructurar escenas respetando el orden narrativo y el rigor científico (presentando hipótesis astronómicas como explicaciones posibles, nunca como hechos demostrados).
4. **Storyboard Inteligente**: Edición de escenas, prompts visuales, texto en pantalla y transiciones.
5. **Generación Visual**: `src/lib/providers/image-gen.ts` (`GeminiImageAdapter` / `OpenAIImageAdapter`) genera imágenes independientes por escena en `data/media/[projectId]/scenes/`.
6. **Composición (Editor Audiovisual)**: Vista previa en vivo con `@remotion/player` (`src/remotion/CosmosVideo.tsx`) y timeline multipista conservando las voces originales.
7. **Exportación**: Renderizado real a MP4 1920×1080 @ 30fps con `@remotion/renderer` (`src/lib/video/remotion-renderer.ts`).

## 2. Base de Datos Local (SQLite + Drizzle ORM)
- Ubicación: `data/cosmos.db` (excluida de Git, se crea y migra automáticamente al arrancar).
- Esquema en `src/lib/db/schema.ts` e inicialización en `src/lib/db/index.ts` con `WAL` y `PRAGMA foreign_keys = ON`.
- Tablas normalizadas: `projects`, `audio_tracks`, `transcript_segments`, `storyboard_scenes`, `render_outputs`, `jobs`.
- Proyecto semilla automático: `estrella-de-belen-demo` (*La Ciencia detrás de la Estrella de Belén*, 180s, 2 narradores, 4 escenas) en `src/lib/seed/estrella-de-belen.ts`.

## 3. Modelos Gemini Probados y Configuración
- **Texto / Multimodal / Director / Transcripción**: `gemini-3.5-flash-lite` (verificado activo; `gemini-2.5-flash` devuelve `404` para cuentas nuevas).
- **Generación de Imágenes**: `gemini-3.1-flash-image` (con fallback a `gemini-nano-banana-2.1` y `gemini-2.5-flash-image`).
- Copia `.env.example` a `.env.local` y añade `GEMINI_API_KEY` (nunca subas `.env.local` al repositorio).

## 4. Notas de Entorno Windows / Comandos
- Si PowerShell bloquea `npm.ps1` / `npx.ps1`, usa `npm.cmd` y `npx.cmd`.
- El build de producción usa `next build --webpack` (ver `package.json`) para evitar restricciones de junction points de Turbopack en Windows.
- Pruebas unitarias y de base de datos: `npm.cmd test` (`vitest run`).
- Chequeo de tipos: `npx.cmd tsc --noEmit`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
