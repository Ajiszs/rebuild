import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Share, Smartphone } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { PaceMode } from '../types/domain';
import { estimateTargets } from '../domain/calculations';
import { WeightRulerPicker } from './WeightRulerPicker';

function detectIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export const Onboarding: React.FC<{ store: RebuildStore }> = ({ store }) => {
  const p = store.profile;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [startWeight, setStartWeight] = useState<number>(p?.startWeightKg ?? 70);
  const [targetWeight, setTargetWeight] = useState<number>(p?.targetWeightKg ?? 60);
  const [heightCm, setHeightCm] = useState<number>(p?.heightCm ?? 165);
  const [age, setAge] = useState<number>(19);
  const [pace, setPace] = useState<PaceMode>(p?.pace ?? 'steady');
  const [sleepStart, setSleepStart] = useState<string>(p?.sleepStartTime ?? '03:00');
  const [wakeStart, setWakeStart] = useState<string>(p?.wakeStartTime ?? '09:00');
  const [weeklyGym, setWeeklyGym] = useState<number>(p?.weeklyGymTarget ?? 3);

  const isIosBrowser = detectIosSafariNotStandalone();
  const est = estimateTargets({ weightKg: startWeight, heightCm, age, pace });

  const handleFinish = async () => {
    const birthYear = new Date().getFullYear() - age;
    const diff = startWeight - targetWeight;
    const milestones =
      diff >= 6
        ? [
            Math.round(startWeight - diff * 0.3),
            Math.round(startWeight - diff * 0.6),
            targetWeight,
          ]
        : [targetWeight];

    await store.updateProfile({
      heightCm,
      birthYear,
      startWeightKg: startWeight,
      targetWeightKg: targetWeight,
      milestones,
      pace,
      kcalMin: est.kcalMin,
      kcalMax: est.kcalMax,
      proteinTargetG: est.proteinTargetG,
      sleepStartTime: sleepStart,
      wakeStartTime: wakeStart,
      weeklyGymTarget: weeklyGym,
      onboardingDone: true,
    });
    store.showToast('SIAP', 'Profil REBUILD aktif! Mulai dari langkah pertama hari ini.');
  };

  return (
    <div
      className="min-h-dvh flex flex-col justify-between max-w-md mx-auto px-5 py-6"
      style={{
        backgroundColor: 'var(--bg)',
        color: 'var(--text-1)',
        paddingTop: 'calc(20px + var(--safe-top))',
        paddingBottom: 'calc(24px + var(--safe-bottom))',
      }}
    >
      <div>
        {/* Top Assessment Bar (inspired by reference) */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[var(--surface-2)] text-[var(--text-1)] disabled:opacity-0"
            aria-label="Kembali"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <span className="text-[14px] font-bold text-[var(--text-1)]">Setup REBUILD</span>

          <span
            className="rounded-full px-3 py-1 text-[12px] font-bold tabular"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {step} dari 3
          </span>
        </div>

        {/* Step 1: Weight Ruler + Body Data */}
        {step === 1 && (
          <div className="mt-6 space-y-4">
            <div>
              <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">
                Berapa berat badan kamu sekarang?
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--text-2)]">
                Semua data tersimpan lokal di HP kamu. Tanpa streak, fokus progres nyata.
              </p>
            </div>

            {isIosBrowser && (
              <div className="ath-card p-3.5 flex items-start gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-white"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="text-[12.5px] text-[var(--text-2)] leading-snug">
                  <div className="font-bold text-[var(--text-1)]">Pasang di Home Screen iPhone</div>
                  <div className="mt-0.5 flex items-center gap-1">
                    <Share className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>Tap Share di Safari → Add to Home Screen</span>
                  </div>
                </div>
              </div>
            )}

            {/* Signature Interactive Weight Ruler Picker */}
            <WeightRulerPicker
              value={startWeight}
              onChange={setStartWeight}
              label="Geser penggaris untuk atur berat awal"
            />

            <div className="grid grid-cols-3 gap-2.5">
              <label className="ath-card p-3 block">
                <span className="block text-[11px] font-bold text-[var(--text-3)]">TARGET (KG)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(parseFloat(e.target.value) || 60)}
                  className="mt-1 w-full bg-transparent text-[22px] font-extrabold outline-none tabular"
                  style={{ color: 'var(--accent)' }}
                />
              </label>

              <label className="ath-card p-3 block">
                <span className="block text-[11px] font-bold text-[var(--text-3)]">TINGGI (CM)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={heightCm}
                  onChange={(e) => setHeightCm(parseInt(e.target.value, 10) || 165)}
                  className="mt-1 w-full bg-transparent text-[22px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>

              <label className="ath-card p-3 block">
                <span className="block text-[11px] font-bold text-[var(--text-3)]">USIA</span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={age}
                  onChange={(e) => setAge(parseInt(e.target.value, 10) || 19)}
                  className="mt-1 w-full bg-transparent text-[22px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
            </div>
          </div>
        )}

        {/* Step 2: Pace & Calorie Goal */}
        {step === 2 && (
          <div className="mt-6 space-y-5">
            <div>
              <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">
                Pilih ritme cutting kamu
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--text-2)]">
                Target pakai rentang kalori supaya realistis buat makan harian &amp; warteg.
              </p>
            </div>

            <div className="space-y-3">
              {(
                [
                  {
                    id: 'steady' as const,
                    title: 'Steady Cut (~0,5 kg/minggu)',
                    sub: 'Rekomendasi — tenaga gym terjaga, otot aman',
                  },
                  {
                    id: 'aggressive' as const,
                    title: 'Aggressive Cut (~0,7 kg/minggu)',
                    sub: 'Batas atas aman — defisit lebih ketat',
                  },
                ]
              ).map((opt) => {
                const active = pace === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPace(opt.id)}
                    className="pressable flex w-full items-center justify-between gap-3 rounded-[20px] p-4 text-left transition-system"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                      color: active ? '#FFFFFF' : 'var(--text-1)',
                      border: active ? '1px solid transparent' : '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div className="text-[15px] font-bold">{opt.title}</div>
                      <div
                        className="mt-0.5 text-[12.5px]"
                        style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }}
                      >
                        {opt.sub}
                      </div>
                    </div>
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                        active ? 'border-white bg-white' : 'border-[var(--border)]'
                      }`}
                    >
                      {active && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="ath-card p-5 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--text-3)]">
                Estimasi Target Harian
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="ath-inset p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--text-2)]">Kalori Harian</div>
                  <div className="mt-1 text-[20px] font-extrabold tabular" style={{ color: 'var(--accent)' }}>
                    {est.kcalMin}–{est.kcalMax}
                  </div>
                  <div className="text-[11px] text-[var(--text-3)]">kkal / hari</div>
                </div>
                <div className="ath-inset p-3.5">
                  <div className="text-[11px] font-semibold text-[var(--text-2)]">Target Protein</div>
                  <div className="mt-1 text-[20px] font-extrabold text-[var(--text-1)] tabular">
                    {est.proteinTargetG} g
                  </div>
                  <div className="text-[11px] text-[var(--text-3)]">prioritas utama</div>
                </div>
              </div>
              <div className="flex justify-between text-[12.5px] text-[var(--text-2)] pt-1">
                <span>Estimasi TDEE</span>
                <span className="font-bold text-[var(--text-1)] tabular">
                  {est.tdeeMin}–{est.tdeeMax} kkal
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Weekly Training & Sleep */}
        {step === 3 && (
          <div className="mt-6 space-y-5">
            <div>
              <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">
                Jadwal latihan &amp; tidur
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--text-2)]">
                Bisa gym PPL maupun olahraga lain (lari, basket, futsal). Jam tidur maju bertahap
                tiap minggu.
              </p>
            </div>

            <div className="ath-card p-4 space-y-3">
              <div className="text-[13px] font-bold text-[var(--text-1)]">
                Target latihan per minggu
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[2, 3, 4, 5, 6].map((n) => {
                  const active = weeklyGym === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setWeeklyGym(n)}
                      className="pressable rounded-[14px] py-3 text-[15px] font-extrabold tabular"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                        color: active ? '#FFFFFF' : 'var(--text-2)',
                      }}
                    >
                      {n}×
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="ath-card p-4 block">
                <span className="block text-[11px] font-bold text-[var(--text-3)]">TIDUR SEKARANG</span>
                <input
                  type="time"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className="mt-1.5 w-full bg-transparent text-[24px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>

              <label className="ath-card p-4 block">
                <span className="block text-[11px] font-bold text-[var(--text-3)]">BANGUN SEKARANG</span>
                <input
                  type="time"
                  value={wakeStart}
                  onChange={(e) => setWakeStart(e.target.value)}
                  className="mt-1.5 w-full bg-transparent text-[24px] font-extrabold text-[var(--text-1)] outline-none tabular"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Primary Action Button (Chunky Pill) */}
      <div className="mt-8">
        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            className="ath-btn-dark flex w-full items-center justify-center gap-2 py-4 text-[15px]"
          >
            Lanjut
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="ath-btn-accent flex w-full items-center justify-center gap-2 py-4 text-[15px]"
          >
            <Check className="h-5 w-5" />
            Mulai REBUILD
          </button>
        )}
      </div>
    </div>
  );
};
