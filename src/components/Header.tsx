import React, { useState, useRef, useEffect } from 'react';
import { AppStep, SaveStatus, UserAuth, WorkflowConfig } from '../types';
import { isStepLocked } from '../utils/workflow';
import {
  LogOut,
  CheckCircle2,
  ChevronDown,
  Layers,
  Box,
  BarChart3,
  FileText,
  Lock,
  Sparkles,
  Loader2,
  Check,
  WifiOff,
  RefreshCw,
  MessageSquare,
  Shield,
  Eye,
} from 'lucide-react';

interface HeaderProps {
  user: UserAuth | null;
  onLogout: () => void;
  activeStep: AppStep;
  onNavigate: (step: AppStep) => void;
  workflow: WorkflowConfig;
  surveyProgress: number;
  swipeProgress: number;
  postSwipeProgress: number;
  tinderDone: boolean;
  buildsCount: number;
  post3dProgress?: number;
  saveStatus?: SaveStatus;
  saveError?: string | null;
  onRetrySave?: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

interface StepItem {
  id: AppStep;
  num: string;
  desktopLabel: string;
  fullName: string;
  shortName: string;
  icon: React.ComponentType<{ className?: string }>;
  isDone: boolean;
  locked: boolean;
  phaseLabel: string;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  onLogout,
  activeStep,
  onNavigate,
  workflow,
  surveyProgress,
  swipeProgress,
  postSwipeProgress,
  tinderDone,
  buildsCount,
  post3dProgress = 0,
  saveStatus = 'idle',
  saveError,
  onRetrySave,
  isAdmin = false,
  onOpenAdmin,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const p1 = workflow.phases.phase1;
  const p2 = workflow.phases.phase2;

  const phase1Steps: StepItem[] = p1.enabled
    ? [
        {
          id: 'survey',
          num: '1',
          desktopLabel: '1. Sondage',
          fullName: '1. Questionnaire préliminaire',
          shortName: 'Sondage',
          icon: FileText,
          isDone: surveyProgress === 100,
          locked: isStepLocked(workflow, 'survey'),
          phaseLabel: p1.label,
        },
        {
          id: 'swipe',
          num: '2',
          desktopLabel: '2. Inspirations',
          fullName: '2. Inspirations Clés',
          shortName: 'Inspirations',
          icon: Layers,
          isDone: swipeProgress === 100,
          locked: isStepLocked(workflow, 'swipe'),
          phaseLabel: p1.label,
        },
        {
          id: 'post_swipe_survey',
          num: '3',
          desktopLabel: '3. Questions',
          fullName: '3. Questions secondaires',
          shortName: 'Questions',
          icon: Sparkles,
          isDone: postSwipeProgress === 100,
          locked: isStepLocked(workflow, 'post_swipe_survey'),
          phaseLabel: p1.label,
        },
      ]
    : [];

  const phase2Steps: StepItem[] = p2.enabled
    ? [
        {
          id: 'tinder',
          num: p1.enabled ? '4' : '1',
          desktopLabel: p1.enabled ? '4. Propositions' : '1. Propositions',
          fullName: `${p1.enabled ? '4' : '1'}. Propositions (Tinder)`,
          shortName: 'Propositions',
          icon: Layers,
          isDone: tinderDone,
          locked: isStepLocked(workflow, 'tinder'),
          phaseLabel: p2.label,
        },
        {
          id: 'selector',
          num: p1.enabled ? '5' : '2',
          desktopLabel: p1.enabled ? '5. 3D' : '2. Sélectionneur 3D',
          fullName: `${p1.enabled ? '5' : '2'}. Sélectionneur 3D`,
          shortName: '3D',
          icon: Box,
          isDone: buildsCount > 0,
          locked: isStepLocked(workflow, 'selector'),
          phaseLabel: p2.label,
        },
        {
          id: 'post_3d_survey',
          num: p1.enabled ? '6' : '3',
          desktopLabel: p1.enabled ? '6. Avis' : '3. Questions',
          fullName: `${p1.enabled ? '6' : '3'}. Questions & Avis`,
          shortName: 'Avis',
          icon: MessageSquare,
          isDone: post3dProgress === 100,
          locked: isStepLocked(workflow, 'post_3d_survey'),
          phaseLabel: p2.label,
        },
      ]
    : [];

  const p1AllLocked = phase1Steps.length > 0 && phase1Steps.every((s) => s.locked);
  const p1AnyLocked = phase1Steps.some((s) => s.locked);
  const p2AllLocked = phase2Steps.length > 0 && phase2Steps.every((s) => s.locked);
  const p2AnyLocked = phase2Steps.some((s) => s.locked);

