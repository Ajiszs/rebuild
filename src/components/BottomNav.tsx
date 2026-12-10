import React from 'react';
import { BarChart3, Dumbbell, Flame, Home, Plus } from 'lucide-react';
import type { WorkoutSession } from '../types/domain';

export type TabId = 'today' | 'fuel' | 'train' | 'status';

export const BottomNav: React.FC<{
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenQuickLog: () => void;
  activeWorkout: WorkoutSession | null;
  onResumeWorkout: () => void;
}> = ({ activeTab, onSelectTab, onOpenQuickLog, activeWorkout, onResumeWorkout }) => {
  const renderTab = (tab: TabId, label: string, Icon: typeof Home) => {
    const isActive = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => onSelectTab(tab)}
        className="pressable relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px]"
        style={{ color: isActive ? 'var(--accent)' : 'var(--text-3)' }}
      >
        <Icon className="h-[21px] w-[21px]" strokeWidth={isActive ? 2.4 : 1.8} />
        <span className={isActive ? 'font-bold' : 'font-medium'}>{label}</span>
      </button>
    );
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40">
      {/* Mini-bar if workout is active and user switched tabs */}
      {activeWorkout && (
        <div className="mx-auto max-w-md px-4 pb-2.5">
          <button
            type="button"
            onClick={onResumeWorkout}
            className="pressable flex w-full items-center justify-between rounded-[16px] px-4 py-3 text-left text-white shadow-lg"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse shrink-0" />
              <span className="text-[13px] font-bold truncate">
                Workout {activeWorkout.dayKey.toUpperCase()} berjalan · {activeWorkout.sets.length} set
              </span>
            </div>
            <span className="text-[12px] font-extrabold shrink-0 ml-2">Lanjut →</span>
          </button>
        </div>
      )}

      <nav
        className="backdrop-blur-xl"
        style={{
          backgroundColor: 'var(--nav-bg)',
          borderTop: '1px solid var(--border)',
          paddingBottom: 'var(--safe-bottom)',
        }}
      >
        <div className="mx-auto flex max-w-md items-center justify-between px-3 h-[66px]">
          {renderTab('today', 'Today', Home)}
          {renderTab('fuel', 'Fuel', Flame)}

          {/* Signature Round Athletic Center (+) Button */}
          <div className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickLog}
              aria-label="Catat cepat"
              className="pressable -mt-5 flex h-[54px] w-[54px] items-center justify-center rounded-full text-white shadow-lg"
              style={{
                backgroundColor: 'var(--accent)',
                boxShadow: '0 8px 22px -4px var(--accent)',
              }}
            >
              <Plus className="h-6 w-6" strokeWidth={2.8} />
            </button>
          </div>

          {renderTab('train', 'Train', Dumbbell)}
          {renderTab('status', 'Status', BarChart3)}
        </div>
      </nav>
    </div>
  );
};
