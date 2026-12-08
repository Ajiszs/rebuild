import React from 'react';
import { Activity, Dumbbell, Flame, Plus, Target } from 'lucide-react';
import type { WorkoutSession } from '../types/domain';

export type TabId = 'today' | 'fuel' | 'train' | 'status';

export const BottomNav: React.FC<{
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenQuickLog: () => void;
  activeWorkout: WorkoutSession | null;
  onResumeWorkout: () => void;
}> = ({ activeTab, onSelectTab, onOpenQuickLog, activeWorkout, onResumeWorkout }) => {
  const renderTab = (tab: TabId, label: string, Icon: typeof Target) => {
    const isActive = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => onSelectTab(tab)}
        className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10.5px] transition-system ${
          isActive ? 'text-[#EDEDED]' : 'text-[#6B6B6B]'
        }`}
      >
        <span
          className={`absolute top-0 h-[2px] w-6 rounded-full transition-system ${
            isActive ? 'bg-[#5A88B8] opacity-100' : 'bg-transparent opacity-0'
          }`}
        />
        <Icon className="h-[20px] w-[20px]" strokeWidth={isActive ? 2.15 : 1.65} />
        <span className={isActive ? 'font-semibold tracking-tight' : 'font-normal'}>{label}</span>
      </button>
    );
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40">
      {/* Mini-bar if workout is active and user switched tabs */}
      {activeWorkout && (
        <div className="mx-auto max-w-md px-4 pb-2">
          <button
            type="button"
            onClick={onResumeWorkout}
            className="pressable flex w-full items-center justify-between rounded-[10px] border border-[#5A88B8]/60 bg-[#223E5B] px-3.5 py-2.5 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-full bg-[#5A88B8] animate-pulse shrink-0" />
              <span className="font-mono text-[11px] font-medium text-[#EDEDED] truncate">
                [WORKOUT] {activeWorkout.dayKey.toUpperCase()} · {activeWorkout.sets.length} set
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#EDEDED] shrink-0 ml-2">
              LANJUT →
            </span>
          </button>
        </div>
      )}

      <nav
        className="border-t border-[#222225] bg-[#0A0A0A]/88 backdrop-blur-xl"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="mx-auto flex max-w-md items-center justify-between px-2 h-[62px]">
          {renderTab('today', 'Today', Target)}
          {renderTab('fuel', 'Fuel', Flame)}

          {/* Elevated Tactile Center (+) Quick-log button */}
          <div className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickLog}
              aria-label="Quick log"
              className="btn-primary -mt-3.5 flex h-[48px] w-[54px] items-center justify-center rounded-[12px]"
            >
              <Plus className="h-[22px] w-[22px]" strokeWidth={2.4} />
            </button>
          </div>

          {renderTab('train', 'Train', Dumbbell)}
          {renderTab('status', 'Status', Activity)}
        </div>
      </nav>
    </div>
  );
};
