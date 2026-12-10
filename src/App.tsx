import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useRebuildData } from './hooks/useRebuildData';
import { HudBar } from './components/HudBar';
import { BottomNav, type TabId } from './components/BottomNav';
import { QuickLogSheet, type QuickLogView } from './components/QuickLogSheet';
import { SportActivitySheet } from './components/SportActivitySheet';
import { LevelUpOverlay, SystemToast } from './components/SystemOverlays';
import { Onboarding } from './components/Onboarding';
import { TodayScreen } from './screens/TodayScreen';
import { FuelScreen } from './screens/FuelScreen';
import { TrainScreen } from './screens/TrainScreen';
import { StatusScreen } from './screens/StatusScreen';
import { ActiveWorkoutView } from './components/ActiveWorkoutView';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SpringSheet } from './components/MotionPrimitives';
import type { AppMode } from './types/domain';

const QUICK_MODES: { id: AppMode; label: string; desc: string }[] = [
  { id: 'normal', label: 'NORMAL', desc: 'Target harian & latihan penuh' },
  { id: 'ujian', label: 'UJIAN', desc: 'Target latihan turun ke 2×, beban disesuaikan' },
  { id: 'sakit', label: 'SAKIT', desc: 'Fokus pulih, tidak dihitung gagal' },
  { id: 'libur', label: 'LIBUR', desc: 'Target lebih santai saat pulang/libur' },
];

export function App() {
  const store = useRebuildData();
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogView, setQuickLogView] = useState<QuickLogView>('menu');
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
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
      <MotionConfig reducedMotion="user">
        <Onboarding store={store} />
        <SystemToast toast={store.toast} onDismiss={store.dismissToast} />
      </MotionConfig>
    );
  }

  const openQuickLog = (view: QuickLogView = 'menu') => {
    setQuickLogView(view);
    setQuickLogOpen(true);
  };

  return (
    <MotionConfig reducedMotion="user">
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
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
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
                  onOpenSport={() => setSportSheetOpen(true)}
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
                  onOpenSport={() => setSportSheetOpen(true)}
                />
              )}

              {activeTab === 'status' && (
                <StatusScreen
                  store={store}
                  openSettingsDirectly={openStatusSettings}
                  onClearSettingsFlag={() => setOpenStatusSettings(false)}
                />
              )}
            </motion.div>
          </AnimatePresence>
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

        {/* Draggable Quick-Log Bottom Sheet */}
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
          onOpenSport={() => setSportSheetOpen(true)}
        />

        {/* Draggable Multi-Sport Activity Sheet */}
        <SportActivitySheet
          open={sportSheetOpen}
          store={store}
          onClose={() => setSportSheetOpen(false)}
        />

        {/* Draggable Quick Mode Switcher Sheet */}
        <SpringSheet
          open={modePickerOpen}
          onClose={() => setModePickerOpen(false)}
          title="[MODE HARI INI]"
        >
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
        </SpringSheet>

        {/* System Toast & Level-Up Overlay */}
        <SystemToast toast={store.toast} onDismiss={store.dismissToast} />
        <LevelUpOverlay
          level={store.levelUpBanner?.level ?? null}
          onDismiss={store.dismissLevelUp}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
