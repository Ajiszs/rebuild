import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  FileText,
  FlaskConical,
  KeyRound,
  Settings,
  Shield,
  Upload,
} from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { AppMode, PaceMode } from '../types/domain';
import { ConsistencyCard, TrendWeightChart } from '../components/Charts';
import { WeeklyReportModal } from '../components/WeeklyReportModal';
import {
  applyBackupImport,
  exportDatabaseToJson,
  previewBackupImport,
  type ImportPreview,
} from '../db/backup';
import { generate12WeekDemoData } from '../db/demoData';
import { formatShortDateId } from '../domain/dates';
import { testGeminiConnection } from '../services/gemini';

const MODE_OPTIONS: { id: AppMode; title: string; desc: string }[] = [
  { id: 'normal', title: 'Normal', desc: 'Target standar harian & gym' },
  { id: 'ujian', title: 'Ujian', desc: 'Gym turun ke 2×, beban disesuaikan' },
  { id: 'sakit', title: 'Sakit', desc: 'Fokus pulih, gym 0×, tidak gagal' },
  { id: 'libur', title: 'Libur', desc: 'Target fleksibel tanpa kehilangan ritme' },
];

export const StatusScreen: React.FC<{
  store: RebuildStore;
  openSettingsDirectly?: boolean;
  onClearSettingsFlag?: () => void;
}> = ({ store, openSettingsDirectly, onClearSettingsFlag }) => {
  const [view, setView] = useState<'overview' | 'settings'>('overview');
  const [showReport, setShowReport] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (openSettingsDirectly) {
      setView('settings');
      onClearSettingsFlag?.();
    }
  }, [openSettingsDirectly, onClearSettingsFlag]);

  const profile = store.profile;
  if (!profile) return null;

  const handleExport = async () => {
    const json = await exportDatabaseToJson();
    const filename = `rebuild-backup-${store.today}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const file = new File([blob], filename, { type: 'application/json' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      navigator.canShare?.({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: 'REBUILD Backup',
          files: [file],
        });
        store.showToast('BACKUP', 'File cadangan dibagikan.');
        return;
      } catch {
        // Fallback to download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    store.showToast('BACKUP', `Export selesai (${filename}).`);
  };

  const handlePickImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const preview = previewBackupImport(text);
    setImportPreview(preview);
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!importPreview?.valid || !importPreview.payload) return;
    await applyBackupImport(importPreview.payload);
    setImportPreview(null);
    store.showToast('RESTORE', 'Data dipulihkan. Backup lama tersimpan otomatis.');
  };

  const handleLoadDemo = async () => {
    await generate12WeekDemoData();
    store.showToast('SYSTEM', 'Data dummy 12 minggu dimuat. Level & grafik diperbarui.');
    setView('overview');
  };

  if (view === 'settings') {
    return (
      <div className="space-y-4 pb-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setView('overview')}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-[13px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Status
          </button>
          <span className="font-mono text-[11px] tracking-widest text-[#A1A1A1]">[SETTINGS]</span>
          <div className="w-16" />
        </div>

        {/* Mode Hidup Mahasiswa */}
        <section className="card-surface p-4 space-y-3">
          <div className="font-mono text-[10.5px] tracking-widest text-[#5A88B8]">[MODE HIDUP]</div>
          <div className="grid grid-cols-2 gap-2.5">
            {MODE_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => store.setAppMode(m.id)}
                className={`pressable rounded-[8px] border p-3 text-left ${
                  store.todayMode === m.id
                    ? 'border-[#5A88B8] bg-[#223E5B]'
                    : 'border-[#262626] bg-[#0A0A0A]'
                }`}
              >
                <div className="text-[14px] font-semibold text-[#EDEDED]">{m.title}</div>
                <div className="mt-0.5 text-[11px] text-[#A1A1A1] leading-snug">{m.desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Targets & Pace */}
        <section className="card-surface p-4 space-y-3">
          <div className="font-mono text-[10.5px] tracking-widest text-[#5A88B8]">
            [TARGET CUTTING]
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">TARGET BERAT (KG)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                value={profile.targetWeightKg}
                onChange={(e) =>
                  store.updateProfile({ targetWeightKg: parseFloat(e.target.value) || 60 })
                }
                className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
              />
            </label>
            <label className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">PROTEIN (G/HARI)</span>
              <input
                type="number"
                inputMode="numeric"
                value={profile.proteinTargetG}
                onChange={(e) =>
                  store.updateProfile({ proteinTargetG: parseInt(e.target.value, 10) || 120 })
                }
                className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
              />
            </label>
            <label className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">KKAL MIN</span>
              <input
                type="number"
                inputMode="numeric"
                value={profile.kcalMin}
                onChange={(e) =>
                  store.updateProfile({ kcalMin: parseInt(e.target.value, 10) || 1800 })
                }
                className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
              />
            </label>
            <label className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">KKAL MAKS</span>
              <input
                type="number"
                inputMode="numeric"
                value={profile.kcalMax}
                onChange={(e) =>
                  store.updateProfile({ kcalMax: parseInt(e.target.value, 10) || 2000 })
                }
                className="mt-1 w-full bg-transparent font-mono-num text-[#EDEDED] outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'steady', label: 'Steady (~0,5 kg/mg)' },
                { id: 'aggressive', label: 'Aggressive (~0,7 kg/mg)' },
              ] as { id: PaceMode; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => store.updateProfile({ pace: p.id })}
                className={`pressable rounded-[8px] border py-2 text-[12px] ${
                  profile.pace === p.id
                    ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                    : 'border-[#262626] bg-[#0A0A0A] text-[#A1A1A1]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">TARGET GYM/MINGGU</span>
              <div className="mt-1.5 flex gap-1">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => store.updateProfile({ weeklyGymTarget: n })}
                    className={`flex-1 rounded py-1 font-mono text-[12px] ${
                      profile.weeklyGymTarget === n
                        ? 'bg-[#223E5B] text-[#EDEDED]'
                        : 'bg-[#18181B] text-[#A1A1A1]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <label className="card-inset p-2.5">
              <span className="block font-mono text-[10px] text-[#A1A1A1]">HARI BERGANTI (JAM)</span>
              <select
                value={profile.dayBoundaryHour}
                onChange={(e) =>
                  store.updateProfile({ dayBoundaryHour: parseInt(e.target.value, 10) })
                }
                className="mt-1 w-full bg-[#0A0A0A] font-mono-num text-[#EDEDED] outline-none"
              >
                {[0, 2, 3, 4, 5].map((h) => (
                  <option key={h} value={h}>
                    0{h}:00 WIB
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* Gemini API Key */}
        <section className="card-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-widest text-[#5A88B8]">
              <KeyRound className="h-3.5 w-3.5" />
              [GEMINI API KEY · TEKS &amp; FOTO]
            </div>
            <button
              type="button"
              disabled={testingApi || !profile.geminiApiKey.trim()}
              onClick={async () => {
                setTestingApi(true);
                setApiTestResult(null);
                const res = await testGeminiConnection(profile.geminiApiKey);
                setTestingApi(false);
                setApiTestResult(
                  res.ok
                    ? { ok: true, text: `[OK] Terhubung (${res.model})` }
                    : { ok: false, text: res.message }
                );
              }}
              className="btn-secondary px-2.5 py-1 font-mono text-[10.5px] text-[#EDEDED] disabled:opacity-40"
            >
              {testingApi ? 'MENGUJI…' : 'TES KONEKSI'}
            </button>
          </div>
          <input
            type="password"
            value={profile.geminiApiKey}
            onChange={(e) => {
              setApiTestResult(null);
              store.updateProfile({ geminiApiKey: e.target.value });
            }}
            placeholder="AIzaSy…"
            className="w-full rounded-[8px] border border-[#262626] bg-[#0A0A0A] px-3 py-2.5 font-mono text-[#EDEDED] placeholder-[#6B6B6B] outline-none focus:border-[#5A88B8]"
          />
          {apiTestResult && (
            <div
              className={`rounded-[8px] border px-3 py-2 font-mono text-[11px] leading-snug ${
                apiTestResult.ok
                  ? 'border-[#5A88B8]/60 bg-[#223E5B]/35 text-[#EDEDED]'
                  : 'border-[#E5484D]/50 bg-[#0A0A0A] text-[#E5484D]'
              }`}
            >
              {apiTestResult.text}
            </div>
          )}
          <p className="text-[12px] text-[#A1A1A1] leading-relaxed">
            Disimpan lokal di IndexedDB HP saja. Mendukung teks makanan &amp; scan foto piring —
            berat badan, tidur, dan profil tidak pernah keluar dari perangkatmu.
          </p>
        </section>

        {/* Backup & Restore */}
        <section className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-widest text-[#5A88B8]">
              <Shield className="h-3.5 w-3.5" />
              [BACKUP &amp; RESTORE JSON]
            </div>
            <span className="font-mono text-[10px] text-[#6B6B6B]">
              {store.lastBackupAt
                ? `Terakhir ${new Date(store.lastBackupAt).toLocaleDateString('id-ID')}`
                : 'Belum pernah'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="btn-primary flex items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium"
            >
              <Download className="h-4 w-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary flex items-center justify-center gap-1.5 py-2.5 text-[13px] font-medium"
            >
              <Upload className="h-4 w-4" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handlePickImportFile}
              className="hidden"
            />
          </div>

          {importPreview && (
            <div className="card-inset p-3 space-y-2">
              {importPreview.valid && importPreview.summary ? (
                <>
                  <div className="font-mono text-[11px] text-[#5A88B8]">
                    [RINGKASAN FILE · v{importPreview.summary.schemaVersion}]
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[12px] text-[#A1A1A1] font-mono-num">
                    <span>Timbangan: {importPreview.summary.weightDays} hari</span>
                    <span>Makan: {importPreview.summary.mealsCount} log</span>
                    <span>Workout: {importPreview.summary.sessionsCount} sesi</span>
                    <span>Tidur: {importPreview.summary.sleepsCount} hari</span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      className="btn-primary flex-1 py-2 font-mono text-[12px]"
                    >
                      Timpa &amp; Pulihkan
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="btn-secondary px-3 py-2 font-mono text-[12px] text-[#A1A1A1]"
                    >
                      Batal
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-[12px] text-[#E5484D]">
                  File backup tidak valid: {importPreview.error}
                </div>
              )}
            </div>
          )}
        </section>

        {/* iOS Reminder Tip */}
        <section className="card-surface p-4 space-y-1.5 text-[12px] text-[#A1A1A1] leading-relaxed">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#EDEDED]">
            <Calendar className="h-3.5 w-3.5 text-[#5A88B8]" />
            PENGINGAT IPHONE (SHORTCUTS / REMINDERS)
          </div>
          <p>
            Di MVP (Rp0, tanpa server), buat 2 pengingat harian di Apple Reminders/Shortcuts: (1)
            pagi setelah bangun untuk timbang 10 detik, (2) 15 menit sebelum sleep window.
          </p>
        </section>

        {/* 12-Week Demo Data Generator */}
        <section className="card-surface p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-widest text-[#A1A1A1]">
            <FlaskConical className="h-3.5 w-3.5 text-[#5A88B8]" />
            [TEST DATA · 12 MINGGU]
          </div>
          <p className="text-[12px] text-[#6B6B6B]">
            Isi data dummy 12 minggu (timbangan, makan, tidur, PPL, minggu ujian) untuk menguji
            grafik trend, 4 stats, level, dan weekly report card.
          </p>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="btn-secondary w-full py-2.5 font-mono text-[12px]"
          >
            Muat Data Demo 12 Minggu
          </button>
        </section>
      </div>
    );
  }

  const stats = store.stats;
  const { currentTrendKg, weeklyRateKg, weeksToTarget, etaDate } = store.weightEta;
  const totalLossGoal = Math.max(0.5, profile.startWeightKg - profile.targetWeightKg);
  const currentLoss =
    currentTrendKg !== null ? Math.max(0, profile.startWeightKg - currentTrendKg) : 0;
  const journeyPct = Math.min(100, Math.round((currentLoss / totalLossGoal) * 100));

  return (
    <div className="space-y-3.5 pb-6">
      {/* Header Row */}
      <div className="flex items-end justify-between px-0.5 pt-0.5">
        <div>
          <div className="font-mono text-[10px] tracking-[0.14em] text-[#5A88B8]">
            [STATUS · OVERVIEW]
          </div>
          <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight text-[#EDEDED]">
            Progres
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setView('settings')}
          className="btn-secondary flex items-center gap-1.5 px-3 py-2 text-[13px]"
        >
          <Settings className="h-4 w-4 text-[#A1A1A1]" />
          Settings
        </button>
      </div>

      {/* 7-day Backup Reminder Card */}
      {store.needsBackupReminder && (
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#5A88B8]/55 bg-[#223E5B]/35 px-3.5 py-3">
          <div className="text-[12px] text-[#EDEDED]">
            <span className="font-mono text-[11px] text-[#5A88B8]">[BACKUP]</span> Simpan JSON ke
            Files/iCloud supaya data iPhone aman.
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="btn-primary shrink-0 px-2.5 py-1.5 font-mono text-[11px]"
          >
            EXPORT
          </button>
        </div>
      )}

      {/* Trend Weight + Milestone Track + ETA Card */}
      <section className="card-surface p-4 space-y-3.5">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-mono text-[10px] tracking-[0.14em] text-[#A1A1A1]">
              TREND WEIGHT (EMA 0.1)
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-[34px] font-semibold leading-none tracking-tight text-[#EDEDED]">
                {store.weights.length >= 3 && currentTrendKg !== null
                  ? currentTrendKg.toFixed(1)
                  : '--.-'}
              </span>
              <span className="font-mono text-[13px] text-[#A1A1A1]">kg</span>
              {store.weights.length >= 3 && (
                <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono-num text-[11px] text-[#5A88B8]">
                  {weeklyRateKg > 0 ? '+' : ''}
                  {weeklyRateKg.toFixed(2)}/mg
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <div className="font-mono text-[10px] text-[#A1A1A1]">
              ETA {profile.targetWeightKg} KG
            </div>
            <div className="mt-1 font-mono-num text-[14px] font-semibold text-[#EDEDED]">
              {etaDate && store.weights.length >= 3 ? formatShortDateId(etaDate) : '—'}
            </div>
            {weeksToTarget !== null && store.weights.length >= 3 && (
              <div className="font-mono-num text-[11px] text-[#6B6B6B]">
                ~{weeksToTarget} minggu
              </div>
            )}
          </div>
        </div>

        <TrendWeightChart points={store.trend} targetWeightKg={profile.targetWeightKg} />

        {/* Journey Milestone Bar */}
        <div className="space-y-2 border-t border-[#222225] pt-3">
          <div className="h-[4px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5A88B8] transition-system"
              style={{ width: `${journeyPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono-num text-[11px]">
            <span className="text-[#6B6B6B]">{profile.startWeightKg} kg</span>
            <div className="flex items-center gap-1.5">
              {profile.milestones.map((ms) => {
                const reached = currentTrendKg !== null && currentTrendKg <= ms;
                return (
                  <span
                    key={ms}
                    className={`rounded px-2 py-0.5 border ${
                      reached
                        ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                        : 'border-[#262626] bg-[#0A0A0A] text-[#A1A1A1]'
                    }`}
                  >
                    {reached ? '✓ ' : ''}
                    {ms} kg
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4 Measured RPG Stats Bento */}
      {stats && (
        <section className="grid grid-cols-2 gap-3">
          <div className="card-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-widest text-[#A1A1A1]">STRENGTH</span>
              {stats.strength.delta14d !== null && (
                <span className="font-mono-num text-[10.5px] text-[#5A88B8]">
                  {stats.strength.delta14d >= 0 ? '+' : ''}
                  {stats.strength.delta14d} kg
                </span>
              )}
            </div>
            <div className="font-mono-num text-[26px] font-semibold leading-none tracking-tight text-[#EDEDED]">
              {stats.strength.scoreKg}
              <span className="text-[12px] font-normal text-[#6B6B6B]"> kg</span>
            </div>
            <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5A88B8]"
                style={{ width: `${Math.min(100, stats.strength.mainLiftsCount * 16)}%` }}
              />
            </div>
            <div className="text-[11px] text-[#6B6B6B]">
              {stats.strength.mainLiftsCount} lift utama tercatat
            </div>
          </div>

          <div className="card-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-widest text-[#A1A1A1]">VITALITY</span>
              {stats.vitality.delta14d !== null && (
                <span className="font-mono-num text-[10.5px] text-[#5A88B8]">
                  {stats.vitality.delta14d >= 0 ? '+' : ''}
                  {stats.vitality.delta14d}%
                </span>
              )}
            </div>
            <div className="font-mono-num text-[26px] font-semibold leading-none tracking-tight text-[#EDEDED]">
              {stats.vitality.percent}%
            </div>
            <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5A88B8]"
                style={{ width: `${stats.vitality.percent}%` }}
              />
            </div>
            <div className="text-[11px] text-[#6B6B6B]">
              Protein {stats.vitality.daysHit}/14 hari
            </div>
          </div>

          <div className="card-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-widest text-[#A1A1A1]">RECOVERY</span>
              {stats.recovery.delta14d !== null && (
                <span className="font-mono-num text-[10.5px] text-[#5A88B8]">
                  {stats.recovery.delta14d >= 0 ? '+' : ''}
                  {stats.recovery.delta14d}%
                </span>
              )}
            </div>
            <div className="font-mono-num text-[26px] font-semibold leading-none tracking-tight text-[#EDEDED]">
              {stats.recovery.percent}%
            </div>
            <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5A88B8]"
                style={{ width: `${stats.recovery.percent}%` }}
              />
            </div>
            <div className="text-[11px] text-[#6B6B6B]">
              {stats.recovery.avgDurationMin > 0
                ? `Rata ${(stats.recovery.avgDurationMin / 60).toFixed(1)} jam (14h)`
                : 'Belum ada data tidur'}
            </div>
          </div>

          <div className="card-surface p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-widest text-[#A1A1A1]">
                DISCIPLINE
              </span>
              <span className="font-mono text-[9.5px] text-[#6B6B6B]">4 MG</span>
            </div>
            <div className="font-mono-num text-[26px] font-semibold leading-none tracking-tight text-[#EDEDED]">
              {stats.discipline.percent}%
            </div>
            <div className="h-[3px] w-full rounded-full bg-[#1C1C20] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#5A88B8]"
                style={{ width: `${stats.discipline.percent}%` }}
              />
            </div>
            <div className="text-[11px] text-[#6B6B6B]">
              {stats.discipline.metCount}/{stats.discipline.totalCount} komitmen
            </div>
          </div>
        </section>
      )}

      {/* Consistency Chart */}
      {store.weekConsistency && (
        <ConsistencyCard
          days={store.weekConsistency.days}
          averagePercent={store.weekConsistency.averagePercent}
          workoutsDone={store.weekConsistency.workoutsDone}
          workoutTarget={store.weekConsistency.workoutTarget}
          trend12Weeks={store.trend12Weeks}
        />
      )}

      {/* Weekly Commitments & Report Card Trigger */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10.5px] tracking-[0.14em] text-[#A1A1A1]">
            KOMITMEN MINGGU INI
          </span>
          <button
            type="button"
            onClick={() => setShowReport(true)}
            className="btn-primary flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-[10.5px]"
          >
            <FileText className="h-3.5 w-3.5" />
            REPORT CARD
          </button>
        </div>

        <div className="divide-y divide-[#222225]">
          {store.commitmentEvals.map((ev) => (
            <div key={ev.commitment.key} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-2">
                <span className={`font-mono text-[12px] ${ev.met ? 'text-[#5A88B8]' : 'text-[#6B6B6B]'}`}>
                  {ev.met ? '[✓]' : '[ ]'}
                </span>
                <span className="text-[14px] text-[#EDEDED]">{ev.commitment.label}</span>
              </div>
              <span className="rounded bg-[#18181B] px-2 py-0.5 font-mono-num text-[11.5px] text-[#A1A1A1]">
                {ev.actual}/{ev.effectiveTarget}
              </span>
            </div>
          ))}
        </div>
      </section>

      <WeeklyReportModal open={showReport} store={store} onClose={() => setShowReport(false)} />
    </div>
  );
};