  const isBilanActive = activeStep === 'stats_vote' || activeStep === 'stats_survey';
  const defaultBilanStep: AppStep =
    workflow.defaultBilan === 'phase1' ? 'stats_survey' : 'stats_vote';

  const allNavSteps = [...phase1Steps, ...phase2Steps];
  const currentStepInfo = isBilanActive
    ? { num: '★', shortName: 'Bilan' }
    : allNavSteps.find((s) => s.id === activeStep) ||
      phase2Steps[0] ||
      phase1Steps[0] || { num: '★', shortName: 'Bilan' };

  const handleStepClick = (step: StepItem) => {
    if (step.locked) return;
    onNavigate(step.id);
    setIsMenuOpen(false);
  };

  const handleBilanClick = () => {
    if (!isBilanActive) {
      onNavigate(defaultBilanStep);
    }
    setIsMenuOpen(false);
  };

  const renderDesktopStepButton = (step: StepItem) => {
    const Icon = step.icon;
    const isActive = activeStep === step.id;
    return (
      <button
        key={step.id}
        type="button"
        disabled={step.locked}
        onClick={() => handleStepClick(step)}
        title={
          step.locked
            ? `${step.phaseLabel} clôturée et verrouillée`
            : step.fullName
        }
        className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-[11px] lg:text-xs font-semibold transition-all whitespace-nowrap ${
          step.locked
            ? 'text-stone-500 opacity-60 cursor-not-allowed'
            : isActive
              ? 'bg-amber-500 text-stone-950 shadow-sm cursor-pointer'
              : 'text-stone-300 hover:text-stone-100 hover:bg-stone-800/70 cursor-pointer'
        }`}
      >
        {step.locked ? (
          <Lock className="w-3 h-3 text-stone-500 shrink-0" />
        ) : (
          <Icon className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{step.desktopLabel}</span>
        {!step.locked && step.isDone && !isActive && (
          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
        )}
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-30 bg-stone-950/80 backdrop-blur-md border-b border-stone-800/80 px-2.5 sm:px-6 py-1.5 sm:py-2.5 transition-all">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-amber-500/20 to-amber-950/80 flex items-center justify-center shadow-md shadow-amber-950/40 border border-amber-500/40 p-0.5 sm:p-1">
            <img
              src="/AM_TRADS_Arrondi.svg"
              alt="AM"
              className="w-full h-full object-contain drop-shadow"
            />
          </div>
          <div>
            <div className="hidden sm:block leading-none">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400 font-mono">
                Clun'ss 225
              </span>
            </div>
            <h1 className="text-xs sm:text-base font-bold tracking-tight text-stone-100 font-serif leading-tight">
              Clé d'Ex
            </h1>
          </div>
        </div>

        {/* Desktop navigation: Phase 1 + Phase 2 + single Bilan tab */}
        {user && (
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 bg-stone-900/70 p-1 rounded-xl border border-stone-800/80 overflow-x-auto">
            {phase1Steps.map(renderDesktopStepButton)}

            {phase1Steps.length > 0 && phase2Steps.length > 0 && (
              <div className="w-px h-4 bg-stone-800 mx-1 shrink-0" aria-hidden="true" />
            )}

            {phase2Steps.map(renderDesktopStepButton)}

            {(phase1Steps.length > 0 || phase2Steps.length > 0) && (
              <div className="w-px h-4 bg-stone-800 mx-1 shrink-0" aria-hidden="true" />
            )}

            <button
              type="button"
              onClick={handleBilanClick}
              className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg text-[11px] lg:text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                isBilanActive
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-300 hover:text-stone-100 hover:bg-stone-800/70'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Bilan</span>
            </button>
          </nav>
        )}

        {/* Mobile dropdown */}
        {user && (
          <div className="relative md:hidden" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-stone-900/80 border border-stone-800 text-stone-200 text-[11px] font-medium cursor-pointer"
            >
              <span className="w-4 h-4 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-[10px] font-mono font-bold">
                {currentStepInfo.num}
              </span>
              <span className="font-semibold">{currentStepInfo.shortName}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-stone-400 transition-transform ${
                  isMenuOpen ? 'rotate-180 text-amber-400' : ''
                }`}
              />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 mt-2 w-68 rounded-xl bg-stone-900/95 backdrop-blur-xl border border-stone-800 shadow-2xl p-2 z-50 space-y-2">
                {/* Phase 1 section */}
                {phase1Steps.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] uppercase font-mono tracking-wider text-stone-400 flex items-center justify-between">
                      <span>{p1.label}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded border ${
                          p1AllLocked
                            ? 'bg-stone-800 text-stone-400 border-stone-700'
                            : p1AnyLocked
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {p1AllLocked ? 'Verrouillée' : p1AnyLocked ? 'Partielle' : 'En cours'}
                      </span>
                    </div>
                    <div className="space-y-0.5 mt-1">
                      {phase1Steps.map((step) => {
                        const Icon = step.icon;
                        const isActive = activeStep === step.id;
                        return (
                          <button
                            key={step.id}
                            type="button"
                            disabled={step.locked}
                            onClick={() => handleStepClick(step)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                              step.locked
                                ? 'text-stone-500 bg-stone-950/40 opacity-70 cursor-not-allowed'
                                : isActive
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 cursor-pointer'
                                  : 'text-stone-200 hover:bg-stone-800/70 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              {step.locked ? (
                                <Lock className="w-3 h-3 text-stone-500 shrink-0" />
                              ) : (
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">{step.fullName}</span>
                            </span>
                            {step.locked ? (
                              <span className="text-[9px] font-mono text-stone-500 shrink-0 ml-1">
                                Clôturé
                              </span>
                            ) : (
                              step.isDone && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Phase 2 section */}
                {phase2Steps.length > 0 && (
                  <div className={phase1Steps.length > 0 ? 'pt-1.5 border-t border-stone-800' : ''}>
                    <div className="px-2 py-1 text-[10px] uppercase font-mono tracking-wider text-amber-400/90 flex items-center justify-between">
                      <span>{p2.label}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded border ${
                          p2AllLocked
                            ? 'bg-stone-800 text-stone-400 border-stone-700'
                            : p2AnyLocked
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {p2AllLocked ? 'Verrouillée' : p2AnyLocked ? 'Partielle' : 'En cours'}
                      </span>
                    </div>
                    <div className="space-y-1 mt-0.5">
                      {phase2Steps.map((step) => {
                        const Icon = step.icon;
                        const isActive = activeStep === step.id;
                        return (
                          <button
                            key={step.id}
                            type="button"
                            disabled={step.locked}
                            onClick={() => handleStepClick(step)}
                            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-all ${
                              step.locked
                                ? 'text-stone-500 bg-stone-950/40 opacity-70 cursor-not-allowed'
                                : isActive
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 cursor-pointer'
                                  : 'text-stone-200 hover:bg-stone-800/70 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              {step.locked ? (
                                <Lock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                              ) : (
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">{step.fullName}</span>
                            </span>
                            {step.locked ? (
                              <span className="text-[9px] font-mono text-stone-500 shrink-0 ml-1">
                                Clôturé
                              </span>
                            ) : (
                              step.isDone && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Single Bilan button */}
                <div className="pt-1.5 border-t border-stone-800">
                  <button
                    type="button"
                    onClick={handleBilanClick}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      isBilanActive
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'text-stone-200 hover:bg-stone-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Bilan & Résultats</span>
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* User badge + Save status */}
        {user && (
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {saveStatus === 'saving' && (
              <div
                title="Enregistrement en cours..."
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-mono"
              >
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                <span className="hidden sm:inline">Sauvegarde...</span>
              </div>
            )}
            {saveStatus === 'saved' && (
              <div
                title="Votes enregistrés"
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono"
              >
                <Check className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Enregistré</span>
              </div>
            )}
            {saveStatus === 'error' && (
              <button
                type="button"
                onClick={onRetrySave}
                title={saveError || 'Erreur de sauvegarde — Cliquer pour réessayer'}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-mono cursor-pointer transition-colors"
              >
                <WifiOff className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Hors-ligne • Réessayer</span>
                <RefreshCw className="w-3 h-3 sm:hidden shrink-0" />
              </button>
            )}

            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title="Panneau d'administration (Echo 151)"
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-300 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            {user.isGuest ? (
              <div
                title="Mode démonstration — aucun impact statistique"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 text-xs font-semibold"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Mode Invité</span>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-900/70 border border-stone-800/80 text-xs">
                <span className="font-semibold text-stone-200 max-w-[100px] truncate">{user.buque}</span>
                <span className="text-amber-400 font-mono font-bold">{user.famss}</span>
              </div>
            )}
            <button
              type="button"
              onClick={onLogout}
              title="Changer de Buque / Fam'ss"
              aria-label="Déconnexion"
              className="p-1.5 sm:p-2 rounded-lg bg-stone-900/70 hover:bg-stone-800 border border-stone-800/80 text-stone-400 hover:text-stone-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
