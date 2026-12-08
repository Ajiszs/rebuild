import React, { useState } from 'react';
import { Check, Share, Smartphone } from 'lucide-react';
import type { RebuildStore } from '../hooks/useRebuildData';
import type { PaceMode } from '../types/domain';
import { estimateTargets } from '../domain/calculations';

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
    store.showToast('SYSTEM', 'Profil aktif. Mulai dari aksi paling kecil hari ini.');
  };

  return (
    <div
      className="min-h-dvh bg-[#0A0A0A] px-4 py-6 text-[#EDEDED] flex flex-col justify-between max-w-md mx-auto"
      style={{
        paddingTop: 'calc(24px + var(--safe-top))',
        paddingBottom: 'calc(24px + var(--safe-bottom))',
      }}
    >
      <div>
        <div className="flex items-center justify-between">
          <div className="font-mono text-[11px] tracking-[0.16em] text-[#5A88B8]">
            [REBUILD · SETUP]
          </div>
          <div className="font-mono-num text-[11px] text-[#6B6B6B]">STEP {step}/3</div>
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-[3px] rounded-full transition-system ${
                s <= step ? 'bg-[#5A88B8]' : 'bg-[#222225]'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="mt-7 space-y-5">
            <div>
              <h1 className="text-[24px] font-semibold tracking-tight leading-snug">
                Cutting tanpa nebak,
                <br />
                tanpa ribet.
              </h1>
              <p className="mt-2 text-[14px] text-[#A1A1A1] leading-relaxed">
                Semua data hidup lokal di HP. Tanpa streak, tanpa hukuman — fokus pada konsistensi
                mingguan yang bisa kamu andalkan.
              </p>
            </div>

            {isIosBrowser && (
              <div className="rounded-[10px] border border-[#5A88B8]/55 bg-[#223E5B]/35 p-4 space-y-2">
                <div className="flex items-center gap-2 font-mono text-[11px] text-[#5A88B8]">
                  <Smartphone className="h-4 w-4" />
                  [IPHONE · ADD TO HOME SCREEN]
                </div>
                <p className="text-[13px] text-[#EDEDED] leading-relaxed">
                  Buka REBUILD dari Home Screen supaya penyimpanan lokal permanen dan tampil layar
                  penuh seperti app native.
                </p>
                <div className="flex items-center gap-2 text-[12px] text-[#A1A1A1]">
                  <Share className="h-4 w-4 shrink-0 text-[#5A88B8]" />
                  <span>Tap ikon Share Safari → &ldquo;Add to Home Screen&rdquo;.</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  BERAT AWAL (KG)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={startWeight}
                  onChange={(e) => setStartWeight(parseFloat(e.target.value) || 70)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>

              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  TARGET (KG)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(parseFloat(e.target.value) || 60)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#5A88B8] outline-none"
                />
              </label>

              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  TINGGI (CM)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={heightCm}
                  onChange={(e) => setHeightCm(parseInt(e.target.value, 10) || 165)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>

              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  USIA (TAHUN)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  value={age}
                  onChange={(e) => setAge(parseInt(e.target.value, 10) || 19)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-7 space-y-5">
            <div>
              <h1 className="text-[24px] font-semibold tracking-tight">Pace &amp; Target Nutrisi</h1>
              <p className="mt-1.5 text-[14px] text-[#A1A1A1] leading-relaxed">
                Estimasi awal dari Mifflin-St Jeor (bukan saran medis). Memakai rentang kalori agar
                realistis untuk piring warteg.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPace('steady')}
                className={`pressable rounded-[10px] border p-4 text-left ${
                  pace === 'steady'
                    ? 'border-[#5A88B8] bg-[#223E5B]'
                    : 'border-[#262626] bg-[#121212]'
                }`}
              >
                <div className="font-mono text-[10px] tracking-wider text-[#EDEDED]/80">
                  REKOMENDASI
                </div>
                <div className="mt-1.5 text-[17px] font-semibold">Steady</div>
                <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">~0,5 kg/minggu</div>
              </button>

              <button
                type="button"
                onClick={() => setPace('aggressive')}
                className={`pressable rounded-[10px] border p-4 text-left ${
                  pace === 'aggressive'
                    ? 'border-[#5A88B8] bg-[#223E5B]'
                    : 'border-[#262626] bg-[#121212]'
                }`}
              >
                <div className="font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  BATAS ATAS
                </div>
                <div className="mt-1.5 text-[17px] font-semibold">Aggressive</div>
                <div className="mt-0.5 font-mono-num text-[12px] text-[#A1A1A1]">~0,7 kg/minggu</div>
              </button>
            </div>

            <div className="card-surface p-4 space-y-3">
              <div className="flex justify-between text-[13px]">
                <span className="text-[#A1A1A1]">Estimasi BMR</span>
                <span className="font-mono-num text-[#EDEDED]">±{est.bmr} kkal</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-[#A1A1A1]">Estimasi TDEE</span>
                <span className="font-mono-num text-[#EDEDED]">
                  {est.tdeeMin}–{est.tdeeMax} kkal
                </span>
              </div>
              <div className="border-t border-[#262626] pt-3 flex justify-between text-[14px]">
                <span className="text-[#EDEDED] font-medium">Target Kalori</span>
                <span className="font-mono-num font-semibold text-[#5A88B8]">
                  {est.kcalMin}–{est.kcalMax} kkal
                </span>
              </div>
              <div className="flex justify-between text-[14px]">
                <span className="text-[#EDEDED] font-medium">Target Protein</span>
                <span className="font-mono-num font-semibold text-[#5A88B8]">
                  {est.proteinTargetG} g/hari
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-7 space-y-5">
            <div>
              <h1 className="text-[24px] font-semibold tracking-tight">Sleep Campaign &amp; Gym</h1>
              <p className="mt-1.5 text-[14px] text-[#A1A1A1] leading-relaxed">
                Jam tidur maju bertahap 30 menit/minggu ke 00:00, bangun maju 20 menit/minggu ke
                07:00.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  TIDUR SEKARANG
                </span>
                <input
                  type="time"
                  value={sleepStart}
                  onChange={(e) => setSleepStart(e.target.value)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>

              <label className="card-surface p-3.5 block">
                <span className="block font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                  BANGUN SEKARANG
                </span>
                <input
                  type="time"
                  value={wakeStart}
                  onChange={(e) => setWakeStart(e.target.value)}
                  className="mt-1.5 w-full bg-transparent font-mono-num text-[24px] font-semibold text-[#EDEDED] outline-none"
                />
              </label>
            </div>

            <div className="card-surface p-4">
              <div className="font-mono text-[10px] tracking-wider text-[#A1A1A1]">
                TARGET GYM PER MINGGU
              </div>
              <div className="mt-3 flex gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setWeeklyGym(n)}
                    className={`pressable flex-1 rounded-[8px] border py-2.5 font-mono-num text-[14px] font-medium ${
                      weeklyGym === n
                        ? 'border-[#5A88B8] bg-[#223E5B] text-[#EDEDED]'
                        : 'border-[#262626] bg-[#18181A] text-[#A1A1A1]'
                    }`}
                  >
                    {n}×
                  </button>
                ))}
              </div>
              <div className="mt-2.5 text-[12px] text-[#6B6B6B]">
                Antrean PPL bergulir jalan di frekuensi berapa pun. Hari berganti jam 04:00 WIB.
              </div>
            </div>

            <div className="card-surface p-3.5 text-[12px] text-[#A1A1A1] leading-relaxed">
              <span className="font-mono text-[11px] text-[#5A88B8]">[TIP PENGINGAT] </span>
              Pasang 2 pengingat harian di iOS Reminders/Shortcuts untuk timbang pagi &amp; jam
              tidur.
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action */}
      <div className="mt-8 flex gap-2.5">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="btn-secondary px-5 py-3.5 text-[15px]"
          >
            Kembali
          </button>
        )}
        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
            className="btn-primary flex-1 py-3.5 text-[15px] font-medium"
          >
            Lanjut
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="btn-primary flex flex-1 items-center justify-center gap-2 py-3.5 text-[15px] font-medium"
          >
            <Check className="h-4 w-4" />
            Mulai REBUILD
          </button>
        )}
      </div>
    </div>
  );
};
