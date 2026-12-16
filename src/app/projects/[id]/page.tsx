'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  Film,
  Layers,
  Loader2,
  Mic,
  Sliders,
} from 'lucide-react';
import { StudioHeader } from '@/components/layout/StudioHeader';
import { AudioStudio } from '@/components/studio/AudioStudio';
import { StoryboardView } from '@/components/studio/StoryboardView';
import { TimelineEditor } from '@/components/studio/TimelineEditor';
import { ExportPanel } from '@/components/studio/ExportPanel';
import { Badge, Card } from '@/components/ui/card';
import { formatDuration } from '@/lib/utils';
import type { JobRecord, Project } from '@/lib/types/studio';

type StudioTab = 'audio' | 'storyboard' | 'editor' | 'export';

export default function ProjectWorkspacePage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<StudioTab>('audio');
  const [activeJob, setActiveJob] = useState<JobRecord | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);

  const fetchProject = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (res.ok) {
      const data = (await res.json()) as { project: Project };
      setProject(data.project);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;
    async function loadInitialProject() {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!cancelled && res.ok) {
        const data = (await res.json()) as { project: Project };
        setProject(data.project);
      }
      if (!cancelled) {
        setLoading(false);
        const initialJobId = new URLSearchParams(window.location.search).get('jobId');
        if (initialJobId) {
          const jobRes = await fetch(`/api/jobs/${encodeURIComponent(initialJobId)}`);
          if (!cancelled && jobRes.ok) {
            const jobData = (await jobRes.json()) as { job: JobRecord };
            setActiveJob(jobData.job);
          }
          window.history.replaceState({}, '', `/projects/${projectId}`);
        }
      }
    }
    void loadInitialProject();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.state === 'completed' || activeJob.state === 'failed') return;

    const timer = setInterval(async () => {
      const res = await fetch(`/api/jobs/${activeJob.id}`);
      if (!res.ok) return;
      const data = (await res.json()) as { job: JobRecord };
      setActiveJob(data.job);

      if (data.job.state === 'completed') {
        await fetchProject();
      } else if (data.job.state === 'failed') {
        setJobError(data.job.error || data.job.message);
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [activeJob, fetchProject]);

  async function handleStartJob(endpoint: string, body?: unknown) {
    setJobError(null);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as { job?: JobRecord; error?: string };
    if (!res.ok || !data.job) {
      setJobError(data.error || 'No se pudo iniciar la tarea');
      return;
    }
    setActiveJob(data.job);
  }

  const busyJob =
    activeJob !== null && (activeJob.state === 'queued' || activeJob.state === 'running');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060913] flex items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin mr-2 text-violet-400" />
        Cargando estudio...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[#060913] flex flex-col items-center justify-center gap-4 text-slate-300">
        <p>Proyecto no encontrado.</p>
        <Link href="/" className="text-sky-400 underline">
          Volver al Dashboard
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: StudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'audio', label: 'Estudio de Audio', icon: <Mic className="h-4 w-4" /> },
    { id: 'storyboard', label: 'Storyboard IA', icon: <Layers className="h-4 w-4" /> },
    { id: 'editor', label: 'Editor Audiovisual', icon: <Sliders className="h-4 w-4" /> },
    { id: 'export', label: 'Exportación MP4', icon: <Download className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#060913]">
      <StudioHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Top Project Bar */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <Film className="h-5 w-5 text-violet-400" />
                {project.name}
              </h1>
              <Badge tone="sky">
                {formatDuration(project.target_duration_seconds)} · {project.resolution}
              </Badge>
            </div>
          </div>

          {/* Studio Phase Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-[#0d1221] p-1.5">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  tab === item.id
                    ? 'bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active background job banner */}
        {busyJob && activeJob && (
          <Card className="p-4 border-sky-500/40 bg-sky-500/10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
              <div>
                <p className="text-sm font-medium text-white">{activeJob.message}</p>
                <p className="text-xs text-sky-300">Progreso: {activeJob.progress}%</p>
              </div>
            </div>
            <Badge tone="sky">{activeJob.type}</Badge>
          </Card>
        )}

        {jobError && (
          <Card className="p-4 border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">
            {jobError}
          </Card>
        )}

        {tab === 'audio' && (
          <AudioStudio
            project={project}
            onProjectUpdate={setProject}
            onStartJob={handleStartJob}
            busyJob={busyJob}
          />
        )}

        {tab === 'storyboard' && (
          <StoryboardView
            project={project}
            onProjectUpdate={setProject}
            onStartJob={handleStartJob}
            busyJob={busyJob}
          />
        )}

        {tab === 'editor' && (
          <TimelineEditor
            project={project}
            onProjectUpdate={setProject}
            onStartJob={handleStartJob}
            busyJob={busyJob}
          />
        )}

        {tab === 'export' && (
          <ExportPanel
            project={project}
            activeJob={activeJob}
            onStartRender={() => handleStartJob(`/api/projects/${project.id}/render`)}
          />
        )}
      </main>
    </div>
  );
}
