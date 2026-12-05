import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  AppStep,
  BuildDraft,
  UserAuth,
  SurveyConfig,
  CatalogData,
  SaveStatus,
  SwipeVote,
  SuperlikeDetails,
  SuperlikeNote,
  SavedBuild,
  Phase1Stats,
  Phase2Stats,
  WorkflowConfig,
} from './types';
import { normalizeUserSeed, shuffleDeterministic } from './utils/shuffle';
import {
  DEFAULT_WORKFLOW,
  isAdminUser,
  isStepLocked,
  normalizeWorkflowConfig,
} from './utils/workflow';
import { Header } from './components/Header';
import { AuthModal } from './components/AuthModal';
import { SurveySection } from './components/SurveySection';
import { PhotoSwipeSection } from './components/PhotoSwipeSection';
import { TinderSection } from './components/TinderSection';
import { Selector3DSection } from './components/Selector3DSection';
import { BilanTabs } from './components/BilanTabs';
import { StatsSection } from './components/StatsSection';
import { SummaryAndStats } from './components/SummaryAndStats';
import { AdminPanelModal } from './components/AdminPanelModal';
import { Loader2, Eye } from 'lucide-react';

const LOCAL_STORAGE_KEY = 'cle_dex_225_user';

export default function App() {
  const [user, setUser] = useState<UserAuth | null>(null);
  const [config, setConfig] = useState<SurveyConfig | null>(null);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);

  // Phase 1 user state (editable only if workflow.phases.phase1.locked === false)
  const [phase1Answers, setPhase1Answers] = useState<Record<string, string | string[]>>({});
  const [phase1Swipes, setPhase1Swipes] = useState<Record<string, SwipeVote>>({});
  const [phase1Notes, setPhase1Notes] = useState<Record<string, SuperlikeDetails>>({});
  const [phase1UpdatedAt, setPhase1UpdatedAt] = useState<string | null>(null);

  // Phase 2 user state (editable only if workflow.phases.phase2.locked === false)
  const [voteSwipes, setVoteSwipes] = useState<Record<string, SwipeVote>>({});
  const [voteNotes, setVoteNotes] = useState<Record<string, SuperlikeNote>>({});
  const [builds, setBuilds] = useState<SavedBuild[]>([]);
  const [voteAnswers, setVoteAnswers] = useState<Record<string, string | string[]>>({});

  // Global stats (separated per phase)
  const [phase1Stats, setPhase1Stats] = useState<Phase1Stats | null>(null);
  const [phase2Stats, setPhase2Stats] = useState<Phase2Stats | null>(null);

  const [activeStep, setActiveStep] = useState<AppStep>('tinder');
  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [selectorDraft, setSelectorDraft] = useState<BuildDraft | null>(null);

  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const preloadedPropImgsRef = useRef<HTMLImageElement[]>([]);
  const catalogRef = useRef<CatalogData | null>(null);
  const configRef = useRef<SurveyConfig | null>(null);

  const pendingPhase1Ref = useRef<{
    user: UserAuth;
    answers: Record<string, string | string[]>;
    swipes: Record<string, SwipeVote>;
    notes: Record<string, SuperlikeDetails>;
  } | null>(null);
  const isFlushingPhase1Ref = useRef(false);

  const pendingPhase2Ref = useRef<{
    user: UserAuth;
    voteSwipes: Record<string, SwipeVote>;
    voteNotes: Record<string, SuperlikeNote>;
    builds: SavedBuild[];
    voteAnswers: Record<string, string | string[]>;
  } | null>(null);
  const isFlushingPhase2Ref = useRef(false);
  const savedTimerRef = useRef<number | null>(null);

  const workflow: WorkflowConfig = useMemo(
    () => normalizeWorkflowConfig(config?.workflow || DEFAULT_WORKFLOW),
    [config]
  );

  const isAdmin = isAdminUser(user);

  const surveyLocked = isStepLocked(workflow, 'survey');
  const swipeLocked = isStepLocked(workflow, 'swipe');
  const postSwipeLocked = isStepLocked(workflow, 'post_swipe_survey');
  const phase1AllLocked = surveyLocked && swipeLocked && postSwipeLocked;

  const tinderLocked = isStepLocked(workflow, 'tinder');
  const selectorLocked = isStepLocked(workflow, 'selector');
  const post3dLocked = isStepLocked(workflow, 'post_3d_survey');
  const phase2AllLocked = tinderLocked && selectorLocked && post3dLocked;

  const fetchConfig = useCallback(async (): Promise<SurveyConfig | null> => {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const data: SurveyConfig = await res.json();
        configRef.current = data;
        setConfig(data);
        return data;
      }
    } catch (err) {
      console.error('Erreur chargement configuration Phase 1:', err);
    }
    return null;
  }, []);

  const fetchCatalog = useCallback(async (): Promise<CatalogData | null> => {
    try {
      const res = await fetch('/api/catalog');
      if (res.ok) {
        const data: CatalogData = await res.json();
        catalogRef.current = data;
        setCatalog(data);
        return data;
      }
    } catch (err) {
      console.error('Erreur chargement catalogue Phase 2:', err);
    }
    return null;
  }, []);

  const fetchPhase1Stats = useCallback(async () => {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        setPhase1Stats(await res.json());
      }
    } catch (err) {
      console.error('Erreur chargement stats Phase 1:', err);
    }
  }, []);

  const fetchPhase2Stats = useCallback(async () => {
    try {
      const res = await fetch('/api/vote-stats');
      if (res.ok) {
        setPhase2Stats(await res.json());
      }
    } catch (err) {
      console.error('Erreur chargement stats Phase 2:', err);
    }
  }, []);

  const scheduleSavedFade = useCallback(() => {
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSaveStatus((curr) => (curr === 'saved' ? 'idle' : curr));
      savedTimerRef.current = null;
    }, 2500);
  }, []);

  const flushPhase1Queue = useCallback(async () => {
    if (isFlushingPhase1Ref.current) return;
    isFlushingPhase1Ref.current = true;
    try {
      while (pendingPhase1Ref.current) {
        const snapshot = pendingPhase1Ref.current;
        pendingPhase1Ref.current = null;
        if (savedTimerRef.current !== null) {
          window.clearTimeout(savedTimerRef.current);
          savedTimerRef.current = null;
        }
        setSaveStatus('saving');
        setSaveError(null);

        try {
          const res = await fetch('/api/response', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              buque: snapshot.user.buque,
              famss: snapshot.user.famss,
              answers: snapshot.answers,
              swipes: snapshot.swipes,
              superlikeNotes: snapshot.notes,
            }),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const result = await res.json();
          setPhase1UpdatedAt(result?.data?.updatedAt || new Date().toISOString());
        } catch (err) {
          if (!pendingPhase1Ref.current) {
            pendingPhase1Ref.current = snapshot;
          }
          setSaveStatus('error');
          setSaveError('Échec de sauvegarde (hors-ligne ou erreur serveur)');
          console.error('Erreur sauvegarde Phase 1:', err);
          return;
        }
      }
      await fetchPhase1Stats();
      setSaveStatus('saved');
      scheduleSavedFade();
    } finally {
      isFlushingPhase1Ref.current = false;
    }
  }, [fetchPhase1Stats, scheduleSavedFade]);

  const flushPhase2Queue = useCallback(async () => {
    if (isFlushingPhase2Ref.current) return;
    isFlushingPhase2Ref.current = true;
    try {
      while (pendingPhase2Ref.current) {
        const snapshot = pendingPhase2Ref.current;
        pendingPhase2Ref.current = null;
        if (savedTimerRef.current !== null) {
          window.clearTimeout(savedTimerRef.current);
          savedTimerRef.current = null;
        }
        setSaveStatus('saving');
        setSaveError(null);

        try {
          const res = await fetch('/api/response', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              buque: snapshot.user.buque,
              famss: snapshot.user.famss,
              voteSwipes: snapshot.voteSwipes,
              voteSuperlikeNotes: snapshot.voteNotes,
              builds: snapshot.builds,
              voteAnswers: snapshot.voteAnswers,
            }),
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
        } catch (err) {
          if (!pendingPhase2Ref.current) {
            pendingPhase2Ref.current = snapshot;
          }
          setSaveStatus('error');
          setSaveError('Échec de sauvegarde (hors-ligne ou erreur serveur)');
          console.error('Erreur sauvegarde Phase 2:', err);
          return;
        }
      }
      await fetchPhase2Stats();
      setSaveStatus('saved');
      scheduleSavedFade();
    } finally {
      isFlushingPhase2Ref.current = false;
    }
  }, [fetchPhase2Stats, scheduleSavedFade]);

  const savePhase1ToServer = useCallback(
    (
      currentUser: UserAuth,
      nextAnswers: Record<string, string | string[]>,
      nextSwipes: Record<string, SwipeVote>,
      nextNotes: Record<string, SuperlikeDetails>
    ) => {
      if (phase1AllLocked || currentUser.isGuest) return;
      pendingPhase1Ref.current = {
        user: currentUser,
        answers: nextAnswers,
        swipes: nextSwipes,
        notes: nextNotes,
      };
      flushPhase1Queue();
    },
    [flushPhase1Queue, phase1AllLocked]
  );

  const savePhase2ToServer = useCallback(
    (
      currentUser: UserAuth,
      nextVoteSwipes: Record<string, SwipeVote>,
      nextVoteNotes: Record<string, SuperlikeNote>,
      nextBuilds: SavedBuild[],
      nextVoteAnswers: Record<string, string | string[]>
    ) => {
      if (phase2AllLocked || currentUser.isGuest) return;
      pendingPhase2Ref.current = {
        user: currentUser,
        voteSwipes: nextVoteSwipes,
        voteNotes: nextVoteNotes,
        builds: nextBuilds,
        voteAnswers: nextVoteAnswers,
      };
      flushPhase2Queue();
    },
    [flushPhase2Queue, phase2AllLocked]
  );

  const handleRetrySave = useCallback(() => {
    if (pendingPhase1Ref.current) flushPhase1Queue();
    if (pendingPhase2Ref.current) flushPhase2Queue();
  }, [flushPhase1Queue, flushPhase2Queue]);

  const resolveInitialStep = useCallback(
    (
      rawWf: WorkflowConfig,
      activeConfig: SurveyConfig | null,
      activeCatalog: CatalogData | null,
      loadedAnswers: Record<string, string | string[]>,
      loadedSwipes: Record<string, SwipeVote>,
      loadedVoteSwipes: Record<string, SwipeVote>,
      loadedBuilds: SavedBuild[],
      loadedVoteAnswers: Record<string, string | string[]>
    ): AppStep => {
      const wf = normalizeWorkflowConfig(rawWf);
      const p1 = wf.phases.phase1;
      const p2 = wf.phases.phase2;

      const sLocked = isStepLocked(wf, 'survey');
      const swLocked = isStepLocked(wf, 'swipe');
      const psLocked = isStepLocked(wf, 'post_swipe_survey');
      const p1AllLocked = sLocked && swLocked && psLocked;

      const tLocked = isStepLocked(wf, 'tinder');
      const selLocked = isStepLocked(wf, 'selector');
      const p3dLocked = isStepLocked(wf, 'post_3d_survey');
      const p2AllLocked = tLocked && selLocked && p3dLocked;

      if (wf.activePhase === 'bilan') {
        if (wf.defaultBilan === 'phase1' && p1.enabled) return 'stats_survey';
        return p2.enabled ? 'stats_vote' : 'stats_survey';
      }

      if (wf.activePhase === 'phase1') {
        if (!p1.enabled || p1AllLocked) {
          return 'stats_survey';
        }
        const hasInitialAnswers = Object.keys(loadedAnswers).some(
          (k) => k.startsWith('pre_') || (!k.startsWith('post_') && !k.endsWith('_autre'))
        );
        const hasSwipes = Object.keys(loadedSwipes).length > 0;
        const hasPostSwipe = Object.keys(loadedAnswers).some((k) => k.startsWith('post_'));

        if (!sLocked && !hasInitialAnswers) return 'survey';
        if (!swLocked && !hasSwipes) return 'swipe';
        if (!psLocked && !hasPostSwipe) return 'post_swipe_survey';
        if (hasPostSwipe && hasSwipes && hasInitialAnswers) return 'stats_survey';
        if (!sLocked) return 'survey';
        if (!swLocked) return 'swipe';
        if (!psLocked) return 'post_swipe_survey';
        return 'stats_survey';
      }

      // Default: 'phase2'
      if (!p2.enabled || p2AllLocked) {
        return p2.enabled ? 'stats_vote' : 'stats_survey';
      }

      const allSwiped = Boolean(
        activeCatalog &&
          activeCatalog.propositions.length > 0 &&
          activeCatalog.propositions.every((p) => Boolean(loadedVoteSwipes[p.id]))
      );

      if (!tLocked && !allSwiped) return 'tinder';
      if (!selLocked && loadedBuilds.length === 0) return 'selector';

      const post3dQuestions = (activeConfig?.questions || []).filter((q) => q.phase === 'post_3d');
      const requiredPost3d = post3dQuestions.filter((q) => q.required);
      const targetQuestions = requiredPost3d.length > 0 ? requiredPost3d : post3dQuestions;
      if (!p3dLocked && targetQuestions.length > 0) {
        const allPost3dDone = targetQuestions.every((q) => {
          const val = loadedVoteAnswers[q.id];
          return Array.isArray(val) ? val.length > 0 : typeof val === 'string' && val.trim().length > 0;
        });
        if (!allPost3dDone) return 'post_3d_survey';
      }

      return 'stats_vote';
    },
    []
  );

  const handleLogin = useCallback(
    async (
      auth: UserAuth,
      loadedCatalog?: CatalogData | null,
      loadedConfig?: SurveyConfig | null
    ) => {
      setIsLoadingAuth(true);
      try {
        const activeConfig = loadedConfig || configRef.current;
        const activeCatalog = loadedCatalog || catalogRef.current;
        const wf: WorkflowConfig = activeConfig?.workflow || DEFAULT_WORKFLOW;

        let loadedAnswers: Record<string, string | string[]> = {};
        let loadedSwipes: Record<string, SwipeVote> = {};
        let loadedNotes: Record<string, SuperlikeDetails> = {};
        let loadedUpdatedAt: string | null = null;
        let loadedVoteSwipes: Record<string, SwipeVote> = {};
        let loadedVoteNotes: Record<string, SuperlikeNote> = {};
        let loadedBuilds: SavedBuild[] = [];
        let loadedVoteAnswers: Record<string, string | string[]> = {};

        if (!auth.isGuest) {
          const res = await fetch(
            `/api/user-response?buque=${encodeURIComponent(auth.buque)}&famss=${encodeURIComponent(auth.famss)}`
          );
          if (res.ok) {
            const json = await res.json();
            if (json.found && json.data) {
              if (json.data.buque) {
                auth = {
                  buque: json.data.buque,
                  famss: json.data.famss || auth.famss,
                };
              }
              loadedAnswers = json.data.answers || {};
              loadedSwipes = json.data.swipes || {};
              loadedNotes = json.data.superlikeNotes || {};
              loadedUpdatedAt = json.data.updatedAt || json.data.submittedAt || null;

              loadedVoteSwipes = json.data.voteSwipes || {};
              loadedVoteNotes = json.data.voteSuperlikeNotes || {};
              loadedBuilds = Array.isArray(json.data.builds) ? json.data.builds : [];
              loadedVoteAnswers = json.data.voteAnswers || {};
            }
          }
        }

        setPhase1Answers(loadedAnswers);
        setPhase1Swipes(loadedSwipes);
        setPhase1Notes(loadedNotes);
        setPhase1UpdatedAt(loadedUpdatedAt);

        setVoteSwipes(loadedVoteSwipes);
        setVoteNotes(loadedVoteNotes);
        setBuilds(loadedBuilds);
        setVoteAnswers(loadedVoteAnswers);

        setActiveStep(
          resolveInitialStep(
            wf,
            activeConfig,
            activeCatalog,
            loadedAnswers,
            loadedSwipes,
            loadedVoteSwipes,
            loadedBuilds,
            loadedVoteAnswers
          )
        );

        setUser(auth);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(auth));
        fetchPhase1Stats();
        fetchPhase2Stats();
      } catch (err) {
        console.error('Erreur connexion:', err);
      } finally {
        setIsLoadingAuth(false);
      }
    },
    [fetchPhase1Stats, fetchPhase2Stats, resolveInitialStep]
  );

  useEffect(() => {
    const init = async () => {
      const [loadedConfig, loadedCatalog] = await Promise.all([
        fetchConfig(),
        fetchCatalog(),
        fetchPhase1Stats(),
        fetchPhase2Stats(),
      ]);

      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        try {
          const parsed: UserAuth = JSON.parse(stored);
          if (parsed.isGuest && !loadedConfig?.workflow?.guestModeEnabled) {
            localStorage.removeItem(LOCAL_STORAGE_KEY);
          } else if (parsed.buque && parsed.famss) {
            await handleLogin(parsed, loadedCatalog, loadedConfig);
          }
        } catch {
          localStorage.removeItem(LOCAL_STORAGE_KEY);
        }
      }
      setIsInitializing(false);
    };

    init();
  }, [fetchConfig, fetchCatalog, fetchPhase1Stats, fetchPhase2Stats, handleLogin]);

  // Auto-flush pending saves when network returns
  useEffect(() => {
    window.addEventListener('online', handleRetrySave);
    return () => window.removeEventListener('online', handleRetrySave);
  }, [handleRetrySave]);

  // Warn before closing tab if a save is pending or failed
  useEffect(() => {
    if (saveStatus !== 'saving' && saveStatus !== 'error') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [saveStatus]);

  // Preload first 6 deterministically shuffled Tinder proposition images
  useEffect(() => {
    if (!catalog?.propositions.length) return;
    const list = user
      ? shuffleDeterministic(
          catalog.propositions,
          normalizeUserSeed(user.buque, user.famss)
        )
      : catalog.propositions;
    preloadedPropImgsRef.current = list.slice(0, 6).map((item) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = item.url;
      img.decode?.().catch(() => {});
      return img;
    });
  }, [catalog, user]);

  // Scroll to top when changing steps
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeStep]);

  const handleNavigate = useCallback(
    (step: AppStep) => {
      const p1 = workflow.phases.phase1;
      const p2 = workflow.phases.phase2;

      if (step === 'survey' || step === 'swipe' || step === 'post_swipe_survey') {
        if (!p1.enabled || isStepLocked(workflow, step)) return;
      }
      if (step === 'tinder' || step === 'selector' || step === 'post_3d_survey') {
        if (!p2.enabled || isStepLocked(workflow, step)) return;
      }
      if (step === 'stats_survey' && !p1.enabled) return;
      if (step === 'stats_vote' && !p2.enabled) return;

      setActiveStep(step);
    },
    [workflow]
  );

  const navigatePhase1Next = useCallback(
    (preferred: Array<'survey' | 'swipe' | 'post_swipe_survey'>) => {
      for (const s of preferred) {
        if (workflow.phases.phase1.enabled && !isStepLocked(workflow, s)) {
          setActiveStep(s);
          return;
        }
      }
      setActiveStep('stats_survey');
    },
    [workflow]
  );

  const navigatePhase2Next = useCallback(
    (preferred: Array<'tinder' | 'selector' | 'post_3d_survey'>) => {
      for (const s of preferred) {
        if (workflow.phases.phase2.enabled && !isStepLocked(workflow, s)) {
          setActiveStep(s);
          return;
        }
      }
      setActiveStep('stats_vote');
    },
    [workflow]
  );

  const applyServerWorkflow = useCallback((nextWorkflow: WorkflowConfig) => {
    const normalized = normalizeWorkflowConfig(nextWorkflow);
    setConfig((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        workflow: normalized,
        phase1Locked: normalized.phases.phase1.locked,
      };
      configRef.current = updated;
      return updated;
    });

    setActiveStep((curr) => {
      if (
        (curr === 'survey' || curr === 'swipe' || curr === 'post_swipe_survey') &&
        (!normalized.phases.phase1.enabled || isStepLocked(normalized, curr))
      ) {
        return 'stats_survey';
      }
      if (
        (curr === 'tinder' || curr === 'selector' || curr === 'post_3d_survey') &&
        (!normalized.phases.phase2.enabled || isStepLocked(normalized, curr))
      ) {
        return 'stats_vote';
      }
      return curr;
    });
  }, []);

  const handleAdminSaveWorkflow = useCallback(
    async (nextWorkflow: WorkflowConfig) => {
      if (!user || !isAdmin) return;
      setIsSavingAdmin(true);
      setAdminError(null);
      try {
        const res = await fetch('/api/admin/workflow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buque: user.buque,
            famss: user.famss,
            workflow: nextWorkflow,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || `HTTP ${res.status}`);
        }
        if (json.workflow) {
          applyServerWorkflow(json.workflow);
        }
      } catch (err: any) {
        setAdminError(err?.message || 'Erreur lors de la mise à jour des verrous');
      } finally {
        setIsSavingAdmin(false);
      }
    },
    [user, isAdmin, applyServerWorkflow]
  );

  const handleAdminResetWorkflow = useCallback(async () => {
    if (!user || !isAdmin) return;
    setIsSavingAdmin(true);
    setAdminError(null);
    try {
      const res = await fetch('/api/admin/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buque: user.buque,
          famss: user.famss,
          reset: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      if (json.workflow) {
        applyServerWorkflow(json.workflow);
      }
    } catch (err: any) {
      setAdminError(err?.message || 'Erreur lors de la réinitialisation');
    } finally {
      setIsSavingAdmin(false);
    }
  }, [user, isAdmin, applyServerWorkflow]);

  const handleLogout = () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    pendingPhase1Ref.current = null;
    pendingPhase2Ref.current = null;
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setSaveStatus('idle');
    setSaveError(null);
    setSelectorDraft(null);
    setIsAdminOpen(false);
    setAdminError(null);
    setUser(null);
    setPhase1Answers({});
    setPhase1Swipes({});
    setPhase1Notes({});
    setPhase1UpdatedAt(null);
    setVoteSwipes({});
    setVoteNotes({});
    setBuilds([]);
    setVoteAnswers({});
    setActiveStep(workflow.activePhase === 'phase1' && !phase1AllLocked ? 'survey' : 'tinder');
  };

  // Phase 1 handlers (per-step lock guarded)
  const handleUpdatePhase1Answer = (questionId: string, value: string | string[]) => {
    if (!user) return;
    const isPostKey = questionId.startsWith('post_');
    if (isPostKey ? postSwipeLocked : surveyLocked) return;
    const updated = { ...phase1Answers, [questionId]: value };
    setPhase1Answers(updated);
    savePhase1ToServer(user, updated, phase1Swipes, phase1Notes);
  };

  const handleVotePhase1Photo = (
    photoId: string,
    vote: SwipeVote,
    details?: SuperlikeDetails
  ) => {
    if (!user || swipeLocked) return;
    const updatedSwipes = { ...phase1Swipes, [photoId]: vote };
    const updatedNotes = { ...phase1Notes };
    if (vote === 'superlike' && details) {
      updatedNotes[photoId] = details;
    } else if (vote !== 'superlike') {
      delete updatedNotes[photoId];
    }
    setPhase1Swipes(updatedSwipes);
    setPhase1Notes(updatedNotes);
    savePhase1ToServer(user, phase1Answers, updatedSwipes, updatedNotes);
  };

  const handleUndoPhase1Photo = (photoId: string) => {
    if (!user || swipeLocked) return;
    const updatedSwipes = { ...phase1Swipes };
    const updatedNotes = { ...phase1Notes };
    delete updatedSwipes[photoId];
    delete updatedNotes[photoId];
    setPhase1Swipes(updatedSwipes);
    setPhase1Notes(updatedNotes);
    savePhase1ToServer(user, phase1Answers, updatedSwipes, updatedNotes);
  };

  // Phase 2 handlers (per-step lock guarded)
  const handleVote = (propId: string, vote: SwipeVote, comment?: string) => {
    if (!user || tinderLocked) return;
    const nextSwipes = { ...voteSwipes, [propId]: vote };
    const nextNotes = { ...voteNotes };
    if (vote === 'superlike' && comment) {
      nextNotes[propId] = { comment, updatedAt: new Date().toISOString() };
    } else if (vote !== 'superlike') {
      delete nextNotes[propId];
    }
    setVoteSwipes(nextSwipes);
    setVoteNotes(nextNotes);
    savePhase2ToServer(user, nextSwipes, nextNotes, builds, voteAnswers);
  };

  const handleUndoSwipe = (propId: string) => {
    if (!user || tinderLocked) return;
    const nextSwipes = { ...voteSwipes };
    const nextNotes = { ...voteNotes };
    delete nextSwipes[propId];
    delete nextNotes[propId];
    setVoteSwipes(nextSwipes);
    setVoteNotes(nextNotes);
    savePhase2ToServer(user, nextSwipes, nextNotes, builds, voteAnswers);
  };

  const handleResetSwipes = () => {
    if (!user || tinderLocked) return;
    setVoteSwipes({});
    setVoteNotes({});
    savePhase2ToServer(user, {}, {}, builds, voteAnswers);
  };

  const handleSaveBuilds = (nextBuilds: SavedBuild[]) => {
    if (!user || selectorLocked) return;
    setBuilds(nextBuilds);
    savePhase2ToServer(user, voteSwipes, voteNotes, nextBuilds, voteAnswers);
  };

  const handleUpdatePhase2Answer = (questionId: string, value: string | string[]) => {
    if (!user || post3dLocked) return;
    const updated = { ...voteAnswers, [questionId]: value };
    setVoteAnswers(updated);
    savePhase2ToServer(user, voteSwipes, voteNotes, builds, updated);
  };

  if (isInitializing || !catalog || !config) {
    return (
      <div className="min-h-screen bg-stone-950 flex flex-col items-center justify-center gap-3 text-stone-400 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.05] select-none"
          aria-hidden="true"
        >
          <img src="/AM_TRADS_Arrondi.svg" alt="" className="w-80 max-w-sm object-contain" />
        </div>
        <Loader2 className="w-8 h-8 animate-spin text-amber-500 relative z-10" />
        <p className="text-xs font-mono uppercase tracking-widest text-stone-500 relative z-10">
          Chargement de la Clé d'Ex 225...
        </p>
      </div>
    );
  }

  // Phase 1 completion metrics (for Header progress indicators)
  const initialQuestions = config.questions.filter((q) => !q.phase || q.phase === 'initial');
  const completedInitialQuestions = initialQuestions.filter((q) => {
    const v = phase1Answers[q.id];
    return Array.isArray(v) ? v.length > 0 : typeof v === 'string' && v.trim().length > 0;
  }).length;
  const surveyProgress =
    initialQuestions.length > 0
      ? Math.round((completedInitialQuestions / initialQuestions.length) * 100)
      : 0;

  const swipeBatchSize = config.swipeBatchSize ?? config.project?.swipeBatchSize ?? 30;
  const completedSwipes = Object.keys(phase1Swipes).length;
  const targetSwipeCount = Math.min(swipeBatchSize, config.photos.length);
  const swipeProgress =
    targetSwipeCount > 0 ? Math.min(100, Math.round((completedSwipes / targetSwipeCount) * 100)) : 0;

  const postSwipeQuestions = config.questions.filter((q) => q.phase === 'post_swipe');
  const completedPostSwipeQuestions = postSwipeQuestions.filter((q) => {
    const v = phase1Answers[q.id];
    return Array.isArray(v) ? v.length > 0 : typeof v === 'string' && v.trim().length > 0;
  }).length;
  const postSwipeProgress =
    postSwipeQuestions.length > 0
      ? Math.round((completedPostSwipeQuestions / postSwipeQuestions.length) * 100)
      : 0;

  const tinderDone = Boolean(
    catalog.propositions.length > 0 &&
      catalog.propositions.every((p) => Boolean(voteSwipes[p.id]))
  );

  const post3dQuestions = config.questions.filter((q) => q.phase === 'post_3d');
  const requiredPost3d = post3dQuestions.filter((q) => q.required);
  const post3dTarget = requiredPost3d.length > 0 ? requiredPost3d : post3dQuestions;
  const completedPost3d = post3dTarget.filter((q) => {
    const v = voteAnswers[q.id];
    return Array.isArray(v) ? v.length > 0 : typeof v === 'string' && v.trim().length > 0;
  }).length;
  const post3dProgress =
    post3dTarget.length > 0 ? Math.round((completedPost3d / post3dTarget.length) * 100) : 100;

  const lockViewport = Boolean(user && (activeStep === 'tinder' || activeStep === 'selector'));

  return (
    <div
      className={`${
        lockViewport ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      } flex flex-col bg-stone-950 text-stone-100 selection:bg-amber-500 selection:text-stone-950 relative overflow-x-hidden`}
    >
      {/* Background Watermark */}
      <div
        className="fixed inset-0 pointer-events-none z-0 flex items-center justify-center overflow-hidden select-none"
        aria-hidden="true"
      >
        <img
          src="/AM_TRADS_Arrondi.svg"
          alt=""
          className="w-[94vw] max-w-5xl max-h-[88vh] object-contain opacity-[0.06] pointer-events-none"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_35%,rgba(12,10,9,0.72)_90%)]" />
      </div>

      <Header
        user={user}
        onLogout={handleLogout}
        activeStep={activeStep}
        onNavigate={handleNavigate}
        workflow={workflow}
        surveyProgress={surveyProgress}
        swipeProgress={swipeProgress}
        postSwipeProgress={postSwipeProgress}
        tinderDone={tinderDone}
        buildsCount={builds.length}
        post3dProgress={post3dProgress}
        saveStatus={saveStatus}
        saveError={saveError}
        onRetrySave={handleRetrySave}
        isAdmin={isAdmin}
        onOpenAdmin={() => {
          setAdminError(null);
          setIsAdminOpen(true);
        }}
      />

      {user?.isGuest && (
        <div className="relative z-20 shrink-0 bg-sky-950/75 border-b border-sky-500/30 px-3 py-1.5 text-center text-[11px] font-mono text-sky-200 flex items-center justify-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>
            Mode Invité (Démo) — Tes réponses restent locales et n&apos;ont aucun impact sur les
            statistiques de la promotion.
          </span>
        </div>
      )}

      <main
        className={`relative z-10 flex-1 ${
          lockViewport ? 'min-h-0 overflow-hidden' : 'pb-8'
        }`}
      >
        {!user ? (
          <AuthModal onLogin={handleLogin} isLoading={isLoadingAuth} workflow={workflow} />
        ) : activeStep === 'survey' && !surveyLocked ? (
          <SurveySection
            config={config}
            answers={phase1Answers}
            onUpdateAnswer={handleUpdatePhase1Answer}
            onGoToSwipe={() => navigatePhase1Next(['swipe', 'post_swipe_survey'])}
            phase="initial"
            stepBadge="Questionnaire préliminaire"
            finishLabel={swipeLocked ? 'Continuer' : 'Passer aux Inspirations'}
          />
        ) : activeStep === 'swipe' && !swipeLocked ? (
          <PhotoSwipeSection
            photos={config.photos}
            swipes={phase1Swipes}
            superlikeNotes={phase1Notes}
            user={user}
            batchSize={swipeBatchSize}
            onVote={handleVotePhase1Photo}
            onUndo={handleUndoPhase1Photo}
            onFinish={() => navigatePhase1Next(['post_swipe_survey'])}
            onBackToSurvey={() => (!surveyLocked ? handleNavigate('survey') : handleNavigate('stats_survey'))}
          />
        ) : activeStep === 'post_swipe_survey' && !postSwipeLocked ? (
          <SurveySection
            config={config}
            answers={phase1Answers}
            onUpdateAnswer={handleUpdatePhase1Answer}
            onGoToSwipe={() => handleNavigate('stats_survey')}
            phase="post_swipe"
            stepBadge="Questions secondaires"
            finishLabel="Découvrir le Bilan & Tendances"
            onBack={!swipeLocked ? () => handleNavigate('swipe') : undefined}
            backLabel="Revoir les Inspirations"
          />
        ) : activeStep === 'tinder' && !tinderLocked ? (
          <TinderSection
            user={user}
            propositions={catalog.propositions}
            swipes={voteSwipes}
            superlikeNotes={voteNotes}
            onVote={handleVote}
            onUndo={handleUndoSwipe}
            onResetAll={handleResetSwipes}
            onNextStep={() => navigatePhase2Next(['selector', 'post_3d_survey'])}
          />
        ) : activeStep === 'selector' && !selectorLocked ? (
          <Selector3DSection
            catalog={catalog}
            builds={builds}
            onSaveBuilds={handleSaveBuilds}
            onNextStep={() => navigatePhase2Next(['post_3d_survey'])}
            initialDraft={selectorDraft}
            onConsumeDraft={() => setSelectorDraft(null)}
          />
        ) : activeStep === 'post_3d_survey' && !post3dLocked ? (
          <SurveySection
            config={config}
            answers={voteAnswers}
            onUpdateAnswer={handleUpdatePhase2Answer}
            onGoToSwipe={() => handleNavigate('stats_vote')}
            phase="post_3d"
            stepBadge="Questions post-3D"
            finishLabel="Découvrir le Bilan"
            onBack={!selectorLocked ? () => handleNavigate('selector') : undefined}
            backLabel="Retour au Sélectionneur 3D"
          />
        ) : activeStep === 'stats_survey' ? (
          <>
            <BilanTabs
              activeBilan="stats_survey"
              onSelect={handleNavigate}
              workflow={workflow}
              phase2Voters={phase2Stats?.totalResponses}
              phase1Voters={phase1Stats?.totalResponses}
            />
            <SummaryAndStats
              user={user}
              config={config}
              answers={phase1Answers}
              swipes={phase1Swipes}
              superlikeNotes={phase1Notes}
              stats={phase1Stats}
              onRefreshStats={fetchPhase1Stats}
              phase1UpdatedAt={phase1UpdatedAt}
              isLocked={phase1AllLocked}
              onEditAnswers={
                !phase1AllLocked
                  ? (step) => {
                      if (step && !isStepLocked(workflow, step)) {
                        handleNavigate(step);
                      } else {
                        navigatePhase1Next(['survey', 'swipe', 'post_swipe_survey']);
                      }
                    }
                  : undefined
              }
            />
          </>
        ) : (
          <>
            <BilanTabs
              activeBilan="stats_vote"
              onSelect={handleNavigate}
              workflow={workflow}
              phase2Voters={phase2Stats?.totalResponses}
              phase1Voters={phase1Stats?.totalResponses}
            />
            <StatsSection
              user={user}
              stats={phase2Stats}
              catalog={catalog}
              config={config}
              builds={builds}
              swipes={voteSwipes}
              voteAnswers={voteAnswers}
              onDeleteBuild={(id) => handleSaveBuilds(builds.filter((b) => b.id !== id))}
              onClearBuilds={() => handleSaveBuilds([])}
              onResetSwipes={handleResetSwipes}
              onRefresh={fetchPhase2Stats}
              onNavigate={handleNavigate}
              onLoadBuildInSelector={(draft) => {
                setSelectorDraft(draft);
                handleNavigate('selector');
              }}
              isLocked={phase2AllLocked}
              tinderLocked={tinderLocked}
              selectorLocked={selectorLocked}
              post3dLocked={post3dLocked}
            />
          </>
        )}
      </main>

      {isAdmin && (
        <AdminPanelModal
          isOpen={isAdminOpen}
          onClose={() => setIsAdminOpen(false)}
          workflow={workflow}
          onSaveWorkflow={handleAdminSaveWorkflow}
          onResetWorkflow={handleAdminResetWorkflow}
          isSaving={isSavingAdmin}
          error={adminError}
        />
      )}

      {!lockViewport && (
        <footer className="relative z-10 border-t border-stone-900 py-4 px-6 text-center text-xs text-stone-500 font-mono">
          <p>Projet Clé d'Ex — Promotion Gadzarts 225 • École Nationale Supérieure d'Arts et Métiers</p>
        </footer>
      )}
    </div>
  );
}
