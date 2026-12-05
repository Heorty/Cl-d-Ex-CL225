import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppStep,
  BuildDraft,
  CatalogData,
  Phase2Stats,
  PropositionStat,
  SavedBuild,
  SurveyConfig,
  SwipeVote,
  UserAuth,
} from '../types';
import { KeyViewer3D, KeyViewer3DHandle } from './KeyViewer3D';
import {
  downloadCanvasWithCaption,
  formatWoodLabel,
  resolveBuildWoods,
} from '../utils/keyBuild';
import {
  Users,
  Trophy,
  Heart,
  Star,
  Download,
  RefreshCw,
  Box,
  Layers,
  Palette,
  Trash2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  AlertCircle,
  Lock,
  Eye,
  Camera,
  SlidersHorizontal,
  ZoomIn,
  X,
  FileSpreadsheet,
  Crown,
  MessageSquare,
} from 'lucide-react';

interface StatsSectionProps {
  user: UserAuth;
  stats: Phase2Stats | null;
  catalog: CatalogData;
  config: SurveyConfig;
  builds: SavedBuild[];
  swipes: Record<string, SwipeVote>;
  voteAnswers: Record<string, string | string[]>;
  onDeleteBuild: (buildId: string) => void;
  onClearBuilds: () => void;
  onResetSwipes: () => void;
  onRefresh: () => void;
  onNavigate: (step: AppStep) => void;
  onLoadBuildInSelector?: (draft: BuildDraft) => void;
  isLocked?: boolean;
  tinderLocked?: boolean;
  selectorLocked?: boolean;
  post3dLocked?: boolean;
}

