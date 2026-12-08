import { z } from 'zod';
import type { MealLogItem, PortionMultiplier } from '../types/domain';

const aiFoodItemSchema = z.object({
  name: z.string().min(1),
  kcalMin: z.coerce.number().min(0).max(4000),
  kcalMax: z.coerce.number().min(0).max(4500),
  proteinG: z.coerce.number().min(0).max(250),
  portion: z.coerce.number().optional().default(1),
});

const aiResponseSchema = z.union([
  z.object({ items: z.array(aiFoodItemSchema).min(1) }),
  z.array(aiFoodItemSchema).min(1).transform((items) => ({ items })),
]);

const FOOD_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          kcalMin: { type: 'NUMBER' },
          kcalMax: { type: 'NUMBER' },
          proteinG: { type: 'NUMBER' },
          portion: { type: 'NUMBER' },
        },
        required: ['name', 'kcalMin', 'kcalMax', 'proteinG', 'portion'],
      },
    },
  },
  required: ['items'],
};

const MODEL_CACHE_KEY = 'rebuild_gemini_active_model';

// Ordered fallback list; live ListModels discovery also augments this dynamically
const FALLBACK_FLASH_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

export class GeminiApiError extends Error {
  code:
    | 'NO_API_KEY'
    | 'INVALID_KEY'
    | 'QUOTA_EXCEEDED'
    | 'REFERRER_BLOCKED'
    | 'MODEL_UNAVAILABLE'
    | 'OVERLOADED'
    | 'PARSE_ERROR'
    | 'NETWORK_ERROR'
    | 'HTTP_ERROR';
  status?: number;
  detail?: string;

  constructor(
    code: GeminiApiError['code'],
    message: string,
    opts?: { status?: number; detail?: string }
  ) {
    super(message);
    this.name = 'GeminiApiError';
    this.code = code;
    this.status = opts?.status;
    this.detail = opts?.detail;
  }
}

export function buildManualCopyPrompt(rawText: string): string {
  return [
    'Estimasi nutrisi makanan Indonesia / warteg berikut ini.',
    `Makanan: "${rawText}"`,
    '',
    'Balas HANYA JSON valid dengan format persis seperti ini (tanpa markdown, tanpa penjelasan):',
    '{"items":[{"name":"Nama item","kcalMin":200,"kcalMax":260,"proteinG":25,"portion":1}]}',
    '',
    'Aturan:',
    '- Gunakan rentang kalori (kcalMin..kcalMax) yang realistis untuk porsi Indonesia/warteg.',
    '- Protein dalam gram (angka bulat).',
    '- Portion: 0.5, 1, 1.5, atau 2 (default 1; kalau user tulis "nasi ½" isi base 1 porsi dan portion 0.5).',
  ].join('\n');
}

function buildPhotoPrompt(note?: string): string {
  const extra = note?.trim() ? `\nCatatan tambahan pengguna: "${note.trim()}"` : '';
  return [
    'Identifikasi semua makanan & minuman di foto piring ini (konteks makanan Indonesia / warteg / rumahan / gym cutting).',
    'Estimasi setiap item secara terpisah dengan rentang kalori realistis (kcalMin..kcalMax) dan protein (gram) untuk 1 porsi standar, serta perkiraan portion di foto (0.5, 1, 1.5, atau 2).',
    'Tulis nama item singkat dalam Bahasa Indonesia (contoh: "Nasi putih", "Ayam dada goreng", "Tempe orek", "Sayur sop").',
    'Balas HANYA JSON valid sesuai schema: {"items":[{"name":"...","kcalMin":200,"kcalMax":260,"proteinG":25,"portion":1}]}',
    extra,
  ].join('\n');
}

export function snapPortion(p: number): PortionMultiplier {
  if (p <= 0.75) return 0.5;
  if (p <= 1.25) return 1;
  if (p <= 1.75) return 1.5;
  return 2;
}

export function scaleMealItem(
  base: { name: string; kcalMin: number; kcalMax: number; proteinG: number },
  portion: PortionMultiplier
): MealLogItem {
  const minVal = Math.max(0, Math.min(base.kcalMin, base.kcalMax));
  const maxVal = Math.max(minVal, Math.max(base.kcalMin, base.kcalMax));
  return {
    name: base.name,
    portion,
    baseKcalMin: Math.round(minVal),
    baseKcalMax: Math.round(maxVal),
    baseProteinG: Math.round(Math.max(0, base.proteinG)),
    kcalMin: Math.round(minVal * portion),
    kcalMax: Math.round(maxVal * portion),
    proteinG: Math.round(Math.max(0, base.proteinG) * portion),
  };
}

