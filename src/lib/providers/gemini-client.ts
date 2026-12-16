export interface GeminiErrorInfo {
  code?: number;
  status?: string;
  message: string;
  isUnavailable: boolean;
  isRateLimit: boolean;
  isZeroFreeTierQuota: boolean;
  isNotFound: boolean;
  retryDelayMs?: number;
}

export function extractGeminiErrorInfo(err: unknown): GeminiErrorInfo {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Error desconocido de Gemini');
  let code: number | undefined;
  let status: string | undefined;
  let parsedMessage = rawMessage;
  let retryDelayMs: number | undefined;

  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ retryDelay?: string }>;
        };
      };
      if (parsed.error) {
        code = parsed.error.code;
        status = parsed.error.status;
        parsedMessage = parsed.error.message || rawMessage;
        const retryItem = parsed.error.details?.find((d) => typeof d.retryDelay === 'string');
        if (retryItem?.retryDelay) {
          const secs = parseFloat(retryItem.retryDelay.replace(/s$/i, ''));
          if (Number.isFinite(secs) && secs > 0) {
            retryDelayMs = Math.round(secs * 1000);
          }
        }
      }
    } catch {
      // Keep rawMessage
    }
  }

  const lower = `${rawMessage} ${parsedMessage}`.toLowerCase();
  const isUnavailable =
    code === 503 ||
    status === 'UNAVAILABLE' ||
    lower.includes('high demand') ||
    lower.includes('overloaded');
  const isRateLimit =
    code === 429 ||
    status === 'RESOURCE_EXHAUSTED' ||
    lower.includes('quota') ||
    lower.includes('rate-limit');
  const isZeroFreeTierQuota =
    isRateLimit && (lower.includes('limit: 0') || lower.includes('freetier'));
  const isNotFound = code === 404 || status === 'NOT_FOUND' || lower.includes('not found');

  return {
    code,
    status,
    message: parsedMessage,
    isUnavailable,
    isRateLimit,
    isZeroFreeTierQuota,
    isNotFound,
    retryDelayMs,
  };
}

export function formatGeminiFriendlyError(
  err: unknown,
  purpose: 'text' | 'audio' | 'image'
): string {
  const info = extractGeminiErrorInfo(err);

  if (info.isZeroFreeTierQuota && purpose === 'image') {
    return (
      'Tu clave de Gemini está en Free Tier con cuota 0 para generación de imágenes IA. ' +
      'Puedes subir imágenes propias en cada escena del Storyboard, configurar OPENAI_API_KEY en .env.local, o habilitar facturación en Google AI Studio.'
    );
  }

  if (info.isUnavailable) {
    return 'Los servidores de Gemini están con alta demanda temporal (503). Se reintentó automáticamente con modelos alternativos; inténtalo de nuevo en unos segundos.';
  }

  if (info.isRateLimit) {
    return 'Se alcanzó el límite temporal de peticiones de Gemini (429). Espera unos segundos y vuelve a intentarlo.';
  }

  return info.message;
}

export function getTextFallbackModels(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  const list = [
    configured || 'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
  ];
  return Array.from(new Set(list.filter(Boolean)));
}

export function getImageFallbackModels(): string[] {
  const configured = process.env.GEMINI_IMAGE_MODEL?.trim();
  const list = [
    configured || 'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image',
    'gemini-nano-banana-3',
    'gemini-nano-banana-2.1',
    'gemini-2.5-flash-image',
  ];
  return Array.from(new Set(list.filter(Boolean)));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ejecuta una operación Gemini con reintentos exponenciales ante 503/429 transitorios
 * y salto automático al siguiente modelo alternativo ante fallos o cuota 0.
 */
export async function callGeminiWithFallback<T>(options: {
  models: string[];
  purpose: 'text' | 'audio' | 'image';
  maxRetriesPerModel?: number;
  run: (modelName: string) => Promise<T>;
}): Promise<{ result: T; modelUsed: string }> {
  const maxRetries = options.maxRetriesPerModel ?? 2;
  let lastError: unknown;

  for (const modelName of options.models) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await options.run(modelName);
        return { result, modelUsed: modelName };
      } catch (err) {
        lastError = err;
        const info = extractGeminiErrorInfo(err);

        // No gastar tiempo reintentando el mismo modelo si no existe o tiene cuota 0 permanente en Free Tier
        if (info.isNotFound || info.isZeroFreeTierQuota) {
          break;
        }

        const canRetrySameModel =
          attempt < maxRetries &&
          (info.isUnavailable || (info.isRateLimit && (info.retryDelayMs ?? 0) <= 15000));

        if (canRetrySameModel) {
          const backoff =
            info.retryDelayMs && info.retryDelayMs <= 15000
              ? info.retryDelayMs
              : 1400 * (attempt + 1) + Math.floor(Math.random() * 400);
          await sleep(backoff);
          continue;
        }

        break;
      }
    }
  }

  throw new Error(formatGeminiFriendlyError(lastError, options.purpose));
}