export const StatsSection: React.FC<StatsSectionProps> = ({
  user,
  stats,
  catalog,
  config,
  builds,
  swipes,
  voteAnswers,
  onDeleteBuild,
  onClearBuilds,
  onResetSwipes,
  onRefresh,
  onNavigate,
  onLoadBuildInSelector,
  isLocked = false,
  tinderLocked: tinderLockedProp,
  selectorLocked: selectorLockedProp,
  post3dLocked: post3dLockedProp,
}) => {
  const tinderLocked = tinderLockedProp ?? isLocked;
  const selectorLocked = selectorLockedProp ?? isLocked;
  const post3dLocked = post3dLockedProp ?? isLocked;
  const allPhase2Locked = tinderLocked && selectorLocked && post3dLocked;
  const somePhase2Locked = tinderLocked || selectorLocked || post3dLocked;
  const [heroMode, setHeroMode] = useState<'synthesis' | 'combo'>('synthesis');
  const [inspected3D, setInspected3D] = useState<{
    title: string;
    subtitle?: string;
    draft: BuildDraft;
  } | null>(null);
  const [zoomedProp, setZoomedProp] = useState<(PropositionStat & { rank: number }) | null>(null);

  const heroViewerRef = useRef<KeyViewer3DHandle>(null);
  const modalViewerRef = useRef<KeyViewer3DHandle>(null);

  useEffect(() => {
    if (!inspected3D && !zoomedProp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspected3D(null);
        setZoomedProp(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspected3D, zoomedProp]);

  const hasCombos = Boolean(stats?.topCombos && stats.topCombos.length > 0);
  const effectiveHeroMode = heroMode === 'combo' && hasCombos ? 'combo' : 'synthesis';

  const resolveViewerProps = (draft: BuildDraft) => {
    const anneau =
      catalog.selectionneur.anneau.find((a) => a.id === draft.anneau) ||
      catalog.selectionneur.anneau[0] ||
      null;
    const tige =
      catalog.selectionneur.tige.find((t) => t.id === draft.tige) ||
      catalog.selectionneur.tige[0] ||
      null;
    const panneton =
      catalog.selectionneur.panneton.find((p) => p.id === draft.panneton) ||
      catalog.selectionneur.panneton[0] ||
      null;
    const fallbackWood = catalog.textures[0]?.id || '';
    const woodIds = resolveBuildWoods(
      { woodMode: draft.woodMode, woods: draft.woods },
      fallbackWood
    );
    const findTex = (id: string) =>
      catalog.textures.find((t) => t.id === id) || catalog.textures[0] || null;
    const textures = {
      anneau: findTex(woodIds.anneau),
      tige: findTex(woodIds.tige),
      panneton: findTex(woodIds.panneton),
    };
    const woodText =
      textures.anneau?.id === textures.tige?.id && textures.tige?.id === textures.panneton?.id
        ? formatWoodLabel(textures.anneau?.name || 'Bois')
        : [
            formatWoodLabel(textures.anneau?.name || ''),
            formatWoodLabel(textures.tige?.name || ''),
            formatWoodLabel(textures.panneton?.name || ''),
          ]
            .filter(Boolean)
            .join(' / ');

    return {
      parts: { anneau, tige, panneton },
      textures,
      woodText,
      caption: `${[anneau?.name, tige?.name, panneton?.name].filter(Boolean).join(' • ')} (${woodText})`,
    };
  };

  const heroData = useMemo(() => {
    if (!stats) return null;
    const topAnneauStat = stats.partStats.anneau[0];
    const topTigeStat = stats.partStats.tige[0];
    const topPannetonStat = stats.partStats.panneton[0];
    const topTexStat = stats.partStats.textures[0];

    if (effectiveHeroMode === 'combo' && stats.topCombos.length > 0) {
      const top = stats.topCombos[0];
      const draft: BuildDraft = {
        anneau: top.anneauId,
        tige: top.tigeId,
        panneton: top.pannetonId,
        woodMode: top.woodMode || 'uniform',
        woods: top.woods || {},
      };
      return {
        draft,
        badge: `${top.count} vote${top.count > 1 ? 's' : ''} pour cette combinaison exacte`,
        shares: null as null | {
          anneauPct?: number;
          tigePct?: number;
          pannetonPct?: number;
          texPct?: number;
        },
      };
    }

    const anneauId = topAnneauStat?.id || catalog.selectionneur.anneau[0]?.id || '';
    const tigeId = topTigeStat?.id || catalog.selectionneur.tige[0]?.id || '';
    const pannetonId = topPannetonStat?.id || catalog.selectionneur.panneton[0]?.id || '';
    const woodId = topTexStat?.id || catalog.textures[0]?.id || '';

    const draft: BuildDraft = {
      anneau: anneauId,
      tige: tigeId,
      panneton: pannetonId,
      woodMode: 'uniform',
      woods: { uniform: woodId },
    };

    return {
      draft,
      badge:
        stats.totalBuildsSaved > 0
          ? `Assemblage des pièces #1 sur ${stats.totalBuildsSaved} config(s)`
          : 'Aperçu par défaut (aucune configuration enregistrée)',
      shares: {
        anneauPct: topAnneauStat?.percentage,
        tigePct: topTigeStat?.percentage,
        pannetonPct: topPannetonStat?.percentage,
        texPct: topTexStat?.percentage,
      },
    };
  }, [stats, catalog, effectiveHeroMode]);

  if (!stats) {
    return (
      <div className="max-w-5xl mx-auto p-8 text-center text-stone-400 text-sm">
        Chargement des résultats du Premier Vote...
      </div>
    );
  }

  const participationPct = Math.min(
    100,
    Math.round((stats.totalResponses / (stats.totalPromoTarget || 163)) * 100)
  );

  const getPartName = (list: Array<{ id: string; name: string }>, id?: string) =>
    id ? list.find((item) => item.id === id)?.name || id : '';

  const getBuildWoodSummary = (b: SavedBuild) => {
    if (b.woodMode === 'uniform') {
      return formatWoodLabel(getPartName(catalog.textures, b.woods.uniform) || 'Bois');
    }
    const parts = [
      getPartName(catalog.textures, b.woods.anneau),
      getPartName(catalog.textures, b.woods.tige),
      getPartName(catalog.textures, b.woods.panneton),
    ]
      .filter(Boolean)
      .map(formatWoodLabel);
    return parts.length ? parts.join(' / ') : 'Bois mixte';
  };

  const swipeValues = Object.values(swipes);
  const myLikes = swipeValues.filter((v) => v === 'like').length;
  const mySuperlikes = swipeValues.filter((v) => v === 'superlike').length;
  const myDislikes = swipeValues.filter((v) => v === 'dislike').length;
  const votedCount = swipeValues.length;
  const remainingProposals = Math.max(0, catalog.propositions.length - votedCount);

  const post3dQuestions = config.questions.filter((q) => q.phase === 'post_3d');
  const requiredPost3d = post3dQuestions.filter((q) => q.required);
  const missingPost3dCount = requiredPost3d.filter((q) => {
    const val = voteAnswers[q.id];
    return Array.isArray(val) ? val.length === 0 : !val || !String(val).trim();
  }).length;
  const hasMissingPost3d = missingPost3dCount > 0;

  const showTinderTodo = !tinderLocked && remainingProposals > 0;
  const showSelectorTodo = !selectorLocked && builds.length === 0;
  const showPost3dTodo = !post3dLocked && hasMissingPost3d;
  const isPhase2Incomplete = showTinderTodo || showSelectorTodo || showPost3dTodo;

  const heroResolved = heroData ? resolveViewerProps(heroData.draft) : null;
  const inspectedResolved = inspected3D ? resolveViewerProps(inspected3D.draft) : null;

  const renderPartRanking = (
    title: string,
    icon: React.ReactNode,
    items: Array<{ id: string; name: string; count: number; percentage: number }>
  ) => (
    <div className="p-4 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-3">
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-400 font-semibold">
        {icon}
        <span>{title}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-stone-500">Aucune donnée</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div key={item.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-200 font-medium truncate">
                  {idx === 0 && item.count > 0 ? '🏆 ' : ''}
                  {item.name}
                </span>
                <span className="font-mono text-stone-400 shrink-0 ml-2">
                  {item.count} ({item.percentage}%)
                </span>
              </div>
              <div className="w-full h-1.5 bg-stone-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-600 to-amber-400 rounded-full"
                  style={{ width: `${item.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-widest text-amber-400 font-semibold">
              Phase 2 • Bilan collectif — Premier Vote
            </span>
            {allPhase2Locked ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-800 text-amber-300 border border-stone-700 font-bold">
                <Lock className="w-2.5 h-2.5" />
                Phase 2 clôturée — Lecture seule
              </span>
            ) : somePhase2Locked ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                <Lock className="w-2.5 h-2.5" />
                Verrouillage partiel actif
              </span>
            ) : null}
          </div>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-stone-100">
            Tendances du Premier Vote (Promo 225)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            Actualiser
          </button>
          <a
            href="/api/export-csv?phase=2"
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
            title="Exporter les votes Phase 2 au format CSV compatible Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Exporter CSV (Excel)
          </a>
          <a
            href="/api/export-responses?phase=2"
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter Vote (.json)
          </a>
          <a
            href="/api/export-responses"
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Exporter l'ensemble des données (Phase 1 + Phase 2)"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            Export complet
          </a>
        </div>
      </div>

      {/* Discreet completion reminder if unlocked Phase 2 steps are not yet completed */}
      {isPhase2Incomplete && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold">Participation Phase 2 incomplète :</span>{' '}
              {[
                showTinderTodo
                  ? `${remainingProposals} proposition(s) à évaluer en Tinder`
                  : null,
                showSelectorTodo
                  ? 'aucune combinaison 3D enregistrée dans le sélectionneur'
                  : null,
                showPost3dTodo
                  ? `${missingPost3dCount} question(s) post-3D requise(s) sans réponse`
                  : null,
              ]
                .filter(Boolean)
                .join(' • ')}
              .
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {showTinderTodo && (
              <button
                type="button"
                onClick={() => onNavigate('tinder')}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Finir Tinder</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {showSelectorTodo && (
              <button
                type="button"
                onClick={() => onNavigate('selector')}
                className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Sélectionneur 3D</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
            {showPost3dTodo && (
              <button
                type="button"
                onClick={() => onNavigate('post_3d_survey')}
                className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Répondre aux questions</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-400">
            <span>Participation Phase 2</span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-100">
            {stats.totalResponses}{' '}
            <span className="text-sm text-stone-500 font-normal">
              / {stats.totalPromoTarget}
            </span>
          </div>
          <div className="w-full h-1.5 bg-stone-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${participationPct}%` }}
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-400">
            <span>Propositions évaluées</span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-100">
            {stats.propositionRanking.length}
          </div>
          <p className="text-[11px] text-stone-500">Modèles dans ./propositions</p>
        </div>

        <div className="p-4 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-400">
            <span>Configurations 3D sauvegardées</span>
            <Box className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-stone-100">
            {stats.totalBuildsSaved}
          </div>
          <p className="text-[11px] text-stone-500">Combinaisons (max 3 par votant)</p>
        </div>
      </div>

      {/* Recent Phase 2 voters */}
      {stats.respondents && stats.respondents.length > 0 && (
        <div className="p-4 rounded-2xl bg-stone-900/60 border border-stone-800/90 flex items-center gap-2 overflow-x-auto text-xs font-mono text-stone-400">
          <span className="text-[11px] text-stone-500 uppercase shrink-0">
            Derniers votants Phase 2 :
          </span>
          <div className="flex items-center gap-1.5 flex-nowrap">
            {stats.respondents.slice(0, 10).map((r, i) => (
              <span
                key={`${r.buque}_${r.famss}_${i}`}
                className={`px-2 py-0.5 rounded-full border text-[10px] shrink-0 ${
                  r.buque?.trim().toLowerCase() === user.buque?.trim().toLowerCase() &&
                  r.famss?.trim().toLowerCase() === user.famss?.trim().toLowerCase()
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                    : 'bg-stone-950 text-stone-300 border-stone-800'
                }`}
              >
                {r.buque} ({r.famss})
              </span>
            ))}
            {stats.respondents.length > 10 && (
              <span className="text-[10px] text-stone-500 shrink-0">
                +{stats.respondents.length - 10} autres
              </span>
            )}
          </div>
        </div>
      )}

      {/* Hero 3D Showcase: Clé Tendance #1 de la Promo */}
      {heroData && heroResolved && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-950/25 via-stone-900/80 to-stone-900/80 border border-amber-500/35 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-serif font-bold text-stone-100">
                  Clé Tendance #1 de la Promo
                </h3>
                <p className="text-xs text-stone-400">{heroData.badge}</p>
              </div>
            </div>

            {hasCombos && (
              <div className="inline-flex p-1 rounded-xl bg-stone-950/80 border border-stone-800 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setHeroMode('synthesis')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveHeroMode === 'synthesis'
                      ? 'bg-amber-500 text-stone-950 shadow'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Synthèse #1
                </button>
                <button
                  type="button"
                  onClick={() => setHeroMode('combo')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveHeroMode === 'combo'
                      ? 'bg-amber-500 text-stone-950 shadow'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Combo #1
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7">
              <KeyViewer3D
                ref={heroViewerRef}
                parts={heroResolved.parts}
                textures={heroResolved.textures}
                autoRotate
                className="h-72 sm:h-80"
              />
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-4 p-4 rounded-2xl bg-stone-950/70 border border-stone-800/90">
              <div className="space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold">
                  Composition en tête
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-900/80 border border-stone-800/80 text-xs">
                    <span className="text-stone-400 font-mono">Anneau</span>
                    <span className="text-stone-100 font-semibold truncate">
                      {heroResolved.parts.anneau?.name || '—'}
                      {heroData.shares?.anneauPct !== undefined && stats.totalBuildsSaved > 0 && (
                        <span className="text-amber-400 font-mono ml-1.5">
                          ({heroData.shares.anneauPct}%)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-900/80 border border-stone-800/80 text-xs">
                    <span className="text-stone-400 font-mono">Tige</span>
                    <span className="text-stone-100 font-semibold truncate">
                      {heroResolved.parts.tige?.name || '—'}
                      {heroData.shares?.tigePct !== undefined && stats.totalBuildsSaved > 0 && (
                        <span className="text-amber-400 font-mono ml-1.5">
                          ({heroData.shares.tigePct}%)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-900/80 border border-stone-800/80 text-xs">
                    <span className="text-stone-400 font-mono">Panneton</span>
                    <span className="text-stone-100 font-semibold truncate">
                      {heroResolved.parts.panneton?.name || '—'}
                      {heroData.shares?.pannetonPct !== undefined && stats.totalBuildsSaved > 0 && (
                        <span className="text-amber-400 font-mono ml-1.5">
                          ({heroData.shares.pannetonPct}%)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-900/80 border border-stone-800/80 text-xs">
                    <span className="text-stone-400 font-mono">Bois</span>
                    <span className="text-amber-300 font-semibold truncate">
                      {heroResolved.woodText}
                      {heroData.shares?.texPct !== undefined && stats.totalBuildsSaved > 0 && (
                        <span className="text-amber-400 font-mono ml-1.5">
                          ({heroData.shares.texPct}%)
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => heroViewerRef.current?.resetView()}
                  className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                  Recentrer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const png = heroViewerRef.current?.capturePng();
                    if (png) {
                      downloadCanvasWithCaption(
                        png,
                        heroResolved.caption,
                        `cle-tendance-promo225-${effectiveHeroMode}.png`
                      );
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  Télécharger PNG
                </button>
                {!selectorLocked && onLoadBuildInSelector && (
                  <button
                    type="button"
                    onClick={() => onLoadBuildInSelector(heroData.draft)}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Charger dans le sélectionneur</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mes sélections (manage / inspect / delete own saved builds & Tinder votes) */}
      <div className="p-5 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="text-base font-serif font-bold text-stone-100">
              Mes sélections Phase 2 ({builds.length}/3)
            </h3>
          </div>

          {!selectorLocked && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('selector')}
                className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Modifier mes clés 3D
              </button>
              {builds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearBuilds}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Tout supprimer
                </button>
              )}
            </div>
          )}
        </div>

        {builds.length === 0 ? (
          <p className="text-xs text-stone-500">Aucune combinaison 3D enregistrée.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {builds.map((b, idx) => {
              const anneauName = getPartName(catalog.selectionneur.anneau, b.anneau);
              const tigeName = getPartName(catalog.selectionneur.tige, b.tige);
              const pannetonName = getPartName(catalog.selectionneur.panneton, b.panneton);
              const woodSummary = getBuildWoodSummary(b);
              const buildDraft: BuildDraft = {
                anneau: b.anneau,
                tige: b.tige,
                panneton: b.panneton,
                woodMode: b.woodMode,
                woods: b.woods,
                comment: b.comment,
              };

              return (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl bg-stone-950/70 border border-stone-800 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-amber-400">
                        Combinaison #{idx + 1}
                      </span>
                      <span className="text-[10px] text-amber-300/90 truncate">
                        {woodSummary}
                      </span>
                    </div>
                    <div className="text-xs text-stone-200 font-medium truncate">
                      {anneauName}
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">
                      {tigeName} • {pannetonName}
                    </div>
                    {b.comment && (
                      <p className="text-[11px] text-stone-300 italic pt-1 line-clamp-2">
                        « {b.comment} »
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setInspected3D({
                          title: `Ma Combinaison #${idx + 1}`,
                          subtitle: b.comment ? `« ${b.comment} »` : woodSummary,
                          draft: buildDraft,
                        })
                      }
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Voir en 3D</span>
                    </button>

                    {!selectorLocked && onLoadBuildInSelector && (
                      <button
                        type="button"
                        onClick={() => onLoadBuildInSelector(buildDraft)}
                        title="Charger dans le sélectionneur"
                        className="py-1.5 px-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </button>
                    )}

                    {!selectorLocked && (
                      <button
                        type="button"
                        onClick={() => onDeleteBuild(b.id)}
                        title="Supprimer cette combinaison"
                        aria-label="Supprimer cette combinaison"
                        className="py-1.5 px-2.5 rounded-lg bg-stone-900 hover:bg-rose-500/15 border border-stone-800 hover:border-rose-500/40 text-stone-300 hover:text-rose-300 text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Tinder votes summary & reset */}
        <div className="pt-3 border-t border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-stone-400">
            <span className="font-semibold text-stone-200">
              Votes Tinder ({votedCount}/{catalog.propositions.length}) :
            </span>
            <span className="text-emerald-400 font-mono">{myLikes} J'aime</span>
            <span className="text-amber-400 font-mono">{mySuperlikes} Coups de cœur</span>
            <span className="text-stone-500 font-mono">{myDislikes} Écartés</span>
          </div>

          {!tinderLocked && votedCount > 0 && (
            <button
              type="button"
              onClick={onResetSwipes}
              className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-stone-950 hover:bg-rose-500/15 border border-stone-800 hover:border-rose-500/40 text-stone-300 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Supprimer mes votes Tinder
            </button>
          )}
        </div>
      </div>

      {/* Tinder Podium */}
      <div className="p-5 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h3 className="text-base font-serif font-bold text-stone-100">
            Classement des Propositions (Tinder)
          </h3>
        </div>

        {stats.propositionRanking.length === 0 ? (
          <p className="text-xs text-stone-500">Aucune proposition disponible.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stats.propositionRanking.map((prop, idx) => (
              <div
                key={prop.id}
                className="rounded-xl bg-stone-950/70 border border-stone-800 overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setZoomedProp({ ...prop, rank: idx + 1 })}
                  className="group relative h-44 w-full bg-stone-950 flex items-center justify-center p-2 cursor-zoom-in overflow-hidden"
                  title="Cliquer pour agrandir"
                >
                  <img
                    src={prop.url}
                    alt={prop.name}
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-stone-900/90 border border-stone-700 text-xs font-mono font-bold text-amber-400">
                    #{idx + 1}
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-xs font-mono font-bold text-emerald-300">
                    {prop.approvalRate}%
                  </span>
                  <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-stone-900/85 border border-stone-700/80 text-stone-300 opacity-75 group-hover:opacity-100 group-hover:text-amber-400 transition-all">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="font-serif font-bold text-sm text-stone-100 truncate">
                      {prop.name}
                    </h4>
                    <div className="flex items-center gap-3 text-xs text-stone-400 mt-1">
                      <span className="flex items-center gap-1 text-emerald-400">
                        <Heart className="w-3.5 h-3.5" /> {prop.likes}
                      </span>
                      <span className="flex items-center gap-1 text-amber-400">
                        <Star className="w-3.5 h-3.5 fill-amber-400/30" /> {prop.superlikes}
                      </span>
                      <span className="text-stone-500">• {prop.dislikes} écartés</span>
                    </div>
                  </div>

                  {prop.notes.length > 0 && (
                    <div className="pt-2 border-t border-stone-800/80 space-y-1 max-h-24 overflow-y-auto">
                      {prop.notes.map((n, i) => (
                        <p key={i} className="text-[11px] text-stone-300 leading-snug">
                          <span className="text-amber-400 font-semibold">
                            {n.buque} {n.famss}:
                          </span>{' '}
                          {n.comment}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mario Kart 3D Part Popularity */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {renderPartRanking('Anneaux', <Box className="w-4 h-4" />, stats.partStats.anneau)}
        {renderPartRanking('Tiges', <Box className="w-4 h-4" />, stats.partStats.tige)}
        {renderPartRanking('Pannetons', <Box className="w-4 h-4" />, stats.partStats.panneton)}
        {renderPartRanking('Essences de bois', <Palette className="w-4 h-4" />, stats.partStats.textures)}
      </div>

      {/* Top Combinations (clickable to inspect in 3D) */}
      {stats.topCombos.length > 0 && (
        <div className="p-5 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-serif font-bold text-stone-100">
              Combinaisons 3D les plus populaires
            </h3>
            <span className="text-[11px] font-mono text-stone-400">
              Cliquer sur une ligne pour voir en 3D
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-800 text-stone-400 uppercase font-mono text-[10px]">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Anneau</th>
                  <th className="py-2 pr-3">Tige</th>
                  <th className="py-2 pr-3">Panneton</th>
                  <th className="py-2 pr-3">Bois</th>
                  <th className="py-2 pr-3 text-right">Votes</th>
                  <th className="py-2 text-right">Aperçu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/60">
                {stats.topCombos.map((c, idx) => {
                  const comboDraft: BuildDraft = {
                    anneau: c.anneauId,
                    tige: c.tigeId,
                    panneton: c.pannetonId,
                    woodMode: c.woodMode || 'uniform',
                    woods: c.woods || {},
                  };
                  const openInspect = () =>
                    setInspected3D({
                      title: `Combinaison populaire #${idx + 1}`,
                      subtitle: `${c.count} vote${c.count > 1 ? 's' : ''} (${c.woodSummary})`,
                      draft: comboDraft,
                    });

                  return (
                    <tr
                      key={c.key}
                      onClick={openInspect}
                      className="text-stone-200 hover:bg-stone-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3 font-mono text-amber-400 font-bold">{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-medium">{c.anneauName}</td>
                      <td className="py-2.5 pr-3">{c.tigeName}</td>
                      <td className="py-2.5 pr-3">{c.pannetonName}</td>
                      <td className="py-2.5 pr-3 text-amber-300/90">{c.woodSummary}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold">{c.count}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspect();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-950 hover:bg-stone-800 border border-stone-700 text-amber-300 text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>3D</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Retours & Avis (Questions Post-3D) */}
      {post3dQuestions.length > 0 && (
        <div className="p-5 rounded-2xl bg-stone-900/70 border border-stone-800 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-serif font-bold text-stone-100">
                  Retours &amp; Avis (Questions Post-3D)
                </h3>
                <p className="text-xs text-stone-400">
                  Synthèse des retours sur les propositions, idées et travail de la strass.
                </p>
              </div>
            </div>

            {!post3dLocked && (
              <button
                type="button"
                onClick={() => onNavigate('post_3d_survey')}
                className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                Modifier mes réponses
              </button>
            )}
          </div>

          {/* Choice questions */}
          {post3dQuestions.some(
            (q) => (q.type === 'single_choice' || q.type === 'multiple_choice') && q.options
          ) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {post3dQuestions
                .filter(
                  (q) =>
                    (q.type === 'single_choice' || q.type === 'multiple_choice') && q.options
                )
                .map((q) => {
                  const qStats: Record<string, number> =
                    (stats.questionStats?.[q.id] as Record<string, number>) || {};
                  const totalVotes = Object.values(qStats).reduce(
                    (a, b) => a + Number(b || 0),
                    0
                  );
                  const sortedOptions = [...(q.options || [])]
                    .map((opt) => {
                      const count = Number(qStats[opt.value] || 0);
                      const percent =
                        totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      return { ...opt, count, percent };
                    })
                    .sort((a, b) => b.count - a.count);
                  const topChoice = sortedOptions[0];

                  return (
                    <div
                      key={q.id}
                      className="bg-stone-950/60 border border-stone-800/80 rounded-xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-stone-200 leading-snug">
                            {q.title}
                          </h4>
                          {topChoice && topChoice.count > 0 && (
                            <p className="text-[11px] text-amber-400 font-semibold mt-1">
                              Tendance #1 : {topChoice.label} ({topChoice.percent}%)
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-stone-500 shrink-0 bg-stone-900 px-2 py-0.5 rounded border border-stone-800">
                          {totalVotes} vote(s)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {sortedOptions.map((opt, optIdx) => {
                          const isTop = optIdx === 0 && opt.count > 0;
                          return (
                            <div key={opt.value} className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-mono">
                                <span
                                  className={`truncate max-w-[240px] ${
                                    isTop ? 'text-amber-300 font-bold' : 'text-stone-300'
                                  }`}
                                  title={opt.label}
                                >
                                  {opt.label}
                                </span>
                                <span className="text-stone-400 font-semibold shrink-0 ml-2">
                                  {opt.count} ({opt.percent}%)
                                </span>
                              </div>
                              <div className="w-full bg-stone-900 h-2 rounded-full overflow-hidden border border-stone-800/80">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isTop
                                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                                      : 'bg-stone-700'
                                  }`}
                                  style={{
                                    width: `${Math.max(opt.count > 0 ? 5 : 0, opt.percent)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Free-text questions */}
          {post3dQuestions.some((q) => q.type === 'text') && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {post3dQuestions
                .filter((q) => q.type === 'text')
                .map((q) => {
                  const entries = stats.textResponses?.[q.id] || [];
                  return (
                    <div
                      key={q.id}
                      className="bg-stone-950 border border-stone-800 rounded-xl p-3.5 flex flex-col gap-2"
                    >
                      <h4 className="text-xs font-bold text-amber-400 leading-snug">
                        {q.title}
                      </h4>
                      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                        {entries.length > 0 ? (
                          entries.map((item, i) => (
                            <div
                              key={i}
                              className="p-2.5 rounded-lg bg-stone-900 border border-stone-800/80 text-xs"
                            >
                              <p className="text-stone-300 italic">« {item.text} »</p>
                              <p className="text-[10px] text-amber-400/80 font-mono mt-1 font-semibold">
                                — {item.buque} ({item.famss})
                              </p>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-stone-500 italic">
                            Aucune réponse pour le moment.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* 3D Inspection Modal */}
      {inspected3D && inspectedResolved && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/85 backdrop-blur-md"
          onClick={() => setInspected3D(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-stone-900 border border-stone-700 p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-serif font-bold text-stone-100">
                  {inspected3D.title}
                </h3>
                {inspected3D.subtitle && (
                  <p className="text-xs text-stone-400 mt-0.5">{inspected3D.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspected3D(null)}
                aria-label="Fermer l'aperçu 3D"
                className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <KeyViewer3D
              ref={modalViewerRef}
              parts={inspectedResolved.parts}
              textures={inspectedResolved.textures}
              className="h-[52vh] min-h-[300px]"
            />

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-stone-950 border border-stone-800 text-stone-200">
                <strong className="text-amber-400 font-mono">Anneau :</strong>{' '}
                {inspectedResolved.parts.anneau?.name}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-950 border border-stone-800 text-stone-200">
                <strong className="text-amber-400 font-mono">Tige :</strong>{' '}
                {inspectedResolved.parts.tige?.name}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-950 border border-stone-800 text-stone-200">
                <strong className="text-amber-400 font-mono">Panneton :</strong>{' '}
                {inspectedResolved.parts.panneton?.name}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-stone-950 border border-stone-800 text-amber-300">
                <strong className="text-amber-400 font-mono">Bois :</strong>{' '}
                {inspectedResolved.woodText}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => modalViewerRef.current?.resetView()}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                Recentrer
              </button>
              <button
                type="button"
                onClick={() => {
                  const png = modalViewerRef.current?.capturePng();
                  if (png) {
                    downloadCanvasWithCaption(
                      png,
                      inspectedResolved.caption,
                      `cle-dex-225-${Date.now()}.png`
                    );
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                Télécharger PNG
              </button>
              {!selectorLocked && onLoadBuildInSelector && (
                <button
                  type="button"
                  onClick={() => {
                    const draft = inspected3D.draft;
                    setInspected3D(null);
                    onLoadBuildInSelector(draft);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Charger dans le sélectionneur
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tinder Proposition Lightbox Modal */}
      {zoomedProp && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/92 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => setZoomedProp(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-stone-900 border border-stone-700 p-4 sm:p-5 shadow-2xl flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-xs font-mono font-bold text-amber-400">
                    #{zoomedProp.rank}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-xs font-mono font-bold text-emerald-300">
                    {zoomedProp.approvalRate}% avis +
                  </span>
                </div>
                <h3 className="font-serif font-bold text-base sm:text-lg text-stone-100 truncate mt-1">
                  {zoomedProp.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setZoomedProp(null)}
                aria-label="Fermer"
                className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 bg-stone-950 rounded-xl border border-stone-800 flex items-center justify-center p-3 overflow-hidden">
              <img
                src={zoomedProp.url}
                alt={zoomedProp.name}
                className="max-w-full max-h-[55vh] object-contain rounded-lg"
              />
            </div>

            <div className="shrink-0 space-y-2">
              <div className="flex items-center gap-4 text-xs text-stone-300 font-mono">
                <span className="flex items-center gap-1 text-emerald-400 font-bold">
                  <Heart className="w-3.5 h-3.5" /> {zoomedProp.likes} J'aime
                </span>
                <span className="flex items-center gap-1 text-amber-400 font-bold">
                  <Star className="w-3.5 h-3.5 fill-amber-400/30" /> {zoomedProp.superlikes} Coups de cœur
                </span>
                <span className="text-stone-500">{zoomedProp.dislikes} écartés</span>
              </div>

              {zoomedProp.notes.length > 0 && (
                <div className="max-h-28 overflow-y-auto p-3 rounded-xl bg-stone-950/80 border border-stone-800 space-y-1.5">
                  {zoomedProp.notes.map((n, i) => (
                    <p key={i} className="text-xs text-stone-300 leading-snug">
                      <span className="text-amber-400 font-semibold">
                        {n.buque} {n.famss}:
                      </span>{' '}
                      {n.comment}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