/**
 * Parse raw JSON text (from Gemini or user pasting from external chat app).
 */
export function parseAiFoodJson(rawJsonText: string): MealLogItem[] {
  const cleaned = rawJsonText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstObj = cleaned.indexOf('{');
  const lastObj = cleaned.lastIndexOf('}');
  const firstArr = cleaned.indexOf('[');
  const lastArr = cleaned.lastIndexOf(']');

  let jsonSlice = cleaned;
  if (firstObj !== -1 && lastObj > firstObj && (firstArr === -1 || firstObj < firstArr)) {
    jsonSlice = cleaned.slice(firstObj, lastObj + 1);
  } else if (firstArr !== -1 && lastArr > firstArr) {
    jsonSlice = cleaned.slice(firstArr, lastArr + 1);
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(jsonSlice);
  } catch {
    throw new GeminiApiError('PARSE_ERROR', 'Respon AI bukan JSON valid.', {
      detail: cleaned.slice(0, 140),
    });
  }

  const parsed = aiResponseSchema.safeParse(parsedRaw);
  if (!parsed.success) {
    throw new GeminiApiError('PARSE_ERROR', 'Struktur JSON AI tidak sesuai format item makanan.');
  }

  return parsed.data.items.map((item) => {
    const portion = snapPortion(item.portion ?? 1);
    return scaleMealItem(
      {
        name: item.name.trim(),
        kcalMin: item.kcalMin,
        kcalMax: item.kcalMax,
        proteinG: item.proteinG,
      },
      portion
    );
  });
}

function getCachedModel(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(MODEL_CACHE_KEY) : null;
  } catch {
    return null;
  }
}

function setCachedModel(model: string) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(MODEL_CACHE_KEY, model);
  } catch {
    // ignore
  }
}

/**
 * Query Google Generative Language API ListModels to auto-discover active Flash models
 * available for the user's API key (future-proof against model deprecations!).
 */
export async function discoverAvailableFlashModels(
  apiKey: string,
  signal?: AbortSignal
): Promise<string[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    const errBody = await safeReadErrorDetail(res);
    throw classifyHttpError(res.status, errBody);
  }

  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const candidates = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => (m.name ?? '').replace(/^models\//, ''))
    .filter((name) => {
      const lower = name.toLowerCase();
      if (!lower.includes('gemini')) return false;
      if (
        lower.includes('embedding') ||
        lower.includes('tts') ||
        lower.includes('audio') ||
        lower.includes('image-generation') ||
        lower.includes('imagen') ||
        lower.includes('veo') ||
        lower.includes('robotics') ||
        lower.includes('computer-use')
      ) {
        return false;
      }
      return true;
    });

  // Sort: prefer stable non-preview flash & flash-lite models first
  const score = (name: string) => {
    const l = name.toLowerCase();
    let s = 0;
    if (l.includes('flash')) s += 100;
    if (l.includes('lite')) s += 5; // flash-lite is much less prone to 503 high-demand spikes
    if (l.includes('preview') || l.includes('exp') || l.includes('thinking')) s -= 45;
    const verMatch = l.match(/gemini-(\d+(?:\.\d+)?)/);
    if (verMatch) s += parseFloat(verMatch[1]) * 10;
    if (l.includes('latest')) s += 15;
    return s;
  };

  return candidates.sort((a, b) => score(b) - score(a));
}

async function safeReadErrorDetail(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: { message?: string; status?: string } };
    return json.error?.message || `${res.status} ${res.statusText}`;
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

