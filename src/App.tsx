import { useState } from 'react';
import { X } from 'lucide-react';
import { useRebuildData } from './hooks/useRebuildData';
import { HudBar } from './components/HudBar';
import { BottomNav, type TabId } from './components/BottomNav';
import { QuickLogSheet, type QuickLogView } from './components/QuickLogSheet';
import { LevelUpOverlay, SystemToast } from './components/SystemOverlays';
import { Onboarding } from './components/Onboarding';
import { TodayScreen } from './screens/TodayScreen';
import { FuelScreen } from './screens/FuelScreen';
import { TrainScreen } from './screens/TrainScreen';
import { StatusScreen } from './screens/StatusScreen';
import { ActiveWorkoutView } from './components/ActiveWorkoutView';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import type { AppMode } from './types/domain';

const QUICK_MODES: { id: AppMode; label: string; desc: string }[] = [
  { id: 'normal', label: 'NORMAL', desc: 'Target harian & gym penuh' },
  { id: 'ujian', label: 'UJIAN', desc: 'Gym turun ke 2×, beban disesuaikan' },
  { id: 'sakit', label: 'SAKIT', desc: 'Fokus pulih, tidak dihitung gagal' },
  { id: 'libur', label: 'LIBUR', desc: 'Target lebih santai saat pulang/libur' },
];

export function App() {
  const store = useRebuildData();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogView, setQuickLogView] = useState<QuickLogView>('menu');
  const [workoutFullScreen, setWorkoutFullScreen] = useState(false);
  const [autoFocusFuelAi, setAutoFocusFuelAi] = useState(false);
  const [openStatusSettings, setOpenStatusSettings] = useState(false);
  const [modePickerOpen, setModePickerOpen] = useState(false);

  if (!store.ready || !store.profile) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0A0A0A] font-mono text-[12px] text-[#6B6B6B]">
        [REBUILD] Memuat data lokal…
      </div>
    );
  }

  if (!store.profile.onboardingDone) {
    return (
      <>
        <Onboarding store={store} />
        <SystemToast toast={store.toast} onDismiss={store.dismissToast} />
      </>
    );
  }

  const openQuickLog = (view: QuickLogView = 'menu') => {
    setQuickLogView(view);
    setQuickLogOpen(true);
  };

  return (
    <div className="min-h-dvh bg-[#0A0A0A] text-[#EDEDED]">
      <HudBar
        level={store.levelProgress}
        trendKg={store.weightEta.currentTrendKg}
        weeklyRateKg={store.weightEta.weeklyRateKg}
        weightCount={store.weights.length}
        mode={store.todayMode}
        onModeTap={() => setModePickerOpen(true)}
      />

      <PwaUpdateBanner />

      <main
        className="mx-auto max-w-md px-4 pt-3"
        style={{
          paddingBottom: store.activeWorkoutSession
            ? 'calc(126px + var(--safe-bottom))'
            : 'calc(84px + var(--safe-bottom))',
        }}
      >
        {activeTab === 'today' && (
          <TodayScreen
            store={store}
            onOpenQuickLog={openQuickLog}
            onGoFuel={() => setActiveTab('fuel')}
            onGoTrain={() => setActiveTab('train')}
            onGoStatus={() => {
              setActiveTab('status');
              setOpenStatusSettings(true);
            }}
          />
        )}

        {activeTab === 'fuel' && (
          <FuelScreen
            store={store}
            autoFocusAi={autoFocusFuelAi}
            onClearAutoFocus={() => setAutoFocusFuelAi(false)}
          />
        )}

        {activeTab === 'train' && (
          <TrainScreen
            store={store}
            onEnterActiveWorkout={() => setWorkoutFullScreen(true)}
          />
        )}

        {activeTab === 'status' && (
          <StatusScreen
            store={store}
            openSettingsDirectly={openStatusSettings}
            onClearSettingsFlag={() => setOpenStatusSettings(false)}
          />
        )}
      </main>

      {/* Bottom Tab Navigation + Center (+) */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenQuickLog={() => openQuickLog('menu')}
        activeWorkout={workoutFullScreen ? null : store.activeWorkoutSession}
        onResumeWorkout={() => setWorkoutFullScreen(true)}
      />

      {/* Full-Screen Active Workout Logger */}
      {workoutFullScreen && store.activeWorkoutSession && (
        <ActiveWorkoutView
          session={store.activeWorkoutSession}
          store={store}
          onMinimize={() => setWorkoutFullScreen(false)}
          onFinished={() => setWorkoutFullScreen(false)}
        />
      )}

      {/* Quick-Log Bottom Sheet */}
      <QuickLogSheet
        open={quickLogOpen}
        initialView={quickLogView}
        store={store}
        onClose={() => setQuickLogOpen(false)}
        onGoFuelAi={() => {
          setActiveTab('fuel');
          setAutoFocusFuelAi(true);
        }}
        onStartWorkout={async () => {
          await store.startWorkoutSession();
          setActiveTab('train');
          setWorkoutFullScreen(true);
        }}
      />

      {/* Quick Mode Switcher Sheet */}
      {modePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#0A0A0A]/75 backdrop-blur-[2px] animate-fade"
          onClick={() => setModePickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-[16px] border-t border-x border-[#262626] bg-[#121212] px-4 pt-2.5 space-y-3 animate-sheet"
            style={{ paddingBottom: 'calc(22px + var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-[4px] w-9 rounded-full bg-[#333338]" />
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] tracking-widest text-[#5A88B8]">[MODE HARI INI]</span>
              <button
                type="button"
                onClick={() => setModePickerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1A1A1A] text-[#A1A1A1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {QUICK_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={async () => {
                    await store.setAppMode(m.id);
                    setModePickerOpen(false);
                  }}
                  className={`pressable rounded-[10px] border p-3.5 text-left ${
                    store.todayMode === m.id
                      ? 'border-[#5A88B8] bg-[#223E5B]'
                      : 'border-[#262626] bg-[#0A0A0A]'
                  }`}
                >
                  <div className="font-mono text-[12px] font-semibold text-[#EDEDED]">
                    {m.label}
                  </div>
                  <div className="mt-1 text-[11px] text-[#A1A1A1] leading-snug">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* System Toast & Level-Up Overlay */}
      <SystemToast toast={store.toast} onDismiss={store.dismissToast} />
      <LevelUpOverlay
        level={store.levelUpBanner?.level ?? null}
        onDismiss={store.dismissLevelUp}
      />
    </div>
  );
}

export default App;
