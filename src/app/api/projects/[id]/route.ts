import { NextResponse } from 'next/server';
import { deleteProject, getProject, saveProject } from '@/lib/storage/project-store';
import { ProjectSchema } from '@/lib/types/studio';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }
  return NextResponse.json({ project });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await getProject(id);
    if (!existing) {
      return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    }

    const patch = await req.json();
    const merged = ProjectSchema.parse({
      ...existing,
      ...patch,
      id: existing.id,
      created_at: existing.created_at,
    });
    const saved = await saveProject(merged);
    return NextResponse.json({ project: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Datos inválidos';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteProject(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