function classifyHttpError(status: number, detail: string): GeminiApiError {
  const lower = detail.toLowerCase();
  if (lower.includes('referer') || lower.includes('referrer') || lower.includes('http_referer')) {
    return new GeminiApiError(
      'REFERRER_BLOCKED',
      'API key diblokir oleh batasan domain (HTTP Referrer). Tambahkan https://*.github.io/* di Google Cloud Console.',
      { status, detail }
    );
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return new GeminiApiError(
      'QUOTA_EXCEEDED',
      'Kuota gratis Gemini sedang penuh/limit sementara. Coba lagi 1 menit lagi atau pakai Salin prompt.',
      { status, detail }
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid')
  ) {
    return new GeminiApiError(
      'INVALID_KEY',
      `API key ditolak (${status}): ${detail}`,
      { status, detail }
    );
  }
  if (status === 503 || status === 500 || status === 502 || status === 504 || lower.includes('overloaded') || lower.includes('high demand') || lower.includes('unavailable')) {
    return new GeminiApiError(
      'OVERLOADED',
      `Server Gemini sedang penuh (${status}). Coba tekan lagi dalam beberapa detik.`,
      { status, detail }
    );
  }
  if (status === 404 || lower.includes('not found') || lower.includes('not supported')) {
    return new GeminiApiError('MODEL_UNAVAILABLE', `Model tidak tersedia: ${detail}`, {
      status,
      detail,
    });
  }
  return new GeminiApiError('HTTP_ERROR', `Error Gemini (${status}): ${detail}`, {
    status,
    detail,
  });
}

async function callGenerateContent(params: {
  apiKey: string;
  model: string;
  parts: Array<
    | { text: string }
    | { inline_data: { mime_type: string; data: string } }
  >;
  useSchema: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.2,
    responseMimeType: 'application/json',
  };
  if (params.useSchema) {
    generationConfig.responseSchema = FOOD_RESPONSE_SCHEMA;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        contents: [{ parts: params.parts }],
        generationConfig,
      }),
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new GeminiApiError(
      'NETWORK_ERROR',
      'Gagal terhubung ke server Gemini. Cek koneksi internet atau coba lagi.'
    );
  }

  if (!res.ok) {
    const detail = await safeReadErrorDetail(res);
    throw classifyHttpError(res.status, detail);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const partsText = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('\n')
    .trim();

  if (!partsText) {
    const reason = data.candidates?.[0]?.finishReason;
    throw new GeminiApiError(
      'PARSE_ERROR',
      `Gemini mengembalikan respon kosong${reason ? ` (${reason})` : ''}.`
    );
  }

  return partsText;
}

