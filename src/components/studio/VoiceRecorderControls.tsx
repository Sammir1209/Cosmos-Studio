'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, RotateCcw, Square, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface VoiceRecorderControlsProps {
  label: string;
  mode?: 'compact' | 'panel';
  disabled?: boolean;
  onSaveRecording: (file: File) => Promise<void>;
}

function pickSupportedMimeType(): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'audio/webm', extension: '.webm' };
  }
  const candidates: Array<{ mimeType: string; extension: string }> = [
    { mimeType: 'audio/webm;codecs=opus', extension: '.webm' },
    { mimeType: 'audio/webm', extension: '.webm' },
    { mimeType: 'audio/ogg;codecs=opus', extension: '.ogg' },
    { mimeType: 'audio/mp4', extension: '.m4a' },
  ];
  for (const item of candidates) {
    if (MediaRecorder.isTypeSupported(item.mimeType)) {
      return item;
    }
  }
  return { mimeType: '', extension: '.webm' };
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function VoiceRecorderControls({
  label,
  mode = 'compact',
  disabled = false,
  onSaveRecording,
}: VoiceRecorderControlsProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'preview' | 'uploading'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordedBlobRef = useRef<{ blob: Blob; ext: string; mimeType: string } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, [cleanupMedia]);

  function clearPreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    recordedBlobRef.current = null;
    setElapsed(0);
    setStatus('idle');
  }

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Tu navegador no soporta grabación directa de micrófono.');
      return;
    }

    try {
      clearPreview();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const { mimeType, extension } = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        cleanupMedia();
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size === 0) {
          setError('La grabación salió vacía. Revisa tu micrófono e intenta de nuevo.');
          setStatus('idle');
          return;
        }
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        recordedBlobRef.current = { blob, ext: extension, mimeType: finalMime };
        setPreviewUrl(url);
        setStatus('preview');
      };

      // Live microphone meter
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i];
        }
        const avg = sum / buffer.length / 255;
        setLevel(Math.min(1, avg * 2.4));
        rafRef.current = requestAnimationFrame(updateMeter);
      };
      rafRef.current = requestAnimationFrame(updateMeter);

      const startedAt = Date.now();
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed((Date.now() - startedAt) / 1000);
      }, 100);

      recorderRef.current = recorder;
      recorder.start(250);
      setStatus('recording');
    } catch (err) {
      cleanupMedia();
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Permiso de micrófono denegado. Habilítalo en tu navegador.'
          : 'No se pudo acceder al micrófono.';
      setError(msg);
      setStatus('idle');
    }
  }

  function stopRecording() {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupMedia();
      setStatus('idle');
    }
  }

  async function saveTake() {
    const recorded = recordedBlobRef.current;
    if (!recorded) return;
    setError(null);
    setStatus('uploading');
    try {
      const safeName = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'grabacion';
      const file = new File([recorded.blob], `${safeName}-${Date.now()}${recorded.ext}`, {
        type: recorded.mimeType,
      });
      await onSaveRecording(file);
      clearPreview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar grabación');
      setStatus('preview');
    }
  }

  if (status === 'idle') {
    return (
      <div className="flex flex-col gap-1">
        <Button
          type="button"
          variant={mode === 'panel' ? 'primary' : 'outline'}
          size="sm"
          disabled={disabled}
          aria-label={`Grabar audio en tiempo real para ${label}`}
          onClick={() => void startRecording()}
        >
          <Mic className="h-3.5 w-3.5 text-rose-400" />
          {mode === 'panel' ? 'Grabar en Vivo' : 'Grabar'}
        </Button>
        {error && (
          <p role="alert" className="text-[11px] text-rose-400">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (status === 'recording') {
    return (
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
        <span className="font-mono text-xs font-semibold text-rose-200">
          {formatTimer(elapsed)}
        </span>
        <div
          className="h-2 w-16 overflow-hidden rounded-full bg-slate-800"
          aria-label="Nivel de micrófono"
        >
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-rose-400 transition-all duration-75"
            style={{ width: `${Math.max(8, Math.round(level * 100))}%` }}
          />
        </div>
        <Button
          type="button"
          variant="danger"
          size="sm"
          aria-label={`Detener grabación de ${label}`}
          onClick={stopRecording}
        >
          <Square className="h-3 w-3 fill-current" />
          Detener
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 p-2">
      {previewUrl && (
        <audio controls preload="none" src={previewUrl} className="h-8 max-w-[210px]" />
      )}
      <Button
        type="button"
        variant="primary"
        size="sm"
        disabled={status === 'uploading'}
        aria-label={`Guardar toma grabada para ${label}`}
        onClick={() => void saveTake()}
      >
        {status === 'uploading' ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Guardando...
          </>
        ) : (
          <>
            <Check className="h-3.5 w-3.5" />
            Usar toma
          </>
        )}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={status === 'uploading'}
        aria-label={`Volver a grabar ${label}`}
        onClick={() => void startRecording()}
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Regrabar
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={status === 'uploading'}
        aria-label={`Descartar toma de ${label}`}
        onClick={clearPreview}
      >
        <Trash2 className="h-3.5 w-3.5 text-slate-400" />
      </Button>
      {error && (
        <p role="alert" className="w-full text-[11px] text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
