'use client';

import { useRef, useState } from 'react';
import {
  Film,
  Loader2,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { resolveVisualSpec } from '@/remotion/transition-utils';
import type {
  AnimationPreset,
  Project,
  SceneVisualSpec,
  StoryboardScene,
  TransitionType,
} from '@/lib/types/studio';

interface StoryboardViewProps {
  project: Project;
  onProjectUpdate: (updated: Project) => void;
  onStartJob: (endpoint: string, body?: unknown) => Promise<void>;
  busyJob: boolean;
}

interface ReferenceResult {
  id: string;
  title: string;
  thumbUrl: string;
  imageUrl: string;
  source: 'NASA' | 'Wikimedia';
}

const PRESET_LABELS: Record<AnimationPreset, string> = {
  night_walk_city: '1. Ciudad y Caminata bajo Belén',
  observatory_question: '2. Observatorio e Hipótesis Posibles',
  planet_conjunction: '3. Planetas en Conjunción (Júpiter–Saturno)',
  supernova_daylight: '4. Supernova de Día y Registros Antiguos',
  comet_chronicle: '5. Cometa Luminoso y Crónicas',
  stellar_fusion: '6. Fusión Estelar en el Núcleo (H → He)',
  quantum_photons: '7. Física Cuántica y Fotones (E = h·f)',
  stellar_fusion_quantum: 'Fusión + Luz Cuántica (Combinada)',
  cosmic_wonder_vs_ads: '8. Asombro Cósmico vs. Consumismo',
  family_reflection: '9. Familia y Despedida de 2 Narradores',
  science_diagram: 'Diagrama Científico con Figuras',
};

export function StoryboardView({
  project,
  onProjectUpdate,
  onStartJob,
  busyJob,
}: StoryboardViewProps) {
  const [saving, setSaving] = useState(false);
  const [uploadingSceneId, setUploadingSceneId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [searchScene, setSearchScene] = useState<StoryboardScene | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ReferenceResult[]>([]);
  const [applyingRefUrl, setApplyingRefUrl] = useState<string | null>(null);

  function updateScene(sceneId: string, patch: Partial<StoryboardScene>) {
    const next = project.storyboard.map((s) =>
      s.scene_id === sceneId ? { ...s, ...patch } : s
    );
    onProjectUpdate({ ...project, storyboard: next });
  }

  function updateSceneVisualSpec(
    scene: StoryboardScene,
    patch: Partial<SceneVisualSpec>
  ) {
    const currentSpec = resolveVisualSpec(scene);
    updateScene(scene.scene_id, {
      visual_spec: { ...currentSpec, ...patch },
      status: 'ready',
    });
  }

  async function saveStoryboard() {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboard: project.storyboard }),
      });
      if (res.ok) {
        const data = (await res.json()) as { project: Project };
        onProjectUpdate(data.project);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSceneImageUpload(
    sceneId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingSceneId(sceneId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('scene_id', sceneId);
      const res = await fetch(`/api/projects/${project.id}/scenes/image`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Error subiendo imagen');
      }
      onProjectUpdate(data.project);
      e.target.value = '';
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al subir imagen');
    } finally {
      setUploadingSceneId(null);
    }
  }

  async function clearSceneImage(sceneId: string) {
    setUploadError(null);
    const res = await fetch(
      `/api/projects/${project.id}/scenes/image?sceneId=${encodeURIComponent(sceneId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      const data = (await res.json()) as { project: Project };
      onProjectUpdate(data.project);
    }
  }

  async function runReferenceSearch(q: string) {
    if (!q.trim()) return;
    setSearching(true);
    setUploadError(null);
    try {
      const res = await fetch(`/api/media/reference-search?q=${encodeURIComponent(q.trim())}`);
      const data = (await res.json()) as { results?: ReferenceResult[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error buscando referencias');
      setSearchResults(data.results ?? []);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error al buscar imágenes');
    } finally {
      setSearching(false);
    }
  }

  function openReferenceDialog(scene: StoryboardScene) {
    const initialQuery = scene.title.replace(/Escena \d+\s*[—-]?/i, '').trim() || 'Jupiter Saturn';
    setSearchScene(scene);
    setSearchQuery(initialQuery);
    setSearchResults([]);
    dialogRef.current?.showModal();
    void runReferenceSearch(initialQuery);
  }

  async function applyReferenceImage(imageUrl: string) {
    if (!searchScene) return;
    setApplyingRefUrl(imageUrl);
    setUploadError(null);
    try {
      const res = await fetch(`/api/projects/${project.id}/scenes/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId: searchScene.scene_id, imageUrl }),
      });
      const data = (await res.json()) as { project?: Project; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'No se pudo descargar la referencia');
      }
      onProjectUpdate(data.project);
      dialogRef.current?.close();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error aplicando referencia');
    } finally {
      setApplyingRefUrl(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            Storyboard Animado ({project.storyboard.length} escenas)
            <Badge tone="emerald">Motor Vectorial Gratis</Badge>
          </h2>
          <p className="text-xs text-slate-400">
            Cada escena se anima en Remotion con figuras geométricas, personitas, planetas
            etiquetados y transiciones suaves. Opcionalmente puedes añadir fotos de referencia
            gratuitas de NASA / Wikimedia Commons.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={() => void saveStoryboard()}>
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar Cambios'}
          </Button>
          <Button
            size="sm"
            disabled={busyJob || project.transcript.length === 0}
            onClick={() => void onStartJob(`/api/projects/${project.id}/direct`)}
          >
            <Wand2 className="h-4 w-4" />
            Regenerar Animaciones y Escenas (IA Gratis)
          </Button>
        </div>
      </Card>

      {uploadError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
        >
          {uploadError}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {project.storyboard.map((scene) => {
          const spec = resolveVisualSpec(scene);

          return (
            <Card key={scene.scene_id} className="p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Badge tone="sky">Escena {scene.scene_number}</Badge>
                      <span className="text-xs font-mono text-slate-400">
                        {scene.start_time}s → {scene.end_time}s ({scene.duration}s)
                      </span>
                    </div>
                    <input
                      aria-label={`Título de Escena ${scene.scene_number}`}
                      value={scene.title}
                      onChange={(e) => updateScene(scene.scene_id, { title: e.target.value })}
                      className="mt-2 w-full bg-transparent text-base font-bold text-white border-b border-transparent focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                  <Badge tone="emerald">Animación Lista</Badge>
                </div>

                {/* Animated Vector Scene Summary + Optional Background Preview */}
                <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-[#0c1328] via-[#131b35] to-[#080c1a] p-4 space-y-3">
                  {scene.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={scene.image_url}
                      alt={scene.title}
                      className="absolute inset-0 h-full w-full object-cover opacity-30"
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                      <Film className="h-3.5 w-3.5" />
                      {PRESET_LABELS[spec.preset]}
                    </span>
                    {scene.image_url && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Quitar foto de fondo de Escena ${scene.scene_number}`}
                        onClick={() => void clearSceneImage(scene.scene_id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        Solo animación
                      </Button>
                    )}
                  </div>

                  {/* Sub-moments / beats */}
                  {spec.beats.length > 0 && (
                    <div className="relative z-10 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Secuencia animada sincronizada:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {spec.beats.map((b) => (
                          <span
                            key={b.id}
                            className="rounded-lg border border-violet-500/35 bg-[#060913]/85 px-2.5 py-1 text-[11px] text-slate-200"
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Labeled vector entities */}
                  {spec.entities.length > 0 && (
                    <div className="relative z-10 flex flex-wrap gap-1.5">
                      {spec.entities.map((ent, idx) => (
                        <span
                          key={`${ent.label}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-[#0d1221]/90 px-2.5 py-0.5 text-[11px] text-slate-200"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: ent.color }}
                          />
                          {ent.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-400">
                    Narración · {scene.speaker}
                  </p>
                  <p className="text-xs text-slate-300 bg-[#060913] rounded-lg p-2.5 border border-slate-800/80">
                    {scene.narration_text}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      Animación de escena
                    </label>
                    <select
                      aria-label={`Estilo de animación para Escena ${scene.scene_number}`}
                      value={spec.preset}
                      onChange={(e) =>
                        updateSceneVisualSpec(scene, {
                          preset: e.target.value as AnimationPreset,
                        })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                    >
                      {Object.entries(PRESET_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Transición de salida
                    </label>
                    <select
                      aria-label={`Transición para Escena ${scene.scene_number}`}
                      value={scene.transition}
                      onChange={(e) =>
                        updateScene(scene.scene_id, {
                          transition: e.target.value as TransitionType,
                        })
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                    >
                      <option value="crossfade">Barrido estelar (Wipe)</option>
                      <option value="slide">Deslizar lateral (Slide)</option>
                      <option value="zoom">Apertura circular (Iris)</option>
                      <option value="fade">Disolvencia suave (Fade)</option>
                      <option value="none">Corte directo</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Texto destacado en pantalla
                  </label>
                  <input
                    aria-label={`Texto en pantalla para Escena ${scene.scene_number}`}
                    value={scene.on_screen_text}
                    onChange={(e) =>
                      updateScene(scene.scene_id, { on_screen_text: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#060913] px-2.5 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyJob}
                  onClick={() => openReferenceDialog(scene)}
                >
                  <Search className="h-3.5 w-3.5 text-sky-400" />
                  Referencia NASA / Wikimedia
                </Button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1221] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-white transition-colors">
                  {uploadingSceneId === scene.scene_id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  Subir Fondo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label={`Subir imagen de fondo para Escena ${scene.scene_number}`}
                    className="hidden"
                    disabled={uploadingSceneId === scene.scene_id || busyJob}
                    onChange={(e) => void handleSceneImageUpload(scene.scene_id, e)}
                  />
                </label>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyJob}
                  onClick={() =>
                    void onStartJob(`/api/projects/${project.id}/direct`)
                  }
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  Reajustar con IA
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Native accessible modal for free NASA & Wikimedia reference search */}
      <dialog
        ref={dialogRef}
        aria-labelledby="ref-dialog-title"
        className="m-auto w-full max-w-3xl rounded-2xl border border-slate-700 bg-[#0d1221] p-6 text-slate-100 backdrop:bg-black/75"
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h3 id="ref-dialog-title" className="text-base font-bold text-white">
              Buscar Imagen de Referencia Gratuita (NASA &amp; Wikimedia)
            </h3>
            <p className="text-xs text-slate-400">
              {searchScene ? `Escena ${searchScene.scene_number}: ${searchScene.title}` : ''}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Cerrar buscador de referencias"
            onClick={() => dialogRef.current?.close()}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runReferenceSearch(searchQuery);
          }}
        >
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ej. Jupiter Saturn, Supernova, Comet, Bethlehem night sky..."
            className="flex-1 rounded-lg border border-slate-700 bg-[#060913] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
          />
          <Button type="submit" size="sm" disabled={searching}>
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Buscar
          </Button>
        </form>

        <div className="mt-4 grid gap-3 sm:grid-cols-3 max-h-[380px] overflow-y-auto pr-1">
          {searching ? (
            <p className="col-span-3 py-8 text-center text-xs text-slate-400">
              Buscando en NASA Image Library y Wikimedia Commons...
            </p>
          ) : searchResults.length === 0 ? (
            <p className="col-span-3 py-8 text-center text-xs text-slate-400">
              No se encontraron imágenes para esa búsqueda. Prueba palabras en inglés como
              &quot;Jupiter Saturn&quot;, &quot;Supernova&quot; o &quot;Comet&quot;.
            </p>
          ) : (
            searchResults.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-[#060913]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.thumbUrl}
                  alt={item.title}
                  className="h-28 w-full object-cover"
                />
                <div className="p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <Badge tone={item.source === 'NASA' ? 'sky' : 'violet'}>{item.source}</Badge>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-slate-300">{item.title}</p>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    disabled={applyingRefUrl === item.imageUrl}
                    onClick={() => void applyReferenceImage(item.imageUrl)}
                  >
                    {applyingRefUrl === item.imageUrl ? 'Aplicando...' : 'Usar de fondo'}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </dialog>
    </div>
  );
}
