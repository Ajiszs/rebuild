import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  Copy,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type {
  FoodItem,
  MealLogItem,
  MealTemplate,
  PortionMultiplier,
} from '../types/domain';
import {
  buildManualCopyPrompt,
  compressImageToJpegBase64,
  estimateMealPhotoWithGemini,
  estimateMealWithGemini,
  parseAiFoodJson,
  scaleMealItem,
} from '../services/gemini';
import { db } from '../db/database';
import { uuid } from '../domain/seed';
import { addDaysYMD } from '../domain/dates';

const QUICK_BOOSTERS = [
  { label: '+24g Whey', name: 'Whey protein (1 scoop)', kcalMin: 110, kcalMax: 130, proteinG: 24 },
  { label: '+12g 2 Telur', name: 'Telur rebus (2 butir)', kcalMin: 140, kcalMax: 160, proteinG: 12 },
  { label: '+9g Susu', name: 'Susu low-fat 250ml', kcalMin: 110, kcalMax: 130, proteinG: 9 },
];

const PORTIONS: { val: PortionMultiplier; label: string }[] = [
  { val: 0.5, label: '½' },
  { val: 1, label: '1' },
  { val: 1.5, label: '1½' },
  { val: 2, label: '2' },
];

const QUICK_AI_PROMPTS = [
  'nasi ½, ayam dada bakar, tempe orek',
  'telur rebus 2, whey 1 scoop',
  'nasi 1, tongkol balado, sayur sop',
];

