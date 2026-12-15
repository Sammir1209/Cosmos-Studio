import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getProjectMediaDir, sanitizeId } from '@/lib/storage/project-store';

export interface ImageGenRequest {
  projectId: string;
  sceneId: string;
  prompt: string;
  aspectRatio?: '16:9' | '9:16' | '1:1';
}

export interface ImageGenResult {
  localPath: string;
  mediaUrl: string;
  provider: string;
}

export interface ImageGenProvider {
  name: string;
  generate(req: ImageGenRequest): Promise<ImageGenResult>;
}

async function saveGeneratedImage(
  projectId: string,
  sceneId: string,
  base64Data: string,
  provider: string
): Promise<ImageGenResult> {
  const safeProjectId = sanitizeId(projectId);
  const safeSceneId = sanitizeId(sceneId);
  const scenesDir = path.join(getProjectMediaDir(safeProjectId), 'scenes');
  await fs.mkdir(scenesDir, { recursive: true });

  const fileName = `${safeSceneId}-${Date.now()}.png`;
  const localPath = path.join(scenesDir, fileName);
  await fs.writeFile(localPath, Buffer.from(base64Data, 'base64'));

  return {
    localPath,
    mediaUrl: `/api/media/${safeProjectId}/scenes/${fileName}`,
    provider,
  };
}

export class GeminiImageAdapter implements ImageGenProvider {
  public readonly name = 'gemini-imagen';

  async generate(req: ImageGenRequest): Promise<ImageGenResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Falta GEMINI_API_KEY. Configúrala en .env.local para generar imágenes reales.'
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    // Try Imagen 4 first; if unavailable for the key tier, fallback to Gemini Flash Image via generateContent
    try {
      const response = await ai.models.generateImages({
        model: process.env.GEMINI_IMAGE_MODEL?.trim() || 'imagen-4.0-generate-001',
        prompt: req.prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: req.aspectRatio ?? '16:9',
        },
      });
      const imageBytes = response.generatedImages?.[0]?.image?.imageBytes;
      if (imageBytes) {
        return saveGeneratedImage(req.projectId, req.sceneId, imageBytes, 'imagen-4');
      }
    } catch {
      // Fall through to Gemini native image generation
    }

    const fallback = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: req.prompt,
      config: {
        responseModalities: ['IMAGE'],
      },
    });

    const parts = fallback.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        return saveGeneratedImage(
          req.projectId,
          req.sceneId,
          part.inlineData.data,
          'gemini-2.5-flash-image'
        );
      }
    }

    throw new Error('El proveedor Gemini no devolvió datos de imagen.');
  }
}

export class OpenAIImageAdapter implements ImageGenProvider {
  public readonly name = 'openai-image';

  async generate(req: ImageGenRequest): Promise<ImageGenResult> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('Falta OPENAI_API_KEY en .env.local.');
    }

    const size =
      req.aspectRatio === '9:16'
        ? '1024x1536'
        : req.aspectRatio === '1:1'
          ? '1024x1024'
          : '1536x1024';

    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-1',
        prompt: req.prompt,
        n: 1,
        size,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI Image API error (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { data?: Array<{ b64_json?: string }> };
    const b64 = data.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error('OpenAI no devolvió imagen en base64.');
    }

    return saveGeneratedImage(req.projectId, req.sceneId, b64, 'openai-gpt-image-1');
  }
}

export function getImageGenProvider(preferred?: 'gemini' | 'openai'): ImageGenProvider {
  if (preferred === 'openai' || (!process.env.GEMINI_API_KEY && process.env.OPENAI_API_KEY)) {
    return new OpenAIImageAdapter();
  }
  return new GeminiImageAdapter();
}
