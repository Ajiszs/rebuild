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
  Utensils,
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
import { SpringSheet } from '../components/MotionPrimitives';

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

const QUICK_BOOSTERS = [
  { label: '+24g Whey', name: 'Whey protein (1 scoop)', kcalMin: 110, kcalMax: 130, proteinG: 24 },
  { label: '+12g 2 Telur', name: 'Telur rebus (2 butir)', kcalMin: 140, kcalMax: 160, proteinG: 12 },
  { label: '+9g Susu', name: 'Susu low-fat 250ml', kcalMin: 110, kcalMax: 130, proteinG: 9 },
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

  const barScaleMax = Math.round(kcalTargetMax * 1.25);
  const zoneLeftPct = Math.min(100, (kcalTargetMin / barScaleMax) * 100);
  const zoneWidthPct = Math.max(4, ((kcalTargetMax - kcalTargetMin) / barScaleMax) * 100);
  const kcalMid = (nutrition.kcalMin + nutrition.kcalMax) / 2;
  const kcalFillPct = Math.min(100, (kcalMid / barScaleMax) * 100);
  const inKcalSweetSpot =
    kcalMid >= kcalTargetMin && kcalMid <= kcalTargetMax && nutrition.mealCount > 0;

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
        setAiError('Scan foto butuh internet. Kalau offline, ketik teks makanan supaya masuk antrean.');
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
      setAiError('API key Gemini belum diisi di Settings. Isi key dulu atau pakai "Salin prompt" / Manual.');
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
      store.showToast('DISALIN', 'Prompt disalin — tempel di Gemini/ChatGPT lalu tempel JSON hasilnya.');
      setPasteJsonMode(true);
    } catch {
      setPasteJsonMode(true);
      store.showToast('INFO', 'Tempel JSON hasil AI di kotak bawah.');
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
    store.showToast('KATALOG', 'Item katalog diperbarui (riwayat lama tetap aman).');
  };

  const handleSaveEditedTemplate = async () => {
    if (!editingTemplate) return;
    await db.templates.put({ ...editingTemplate, updatedAt: Date.now() });
    setEditingTemplate(null);
    store.showToast('TEMPLATE', 'Template berhasil disimpan.');
  };

  const handleRetryPending = async (mealId: string, rawText: string) => {
    const apiKey = store.profile?.geminiApiKey?.trim() ?? '';
    if (!apiKey) {
      store.showToast('INFO', 'Isi Gemini API key di Settings dulu.');
      return;
    }
    try {
      const items = await estimateMealWithGemini(rawText, apiKey);
      await db.meals.update(mealId, { items, status: 'ok', updatedAt: Date.now() });
      store.showToast('SELESAI', 'Estimasi berhasil.');
    } catch {
      store.showToast('INFO', 'Masih gagal menghubungi Gemini. Coba lagi sebentar.');
    }
  };

  const filteredCatalog = store.foods.filter(
    (f) =>
      f.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      f.place.toLowerCase().includes(catalogSearch.toLowerCase())
  );

  return (
    <div className="pb-6">
      {/* CURVED HEADER (persis Add New Meal di referensi dengan segmented pill di dalam!) */}
      <header
        className="ath-header px-5 pb-5"
        style={{ paddingTop: 'calc(16px + var(--safe-top))' }}
      >
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[12px] font-semibold text-white/65">Nutrisi Cutting</div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-white">Fuel</h1>
          </div>
          <div className="text-right tabular">
            <div className="text-[22px] font-extrabold text-white leading-none">
              {nutrition.proteinG}
              <span className="text-[13px] font-semibold text-white/65">/{protTarget}g P</span>
            </div>
            <div className="mt-1 text-[11.5px] font-semibold text-white/70">
              {nutrition.kcalMin}–{nutrition.kcalMax} kkal
            </div>
          </div>
        </div>

        {/* Protein + Calorie Sweet-Spot Bars inside Curved Header */}
        <div className="mt-4 space-y-2">
          <div className="h-2.5 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              className="h-full rounded-full transition-system"
              style={{ width: `${protPct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
          <div className="relative h-2 w-full rounded-full bg-white/12 overflow-hidden">
            <div
              className="absolute top-0 bottom-0 bg-white/22"
              style={{ left: `${zoneLeftPct}%`, width: `${zoneWidthPct}%` }}
            />
            <div
              className="h-full rounded-full transition-system"
              style={{
                width: `${kcalFillPct}%`,
                backgroundColor: inKcalSweetSpot ? '#10B981' : '#FFFFFF',
              }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-semibold text-white/65 tabular">
            <span>Protein {protPct}%</span>
            <span>
              {inKcalSweetSpot
                ? '✓ Masuk zona target (+20 XP)'
                : `Zona ${kcalTargetMin}–${kcalTargetMax} kkal`}
            </span>
          </div>
        </div>

        {/* Segmented Control Pill inside Header */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-[14px] bg-white/10 p-1">
          {(
            [
              { id: 'log', label: 'AI & Catat' },
              { id: 'templates', label: `Template (${store.templates.length})` },
              { id: 'catalog', label: 'Katalog' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className="rounded-[11px] py-2 text-[12.5px] font-bold transition-system"
              style={{
                backgroundColor: subTab === t.id ? '#FFFFFF' : 'transparent',
                color: subTab === t.id ? '#141519' : 'rgba(255,255,255,0.75)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* SUBTAB 1: AI SCAN + TEXT + QUICK LOG */}
        {subTab === 'log' && (
          <div className="space-y-4">
            {/* AI Photo & Text Scanner Card */}
            <section className="ath-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-extrabold text-[var(--text-1)]">
                  Scan Foto atau Ketik Makanan
                </span>
                {typeof navigator !== 'undefined' && !navigator.onLine ? (
                  <span className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-2)]">
                    <WifiOff className="h-3 w-3" /> Offline
                  </span>
                ) : (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: store.profile?.geminiApiKey
                        ? 'var(--accent-soft)'
                        : 'var(--surface-2)',
                      color: store.profile?.geminiApiKey ? 'var(--accent)' : 'var(--text-3)',
                    }}
                  >
                    {store.profile?.geminiApiKey ? 'Gemini AI Aktif' : 'Belum ada Key'}
                  </span>
                )}
              </div>

              {/* Photo Preview */}
              {photoPreview && (
                <div className="relative overflow-hidden rounded-[18px] border border-[var(--border)]">
                  <img
                    src={photoPreview}
                    alt="Preview piring"
                    className="max-h-52 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={clearPhoto}
                    aria-label="Hapus foto"
                    className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={analyzing}
                  aria-label="Foto makanan"
                  className="pressable flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[15px] text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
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
                    photoPreview ? 'catatan opsional (mis. nasi ½)' : 'nasi ½, ayam dada, tempe'
                  }
                  className="ath-inset min-w-0 flex-1 px-3.5 py-2.5 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
                />
                <button
                  type="button"
                  disabled={analyzing || (!aiText.trim() && !photoBase64)}
                  onClick={handleAnalyzeAi}
                  className="ath-btn-dark flex shrink-0 items-center gap-1.5 px-4 py-2.5 text-[13px] disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4" />
                  {photoPreview ? 'Scan' : 'Hitung'}
                </button>
              </div>

              {!aiText && !photoPreview && !analyzing && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {QUICK_AI_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setAiText(sample)}
                      className="pressable shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text-2)]"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              )}

              {analyzing && (
                <div className="ath-inset flex items-center justify-between px-3.5 py-3">
                  <span className="text-[13px] font-bold animate-pulse" style={{ color: 'var(--accent)' }}>
                    {photoPreview
                      ? 'Lagi scan foto & hitung lauk…'
                      : 'Lagi menghitung kalori & protein…'}
                  </span>
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="ath-btn-soft px-3 py-1 text-[12px]"
                  >
                    Batal
                  </button>
                </div>
              )}

              {aiError && (
                <div className="rounded-[14px] bg-[#F43F5E]/12 px-3.5 py-2.5 text-[12.5px] font-semibold text-[#F43F5E]">
                  {aiError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="ath-btn-soft flex items-center justify-center gap-1.5 py-2.5 text-[12.5px]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin Prompt
                </button>
                <button
                  type="button"
                  onClick={() => setShowManual(true)}
                  className="ath-btn-soft flex items-center justify-center gap-1.5 py-2.5 text-[12.5px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Input Manual
                </button>
              </div>

              {pasteJsonMode && (
                <div className="ath-inset space-y-2.5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-[var(--text-2)]">
                      Tempel JSON hasil AI
                    </span>
                    <button
                      type="button"
                      onClick={() => setPasteJsonMode(false)}
                      className="text-[var(--text-3)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={pasteJsonText}
                    onChange={(e) => setPasteJsonText(e.target.value)}
                    placeholder='{"items":[{"name":"Ayam goreng","kcalMin":260,"kcalMax":340,"proteinG":28,"portion":1}]}'
                    className="w-full rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-[12px] text-[var(--text-1)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleParsePastedJson}
                    className="ath-btn-accent w-full py-2.5 text-[13px]"
                  >
                    Proses JSON
                  </button>
                </div>
              )}
            </section>

            {/* Draft Confirmation Card */}
            {draftItems && draftItems.length > 0 && (
              <section
                className="ath-card p-4 space-y-3.5"
                style={{ borderColor: 'var(--accent)', borderWidth: '2px' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-extrabold text-[var(--text-1)]">
                    Konfirmasi Porsi
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraftItems(null)}
                    className="text-[12.5px] font-bold text-[var(--text-3)]"
                  >
                    Batal
                  </button>
                </div>

                <div className="space-y-2.5">
                  {draftItems.map((it, idx) => (
                    <div key={`${it.name}-${idx}`} className="ath-inset p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[14.5px] font-bold text-[var(--text-1)]">{it.name}</div>
                          <div className="mt-0.5 text-[12.5px] font-semibold text-[var(--text-2)] tabular">
                            {it.kcalMin}–{it.kcalMax} kkal ·{' '}
                            <span style={{ color: 'var(--accent)' }} className="font-extrabold">
                              {it.proteinG}g Protein
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => (prev ? prev.filter((_, i) => i !== idx) : null))
                          }
                          className="p-1 text-[var(--text-3)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {PORTIONS.map((p) => {
                          const active = it.portion === p.val;
                          return (
                            <button
                              key={p.val}
                              type="button"
                              onClick={() => handleUpdateDraftPortion(idx, p.val)}
                              className="pressable rounded-[10px] py-1.5 text-[13px] font-bold"
                              style={{
                                backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                                color: active ? '#FFFFFF' : 'var(--text-2)',
                              }}
                            >
                              {p.label}×
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1 text-[13.5px] font-bold tabular">
                  <span className="text-[var(--text-2)]">Total piring</span>
                  <span className="text-[var(--text-1)]">
                    {draftItems.reduce((s, i) => s + i.kcalMin, 0)}–
                    {draftItems.reduce((s, i) => s + i.kcalMax, 0)} kkal ·{' '}
                    <span style={{ color: 'var(--accent)' }}>
                      {draftItems.reduce((s, i) => s + i.proteinG, 0)}g P
                    </span>
                  </span>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowSaveTemplate((v) => !v)}
                    className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-2)]"
                  >
                    <BookmarkPlus className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    {showSaveTemplate ? 'Batal simpan template' : 'Simpan juga jadi template'}
                  </button>
                  {showSaveTemplate && (
                    <input
                      type="text"
                      value={saveAsTemplateName}
                      onChange={(e) => setSaveAsTemplateName(e.target.value)}
                      placeholder="Nama template (mis. Warteg Langganan)"
                      className="ath-inset w-full px-3.5 py-2.5 text-[var(--text-1)] outline-none"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleConfirmDraft}
                  className="ath-btn-accent flex w-full items-center justify-center gap-2 py-3.5 text-[15px]"
                >
                  <Check className="h-5 w-5" />
                  Simpan Makan
                </button>
              </section>
            )}

            {/* Quick Protein Boosters & Repeat Yesterday */}
            <div className="flex gap-2 overflow-x-auto pb-0.5">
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
                  className="pressable ath-card shrink-0 flex items-center gap-1.5 px-3.5 py-2.5 text-[12.5px] font-bold text-[var(--text-1)]"
                >
                  <Zap className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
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
                  className="pressable shrink-0 flex items-center gap-1.5 rounded-[18px] px-3.5 py-2.5 text-[12.5px] font-bold text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <History className="h-3.5 w-3.5" />
                  Ulang Kemarin
                </button>
              )}
            </div>

            {/* 1-Tap Favorite Warteg Templates */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[15px] font-extrabold text-[var(--text-1)]">Menu Langganan</h2>
                <button
                  type="button"
                  onClick={() => setSubTab('templates')}
                  className="text-[12.5px] font-bold"
                  style={{ color: 'var(--accent)' }}
                >
                  Lihat semua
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
                      className="ath-card flex items-center justify-between gap-3 p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickLogTemplate(tpl)}
                        className="pressable flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#10B981] text-white">
                          <Utensils className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-bold text-[var(--text-1)] truncate">
                            {tpl.name}
                          </div>
                          <div className="mt-0.5 text-[12px] font-semibold text-[var(--text-2)] tabular">
                            {kMin}–{kMax} kkal ·{' '}
                            <span style={{ color: 'var(--accent)' }} className="font-extrabold">
                              {prot}g P
                            </span>
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickLogTemplate(tpl)}
                        className="ath-btn-soft shrink-0 px-3.5 py-2 text-[12px] font-extrabold"
                      >
                        + Catat
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Today's Meals */}
            <section className="space-y-2.5">
              <div className="px-1 text-[15px] font-extrabold text-[var(--text-1)]">
                Makan Hari Ini ({todayMeals.length})
              </div>
              {todayMeals.length === 0 ? (
                <div className="ath-card p-4 text-[13.5px] text-[var(--text-2)]">
                  Belum ada catatan makan hari ini. Foto piringmu, ketik makanan, atau tap menu
                  langganan di atas.
                </div>
              ) : (
                <div className="space-y-2.5">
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
                        className="ath-card flex items-start justify-between gap-2 p-4"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-2)] tabular">
                              {timeStr}
                            </span>
                            <span className="text-[14.5px] font-bold text-[var(--text-1)] truncate">
                              {m.templateName || m.rawText}
                            </span>
                          </div>
                          {m.status === 'pending_ai' ? (
                            <div className="flex items-center gap-2 pt-0.5">
                              <span className="text-[12px] font-bold" style={{ color: 'var(--accent)' }}>
                                Antrean offline — menunggu koneksi
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRetryPending(m.id, m.rawText)}
                                className="ath-btn-soft flex items-center gap-1 px-2.5 py-1 text-[11px]"
                              >
                                <RefreshCw className="h-3 w-3" /> Coba
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="text-[13px] font-semibold text-[var(--text-2)] tabular">
                                {kMin}–{kMax} kkal ·{' '}
                                <span style={{ color: 'var(--accent)' }} className="font-extrabold">
                                  {prot}g Protein
                                </span>
                              </div>
                              {m.items.length > 1 && (
                                <div className="text-[12px] text-[var(--text-3)] truncate">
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
                          className="p-2 text-[var(--text-3)] active:text-[#F43F5E]"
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
          <div className="space-y-3">
            <div className="text-[13px] text-[var(--text-2)] px-1">
              Tap template untuk langsung catat (1 tap), atau ikon pensil untuk ubah porsi.
            </div>
            {store.templates.map((tpl) => {
              const kMin = Math.round(tpl.items.reduce((s, i) => s + i.kcalMin * i.portion, 0));
              const kMax = Math.round(tpl.items.reduce((s, i) => s + i.kcalMax * i.portion, 0));
              const prot = Math.round(tpl.items.reduce((s, i) => s + i.proteinG * i.portion, 0));
              return (
                <div key={tpl.id} className="ath-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickLogTemplate(tpl)}
                      className="pressable min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[15.5px] font-extrabold text-[var(--text-1)]">
                          {tpl.name}
                        </span>
                        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-2)]">
                          {tpl.place}
                        </span>
                      </div>
                      <div className="mt-1 text-[13px] font-semibold text-[var(--text-2)] tabular">
                        {kMin}–{kMax} kkal ·{' '}
                        <span style={{ color: 'var(--accent)' }} className="font-extrabold">
                          {prot}g Protein
                        </span>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(JSON.parse(JSON.stringify(tpl)))}
                        className="ath-btn-soft p-2.5"
                        aria-label="Edit template"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickLogTemplate(tpl)}
                        className="ath-btn-accent px-3.5 py-2 text-[12px]"
                      >
                        Catat
                      </button>
                    </div>
                  </div>
                  <div className="text-[12px] text-[var(--text-3)]">
                    {tpl.items.map((i) => `${i.name} (${i.portion}×)`).join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SUBTAB 3: CATALOG */}
        {subTab === 'catalog' && (
          <div className="space-y-3">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Cari lauk warteg / makanan kos…"
              className="ath-card w-full px-4 py-3 text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
            />
            <div className="space-y-2">
              {filteredCatalog.map((food) => (
                <div
                  key={food.id}
                  className="ath-card flex items-center justify-between gap-2 px-4 py-3.5"
                >
                  <button
                    type="button"
                    onClick={() => handlePickFromCatalog(food)}
                    className="pressable min-w-0 flex-1 text-left"
                  >
                    <div className="text-[14.5px] font-bold text-[var(--text-1)] truncate">
                      {food.name}
                    </div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-[var(--text-2)] tabular">
                      {food.kcalMin}–{food.kcalMax} kkal ·{' '}
                      <span style={{ color: 'var(--accent)' }} className="font-extrabold">
                        {food.proteinG}g P
                      </span>{' '}
                      · {food.place}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingFood({ ...food })}
                    className="ath-btn-soft p-2.5"
                    aria-label="Edit item katalog"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manual Food Input Sheet */}
      <SpringSheet open={showManual} onClose={() => setShowManual(false)} title="Input Makan Manual">
        <div className="space-y-3.5">
          <input
            type="text"
            value={manName}
            onChange={(e) => setManName(e.target.value)}
            placeholder="Nama makanan (mis. Ayam geprek dada)"
            className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] outline-none"
          />
          <div className="grid grid-cols-3 gap-2.5">
            <label className="ath-inset p-3">
              <span className="block text-[10.5px] font-bold text-[var(--text-3)]">KKAL MIN</span>
              <input
                type="number"
                inputMode="numeric"
                value={manKcalMin}
                onChange={(e) => setManKcalMin(e.target.value)}
                className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
              />
            </label>
            <label className="ath-inset p-3">
              <span className="block text-[10.5px] font-bold text-[var(--text-3)]">KKAL MAKS</span>
              <input
                type="number"
                inputMode="numeric"
                value={manKcalMax}
                onChange={(e) => setManKcalMax(e.target.value)}
                className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
              />
            </label>
            <label className="ath-inset p-3">
              <span className="block text-[10.5px] font-bold text-[var(--text-3)]">PROTEIN (G)</span>
              <input
                type="number"
                inputMode="numeric"
                value={manProtein}
                onChange={(e) => setManProtein(e.target.value)}
                className="mt-1 w-full bg-transparent text-[18px] font-extrabold outline-none tabular"
                style={{ color: 'var(--accent)' }}
              />
            </label>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PORTIONS.map((p) => (
              <button
                key={p.val}
                type="button"
                onClick={() => setManPortion(p.val)}
                className="pressable rounded-[12px] py-2 text-[13px] font-bold"
                style={{
                  backgroundColor: manPortion === p.val ? 'var(--accent)' : 'var(--surface-2)',
                  color: manPortion === p.val ? '#FFFFFF' : 'var(--text-2)',
                }}
              >
                {p.label}×
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleAddManualItem}
            className="ath-btn-accent w-full py-3.5 text-[15px]"
          >
            Tambah ke Piring
          </button>
        </div>
      </SpringSheet>

      {/* Edit Catalog Food Sheet */}
      <SpringSheet
        open={Boolean(editingFood)}
        onClose={() => setEditingFood(null)}
        title="Edit Item Katalog"
      >
        {editingFood && (
          <div className="space-y-3.5">
            <input
              type="text"
              value={editingFood.name}
              onChange={(e) => setEditingFood({ ...editingFood, name: e.target.value })}
              className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] outline-none"
            />
            <div className="grid grid-cols-3 gap-2.5">
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">MIN</span>
                <input
                  type="number"
                  value={editingFood.kcalMin}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, kcalMin: parseInt(e.target.value, 10) || 0 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">MAKS</span>
                <input
                  type="number"
                  value={editingFood.kcalMax}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, kcalMax: parseInt(e.target.value, 10) || 0 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">PROTEIN</span>
                <input
                  type="number"
                  value={editingFood.proteinG}
                  onChange={(e) =>
                    setEditingFood({ ...editingFood, proteinG: parseInt(e.target.value, 10) || 0 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold outline-none tabular"
                  style={{ color: 'var(--accent)' }}
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleSaveEditedFood}
              className="ath-btn-accent w-full py-3.5 text-[15px]"
            >
              Simpan Perubahan
            </button>
          </div>
        )}
      </SpringSheet>

      {/* Edit Template Sheet */}
      <SpringSheet
        open={Boolean(editingTemplate)}
        onClose={() => setEditingTemplate(null)}
        title="Edit Template"
      >
        {editingTemplate && (
          <div className="space-y-3.5">
            <input
              type="text"
              value={editingTemplate.name}
              onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
              className="ath-inset w-full px-3.5 py-3 text-[var(--text-1)] outline-none"
            />
            <div className="space-y-2.5">
              {editingTemplate.items.map((it, idx) => (
                <div key={idx} className="ath-inset p-3 space-y-2">
                  <div className="flex justify-between text-[13.5px] font-bold">
                    <span className="text-[var(--text-1)]">{it.name}</span>
                    <span style={{ color: 'var(--accent)' }} className="tabular">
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
                        className="pressable rounded-[10px] py-1.5 text-[12px] font-bold"
                        style={{
                          backgroundColor: it.portion === p.val ? 'var(--accent)' : 'var(--surface-2)',
                          color: it.portion === p.val ? '#FFFFFF' : 'var(--text-2)',
                        }}
                      >
                        {p.label}×
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSaveEditedTemplate}
              className="ath-btn-accent w-full py-3.5 text-[15px]"
            >
              Simpan Template
            </button>
          </div>
        )}
      </SpringSheet>
    </div>
  );
};