export const FuelScreen: React.FC<{
  store: RebuildStore;
  autoFocusAi?: boolean;
  onClearAutoFocus?: () => void;
}> = ({ store, autoFocusAi, onClearAutoFocus }) => {
  const [subTab, setSubTab] = useState<'log' | 'templates' | 'catalog'>('log');
  const [aiText, setAiText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pasteJsonMode, setPasteJsonMode] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');

  const [draftItems, setDraftItems] = useState<MealLogItem[] | null>(null);
  const [draftSource, setDraftSource] = useState<'ai' | 'manual' | 'template'>('ai');
  const [draftRawText, setDraftRawText] = useState('');
  const [saveAsTemplateName, setSaveAsTemplateName] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  const [showManual, setShowManual] = useState(false);
  const [manName, setManName] = useState('');
  const [manKcalMin, setManKcalMin] = useState('200');
  const [manKcalMax, setManKcalMax] = useState('260');
  const [manProtein, setManProtein] = useState('25');
  const [manPortion, setManPortion] = useState<PortionMultiplier>(1);

  const [editingTemplate, setEditingTemplate] = useState<MealTemplate | null>(null);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');

  // Photo scanner state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const aiInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (autoFocusAi && aiInputRef.current) {
      setSubTab('log');
      aiInputRef.current.focus();
      onClearAutoFocus?.();
    }
  }, [autoFocusAi, onClearAutoFocus]);

  const targets = store.adjustedTargets;
  const nutrition = store.todayNutrition;
  const todayMeals = store.meals.filter((m) => m.date === store.today);
  const yesterday = addDaysYMD(store.today, -1);
  const yesterdayMeals = store.meals.filter((m) => m.date === yesterday && m.status === 'ok');
  const protTarget = targets?.proteinTargetG ?? 120;
  const kcalTargetMin = targets?.kcalMin ?? 1800;
  const kcalTargetMax = targets?.kcalMax ?? 2000;
  const protPct = Math.min(100, Math.round((nutrition.proteinG / Math.max(1, protTarget)) * 100));

  // Calorie range scale bar up to targetMax * 1.25
  const barScaleMax = Math.round(kcalTargetMax * 1.25);
  const zoneLeftPct = Math.min(100, (kcalTargetMin / barScaleMax) * 100);
  const zoneWidthPct = Math.max(4, ((kcalTargetMax - kcalTargetMin) / barScaleMax) * 100);
  const kcalMid = (nutrition.kcalMin + nutrition.kcalMax) / 2;
  const kcalFillPct = Math.min(100, (kcalMid / barScaleMax) * 100);
  const inKcalSweetSpot = kcalMid >= kcalTargetMin && kcalMid <= kcalTargetMax && nutrition.mealCount > 0;

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAiError(null);
    try {
      const { base64, previewDataUrl } = await compressImageToJpegBase64(file, 1024, 0.78);
      setPhotoBase64(base64);
      setPhotoPreview(previewDataUrl);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const clearPhoto = () => {
    setPhotoBase64(null);
    setPhotoPreview(null);
  };

  const handleAnalyzeAi = async () => {
    const text = aiText.trim();
    const hasPhoto = Boolean(photoBase64);
    if (!text && !hasPhoto) return;
    setAiError(null);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (hasPhoto && !text) {
        setAiError('Scan foto butuh koneksi internet. Kalau offline, ketik teks makanan supaya masuk antrean.');
        return;
      }
      await store.logMeal({
        items: [],
        rawText: text,
        source: 'ai',
        status: 'pending_ai',
      });
      setAiText('');
      return;
    }

    const apiKey = store.profile?.geminiApiKey?.trim() ?? '';
    if (!apiKey) {
      setAiError('API key Gemini belum diisi di Settings. Isi key dulu atau pakai "Salin prompt" / Input manual.');
      return;
    }

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAnalyzing(true);

    try {
      const items =
        hasPhoto && photoBase64
          ? await estimateMealPhotoWithGemini(photoBase64, apiKey, text || undefined, ctrl.signal)
          : await estimateMealWithGemini(text, apiKey, ctrl.signal);
      setDraftItems(items);
      setDraftSource('ai');
      setDraftRawText(text || items.map((i) => i.name).join(', '));
      setAiText('');
      clearPhoto();
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setAiError('Estimasi dibatalkan.');
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Gagal memproses AI. Coba tes koneksi di Settings atau pakai input manual.'
        );
      }
    } finally {
      setAnalyzing(false);
      abortRef.current = null;
    }
  };

  const handleCopyPrompt = async () => {
    const prompt = buildManualCopyPrompt(aiText.trim() || 'nasi 1/2, ayam goreng, tempe orek');
    try {
      await navigator.clipboard.writeText(prompt);
      store.showToast('COPIED', 'Prompt disalin. Tempel di Gemini/ChatGPT lalu tempel JSON hasilnya.');
      setPasteJsonMode(true);
    } catch {
      setPasteJsonMode(true);
      store.showToast('SYSTEM', 'Salin manual gagal. Tempel JSON hasil AI di bawah.');
    }
  };

  const handleParsePastedJson = () => {
    try {
      const items = parseAiFoodJson(pasteJsonText);
      setDraftItems(items);
      setDraftSource('ai');
      setDraftRawText(aiText.trim() || items.map((i) => i.name).join(', '));
      setPasteJsonText('');
      setPasteJsonMode(false);
      setAiError(null);
    } catch {
      setAiError('Format JSON belum cocok. Pastikan menyalin blok {"items":[...]} dari chat AI.');
    }
  };

  const handleUpdateDraftPortion = (idx: number, portion: PortionMultiplier) => {
    if (!draftItems) return;
    setDraftItems(
      draftItems.map((it, i) =>
        i === idx
          ? scaleMealItem(
              {
                name: it.name,
                kcalMin: it.baseKcalMin,
                kcalMax: it.baseKcalMax,
                proteinG: it.baseProteinG,
              },
              portion
            )
          : it
      )
    );
  };

  const handleConfirmDraft = async () => {
    if (!draftItems || draftItems.length === 0) return;

    await store.logMeal({
      items: draftItems,
      rawText: draftRawText || draftItems.map((i) => i.name).join(', '),
      source: draftSource,
      templateName: saveAsTemplateName.trim() || undefined,
    });

    if (showSaveTemplate && saveAsTemplateName.trim()) {
      await db.templates.put({
        id: uuid(),
        name: saveAsTemplateName.trim(),
        place: 'Langganan',
        lastUsedAt: Date.now(),
        updatedAt: Date.now(),
        deletedAt: null,
        items: draftItems.map((i) => ({
          name: i.name,
          kcalMin: i.baseKcalMin,
          kcalMax: i.baseKcalMax,
          proteinG: i.baseProteinG,
          portion: i.portion,
        })),
      });
    }

    setDraftItems(null);
    setShowSaveTemplate(false);
    setSaveAsTemplateName('');
  };

  const handleQuickLogTemplate = async (tpl: MealTemplate) => {
    const items: MealLogItem[] = tpl.items.map((it) =>
      scaleMealItem(
        {
          name: it.name,
          kcalMin: it.kcalMin,
          kcalMax: it.kcalMax,
          proteinG: it.proteinG,
        },
        it.portion
      )
    );
    await db.templates.update(tpl.id, { lastUsedAt: Date.now(), updatedAt: Date.now() });
    await store.logMeal({
      items,
      rawText: tpl.name,
      source: 'template',
      templateName: tpl.name,
    });
  };

  const handleAddManualItem = () => {
    const name = manName.trim();
    if (!name) return;
    const min = Math.max(0, parseInt(manKcalMin, 10) || 0);
    const max = Math.max(min, parseInt(manKcalMax, 10) || min);
    const prot = Math.max(0, parseInt(manProtein, 10) || 0);
    const scaled = scaleMealItem({ name, kcalMin: min, kcalMax: max, proteinG: prot }, manPortion);
    setDraftItems((prev) => [...(prev ?? []), scaled]);
    setDraftSource('manual');
    setManName('');
    setShowManual(false);
  };

  const handlePickFromCatalog = (food: FoodItem) => {
    const scaled = scaleMealItem(
      {
        name: food.name,
        kcalMin: food.kcalMin,
        kcalMax: food.kcalMax,
        proteinG: food.proteinG,
      },
      food.defaultPortion
    );
    db.foods.update(food.id, { useCount: food.useCount + 1, updatedAt: Date.now() });
    setDraftItems((prev) => [...(prev ?? []), scaled]);
    setDraftSource('manual');
    setSubTab('log');
  };

  const handleSaveEditedFood = async () => {
    if (!editingFood) return;
    await db.foods.put({ ...editingFood, updatedAt: Date.now() });
    setEditingFood(null);
    store.showToast('CATALOG', 'Item katalog diperbarui (riwayat lama tidak berubah).');
  };

  const handleSaveEditedTemplate = async () => {
    if (!editingTemplate) return;
    await db.templates.put({ ...editingTemplate, updatedAt: Date.now() });
    setEditingTemplate(null);
    store.showToast('TEMPLATE', 'Template diperbarui.');
  };

  const handleRetryPending = async (mealId: string, rawText: string) => {
    const apiKey = store.profile?.geminiApiKey?.trim() ?? '';
    if (!apiKey) {
      store.showToast('SYSTEM', 'Isi Gemini API key di Settings terlebih dulu.');
      return;
    }
    try {
      const items = await estimateMealWithGemini(rawText, apiKey);
      await db.meals.update(mealId, { items, status: 'ok', updatedAt: Date.now() });
      store.showToast('SYSTEM', 'Estimasi berhasil.');
    } catch {
      store.showToast('SYSTEM', 'Masih gagal menghubungi Gemini. Coba lagi nanti.');
    }
  };

  const filteredCatalog = store.foods.filter(
    (f) =>
      f.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      f.place.toLowerCase().includes(catalogSearch.toLowerCase())
  );

  return (
    <div className="space-y-3.5 pb-6">
      {/* Daily Nutrition Summary Card (Protein First + Visual Calorie Sweet-Spot Track) */}
      <section className="card-surface p-4 space-y-3.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] tracking-[0.14em] text-[#A1A1A1]">
              PROTEIN HARI INI
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono-num text-[34px] font-semibold leading-none tracking-tight text-[#EDEDED]">
                {nutrition.proteinG}
              </span>
              <span className="font-mono-num text-[14px] text-[#6B6B6B]">/ {protTarget} g</span>
            </div>
          </div>

          <div className="text-right">
            <div className="font-mono text-[10px] tracking-[0.12em] text-[#A1A1A1]">
              RENTANG KALORI
            </div>
            <div className="mt-1 font-mono-num text-[17px] font-semibold text-[#EDEDED]">
              {nutrition.kcalMin}–{nutrition.kcalMax}
            </div>
            <div className="font-mono-num text-[10.5px] text-[#6B6B6B]">
              Target {kcalTargetMin}–{kcalTargetMax}
            </div>
          </div>
        </div>

        {/* Protein Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between font-mono text-[10px] text-[#6B6B6B]">
            <span>PROTEIN ({protPct}%)</span>
            <span>
              {nutrition.proteinG >= protTarget
                ? '[✓] TARGET TERCAPAI'
                : `Sisa ${Math.max(0, protTarget - nutrition.proteinG)}g`}
            </span>
          </div>
          <div className="h-[6px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5A88B8] transition-system"
              style={{ width: `${protPct}%` }}
            />
          </div>
        </div>

        {/* Calorie Sweet-Spot Track */}
        <div className="space-y-1.5">
          <div className="flex justify-between font-mono text-[10px] text-[#6B6B6B]">
            <span>ZONA KALORI</span>
            <span className={inKcalSweetSpot ? 'text-[#5A88B8]' : ''}>
              {inKcalSweetSpot ? '[✓] DALAM RENTANG (+20 XP)' : `${kcalTargetMin}–${kcalTargetMax} kkal`}
            </span>
          </div>
          <div className="relative h-[8px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
            {/* Target Sweet-Spot Bracket Highlight */}
            <div
              className="absolute top-0 bottom-0 border-x border-[#5A88B8]/70 bg-[#223E5B]/55"
              style={{ left: `${zoneLeftPct}%`, width: `${zoneWidthPct}%` }}
            />
            {/* Current Calorie Fill */}
            <div
              className={`h-full rounded-full transition-system ${
                inKcalSweetSpot ? 'bg-[#5A88B8]' : 'bg-[#A1A1A1]/75'
              }`}
              style={{ width: `${kcalFillPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Sub-navigation Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-[#262626] bg-[#121212] p-1">
        {(
          [
            { id: 'log', label: 'Catat' },
            { id: 'templates', label: `Template (${store.templates.length})` },
            { id: 'catalog', label: 'Katalog' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-[7px] py-2 text-[13px] font-medium transition-system ${
              subTab === t.id ? 'bg-[#223E5B] text-[#EDEDED]' : 'text-[#A1A1A1]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: CATAT */}
      {subTab === 'log' && (
        <div className="space-y-3.5">
          {/* AI Text Input Box */}
          <section className="card-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] tracking-widest text-[#5A88B8]">
                [AI WARTEG PARSER]
              </span>
              {typeof navigator !== 'undefined' && !navigator.onLine ? (
                <span className="flex items-center gap-1 font-mono text-[10px] text-[#A1A1A1]">
                  <WifiOff className="h-3 w-3" /> OFFLINE QUEUE
                </span>
              ) : (
                <span className="font-mono text-[10px] text-[#6B6B6B]">
                  {store.profile?.geminiApiKey ? 'GEMINI AKTIF' : 'NO API KEY'}
                </span>
              )}
            </div>

            {/* Photo Preview when user picks/snaps a meal photo */}
            {photoPreview && (
              <div className="relative overflow-hidden rounded-[8px] border border-[#5A88B8]/50 bg-[#0A0A0A]">
                <img
                  src={photoPreview}
                  alt="Preview piring makanan"
                  className="max-h-48 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label="Hapus foto"
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0A0A0A]/80 border border-[#262626] text-[#EDEDED]"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="border-t border-[#222225] px-3 py-1.5 font-mono text-[10.5px] text-[#A1A1A1]">
                  Foto siap di-scan · tambah catatan opsional di bawah atau tap Scan
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={analyzing}
                aria-label="Foto makanan"
                className={`btn-secondary flex h-[44px] w-[44px] shrink-0 items-center justify-center ${
                  photoPreview ? 'border-[#5A88B8] text-[#5A88B8]' : 'text-[#A1A1A1]'
                }`}
              >
                <Camera className="h-5 w-5" />
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickPhoto}
                className="hidden"
              />
              <input
                ref={aiInputRef}
                type="text"
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyzeAi()}
                placeholder={
                  photoPreview
                    ? 'catatan opsional (mis. nasi ½, dada)'
                    : 'ketik makanan atau tap kamera'
                }
                className="min-w-0 flex-1 rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
              />
              <button
                type="button"
                disabled={analyzing || (!aiText.trim() && !photoBase64)}
                onClick={handleAnalyzeAi}
                className="btn-primary flex shrink-0 items-center gap-1.5 px-3.5 py-2.5 font-mono text-[12px] disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4" />
                {photoPreview ? 'Scan' : 'Hitung'}
              </button>
            </div>

            {/* Instant Example Chips */}
            {!aiText && !photoPreview && !analyzing && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_AI_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setAiText(sample)}
                    className="shrink-0 rounded-full border border-[#242428] bg-[#18181B] px-2.5 py-1 text-[11px] text-[#A1A1A1] active:text-[#EDEDED]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            )}

            {analyzing && (
              <div className="flex items-center justify-between card-inset px-3 py-2.5">
                <span className="font-mono text-[12px] text-[#5A88B8] animate-pulse">
                  {photoPreview
                    ? '[SCANNING PHOTO]… mengidentifikasi lauk & porsi'
                    : '[ANALYZING]… menghitung rentang porsi'}
                </span>
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="btn-secondary px-2.5 py-1 font-mono text-[11px] text-[#A1A1A1]"
                >
                  Batal
                </button>
              </div>
            )}

            {aiError && (
              <div className="rounded-[8px] border border-[#E5484D]/45 bg-[#0A0A0A] p-2.5 text-[12px] text-[#E5484D]">
                {aiError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="btn-secondary flex items-center justify-center gap-1.5 py-2 text-[12px] text-[#A1A1A1]"
              >
                <Copy className="h-3.5 w-3.5" />
                Salin prompt
              </button>
              <button
                type="button"
                onClick={() => setShowManual(true)}
                className="btn-secondary flex items-center justify-center gap-1.5 py-2 text-[12px] text-[#A1A1A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                Input manual
              </button>
            </div>

            {pasteJsonMode && (
              <div className="space-y-2 card-inset p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] text-[#A1A1A1]">
                    TEMPEL JSON HASIL AI
                  </span>
                  <button
                    type="button"
                    onClick={() => setPasteJsonMode(false)}
                    className="text-[#6B6B6B]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={pasteJsonText}
                  onChange={(e) => setPasteJsonText(e.target.value)}
                  placeholder='{"items":[{"name":"Ayam goreng","kcalMin":260,"kcalMax":340,"proteinG":28,"portion":1}]}'
                  className="w-full rounded-[6px] border border-[#262626] bg-[#121212] p-2 font-mono text-[12px] text-[#EDEDED] outline-none"
                />
                <button
                  type="button"
                  onClick={handleParsePastedJson}
                  className="btn-primary w-full py-2 font-mono text-[12px]"
                >
                  Proses JSON
                </button>
              </div>
            )}
          </section>

          {/* Draft Confirmation Box */}
          {draftItems && draftItems.length > 0 && (
            <section className="rounded-[10px] border border-[#5A88B8]/70 bg-[#121212] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#5A88B8]">[KONFIRMASI PORSI]</span>
                <button
                  type="button"
                  onClick={() => setDraftItems(null)}
                  className="font-mono text-[11px] text-[#A1A1A1]"
                >
                  Batal
                </button>
              </div>

              <div className="space-y-2.5">
                {draftItems.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="card-inset p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[14px] font-medium text-[#EDEDED]">{it.name}</div>
                        <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                          {it.kcalMin}–{it.kcalMax} kkal ·{' '}
                          <span className="text-[#5A88B8] font-medium">{it.proteinG}g P</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) =>
                            prev ? prev.filter((_, i) => i !== idx) : null
                          )
                        }
                        className="p-1 text-[#6B6B6B]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {PORTIONS.map((p) => (
                        <button
                          key={p.val}
                          type="button"
                          onClick={() => handleUpdateDraftPortion(idx, p.val)}
                          className={`pressable rounded-[6px] border py-1.5 font-mono text-[12px] ${
                            it.portion === p.val
                              ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                              : 'border-[#262626] bg-[#18181A] text-[#A1A1A1]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-[#262626] pt-3 text-[13px]">
                <span className="text-[#A1A1A1]">Total piring</span>
                <span className="font-mono-num text-[#EDEDED]">
                  {draftItems.reduce((s, i) => s + i.kcalMin, 0)}–
                  {draftItems.reduce((s, i) => s + i.kcalMax, 0)} kkal ·{' '}
                  <span className="text-[#5A88B8] font-semibold">
                    {draftItems.reduce((s, i) => s + i.proteinG, 0)}g P
                  </span>
                </span>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowSaveTemplate((v) => !v)}
                  className="flex items-center gap-1.5 text-[12px] text-[#A1A1A1]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#5A88B8]" />
                  {showSaveTemplate ? 'Batal simpan template' : 'Simpan juga sebagai template'}
                </button>
                {showSaveTemplate && (
                  <input
                    type="text"
                    value={saveAsTemplateName}
                    onChange={(e) => setSaveAsTemplateName(e.target.value)}
                    placeholder="Nama template (mis. Warteg Bu Siti)"
                    className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#EDEDED] outline-none"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={handleConfirmDraft}
                className="btn-primary flex w-full items-center justify-center gap-1.5 py-3 text-[15px] font-medium"
              >
                <Check className="h-4 w-4" />
                Simpan Makan
              </button>
            </section>
          )}

          {/* 1-Tap Protein Quick Boosters & Repeat Yesterday */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_BOOSTERS.map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() =>
                  store.logMeal({
                    items: [scaleMealItem(b, 1)],
                    rawText: b.name,
                    source: 'manual',
                    templateName: b.name,
                  })
                }
                className="pressable shrink-0 flex items-center gap-1 rounded-[8px] border border-[#262626] bg-[#121212] px-3 py-2 font-mono text-[11px] text-[#EDEDED]"
              >
                <Zap className="h-3 w-3 text-[#5A88B8]" />
                {b.label}
              </button>
            ))}
            {yesterdayMeals.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const lastY = yesterdayMeals[0];
                  await store.logMeal({
                    items: lastY.items,
                    rawText: lastY.rawText,
                    source: 'template',
                    templateName: lastY.templateName || lastY.rawText,
                  });
                }}
                className="pressable shrink-0 flex items-center gap-1 rounded-[8px] border border-[#5A88B8]/50 bg-[#223E5B]/45 px-3 py-2 font-mono text-[11px] text-[#EDEDED]"
              >
                <History className="h-3 w-3 text-[#5A88B8]" />
                Ulang Kemarin
              </button>
            )}
          </div>

          {/* 1-Tap Favorite Templates Strip */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="font-mono text-[10.5px] tracking-widest text-[#A1A1A1]">
                QUICK LOG · 1 TAP
              </span>
              <button
                type="button"
                onClick={() => setSubTab('templates')}
                className="font-mono text-[11px] text-[#5A88B8]"
              >
                SEMUA →
              </button>
            </div>
            <div className="space-y-2">
              {store.templates.slice(0, 3).map((tpl) => {
                const kMin = Math.round(tpl.items.reduce((s, i) => s + i.kcalMin * i.portion, 0));
                const kMax = Math.round(tpl.items.reduce((s, i) => s + i.kcalMax * i.portion, 0));
                const prot = Math.round(tpl.items.reduce((s, i) => s + i.proteinG * i.portion, 0));
                return (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-2 card-surface px-3.5 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickLogTemplate(tpl)}
                      className="min-w-0 flex-1 text-left pressable"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[14.5px] font-medium text-[#EDEDED] truncate">
                          {tpl.name}
                        </span>
                        <span className="rounded bg-[#1A1A1E] px-1.5 py-[1px] font-mono text-[9.5px] text-[#A1A1A1] shrink-0">
                          {tpl.place}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                        {kMin}–{kMax} kkal · <span className="text-[#5A88B8] font-medium">{prot}g P</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogTemplate(tpl)}
                      className="btn-secondary shrink-0 px-3 py-1.5 font-mono text-[11px] text-[#EDEDED]"
                    >
                      + LOG
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Today's Meal Log */}
          <section className="space-y-2">
            <div className="px-0.5 font-mono text-[10.5px] tracking-widest text-[#A1A1A1]">
              MAKAN HARI INI ({todayMeals.length})
            </div>
            {todayMeals.length === 0 ? (
              <div className="card-surface p-4 text-[13px] text-[#A1A1A1] leading-relaxed">
                Belum ada catatan makan hari ini. Tap template warteg di atas atau ketik apa yang
                kamu makan di kotak AI.
              </div>
            ) : (
              <div className="space-y-2">
                {todayMeals.map((m) => {
                  const kMin = Math.round(m.items.reduce((s, i) => s + i.kcalMin, 0));
                  const kMax = Math.round(m.items.reduce((s, i) => s + i.kcalMax, 0));
                  const prot = Math.round(m.items.reduce((s, i) => s + i.proteinG, 0));
                  const timeStr = new Date(m.loggedAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  });

                  return (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 card-surface p-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono-num text-[10.5px] text-[#A1A1A1]">
                            {timeStr}
                          </span>
                          <span className="text-[14.5px] font-medium text-[#EDEDED] truncate">
                            {m.templateName || m.rawText}
                          </span>
                        </div>
                        {m.status === 'pending_ai' ? (
                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="font-mono text-[11px] text-[#5A88B8]">
                              [QUEUED] Menunggu koneksi…
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRetryPending(m.id, m.rawText)}
                              className="btn-secondary flex items-center gap-1 px-2 py-0.5 font-mono text-[10px]"
                            >
                              <RefreshCw className="h-3 w-3" /> Coba
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="font-mono-num text-[12px] text-[#A1A1A1]">
                              {kMin}–{kMax} kkal ·{' '}
                              <span className="text-[#5A88B8] font-medium">{prot}g P</span>
                            </div>
                            {m.items.length > 1 && (
                              <div className="text-[11.5px] text-[#6B6B6B] truncate">
                                {m.items.map((i) => `${i.name} (${i.portion}×)`).join(' · ')}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => store.softDeleteMeal(m.id)}
                        aria-label="Hapus makan"
                        className="rounded-[6px] p-1.5 text-[#6B6B6B] active:text-[#EDEDED]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB 2: TEMPLATES */}
      {subTab === 'templates' && (
        <div className="space-y-2.5">
          <div className="text-[12px] text-[#A1A1A1] px-0.5">
            Tap nama template untuk langsung catat (1 tap), atau ikon pensil untuk ubah porsi.
          </div>
          {store.templates.map((tpl) => {
            const kMin = Math.round(tpl.items.reduce((s, i) => s + i.kcalMin * i.portion, 0));
            const kMax = Math.round(tpl.items.reduce((s, i) => s + i.kcalMax * i.portion, 0));
            const prot = Math.round(tpl.items.reduce((s, i) => s + i.proteinG * i.portion, 0));
            return (
              <div key={tpl.id} className="card-surface p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickLogTemplate(tpl)}
                    className="min-w-0 flex-1 text-left pressable"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#EDEDED]">{tpl.name}</span>
                      <span className="rounded bg-[#1A1A1E] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1A1]">
                        {tpl.place}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                      {kMin}–{kMax} kkal · <span className="text-[#5A88B8] font-medium">{prot}g P</span>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingTemplate(JSON.parse(JSON.stringify(tpl)))}
                      className="btn-secondary p-2 text-[#A1A1A1]"
                      aria-label="Edit template"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogTemplate(tpl)}
                      className="btn-primary px-3 py-1.5 font-mono text-[11px]"
                    >
                      LOG
                    </button>
                  </div>
                </div>
                <div className="text-[12px] text-[#6B6B6B]">
                  {tpl.items.map((i) => `${i.name} (${i.portion}×)`).join(' · ')}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 3: CATALOG */}
      {subTab === 'catalog' && (
        <div className="space-y-2.5">
          <input
            type="text"
            value={catalogSearch}
            onChange={(e) => setCatalogSearch(e.target.value)}
            placeholder="Cari lauk warteg / kos…"
            className="w-full rounded-[10px] border border-[#262626] bg-[#121212] px-3.5 py-2.5 text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
          />
          <div className="text-[12px] text-[#6B6B6B] px-0.5">
            Tap item untuk tambah ke piring. Edit item katalog tidak mengubah riwayat makan lama.
          </div>
          <div className="space-y-2">
            {filteredCatalog.map((food) => (
              <div
                key={food.id}
                className="flex items-center justify-between gap-2 card-surface px-3.5 py-3"
              >
                <button
                  type="button"
                  onClick={() => handlePickFromCatalog(food)}
                  className="min-w-0 flex-1 text-left pressable"
                >
                  <div className="text-[14.5px] font-medium text-[#EDEDED] truncate">
                    {food.name}
                  </div>
                  <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">
                    {food.kcalMin}–{food.kcalMax} kkal ·{' '}
                    <span className="text-[#5A88B8] font-medium">{food.proteinG}g P</span> ·{' '}
                    {food.place}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingFood({ ...food })}
                  className="btn-secondary p-2 text-[#A1A1A1]"
                  aria-label="Edit item katalog"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Manual Food Input Modal */}
      {showManual && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/75 backdrop-blur-[2px] animate-fade"
          onClick={() => setShowManual(false)}
        >
          <div
            className="w-full max-w-md rounded-t-[16px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5 space-y-3 animate-sheet"
            style={{ paddingBottom: 'calc(22px + var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-[4px] w-9 rounded-full bg-[#333338]" />
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-[#5A88B8]">[INPUT MANUAL]</span>
              <button type="button" onClick={() => setShowManual(false)} className="text-[#A1A1A1]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={manName}
              onChange={(e) => setManName(e.target.value)}
              placeholder="Nama makanan (mis. Ayam geprek dada)"
              className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 text-[#EDEDED] outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">KKAL MIN</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manKcalMin}
                  onChange={(e) => setManKcalMin(e.target.value)}
                  className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">KKAL MAKS</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manKcalMax}
                  onChange={(e) => setManKcalMax(e.target.value)}
                  className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">PROTEIN (G)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manProtein}
                  onChange={(e) => setManProtein(e.target.value)}
                  className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {PORTIONS.map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setManPortion(p.val)}
                  className={`rounded-[6px] border py-2 font-mono text-[12px] ${
                    manPortion === p.val
                      ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                      : 'border-[#262626] bg-[#1A1A1A] text-[#A1A1A1]'
                  }`}
                >
                  {p.label}×
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleAddManualItem}
              className="btn-primary w-full py-3 text-[15px] font-medium"
            >
              Tambah ke Piring
            </button>
          </div>
        </div>
      )}

      {/* Edit Catalog Food Modal */}
      {editingFood && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/75 backdrop-blur-[2px] animate-fade"
          onClick={() => setEditingFood(null)}
        >
          <div
            className="w-full max-w-md rounded-t-[16px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5 space-y-3 animate-sheet"
            style={{ paddingBottom: 'calc(22px + var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-[4px] w-9 rounded-full bg-[#333338]" />
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-[#5A88B8]">[EDIT KATALOG]</span>
              <button type="button" onClick={() => setEditingFood(null)} className="text-[#A1A1A1]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={editingFood.name}
              onChange={(e) => setEditingFood({ ...editingFood, name: e.target.value })}
              className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#EDEDED] outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">MIN</span>
                <input
                  type="number"
                  value={editingFood.kcalMin}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, kcalMin: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">MAKS</span>
                <input
                  type="number"
                  value={editingFood.kcalMax}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, kcalMax: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
              <label className="card-inset p-2.5">
                <span className="block font-mono text-[10px] text-[#A1A1A1]">PROTEIN</span>
                <input
                  type="number"
                  value={editingFood.proteinG}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, proteinG: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleSaveEditedFood}
              className="btn-primary w-full py-3 text-[15px] font-medium"
            >
              Simpan Perubahan
            </button>
          </div>
        </div>
      )}

      {/* Edit Template Modal */}
      {editingTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/75 backdrop-blur-[2px] animate-fade"
          onClick={() => setEditingTemplate(null)}
        >
          <div
            className="w-full max-w-md max-h-[82dvh] overflow-y-auto rounded-t-[16px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5 space-y-3 animate-sheet"
            style={{ paddingBottom: 'calc(22px + var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-[4px] w-9 rounded-full bg-[#333338]" />
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-[#5A88B8]">[EDIT TEMPLATE]</span>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="text-[#A1A1A1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={editingTemplate.name}
              onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
              className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-[#EDEDED] outline-none"
            />
            <div className="space-y-2">
              {editingTemplate.items.map((it, idx) => (
                <div key={idx} className="card-inset p-2.5 space-y-2">
                  <div className="flex justify-between text-[13px]">
                    <span>{it.name}</span>
                    <span className="font-mono-num text-[#5A88B8]">
                      {Math.round(it.proteinG * it.portion)}g P
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PORTIONS.map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => {
                          const items = editingTemplate.items.map((x, i) =>
                            i === idx ? { ...x, portion: p.val } : x
                          );
                          setEditingTemplate({ ...editingTemplate, items });
                        }}
                        className={`rounded-[6px] border py-1 font-mono text-[11px] ${
                          it.portion === p.val
                            ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                            : 'border-[#262626] bg-[#1A1A1A] text-[#A1A1A1]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveEditedTemplate}
              className="btn-primary w-full py-3 text-[15px] font-medium"
            >
              Simpan Template
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
