import { LockableStepId, UserAuth, WorkflowConfig } from '../types';

export const PHASE1_STEPS: LockableStepId[] = ['survey', 'swipe', 'post_swipe_survey'];
export const PHASE2_STEPS: LockableStepId[] = ['tinder', 'selector', 'post_3d_survey'];

export const DEFAULT_WORKFLOW: WorkflowConfig = {
  activePhase: 'phase2',
  phases: {
    phase1: {
      label: 'Phase 1 — Sondage initial',
      enabled: true,
      locked: true,
    },
    phase2: {
      label: 'Phase 2 — Premier Vote',
      enabled: true,
      locked: false,
    },
  },
  defaultBilan: 'phase2',
  stepLocks: {
    survey: true,
    swipe: true,
    post_swipe_survey: true,
    tinder: false,
    selector: false,
    post_3d_survey: false,
  },
  guestModeEnabled: false,
};

export function isAdminUser(user: UserAuth | null | undefined): boolean {
  if (!user || user.isGuest) return false;
  const normBuque = (user.buque || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  const normFamss = (user.famss || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  return normBuque === 'echo' && normFamss === '151';
}

export function normalizeWorkflowConfig(raw?: Partial<WorkflowConfig> | null): WorkflowConfig {
  const p1 = raw?.phases?.phase1 || DEFAULT_WORKFLOW.phases.phase1;
  const p2 = raw?.phases?.phase2 || DEFAULT_WORKFLOW.phases.phase2;
  const rawLocks = raw?.stepLocks || {};

  const p1Locked = Boolean(p1.locked);
  const p2Locked = Boolean(p2.locked);

  const stepLocks: Record<LockableStepId, boolean> = {
    survey: typeof rawLocks.survey === 'boolean' ? rawLocks.survey : p1Locked,
    swipe: typeof rawLocks.swipe === 'boolean' ? rawLocks.swipe : p1Locked,
    post_swipe_survey:
      typeof rawLocks.post_swipe_survey === 'boolean' ? rawLocks.post_swipe_survey : p1Locked,
    tinder: typeof rawLocks.tinder === 'boolean' ? rawLocks.tinder : p2Locked,
    selector: typeof rawLocks.selector === 'boolean' ? rawLocks.selector : p2Locked,
    post_3d_survey:
      typeof rawLocks.post_3d_survey === 'boolean' ? rawLocks.post_3d_survey : p2Locked,
  };

  return {
    activePhase: raw?.activePhase || DEFAULT_WORKFLOW.activePhase,
    phases: {
      phase1: {
        label: p1.label || DEFAULT_WORKFLOW.phases.phase1.label,
        enabled: typeof p1.enabled === 'boolean' ? p1.enabled : true,
        locked: p1Locked,
      },
      phase2: {
        label: p2.label || DEFAULT_WORKFLOW.phases.phase2.label,
        enabled: typeof p2.enabled === 'boolean' ? p2.enabled : true,
        locked: p2Locked,
      },
    },
    defaultBilan: raw?.defaultBilan || DEFAULT_WORKFLOW.defaultBilan,
    stepLocks,
    guestModeEnabled: Boolean(raw?.guestModeEnabled),
  };
}

export function isStepLocked(workflow: WorkflowConfig, step: LockableStepId): boolean {
  if (PHASE1_STEPS.includes(step)) {
    return Boolean(workflow.phases.phase1.locked || workflow.stepLocks?.[step]);
  }
  return Boolean(workflow.phases.phase2.locked || workflow.stepLocks?.[step]);
}
