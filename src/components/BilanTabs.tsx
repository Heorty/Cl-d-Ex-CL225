import React from 'react';
import { AppStep, WorkflowConfig } from '../types';
import { BarChart3, Lock, FileText } from 'lucide-react';

interface BilanTabsProps {
  activeBilan: 'stats_vote' | 'stats_survey';
  onSelect: (step: AppStep) => void;
  workflow: WorkflowConfig;
  phase2Voters?: number;
  phase1Voters?: number;
}

export const BilanTabs: React.FC<BilanTabsProps> = ({
  activeBilan,
  onSelect,
  workflow,
  phase2Voters,
  phase1Voters,
}) => {
  const p1 = workflow.phases.phase1;
  const p2 = workflow.phases.phase2;

  if (!p1.enabled && !p2.enabled) return null;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-5">
      <div
        className={`grid grid-cols-1 ${
          p1.enabled && p2.enabled ? 'sm:grid-cols-2' : ''
        } gap-2.5 p-1.5 rounded-2xl bg-stone-900/75 border border-stone-800/90 backdrop-blur-md`}
      >
        {p2.enabled && (
          <button
            type="button"
            onClick={() => onSelect('stats_vote')}
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-left transition-all cursor-pointer ${
              activeBilan === 'stats_vote'
                ? 'bg-amber-500 text-stone-950 shadow-lg shadow-amber-950/30'
                : 'text-stone-300 hover:bg-stone-800/70 hover:text-stone-100'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeBilan === 'stats_vote'
                    ? 'bg-stone-950/15 text-stone-950'
                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold font-serif truncate">
                  Bilan {p2.label}
                </div>
                <div
                  className={`text-[11px] font-mono ${
                    activeBilan === 'stats_vote' ? 'text-stone-900/80' : 'text-stone-400'
                  }`}
                >
                  Propositions Tinder & Sélectionneur 3D
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeBilan === 'stats_vote'
                    ? 'bg-stone-950/15 text-stone-950'
                    : p2.locked
                      ? 'bg-stone-800 text-stone-300 border border-stone-700'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {p2.locked && <Lock className="w-2.5 h-2.5" />}
                {p2.locked ? 'Clôturé' : 'En cours'}
                {typeof phase2Voters === 'number' ? ` • ${phase2Voters}` : ''}
              </span>
            </div>
          </button>
        )}

        {p1.enabled && (
          <button
            type="button"
            onClick={() => onSelect('stats_survey')}
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-left transition-all cursor-pointer ${
              activeBilan === 'stats_survey'
                ? 'bg-amber-500 text-stone-950 shadow-lg shadow-amber-950/30'
                : 'text-stone-300 hover:bg-stone-800/70 hover:text-stone-100'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  activeBilan === 'stats_survey'
                    ? 'bg-stone-950/15 text-stone-950'
                    : 'bg-stone-800 text-stone-300 border border-stone-700'
                }`}
              >
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold font-serif truncate">
                  Bilan {p1.label}
                </div>
                <div
                  className={`text-[11px] font-mono ${
                    activeBilan === 'stats_survey' ? 'text-stone-900/80' : 'text-stone-400'
                  }`}
                >
                  Consultation & Inspirations historiques
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  activeBilan === 'stats_survey'
                    ? 'bg-stone-950/15 text-stone-950'
                    : p1.locked
                      ? 'bg-stone-800 text-stone-300 border border-stone-700'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {p1.locked && <Lock className="w-2.5 h-2.5" />}
                {p1.locked ? 'Clôturé' : 'En cours'}
                {typeof phase1Voters === 'number' ? ` • ${phase1Voters}` : ''}
              </span>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
