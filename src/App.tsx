import { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useRebuildData } from './hooks/useRebuildData';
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
import {
  applyThemeToDocument,
  loadAccentId,
  loadThemeMode,
  type AccentId,
  type ThemeMode,
} from './domain/theme';
import type { AppMode } from './types/domain';

const QUICK_MODES: { id: AppMode; label: string; desc: string }[] = [
  { id: 'normal', label: 'Normal', desc: 'Target harian & latihan penuh' },
  { id: 'ujian', label: 'Ujian', desc: 'Target latihan turun ke 2×, beban disesuaikan' },
  { id: 'sakit', label: 'Sakit', desc: 'Fokus pulih, tidak dihitung gagal' },
  { id: 'libur', label: 'Libur', desc: 'Target lebih santai saat pulang/libur' },
];

export function App() {
  const store = useRebuildData();
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [accentId, setAccentId] = useState<AccentId>(() => loadAccentId());

  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickLogView, setQuickLogView] = useState<QuickLogView>('menu');
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const [workoutFullScreen, setWorkoutFullScreen] = useState(false);
  const [autoFocusFuelAi, setAutoFocusFuelAi] = useState(false);
  const [openStatusSettings, setOpenStatusSettings] = useState(false);
  const [modePickerOpen, setModePickerOpen] = useState(false);

  useEffect(() => {
    applyThemeToDocument(themeMode, accentId);
  }, [themeMode, accentId]);

  if (!store.ready || !store.profile) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center text-[14px] font-bold"
        style={{ backgroundColor: 'var(--bg)', color: 'var(--text-3)' }}
      >
        Memuat REBUILD…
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
      <div
        className="min-h-dvh"
        style={{ backgroundColor: 'var(--bg)', color: 'var(--text-1)' }}
      >
        <PwaUpdateBanner />

        <main
          className="mx-auto max-w-md"
          style={{
            paddingBottom: store.activeWorkoutSession
              ? 'calc(132px + var(--safe-bottom))'
              : 'calc(88px + var(--safe-bottom))',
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
                  onOpenModePicker={() => setModePickerOpen(true)}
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
                  themeMode={themeMode}
                  accentId={accentId}
                  onChangeTheme={setThemeMode}
                  onChangeAccent={setAccentId}
                  openSettingsDirectly={openStatusSettings}
                  onClearSettingsFlag={() => setOpenStatusSettings(false)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Floating Modern Athletic Bottom Navigation */}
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

        {/* Draggable Quick-Log Bottom Sheet (with Weight Ruler!) */}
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
          title="Mode Hari Ini"
        >
          <div className="grid grid-cols-2 gap-2.5">
            {QUICK_MODES.map((m) => {
              const active = store.todayMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={async () => {
                    await store.setAppMode(m.id);
                    setModePickerOpen(false);
                  }}
                  className="pressable rounded-[16px] p-4 text-left"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--inset)',
                    color: active ? '#FFFFFF' : 'var(--text-1)',
                    border: active ? '1px solid transparent' : '1px solid var(--border)',
                  }}
                >
                  <div className="text-[15px] font-extrabold">{m.label}</div>
                  <div
                    className="mt-1 text-[12px] leading-snug"
                    style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }}
                  >
                    {m.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </SpringSheet>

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
