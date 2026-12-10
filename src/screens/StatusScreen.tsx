import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  Dumbbell,
  FileText,
  Flame,
  FlaskConical,
  KeyRound,
  Moon,
  Palette,
  Settings,
  Shield,
  Sun,
  Target,
  Upload,
} from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { AppMode, PaceMode } from '../types/domain';
import {
  ACCENT_OPTIONS,
  type AccentId,
  type ThemeMode,
} from '../domain/theme';
import { ConsistencyCard, TrendWeightChart } from '../components/Charts';
import { WeeklyReportModal } from '../components/WeeklyReportModal';
import {
  applyBackupImport,
  exportDatabaseToJson,
  previewBackupImport,
  type ImportPreview,
} from '../db/backup';
import { generate12WeekDemoData, resetUserLogs } from '../db/demoData';
import { formatShortDateId } from '../domain/dates';
import { testGeminiConnection } from '../services/gemini';

const MODE_OPTIONS: { id: AppMode; title: string; desc: string }[] = [
  { id: 'normal', title: 'Normal', desc: 'Target standar harian & latihan' },
  { id: 'ujian', title: 'Ujian', desc: 'Latihan turun ke 2×, beban disesuaikan' },
  { id: 'sakit', title: 'Sakit', desc: 'Fokus pulih, tidak dihitung gagal' },
  { id: 'libur', title: 'Libur', desc: 'Target fleksibel tanpa kehilangan ritme' },
];