async function runFoodEstimation(params: {
  apiKey: string;
  parts: Array<
    | { text: string }
    | { inline_data: { mime_type: string; data: string } }
  >;
  signal?: AbortSignal;
}): Promise<{ items: MealLogItem[]; modelUsed: string }> {
  const trimmedKey = params.apiKey.trim();
  if (!trimmedKey) {
    throw new GeminiApiError(
      'NO_API_KEY',
      'API key Gemini belum diisi di Settings. Bisa pakai tombol "Salin prompt" atau isi key dulu.'
    );
  }

  const cached = getCachedModel();
  const initialModels = Array.from(
    new Set([...(cached ? [cached] : []), ...FALLBACK_FLASH_MODELS])
  );

  let discoveredModels: string[] | null = null;
  let lastError: unknown = null;

  const tryModel = async (model: string): Promise<{ items: MealLogItem[]; modelUsed: string }> => {
    try {
      const raw = await callGenerateContent({
        apiKey: trimmedKey,
        model,
        parts: params.parts,
        useSchema: true,
        signal: params.signal,
      });
      const items = parseAiFoodJson(raw);
      setCachedModel(model);
      return { items, modelUsed: model };
    } catch (err) {
      // If schema rejected with 400 Bad Request, retry once without responseSchema
      if (err instanceof GeminiApiError && err.status === 400 && err.code === 'HTTP_ERROR') {
        const raw = await callGenerateContent({
          apiKey: trimmedKey,
          model,
          parts: params.parts,
          useSchema: false,
          signal: params.signal,
        });
        const items = parseAiFoodJson(raw);
        setCachedModel(model);
        return { items, modelUsed: model };
      }
      throw err;
    }
  };

  // Phase 1: Try cached + known fast models
  for (const model of initialModels) {
    try {
      return await tryModel(model);
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      lastError = err;
      // Stop immediately on auth / referrer / network errors
      if (
        err instanceof GeminiApiError &&
        (err.code === 'INVALID_KEY' ||
          err.code === 'REFERRER_BLOCKED' ||
          err.code === 'NETWORK_ERROR')
      ) {
        throw err;
      }
      // On 404 / MODEL_UNAVAILABLE / 429, continue to next model or live discovery
    }
  }

  // Phase 2: Auto-discover active models from Google ListModels endpoint!
  try {
    discoveredModels = await discoverAvailableFlashModels(trimmedKey, params.signal);
    const untried = discoveredModels.filter((m) => !initialModels.includes(m)).slice(0, 4);
    for (const model of untried) {
      try {
        return await tryModel(model);
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err;
        lastError = err;
        if (
          err instanceof GeminiApiError &&
          (err.code === 'INVALID_KEY' ||
            err.code === 'REFERRER_BLOCKED' ||
            err.code === 'NETWORK_ERROR')
        ) {
          throw err;
        }
      }
    }
  } catch (discoverErr) {
    if ((discoverErr as Error).name === 'AbortError') throw discoverErr;
    if (discoverErr instanceof GeminiApiError && discoverErr.code !== 'MODEL_UNAVAILABLE') {
      throw discoverErr;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new GeminiApiError('HTTP_ERROR', 'Gagal menghubungi Gemini.');
}

/**
 * Estimate meal from text description.
 * Privacy: ONLY the food description text is sent.
 */
export async function estimateMealWithGemini(
  rawText: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<MealLogItem[]> {
  const { items } = await runFoodEstimation({
    apiKey,
    parts: [{ text: buildManualCopyPrompt(rawText) }],
    signal,
  });
  return items;
}

/**
 * Estimate meal directly from a compressed JPEG photo (plus optional caption).
 */
export async function estimateMealPhotoWithGemini(
  base64Jpeg: string,
  apiKey: string,
  note?: string,
  signal?: AbortSignal
): Promise<MealLogItem[]> {
  const { items } = await runFoodEstimation({
    apiKey,
    parts: [
      { text: buildPhotoPrompt(note) },
      {
        inline_data: {
          mime_type: 'image/jpeg',
          data: base64Jpeg,
        },
      },
    ],
    signal,
  });
  return items;
}

/**
 * Test API key connectivity & auto-select first healthy Flash model (skips 503/429/404 automatically).
 */
export async function testGeminiConnection(
  apiKey: string
): Promise<{ ok: true; model: string } | { ok: false; message: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, message: 'Masukkan API key terlebih dahulu.' };
  }
  try {
    const discovered = await discoverAvailableFlashModels(trimmedKey);
    const candidates = Array.from(new Set([...discovered, ...FALLBACK_FLASH_MODELS])).slice(0, 6);
    if (candidates.length === 0) {
      return { ok: false, message: 'API key valid, tapi tidak ada model Gemini yang tersedia.' };
    }

    let lastErr: unknown = null;
    for (const model of candidates) {
      try {
        await callGenerateContent({
          apiKey: trimmedKey,
          model,
          parts: [{ text: buildManualCopyPrompt('telur rebus 1 butir') }],
          useSchema: true,
        });
        setCachedModel(model);
        return { ok: true, model };
      } catch (err) {
        lastErr = err;
        // Stop immediately on auth / referrer / network errors
        if (
          err instanceof GeminiApiError &&
          (err.code === 'INVALID_KEY' ||
            err.code === 'REFERRER_BLOCKED' ||
            err.code === 'NETWORK_ERROR')
        ) {
          throw err;
        }
        // Otherwise (503 OVERLOADED, 429 QUOTA, 404 MODEL_UNAVAILABLE) try next candidate!
      }
    }

    return {
      ok: false,
      message:
        lastErr instanceof Error
          ? `${lastErr.message} (API key kamu sudah VALID, hanya server Google sedang padat sementara.)`
          : 'Server Gemini sedang padat sementara.',
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Koneksi ke Gemini gagal.',
    };
  }
}

/**
 * Compress any browser/iPhone image File (HEIC/PNG/JPEG) down to <= 1024px JPEG base64 (~80-150KB).
 */
export async function compressImageToJpegBase64(
  file: File,
  maxSide = 1024,
  quality = 0.78
): Promise<{ base64: string; previewDataUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak didukung oleh browser.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');
  ctx.drawImage(img, 0, 0, w, h);

  const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = previewDataUrl.replace(/^data:image\/jpeg;base64,/, '');
  return { base64, previewDataUrl };
}
