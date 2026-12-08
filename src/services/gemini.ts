import { z } from 'zod';
import type { MealLogItem, PortionMultiplier } from '../types/domain';

const aiFoodItemSchema = z.object({
  name: z.string().min(1),
  kcalMin: z.number().min(0).max(3000),
  kcalMax: z.number().min(0).max(3500),
  proteinG: z.number().min(0).max(200),
  portion: z.number().optional().default(1),
});

const aiResponseSchema = z.object({
  items: z.array(aiFoodItemSchema).min(1),
});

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
    '- Portion: 0.5, 1, 1.5, atau 2 (default 1; kalau user tulis "nasi ½" tetap isi base 1 porsi dan portion 0.5).',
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
  const minVal = Math.min(base.kcalMin, base.kcalMax);
  const maxVal = Math.max(base.kcalMin, base.kcalMax);
  return {
    name: base.name,
    portion,
    baseKcalMin: Math.round(minVal),
    baseKcalMax: Math.round(maxVal),
    baseProteinG: Math.round(base.proteinG),
    kcalMin: Math.round(minVal * portion),
    kcalMax: Math.round(maxVal * portion),
    proteinG: Math.round(base.proteinG * portion),
  };
}

/**
 * Parse raw JSON text (either from Gemini response or user pasting from external chat app).
 */
export function parseAiFoodJson(rawJsonText: string): MealLogItem[] {
  const cleaned = rawJsonText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;

  const parsed = aiResponseSchema.parse(JSON.parse(jsonSlice));
  return parsed.items.map((item) => {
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

/**
 * Call Gemini Generative Language API directly from client with user's own free-tier API key.
 * Privacy guarantee: ONLY food description text is sent — never weight, sleep, or profile data.
 */
export async function estimateMealWithGemini(
  rawText: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<MealLogItem[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('NO_API_KEY');
  }

  const prompt = buildManualCopyPrompt(rawText);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    if (res.status === 429) throw new Error('QUOTA_EXCEEDED');
    if (res.status === 401 || res.status === 403) throw new Error('INVALID_KEY');
    throw new Error(`HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('EMPTY_RESPONSE');
  }

  return parseAiFoodJson(text);
}
