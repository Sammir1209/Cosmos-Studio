import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getProject, getProjectMediaDir, sanitizeId, saveProject } from '@/lib/storage/project-store';

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB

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

    const formData = await req.formData();
    const file = formData.get('file');
    const sceneId = String(formData.get('scene_id') || '').trim();

    if (!sceneId) {
      return NextResponse.json({ error: 'Falta scene_id' }, { status: 400 });
    }
    const targetScene = project.storyboard.find((s) => s.scene_id === sceneId);
    if (!targetScene) {
      return NextResponse.json({ error: 'Escena no encontrada' }, { status: 404 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Archivo de imagen requerido' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'La imagen debe pesar entre 1 byte y 20 MB' },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase() || '.png';
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `Formato de imagen no soportado: ${ext}. Usa PNG, JPG o WEBP.` },
        { status: 400 }
      );
    }

    const safeSceneId = sanitizeId(sceneId);
    const scenesDir = path.join(getProjectMediaDir(project.id), 'scenes');
    await fs.mkdir(scenesDir, { recursive: true });

    const fileName = `${safeSceneId}-${Date.now()}${ext}`;
    const localPath = path.join(scenesDir, fileName);
    const arrayBuffer = await file.arrayBuffer();
    await fs.writeFile(localPath, Buffer.from(arrayBuffer));

    const mediaUrl = `/api/media/${project.id}/scenes/${fileName}`;
    const nextStoryboard = project.storyboard.map((s) =>
      s.scene_id === sceneId
        ? { ...s, image_url: mediaUrl, status: 'ready' as const }
        : s
    );

    const allReady = nextStoryboard.every((s) => Boolean(s.image_url));
    const saved = await saveProject({
      ...project,
      phase: allReady && project.phase !== 'rendered' ? 'visuals_ready' : project.phase,
      storyboard: nextStoryboard,
    });

    return NextResponse.json({ mediaUrl, project: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al subir imagen de escena';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProject(id);
    if (!project) {
      return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const sceneId = (searchParams.get('sceneId') || '').trim();
    if (!sceneId) {
      return NextResponse.json({ error: 'Falta sceneId' }, { status: 400 });
    }

    const nextStoryboard = project.storyboard.map((s) =>
      s.scene_id === sceneId ? { ...s, image_url: null, status: 'ready' as const } : s
    );

    const saved = await saveProject({
      ...project,
      storyboard: nextStoryboard,
    });

    return NextResponse.json({ project: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al quitar imagen de escena';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
