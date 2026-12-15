import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createEstrellaDeBelenSeed, ESTRELLA_DE_BELEN_PROJECT_ID } from '@/lib/seed/estrella-de-belen';
import { ProjectSchema, type Project } from '@/lib/types/studio';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const PROJECTS_DIR = path.join(DATA_ROOT, 'projects');
const MEDIA_DIR = path.join(DATA_ROOT, 'media');

export function getMediaRootDir(): string {
  return MEDIA_DIR;
}

export function getProjectMediaDir(projectId: string): string {
  const safeId = sanitizeId(projectId);
  return path.join(MEDIA_DIR, safeId);
}

export function sanitizeId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new Error('Identificador inválido');
  }
  return cleaned;
}

/**
 * Resuelve de forma segura una ruta dentro de DATA_ROOT/media previniendo path traversal.
 */
export function resolveSafeMediaPath(segments: string[]): string {
  const mediaRoot = path.resolve(MEDIA_DIR);
  const candidate = path.resolve(mediaRoot, ...segments);
  const relative = path.relative(mediaRoot, candidate);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('Acceso denegado: ruta fuera del directorio multimedia');
  }
  return candidate;
}

async function ensureDirs(): Promise<void> {
  await fs.mkdir(PROJECTS_DIR, { recursive: true });
  await fs.mkdir(MEDIA_DIR, { recursive: true });
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

export async function ensureSeedProject(): Promise<void> {
  await ensureDirs();
  const seedPath = path.join(PROJECTS_DIR, `${ESTRELLA_DE_BELEN_PROJECT_ID}.json`);
  try {
    await fs.access(seedPath);
  } catch {
    const seed = createEstrellaDeBelenSeed();
    await fs.writeFile(seedPath, JSON.stringify(seed, null, 2), 'utf-8');
  }
}

export async function listProjects(): Promise<Project[]> {
  await ensureSeedProject();
  const entries = await fs.readdir(PROJECTS_DIR);
  const projects: Project[] = [];

  for (const file of entries) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(PROJECTS_DIR, file), 'utf-8');
      const parsed = ProjectSchema.parse(JSON.parse(raw));
      projects.push(parsed);
    } catch {
      // Skip malformed files safely
    }
  }

  return projects.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getProject(id: string): Promise<Project | null> {
  await ensureSeedProject();
  const safeId = sanitizeId(id);
  const filePath = path.join(PROJECTS_DIR, `${safeId}.json`);
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return ProjectSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveProject(project: Project): Promise<Project> {
  await ensureDirs();
  const safeId = sanitizeId(project.id);
  const updated: Project = ProjectSchema.parse({
    ...project,
    id: safeId,
    updated_at: new Date().toISOString(),
  });

  const filePath = path.join(PROJECTS_DIR, `${safeId}.json`);
  await fs.writeFile(filePath, JSON.stringify(updated, null, 2), 'utf-8');

  // Optional Supabase sync when configured
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      await supabase.from('cosmos_projects').upsert({
        id: updated.id,
        name: updated.name,
        payload: updated,
        updated_at: updated.updated_at,
      });
    } catch {
      // Local disk remains source of truth if optional cloud table is not yet provisioned
    }
  }

  return updated;
}

export async function deleteProject(id: string): Promise<boolean> {
  const safeId = sanitizeId(id);
  const filePath = path.join(PROJECTS_DIR, `${safeId}.json`);
  try {
    await fs.unlink(filePath);
    await fs.rm(getProjectMediaDir(safeId), { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}
