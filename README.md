# Cosmos Studio AI

Plataforma inteligente de producción y edición audiovisual asistida por IA. Transforma grabaciones reales de voz en videos científicos 1080p @ 30fps mediante un flujo automatizado de 7 fases.

## Arquitectura y Flujo de Producción

1. **Importar**: Carga multipista de narradores (MP3, WAV, M4A, OGG) con análisis de duración y waveform (`ffprobe-static` + `ffmpeg-static`).
2. **Transcribir**: Adaptadores reales (`GeminiTranscriptionAdapter` y `WhisperTranscriptionAdapter`) con marcas temporales y diarización de hablantes.
3. **Analizar (AI Video Director)**: Módulo en Gemini (`@google/genai`) que estructura escenas sin inventar frases ni alterar el rigor científico.
4. **Storyboard Inteligente**: Edición de títulos, prompts visuales, textos en pantalla y transiciones.
5. **Generación Visual**: Adaptadores reales (`GeminiImageAdapter` / `OpenAIImageAdapter`) para generar imágenes independientes por escena.
6. **Composición (Editor Audiovisual)**: Vista previa en vivo con `@remotion/player` y timeline multipista conservando las voces originales.
7. **Exportación**: Renderizado real a MP4 1920×1080 @ 30fps con `@remotion/renderer`.

## Configuración Rápida

1. Instala dependencias:
   ```bash
   npm install --legacy-peer-deps
   ```
2. Crea `.env.local` a partir de `.env.example` y agrega tus claves:
   ```bash
   cp .env.example .env.local
   ```
   - `GEMINI_API_KEY`: habilita AI Video Director, Transcripción y Generación Visual.
   - `OPENAI_API_KEY` (opcional): habilita Whisper y `gpt-image-1`.
3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
4. Abre [http://localhost:3000](http://localhost:3000). Encontrarás preconfigurado el proyecto semilla **"La Ciencia detrás de la Estrella de Belén"** (180s, 2 narradores, 4 escenas).

## Pruebas y Verificación

```bash
npx tsc --noEmit
npm test
npm run build
```
