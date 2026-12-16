import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { listProjects, saveProject } from '@/lib/storage/project-store';
import { CreateProjectInputSchema, type Project } from '@/lib/types/studio';

export async function GET() {
  const projects = await listProjects();
  return NextResponse.json({ projects });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateProjectInputSchema.parse(body);
    const now = new Date().toISOString();
    const slug = parsed.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const project: Project = {
      id: `${slug || 'project'}-${crypto.randomUUID().slice(0, 6)}`,
      name: parsed.name,
      description: parsed.description,
      target_duration_seconds: parsed.target_duration_seconds,
      language: parsed.language,
      narrator_count: parsed.narrator_count,
      resolution: parsed.resolution,
      format: parsed.format,
      fps: parsed.fps ?? 60,
      phase: 'draft',
      audio_tracks: [],
      transcript: [],
      storyboard: [],
      render_output: null,
      created_at: now,
      updated_at: now,
    };

    const saved = await saveProject(project);
    return NextResponse.json({ project: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al crear el proyecto';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
