import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getProject, getProjectMediaDir, sanitizeId, saveProject } from '@/lib/storage/project-store';

const ALLOWED_REFERENCE_HOSTS = new Set([
  'images-assets.nasa.gov',
  'images-api.nasa.gov',
  'upload.wikimedia.org',
  'commons.wikimedia.org',
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProject(id);
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    }

    const body = (await req.json()) as { sceneId?: string; imageUrl?: string };
    const sceneId = (body.sceneId || '').trim();
    const imageUrl = (body.imageUrl || '').trim();

    if (!sceneId || !imageUrl) {
      return NextResponse.json({ error: 'Faltan sceneId e imageUrl' }, { status: 400 });
    }

    const parsedUrl = new URL(imageUrl);
    if (parsedUrl.protocol !== 'https:' || !ALLOWED_REFERENCE_HOSTS.has(parsedUrl.hostname)) {
      return NextResponse.json(
        { error: 'Fuente de imagen no permitida. Usa resultados de NASA o Wikimedia.' },
        { status: 400 }
      );
    }

    const targetScene = project.storyboard.find((s) => s.scene_id === sceneId);
    if (!targetScene) {
      return NextResponse.json({ error: 'Escena no encontrada' }, { status: 404 });
    }

    const imgRes = await fetch(parsedUrl.toString(), {
      headers: { 'User-Agent': 'CosmosStudioAI/1.0 (https://localhost)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!imgRes.ok) {
      return NextResponse.json(
        { error: `No se pudo descargar la imagen de referencia (${imgRes.status})` },
        { status: 502 }
      );
    }

    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const ext = contentType.includes('png')
      ? '.png'
      : contentType.includes('webp')
        ? '.webp'
        : '.jpg';

    const safeSceneId = sanitizeId(sceneId);
    const scenesDir = path.join(getProjectMediaDir(project.id), 'scenes');
    await fs.mkdir(scenesDir, { recursive: true });

    const fileName = `${safeSceneId}-ref-${Date.now()}${ext}`;
    const localPath = path.join(scenesDir, fileName);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    await fs.writeFile(localPath, buf);

    const mediaUrl = `/api/media/${project.id}/scenes/${fileName}`;
    const nextStoryboard = project.storyboard.map((s) =>
      s.scene_id === sceneId
        ? { ...s, image_url: mediaUrl, status: 'ready' as const }
        : s
    );

    const saved = await saveProject({
      ...project,
      phase:
        project.phase === 'draft' || project.phase === 'transcribed' || project.phase === 'directed'
          ? 'visuals_ready'
          : project.phase,
      storyboard: nextStoryboard,
    });

    return NextResponse.json({ mediaUrl, project: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error descargando imagen de referencia';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
