import React, { useEffect } from 'react';
import { LockableStepId, PhaseId, WorkflowActivePhase, WorkflowConfig } from '../types';
import { isStepLocked, normalizeWorkflowConfig, PHASE1_STEPS, PHASE2_STEPS } from '../utils/workflow';
import {
  Shield,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  RotateCcw,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  workflow: WorkflowConfig;
  onSaveWorkflow: (next: WorkflowConfig) => Promise<void>;
  onResetWorkflow: () => Promise<void>;
  isSaving: boolean;
  error?: string | null;
}

const STEP_LABELS: Record<LockableStepId, { title: string; subtitle: string }> = {
  survey: {
    title: '1. Questionnaire préliminaire',
    subtitle: 'Questions initiales Phase 1',
  },
  swipe: {
    title: '2. Inspirations Clés (Swipe)',
    subtitle: 'Tri des photos historiques',
  },
  post_swipe_survey: {
    title: '3. Questions secondaires',
    subtitle: 'Questions après inspirations',
  },
  tinder: {
    title: '4. Propositions (Tinder)',
    subtitle: 'Vote sur les croquis & propositions',
  },
  selector: {
    title: '5. Sélectionneur 3D',
    subtitle: 'Assemblage Anneau / Tige / Panneton',
  },
  post_3d_survey: {
    title: '6. Questions & Avis (Post-3D)',
    subtitle: '7 questions de retour après la 3D',
  },
};

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  workflow,
  onSaveWorkflow,
  onResetWorkflow,
  isSaving,
  error,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const wf = normalizeWorkflowConfig(workflow);
  const currentLocks = wf.stepLocks as Record<LockableStepId, boolean>;

  const toggleStepLock = (stepId: LockableStepId) => {
    if (isSaving) return;
    const nextLocked = !isStepLocked(wf, stepId);
    const nextStepLocks: Record<LockableStepId, boolean> = {
      ...currentLocks,
      [stepId]: nextLocked,
    };
    const p1AllLocked = PHASE1_STEPS.every((s) => nextStepLocks[s]);
    const p2AllLocked = PHASE2_STEPS.every((s) => nextStepLocks[s]);

    onSaveWorkflow({
      ...wf,
      phases: {
        phase1: { ...wf.phases.phase1, locked: p1AllLocked },
        phase2: { ...wf.phases.phase2, locked: p2AllLocked },
      },
      stepLocks: nextStepLocks,
    });
  };

  const togglePhaseAll = (phaseId: PhaseId) => {
    if (isSaving) return;
    const steps = phaseId === 'phase1' ? PHASE1_STEPS : PHASE2_STEPS;
    const allLocked = steps.every((s) => isStepLocked(wf, s));
    const targetLock = !allLocked;
    const nextStepLocks: Record<LockableStepId, boolean> = { ...currentLocks };
    for (const s of steps) nextStepLocks[s] = targetLock;

    onSaveWorkflow({
      ...wf,
      phases: {
        ...wf.phases,
        [phaseId]: { ...wf.phases[phaseId], locked: targetLock },
      },
      stepLocks: nextStepLocks,
    });
  };

  const togglePhaseEnabled = (phaseId: PhaseId) => {
    if (isSaving) return;
    onSaveWorkflow({
      ...wf,
      phases: {
        ...wf.phases,
        [phaseId]: { ...wf.phases[phaseId], enabled: !wf.phases[phaseId].enabled },
      },
    });
  };

  const setActivePhase = (activePhase: WorkflowActivePhase) => {
    if (isSaving || wf.activePhase === activePhase) return;
    onSaveWorkflow({ ...wf, activePhase });
  };

  const setDefaultBilan = (defaultBilan: PhaseId) => {
    if (isSaving || wf.defaultBilan === defaultBilan) return;
    onSaveWorkflow({ ...wf, defaultBilan });
  };

  const toggleGuestMode = () => {
    if (isSaving) return;
    onSaveWorkflow({ ...wf, guestModeEnabled: !wf.guestModeEnabled });
  };

  const renderPhaseCard = (phaseId: PhaseId, steps: LockableStepId[]) => {
    const phase = wf.phases[phaseId];
    const allLocked = steps.every((s) => isStepLocked(wf, s));
    const noneLocked = steps.every((s) => !isStepLocked(wf, s));

    return (
      <div className="p-4 rounded-2xl bg-stone-950/75 border border-stone-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-800/80">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-serif font-bold text-stone-100">{phase.label}</h4>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  allLocked
                    ? 'bg-stone-800 text-amber-300 border-stone-700'
                    : noneLocked
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {allLocked ? 'Verrouillée' : noneLocked ? 'Ouverte' : 'Partielle'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => togglePhaseEnabled(phaseId)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                phase.enabled
                  ? 'bg-stone-900 border-stone-700 text-stone-200 hover:bg-stone-800'
                  : 'bg-stone-950 border-stone-800 text-stone-500 hover:text-stone-300'
              }`}
              title="Afficher ou masquer cette phase dans la barre de navigation"
            >
              {phase.enabled ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{phase.enabled ? 'Affichée' : 'Masquée'}</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => togglePhaseAll(phaseId)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                allLocked
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              {allLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{allLocked ? 'Tout déverrouiller' : 'Tout verrouiller'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {steps.map((stepId) => {
            const locked = isStepLocked(wf, stepId);
            const meta = STEP_LABELS[stepId];
            return (
              <div
                key={stepId}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-stone-900/80 border border-stone-800/90"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-100 truncate">{meta.title}</p>
                  <p className="text-[11px] text-stone-400 truncate">{meta.subtitle}</p>
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => toggleStepLock(stepId)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                    locked
                      ? 'bg-stone-950 border-stone-700 text-amber-300 hover:border-emerald-500/50 hover:text-emerald-300'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-amber-500/15 hover:border-amber-500/40 hover:text-amber-300'
                  }`}
                >
                  {locked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Verrouillé</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Ouvert</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-stone-900 border border-amber-500/40 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-serif font-bold text-stone-100 truncate">
                  Panneau Admin — Echo 151
                </h3>
                {isSaving && <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />}
              </div>
              <p className="text-xs text-stone-400 truncate">
                Verrouiller ou déverrouiller chaque partie du form&apos;ss en temps réel
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau admin"
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {renderPhaseCard('phase2', PHASE2_STEPS)}
          {renderPhaseCard('phase1', PHASE1_STEPS)}

          {/* Guest Mode (Demo / Soutenance) */}
          <div className="p-4 rounded-2xl bg-stone-950/75 border border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-serif font-bold text-stone-100">
                  Mode Invité (Démo / Soutenance)
                </h4>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    wf.guestModeEnabled
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-stone-800 text-stone-400 border-stone-700'
                  }`}
                >
                  {wf.guestModeEnabled ? 'Activé' : 'Désactivé'}
                </span>
              </div>
              <p className="text-[11px] text-stone-400 leading-relaxed">
                Permet de se connecter en mode invité depuis l&apos;accueil pour faire une démo
                (ex. soutenance). Les réponses restent locales et n&apos;ont aucun impact sur les
                statistiques ni les exports.
              </p>
            </div>

            <button
              type="button"
              disabled={isSaving}
              onClick={toggleGuestMode}
              className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                wf.guestModeEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-stone-900 hover:border-stone-700 hover:text-stone-300'
                  : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-emerald-500/40 hover:text-emerald-300'
              }`}
            >
              {wf.guestModeEnabled ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Activé</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Désactivé</span>
                </>
              )}
            </button>
          </div>

          {/* Default Navigation Settings */}
          <div className="p-4 rounded-2xl bg-stone-950/75 border border-stone-800 space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-amber-400 font-bold">
              Navigation par défaut
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs text-stone-300 font-medium block">
                  Phase active à la connexion
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-900 border border-stone-800">
                  {(
                    [
                      { id: 'phase1', label: 'Phase 1' },
                      { id: 'phase2', label: 'Phase 2' },
                      { id: 'bilan', label: 'Bilan' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSaving}
                      onClick={() => setActivePhase(opt.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-all disabled:opacity-50 ${
                        wf.activePhase === opt.id
                          ? 'bg-amber-500 text-stone-950 shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-stone-300 font-medium block">
                  Bilan affiché par défaut
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-900 border border-stone-800">
                  {(
                    [
                      { id: 'phase1', label: 'Bilan Phase 1' },
                      { id: 'phase2', label: 'Bilan Phase 2' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSaving}
                      onClick={() => setDefaultBilan(opt.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-all disabled:opacity-50 ${
                        wf.defaultBilan === opt.id
                          ? 'bg-amber-500 text-stone-950 shadow-sm'
                          : 'text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-800 bg-stone-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          {error ? (
            <div className="flex items-center gap-1.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <span className="text-[11px] font-mono text-stone-500">
              Sauvegardé dans data/workflow-overrides.json
            </span>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onResetWorkflow}
              className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Réinitialiser par défaut</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer transition-colors"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