export const StatusScreen: React.FC<{
  store: RebuildStore;
  themeMode: ThemeMode;
  accentId: AccentId;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeAccent: (id: AccentId) => void;
  openSettingsDirectly?: boolean;
  onClearSettingsFlag?: () => void;
}> = ({
  store,
  themeMode,
  accentId,
  onChangeTheme,
  onChangeAccent,
  openSettingsDirectly,
  onClearSettingsFlag,
}) => {
  const [view, setView] = useState<'overview' | 'settings'>('overview');
  const [showReport, setShowReport] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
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
        store.showToast('BACKUP', 'File cadangan berhasil dibagikan.');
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
    store.showToast('DEMO', 'Data dummy 12 minggu dimuat!');
    setView('overview');
  };

  const handleResetData = async (resetOnboarding: boolean) => {
    await resetUserLogs({ resetOnboarding });
    setConfirmReset(false);
    store.showToast('RESET', 'Semua data demo/log dihapus. API key & template tetap aman.');
    setView('overview');
  };

  // --- SETTINGS SUBVIEW (persis Account Settings curved header + Dark Mode switch di referensi!) ---
  if (view === 'settings') {
    return (
      <div className="pb-10">
        <header
          className="ath-header px-5 pb-5"
          style={{ paddingTop: 'calc(14px + var(--safe-top))' }}
        >
          <button
            type="button"
            onClick={() => setView('overview')}
            className="pressable inline-flex items-center gap-1.5 rounded-[12px] bg-white/12 px-3 py-2 text-[13px] font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Status
          </button>
          <h1 className="mt-3 text-[24px] font-extrabold tracking-tight text-white">Pengaturan</h1>
        </header>

        <div className="px-4 pt-4 space-y-4">
          {/* Tampilan: Dark Mode Toggle + 5 Accent Color Swatches! */}
          <section className="ath-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-[var(--surface-2)] text-[var(--text-1)]">
                  {themeMode === 'dark' ? (
                    <Moon className="h-5 w-5" />
                  ) : (
                    <Sun className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="text-[14.5px] font-bold text-[var(--text-1)]">Dark Mode</div>
                  <div className="text-[12px] text-[var(--text-2)]">
                    {themeMode === 'dark' ? 'Gelap (default)' : 'Terang + header hitam'}
                  </div>
                </div>
              </div>

              {/* iOS Pill Toggle Switch persis referensi! */}
              <button
                type="button"
                role="switch"
                aria-checked={themeMode === 'dark'}
                onClick={() => onChangeTheme(themeMode === 'dark' ? 'light' : 'dark')}
                className="relative h-8 w-14 rounded-full p-1 transition-system"
                style={{
                  backgroundColor: themeMode === 'dark' ? 'var(--accent)' : 'var(--surface-2)',
                }}
              >
                <span
                  className={`block h-6 w-6 rounded-full bg-white shadow transition-transform duration-200 ${
                    themeMode === 'dark' ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Accent Color Swatches */}
            <div className="border-t border-[var(--border)] pt-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[var(--text-1)]">
                <Palette className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                Warna Aksen
              </div>
              <div className="grid grid-cols-5 gap-2">
                {ACCENT_OPTIONS.map((a) => {
                  const selected = accentId === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onChangeAccent(a.id)}
                      className="pressable flex flex-col items-center gap-1.5 rounded-[14px] py-2"
                      style={{
                        backgroundColor: selected ? 'var(--surface-2)' : 'transparent',
                        border: selected ? `2px solid ${a.hex}` : '2px solid transparent',
                      }}
                    >
                      <span
                        className="h-7 w-7 rounded-full shadow-sm"
                        style={{ backgroundColor: a.hex }}
                      />
                      <span className="text-[10.5px] font-bold text-[var(--text-2)]">{a.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Mode Hidup Mahasiswa */}
          <section className="ath-card p-4 space-y-3">
            <div className="text-[14px] font-extrabold text-[var(--text-1)]">Mode Hidup</div>
            <div className="grid grid-cols-2 gap-2.5">
              {MODE_OPTIONS.map((m) => {
                const active = store.todayMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => store.setAppMode(m.id)}
                    className="pressable rounded-[16px] p-3.5 text-left"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--inset)',
                      color: active ? '#FFFFFF' : 'var(--text-1)',
                      border: active ? '1px solid transparent' : '1px solid var(--border)',
                    }}
                  >
                    <div className="text-[14px] font-extrabold">{m.title}</div>
                    <div
                      className="mt-0.5 text-[11.5px] leading-snug"
                      style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }}
                    >
                      {m.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Target Cutting */}
          <section className="ath-card p-4 space-y-3">
            <div className="text-[14px] font-extrabold text-[var(--text-1)]">Target Cutting</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">
                  TARGET BERAT (KG)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={profile.targetWeightKg}
                  onChange={(e) =>
                    store.updateProfile({ targetWeightKg: parseFloat(e.target.value) || 60 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">
                  PROTEIN (G/HARI)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={profile.proteinTargetG}
                  onChange={(e) =>
                    store.updateProfile({ proteinTargetG: parseInt(e.target.value, 10) || 120 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold outline-none tabular"
                  style={{ color: 'var(--accent)' }}
                />
              </label>
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">KKAL MIN</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={profile.kcalMin}
                  onChange={(e) =>
                    store.updateProfile({ kcalMin: parseInt(e.target.value, 10) || 1800 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">KKAL MAKS</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={profile.kcalMax}
                  onChange={(e) =>
                    store.updateProfile({ kcalMax: parseInt(e.target.value, 10) || 2000 })
                  }
                  className="mt-1 w-full bg-transparent text-[18px] font-extrabold text-[var(--text-1)] outline-none tabular"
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
                  className="pressable rounded-[14px] py-2.5 text-[12.5px] font-bold"
                  style={{
                    backgroundColor: profile.pace === p.id ? 'var(--accent)' : 'var(--surface-2)',
                    color: profile.pace === p.id ? '#FFFFFF' : 'var(--text-2)',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">
                  LATIHAN / MINGGU
                </span>
                <div className="mt-1.5 flex gap-1">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => store.updateProfile({ weeklyGymTarget: n })}
                      className="flex-1 rounded-[8px] py-1 text-[12.5px] font-extrabold tabular"
                      style={{
                        backgroundColor:
                          profile.weeklyGymTarget === n ? 'var(--accent)' : 'var(--surface-2)',
                        color: profile.weeklyGymTarget === n ? '#FFFFFF' : 'var(--text-2)',
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <label className="ath-inset p-3">
                <span className="block text-[10.5px] font-bold text-[var(--text-3)]">
                  HARI BERGANTI
                </span>
                <select
                  value={profile.dayBoundaryHour}
                  onChange={(e) =>
                    store.updateProfile({ dayBoundaryHour: parseInt(e.target.value, 10) })
                  }
                  className="mt-1.5 w-full bg-transparent text-[15px] font-extrabold text-[var(--text-1)] outline-none tabular"
                >
                  {[0, 2, 3, 4, 5].map((h) => (
                    <option key={h} value={h} style={{ color: '#111' }}>
                      0{h}:00 WIB
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Gemini API Key + Connection Test */}
          <section className="ath-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-[var(--text-1)]">
                <KeyRound className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                Gemini API Key (Teks &amp; Foto)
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
                      ? { ok: true, text: `Terhubung ke ${res.model}` }
                      : { ok: false, text: res.message }
                  );
                }}
                className="ath-btn-accent px-3 py-1.5 text-[11.5px] disabled:opacity-40"
              >
                {testingApi ? 'Menguji…' : 'Tes Koneksi'}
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
              className="ath-inset w-full px-3.5 py-3 font-mono text-[var(--text-1)] placeholder-[var(--text-3)] outline-none"
            />
            {apiTestResult && (
              <div
                className="rounded-[12px] px-3.5 py-2.5 text-[12.5px] font-bold"
                style={{
                  backgroundColor: apiTestResult.ok
                    ? 'rgba(16,185,129,0.14)'
                    : 'rgba(244,63,94,0.14)',
                  color: apiTestResult.ok ? '#10B981' : '#F43F5E',
                }}
              >
                {apiTestResult.text}
              </div>
            )}
            <p className="text-[12px] text-[var(--text-2)] leading-relaxed">
              Disimpan lokal di HP saja. Dipakai buat scan foto piring &amp; estimasi teks warteg.
            </p>
          </section>

          {/* Backup & Restore */}
          <section className="ath-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-[var(--text-1)]">
                <Shield className="h-4 w-4 text-[#10B981]" />
                Backup &amp; Restore JSON
              </div>
              <span className="text-[11px] font-semibold text-[var(--text-3)]">
                {store.lastBackupAt
                  ? new Date(store.lastBackupAt).toLocaleDateString('id-ID')
                  : 'Belum pernah'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="ath-btn-dark flex items-center justify-center gap-1.5 py-3 text-[13px]"
              >
                <Download className="h-4 w-4" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="ath-btn-soft flex items-center justify-center gap-1.5 py-3 text-[13px]"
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
              <div className="ath-inset p-3.5 space-y-2.5">
                {importPreview.valid && importPreview.summary ? (
                  <>
                    <div className="text-[12.5px] font-extrabold" style={{ color: 'var(--accent)' }}>
                      Ringkasan Backup (v{importPreview.summary.schemaVersion})
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[12px] font-semibold text-[var(--text-2)] tabular">
                      <span>Timbangan: {importPreview.summary.weightDays} hari</span>
                      <span>Makan: {importPreview.summary.mealsCount} log</span>
                      <span>Latihan: {importPreview.summary.sessionsCount} sesi</span>
                      <span>Tidur: {importPreview.summary.sleepsCount} hari</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        className="ath-btn-accent flex-1 py-2.5 text-[12.5px]"
                      >
                        Timpa &amp; Pulihkan
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportPreview(null)}
                        className="ath-btn-soft px-4 py-2.5 text-[12.5px]"
                      >
                        Batal
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-[12.5px] font-bold text-[#F43F5E]">
                    File backup tidak valid: {importPreview.error}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Reminder Tip & Demo Data */}
          <section className="ath-card p-4 space-y-2 text-[12.5px] text-[var(--text-2)]">
            <div className="flex items-center gap-2 font-extrabold text-[var(--text-1)]">
              <Calendar className="h-4 w-4 text-[#2563EB]" />
              Pengingat iPhone
            </div>
            <p>
              Buat 2 pengingat rutin di Apple Reminders/Shortcuts: pagi setelah bangun (timbang 10
              detik) dan 15 menit sebelum jam tidur target.
            </p>
          </section>

          <section className="ath-card p-4 space-y-3">
            <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-[var(--text-1)]">
              <FlaskConical className="h-4 w-4 text-[#8B5CF6]" />
              Data Demo &amp; Reset
            </div>
            <p className="text-[12px] text-[var(--text-2)]">
              Muat data dummy 12 minggu untuk mencoba grafik, atau hapus semua data demo/log untuk
              mulai bersih dari nol (Gemini API key &amp; template warteg tetap aman).
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleLoadDemo}
                className="ath-btn-soft py-3 text-[12.5px]"
              >
                Muat Demo 12 Mg
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset((v) => !v)}
                className="pressable rounded-[14px] bg-[#F43F5E]/14 py-3 text-[12.5px] font-bold text-[#F43F5E]"
              >
                Reset Data
              </button>
            </div>

            {confirmReset && (
              <div className="ath-inset p-3.5 space-y-2.5">
                <div className="text-[12.5px] font-bold text-[var(--text-1)]">
                  Hapus semua catatan berat, makan, latihan, olahraga, &amp; tidur?
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleResetData(false)}
                    className="pressable w-full rounded-[12px] bg-[#F43F5E] py-2.5 text-[12.5px] font-extrabold text-white"
                  >
                    Ya, Reset Log Saja (Profil &amp; API Key Aman)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetData(true)}
                    className="ath-btn-soft w-full py-2.5 text-[12px]"
                  >
                    Reset Log + Ulang Setup Onboarding
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="py-1 text-[12px] font-semibold text-[var(--text-3)]"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // --- OVERVIEW: STATUS SCREEN ---
  const stats = store.stats;
  const { currentTrendKg, weeklyRateKg, weeksToTarget, etaDate } = store.weightEta;
  const totalLossGoal = Math.max(0.5, profile.startWeightKg - profile.targetWeightKg);
  const currentLoss =
    currentTrendKg !== null ? Math.max(0, profile.startWeightKg - currentTrendKg) : 0;
  const journeyPct = Math.min(100, Math.round((currentLoss / totalLossGoal) * 100));

  return (
    <div className="pb-6">
      {/* Curved Athletic Profile/Status Header */}
      <header
        className="ath-header px-5 pb-5"
        style={{ paddingTop: 'calc(16px + var(--safe-top))' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[12px] font-semibold text-white/65">
              Level {store.levelProgress.level} · {store.levelProgress.totalXp} Total XP
            </div>
            <h1 className="text-[24px] font-extrabold tracking-tight text-white">Progres</h1>
          </div>
          <button
            type="button"
            onClick={() => setView('settings')}
            className="pressable flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-2 text-[12.5px] font-bold text-white"
          >
            <Settings className="h-4 w-4" />
            Pengaturan
          </button>
        </div>

        {/* 3 Mini Stat Pills inside Header */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-white/[0.07] p-3 text-center">
            <div className="text-[10px] font-bold uppercase text-white/60">Trend</div>
            <div className="mt-0.5 text-[18px] font-extrabold text-white tabular">
              {store.weights.length >= 3 && currentTrendKg !== null
                ? `${currentTrendKg.toFixed(1)}`
                : '--'}
              <span className="text-[11px] font-semibold text-white/65"> kg</span>
            </div>
          </div>
          <div className="rounded-[14px] bg-white/[0.07] p-3 text-center">
            <div className="text-[10px] font-bold uppercase text-white/60">Target</div>
            <div
              className="mt-0.5 text-[18px] font-extrabold tabular"
              style={{ color: 'var(--accent)' }}
            >
              {profile.targetWeightKg}
              <span className="text-[11px] font-semibold text-white/65"> kg</span>
            </div>
          </div>
          <div className="rounded-[14px] bg-white/[0.07] p-3 text-center">
            <div className="text-[10px] font-bold uppercase text-white/60">ETA</div>
            <div className="mt-0.5 text-[15px] font-extrabold text-white tabular">
              {etaDate && store.weights.length >= 3 ? formatShortDateId(etaDate) : '—'}
            </div>
          </div>
        </div>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* 7-day Backup Reminder */}
        {store.needsBackupReminder && (
          <div className="ath-card flex items-center justify-between gap-3 p-4">
            <div className="text-[13px] font-semibold text-[var(--text-2)]">
              Simpan backup JSON ke Files/iCloud supaya data iPhone aman.
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="ath-btn-accent shrink-0 px-3.5 py-2 text-[12px]"
            >
              Export
            </button>
          </div>
        )}

        {/* Weight Trend + Milestone Track */}
        <section className="ath-card p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--text-3)]">
                Trend Berat Badan
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[32px] font-extrabold tracking-tight leading-none text-[var(--text-1)] tabular">
                  {store.weights.length >= 3 && currentTrendKg !== null
                    ? currentTrendKg.toFixed(1)
                    : '--.-'}
                </span>
                <span className="text-[14px] font-bold text-[var(--text-2)]">kg</span>
                {store.weights.length >= 3 && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {weeklyRateKg > 0 ? '+' : ''}
                    {weeklyRateKg.toFixed(2)} kg/mg
                  </span>
                )}
              </div>
            </div>
            {weeksToTarget !== null && store.weights.length >= 3 && (
              <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-2)] tabular">
                ~{weeksToTarget} minggu
              </span>
            )}
          </div>

          <TrendWeightChart points={store.trend} targetWeightKg={profile.targetWeightKg} />

          {/* Milestone Strip */}
          <div className="space-y-2.5 border-t border-[var(--border)] pt-3.5">
            <div className="h-2 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full transition-system"
                style={{ width: `${journeyPct}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
            <div className="flex items-center justify-between text-[11.5px] font-bold tabular">
              <span className="text-[var(--text-3)]">{profile.startWeightKg} kg</span>
              <div className="flex items-center gap-1.5">
                {profile.milestones.map((ms) => {
                  const reached = currentTrendKg !== null && currentTrendKg <= ms;
                  return (
                    <span
                      key={ms}
                      className="rounded-full px-2.5 py-0.5"
                      style={{
                        backgroundColor: reached ? 'var(--accent)' : 'var(--surface-2)',
                        color: reached ? '#FFFFFF' : 'var(--text-2)',
                      }}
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

        {/* 4 Measured RPG Stats Bento (Squircle Colored Icons!) */}
        {stats && (
          <section className="grid grid-cols-2 gap-3">
            <div className="ath-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#F96706] text-white">
                  <Dumbbell className="h-4 w-4" />
                </div>
                {stats.strength.delta14d !== null && (
                  <span className="text-[11px] font-extrabold text-[#10B981] tabular">
                    {stats.strength.delta14d >= 0 ? '+' : ''}
                    {stats.strength.delta14d} kg
                  </span>
                )}
              </div>
              <div>
                <div className="text-[11.5px] font-bold text-[var(--text-2)]">Strength</div>
                <div className="text-[24px] font-extrabold leading-tight text-[var(--text-1)] tabular">
                  {stats.strength.scoreKg}
                  <span className="text-[12px] font-bold text-[var(--text-3)]"> kg</span>
                </div>
              </div>
              <div className="text-[11px] text-[var(--text-3)]">
                {stats.strength.mainLiftsCount} lift utama
              </div>
            </div>

            <div className="ath-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#2563EB] text-white">
                  <Flame className="h-4 w-4" />
                </div>
                {stats.vitality.delta14d !== null && (
                  <span className="text-[11px] font-extrabold text-[#10B981] tabular">
                    {stats.vitality.delta14d >= 0 ? '+' : ''}
                    {stats.vitality.delta14d}%
                  </span>
                )}
              </div>
              <div>
                <div className="text-[11.5px] font-bold text-[var(--text-2)]">Vitality</div>
                <div className="text-[24px] font-extrabold leading-tight text-[var(--text-1)] tabular">
                  {stats.vitality.percent}%
                </div>
              </div>
              <div className="text-[11px] text-[var(--text-3)]">
                Protein {stats.vitality.daysHit}/14 hari
              </div>
            </div>

            <div className="ath-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#8B5CF6] text-white">
                  <Moon className="h-4 w-4" />
                </div>
                {stats.recovery.delta14d !== null && (
                  <span className="text-[11px] font-extrabold text-[#10B981] tabular">
                    {stats.recovery.delta14d >= 0 ? '+' : ''}
                    {stats.recovery.delta14d}%
                  </span>
                )}
              </div>
              <div>
                <div className="text-[11.5px] font-bold text-[var(--text-2)]">Recovery</div>
                <div className="text-[24px] font-extrabold leading-tight text-[var(--text-1)] tabular">
                  {stats.recovery.percent}%
                </div>
              </div>
              <div className="text-[11px] text-[var(--text-3)]">
                {stats.recovery.avgDurationMin > 0
                  ? `Rata ${(stats.recovery.avgDurationMin / 60).toFixed(1)} jam`
                  : 'Belum ada data tidur'}
              </div>
            </div>

            <div className="ath-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#10B981] text-white">
                  <Target className="h-4 w-4" />
                </div>
                <span className="text-[10.5px] font-bold text-[var(--text-3)]">4 mg</span>
              </div>
              <div>
                <div className="text-[11.5px] font-bold text-[var(--text-2)]">Discipline</div>
                <div className="text-[24px] font-extrabold leading-tight text-[var(--text-1)] tabular">
                  {stats.discipline.percent}%
                </div>
              </div>
              <div className="text-[11px] text-[var(--text-3)]">
                {stats.discipline.metCount}/{stats.discipline.totalCount} komitmen
              </div>
            </div>
          </section>
        )}

        {/* Consistency Bar Chart (persis Uplift Score!) */}
        {store.weekConsistency && (
          <ConsistencyCard
            days={store.weekConsistency.days}
            averagePercent={store.weekConsistency.averagePercent}
            workoutsDone={store.weekConsistency.workoutsDone}
            workoutTarget={store.weekConsistency.workoutTarget}
            trend12Weeks={store.trend12Weeks}
          />
        )}

        {/* Weekly Commitments & Report Card */}
        <section className="ath-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[16px] font-extrabold text-[var(--text-1)]">
              Komitmen Minggu Ini
            </span>
            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="ath-btn-accent flex items-center gap-1.5 px-3 py-2 text-[12px]"
            >
              <FileText className="h-3.5 w-3.5" />
              Report Card
            </button>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {store.commitmentEvals.map((ev) => (
              <div key={ev.commitment.key} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-[8px] text-[12px] font-extrabold"
                    style={{
                      backgroundColor: ev.met ? '#10B981' : 'var(--surface-2)',
                      color: ev.met ? '#FFFFFF' : 'var(--text-3)',
                    }}
                  >
                    {ev.met ? '✓' : '○'}
                  </span>
                  <span className="text-[14px] font-bold text-[var(--text-1)]">
                    {ev.commitment.label}
                  </span>
                </div>
                <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[12px] font-extrabold text-[var(--text-2)] tabular">
                  {ev.actual}/{ev.effectiveTarget}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <WeeklyReportModal open={showReport} store={store} onClose={() => setShowReport(false)} />
    </div>
  );
};
