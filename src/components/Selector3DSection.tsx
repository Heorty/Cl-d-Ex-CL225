import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BuildDraft,
  CatalogData,
  PartCategory,
  SavedBuild,
  SelectorPartItem,
  WoodMode,
  WoodTextureItem,
} from '../types';
import { KeyViewer3D, KeyViewer3DHandle } from './KeyViewer3D';
import {
  downloadCanvasWithCaption,
  formatWoodLabel,
  getBuildSignature,
  resolveBuildWoods,
} from '../utils/keyBuild';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Shuffle,
  Check,
  ArrowRight,
  MessageSquare,
  Sparkles,
  RotateCcw,
  Camera,
  X,
} from 'lucide-react';

interface Selector3DSectionProps {
  catalog: CatalogData;
  builds: SavedBuild[];
  onSaveBuilds: (builds: SavedBuild[]) => void;
  onNextStep: () => void;
  initialDraft?: BuildDraft | null;
  onConsumeDraft?: () => void;
}

const MAX_BUILDS = 3;

const pickRandomId = (list: Array<{ id: string }>): string =>
  list.length ? list[Math.floor(Math.random() * list.length)].id : '';

const findDefaultWoodId = (list: WoodTextureItem[]): string => {
  const chene = list.find(
    (t) => /ch[eê]ne/i.test(t.name) || /chene/i.test(t.filename)
  );
  return chene?.id || list[0]?.id || '';
};

const PART_LABELS: Record<PartCategory, string> = {
  anneau: 'Anneau',
  tige: 'Tige',
  panneton: 'Panneton',
};

export const Selector3DSection: React.FC<Selector3DSectionProps> = ({
  catalog,
  builds,
  onSaveBuilds,
  onNextStep,
  initialDraft,
  onConsumeDraft,
}) => {
  const { anneau: anneaux, tige: tiges, panneton: pannetons } = catalog.selectionneur;
  const textures = catalog.textures;

  const viewerRef = useRef<KeyViewer3DHandle>(null);

  const [selectedAnneauId, setSelectedAnneauId] = useState<string>(() => pickRandomId(anneaux));
  const [selectedTigeId, setSelectedTigeId] = useState<string>(() => pickRandomId(tiges));
  const [selectedPannetonId, setSelectedPannetonId] = useState<string>(() => pickRandomId(pannetons));

  const [woodMode, setWoodMode] = useState<WoodMode>('uniform');
  const [uniformWoodId, setUniformWoodId] = useState<string>(() => findDefaultWoodId(textures));
  const [perPartWoodIds, setPerPartWoodIds] = useState<Record<PartCategory, string>>(() => {
    const def = findDefaultWoodId(textures);
    return { anneau: def, tige: def, panneton: def };
  });
  const [activeWoodPart, setActiveWoodPart] = useState<PartCategory>('anneau');

  const [pickerCategory, setPickerCategory] = useState<PartCategory | null>(null);
  const [showComment, setShowComment] = useState(false);
  const [comment, setComment] = useState('');
  const [savedModalInfo, setSavedModalInfo] = useState<{
    index: number;
    caption: string;
    pngUrl: string | null;
  } | null>(null);

  // Sync defaults if catalog loads after mount
  useEffect(() => {
    if (!selectedAnneauId && anneaux.length) setSelectedAnneauId(pickRandomId(anneaux));
    if (!selectedTigeId && tiges.length) setSelectedTigeId(pickRandomId(tiges));
    if (!selectedPannetonId && pannetons.length) setSelectedPannetonId(pickRandomId(pannetons));
    if (textures.length) {
      const def = findDefaultWoodId(textures);
      if (!uniformWoodId) setUniformWoodId(def);
      setPerPartWoodIds((prev) => ({
        anneau: prev.anneau || def,
        tige: prev.tige || def,
        panneton: prev.panneton || def,
      }));
    }
  }, [anneaux, tiges, pannetons, textures, selectedAnneauId, selectedTigeId, selectedPannetonId, uniformWoodId]);

  // Apply draft when loaded from Bilan
  useEffect(() => {
    if (!initialDraft) return;
    if (anneaux.some((a) => a.id === initialDraft.anneau)) {
      setSelectedAnneauId(initialDraft.anneau);
    }
    if (tiges.some((t) => t.id === initialDraft.tige)) {
      setSelectedTigeId(initialDraft.tige);
    }
    if (pannetons.some((p) => p.id === initialDraft.panneton)) {
      setSelectedPannetonId(initialDraft.panneton);
    }

    const fallbackWood = findDefaultWoodId(textures);
    const resolved = resolveBuildWoods(
      { woodMode: initialDraft.woodMode, woods: initialDraft.woods },
      fallbackWood
    );
    const validWood = (id: string) => (textures.some((t) => t.id === id) ? id : fallbackWood);

    const aWood = validWood(resolved.anneau);
    const tWood = validWood(resolved.tige);
    const pWood = validWood(resolved.panneton);

    if (initialDraft.woodMode === 'per_part') {
      setWoodMode('per_part');
      setPerPartWoodIds({ anneau: aWood, tige: tWood, panneton: pWood });
    } else {
      setWoodMode('uniform');
      setUniformWoodId(aWood);
      setPerPartWoodIds({ anneau: aWood, tige: aWood, panneton: aWood });
    }

    if (initialDraft.comment) {
      setComment(initialDraft.comment);
      setShowComment(true);
    } else {
      setComment('');
      setShowComment(false);
    }

    onConsumeDraft?.();
  }, [initialDraft, anneaux, tiges, pannetons, textures, onConsumeDraft]);

  // Preload wood textures so switching essences is instant
  useEffect(() => {
    textures.forEach((tex) => {
      const img = new Image();
      img.src = tex.url;
    });
  }, [textures]);

  // Close quick picker on Escape
  useEffect(() => {
    if (!pickerCategory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerCategory(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerCategory]);

  const currentAnneau = anneaux.find((a) => a.id === selectedAnneauId) || anneaux[0] || null;
  const currentTige = tiges.find((t) => t.id === selectedTigeId) || tiges[0] || null;
  const currentPanneton =
    pannetons.find((p) => p.id === selectedPannetonId) || pannetons[0] || null;

  // Adjacent (-1 and +1) 3D models to preload in background
  const adjacentParts = useMemo(() => {
    const out: SelectorPartItem[] = [];
    const seen = new Set<string>();
    const addAdj = (list: SelectorPartItem[], currentId?: string) => {
      if (list.length <= 1) return;
      const idx = Math.max(0, list.findIndex((i) => i.id === currentId));
      for (const offset of [1, -1]) {
        const neighbor = list[(idx + offset + list.length) % list.length];
        if (neighbor && !seen.has(neighbor.url)) {
          seen.add(neighbor.url);
          out.push(neighbor);
        }
      }
    };
    addAdj(anneaux, currentAnneau?.id);
    addAdj(tiges, currentTige?.id);
    addAdj(pannetons, currentPanneton?.id);
    return out;
  }, [anneaux, tiges, pannetons, currentAnneau?.id, currentTige?.id, currentPanneton?.id]);

  const findTexture = (id: string) => textures.find((t) => t.id === id) || textures[0] || null;

  const uniformWood = findTexture(uniformWoodId);
  const activeTextures: Record<PartCategory, WoodTextureItem | null> =
    woodMode === 'uniform'
      ? {
          anneau: uniformWood,
          tige: uniformWood,
          panneton: uniformWood,
        }
      : {
          anneau: findTexture(perPartWoodIds.anneau),
          tige: findTexture(perPartWoodIds.tige),
          panneton: findTexture(perPartWoodIds.panneton),
        };

  const activeSelectedWoodId =
    woodMode === 'uniform' ? uniformWood?.id || uniformWoodId : activeTextures[activeWoodPart]?.id || '';

  const handleToggleWoodMode = (nextMode: WoodMode) => {
    if (nextMode === woodMode) return;
    if (nextMode === 'per_part') {
      const base = uniformWood?.id || uniformWoodId || findDefaultWoodId(textures);
      setPerPartWoodIds({ anneau: base, tige: base, panneton: base });
    } else {
      const base = perPartWoodIds.anneau || findDefaultWoodId(textures);
      setUniformWoodId(base);
    }
    setWoodMode(nextMode);
  };

  const handleSelectWood = (texId: string) => {
    if (woodMode === 'uniform') {
      setUniformWoodId(texId);
    } else {
      setPerPartWoodIds((prev) => ({ ...prev, [activeWoodPart]: texId }));
    }
  };

  const cyclePart = (
    list: Array<{ id: string }>,
    currentId: string,
    setter: (id: string) => void,
    dir: -1 | 1
  ) => {
    if (list.length === 0) return;
    const idx = list.findIndex((i) => i.id === currentId);
    const nextIdx = (idx + dir + list.length) % list.length;
    setter(list[nextIdx].id);
  };

  const randomize = () => {
    if (anneaux.length) setSelectedAnneauId(pickRandomId(anneaux));
    if (tiges.length) setSelectedTigeId(pickRandomId(tiges));
    if (pannetons.length) setSelectedPannetonId(pickRandomId(pannetons));
    if (textures.length) {
      if (woodMode === 'uniform') {
        setUniformWoodId(pickRandomId(textures));
      } else {
        setPerPartWoodIds({
          anneau: pickRandomId(textures),
          tige: pickRandomId(textures),
          panneton: pickRandomId(textures),
        });
      }
    }
  };

  const buildCurrentWoodsPayload = (): SavedBuild['woods'] => {
    if (woodMode === 'uniform') {
      return { uniform: activeTextures.anneau?.id || uniformWoodId };
    }
    return {
      anneau: activeTextures.anneau?.id || perPartWoodIds.anneau,
      tige: activeTextures.tige?.id || perPartWoodIds.tige,
      panneton: activeTextures.panneton?.id || perPartWoodIds.panneton,
    };
  };

  const currentCaption = useMemo(() => {
    const partsText = [currentAnneau?.name, currentTige?.name, currentPanneton?.name]
      .filter(Boolean)
      .join(' • ');
    const woodText =
      woodMode === 'uniform'
        ? formatWoodLabel(activeTextures.anneau?.name || 'Bois')
        : [
            formatWoodLabel(activeTextures.anneau?.name || ''),
            formatWoodLabel(activeTextures.tige?.name || ''),
            formatWoodLabel(activeTextures.panneton?.name || ''),
          ]
            .filter(Boolean)
            .join('/');
    return `${partsText} (${woodText})`;
  }, [currentAnneau, currentTige, currentPanneton, woodMode, activeTextures]);

  const currentSignature = useMemo(() => {
    if (!currentAnneau || !currentTige || !currentPanneton) return '';
    return getBuildSignature({
      anneau: currentAnneau.id,
      tige: currentTige.id,
      panneton: currentPanneton.id,
      woodMode,
      woods: buildCurrentWoodsPayload(),
    });
  }, [currentAnneau, currentTige, currentPanneton, woodMode, activeTextures, uniformWoodId, perPartWoodIds]);

  const isDuplicateBuild = useMemo(() => {
    if (!currentSignature) return false;
    return builds.some(
      (b) =>
        getBuildSignature({
          anneau: b.anneau,
          tige: b.tige,
          panneton: b.panneton,
          woodMode: b.woodMode,
          woods: b.woods,
        }) === currentSignature
    );
  }, [builds, currentSignature]);

  const handleExportCurrentPng = () => {
    const dataUrl = viewerRef.current?.capturePng();
    if (!dataUrl) return;
    downloadCanvasWithCaption(dataUrl, currentCaption, `cle-dex-225-${Date.now()}.png`);
  };

  const handleSaveBuild = () => {
    if (!currentAnneau || !currentTige || !currentPanneton) return;
    if (builds.length >= MAX_BUILDS || isDuplicateBuild) return;

    const capturedPng = viewerRef.current?.capturePng() || null;
    const newIndex = builds.length + 1;
    const newBuild: SavedBuild = {
      id: `build_${Date.now()}`,
      name: `Config #${newIndex}`,
      anneau: currentAnneau.id,
      tige: currentTige.id,
      panneton: currentPanneton.id,
      woodMode,
      woods: buildCurrentWoodsPayload(),
      comment: comment.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    onSaveBuilds([...builds, newBuild]);
    setComment('');
    setShowComment(false);
    setSavedModalInfo({
      index: newIndex,
      caption: currentCaption,
      pngUrl: capturedPng,
    });
  };

  const partRows: Array<{
    key: PartCategory;
    label: string;
    topClass: string;
    list: SelectorPartItem[];
    current: SelectorPartItem | null;
    setter: (id: string) => void;
  }> = [
    {
      key: 'anneau',
      label: 'Anneau',
      topClass: 'top-[20%]',
      list: anneaux,
      current: currentAnneau,
      setter: setSelectedAnneauId,
    },
    {
      key: 'tige',
      label: 'Tige',
      topClass: 'top-[50%]',
      list: tiges,
      current: currentTige,
      setter: setSelectedTigeId,
    },
    {
      key: 'panneton',
      label: 'Panneton',
      topClass: 'top-[78%]',
      list: pannetons,
      current: currentPanneton,
      setter: setSelectedPannetonId,
    },
  ];

  const activePickerRow = pickerCategory ? partRows.find((r) => r.key === pickerCategory) : null;

  return (
    <div className="h-full max-w-4xl mx-auto px-2.5 sm:px-6 py-2 lg:py-3 flex flex-col gap-2 lg:gap-2.5 overflow-hidden">
      {/* Middle row: 3D Preview + Wood Essence panel */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2 lg:gap-3">
        <div className="flex-1 min-h-0">
          <KeyViewer3D
            ref={viewerRef}
            parts={{
              anneau: currentAnneau,
              tige: currentTige,
              panneton: currentPanneton,
            }}
            textures={activeTextures}
            preloadParts={adjacentParts}
            className="h-full"
          >
            <div className="pointer-events-none absolute inset-0 z-10">
              {/* Top-right Viewer Actions: Randomize, Reset View, Export PNG */}
              <div className="pointer-events-auto absolute top-3 right-3 z-20 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportCurrentPng}
                  title="Télécharger l'aperçu PNG"
                  aria-label="Télécharger l'aperçu PNG"
                  className="w-9 h-9 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 backdrop-blur-md border border-stone-700/80 hover:border-amber-500/60 text-stone-200 hover:text-amber-400 flex items-center justify-center cursor-pointer transition-all shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => viewerRef.current?.resetView()}
                  title="Recentrer la vue"
                  aria-label="Recentrer la vue"
                  className="w-9 h-9 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 backdrop-blur-md border border-stone-700/80 hover:border-amber-500/60 text-stone-200 hover:text-amber-400 flex items-center justify-center cursor-pointer transition-all shadow-lg"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={randomize}
                  title="Combinaison aléatoire"
                  aria-label="Combinaison aléatoire"
                  className="w-9 h-9 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 backdrop-blur-md border border-stone-700/80 hover:border-amber-500/60 text-amber-400 flex items-center justify-center cursor-pointer transition-all shadow-lg"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              </div>

              {partRows.map((row) => {
                const currentIdx = row.list.findIndex((i) => i.id === row.current?.id);
                const indexText =
                  row.list.length > 0 ? `${currentIdx + 1}/${row.list.length}` : '0/0';
                return (
                  <div
                    key={row.key}
                    className={`absolute inset-x-0 ${row.topClass} -translate-y-1/2 flex items-start justify-between px-2 sm:px-4 pointer-events-none`}
                  >
                    <div className="flex flex-col items-start gap-1 pointer-events-auto">
                      <button
                        type="button"
                        onClick={() =>
                          cyclePart(row.list, row.current?.id || '', row.setter, -1)
                        }
                        disabled={row.list.length <= 1}
                        aria-label={`${row.label} précédent`}
                        className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 backdrop-blur-md border border-stone-700/80 hover:border-amber-500/60 text-stone-100 flex items-center justify-center disabled:opacity-30 cursor-pointer transition-all shadow-lg"
                      >
                        <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setPickerCategory(row.key)}
                        title="Choisir directement dans la liste"
                        className="group flex items-center gap-1.5 bg-stone-950/80 hover:bg-stone-900 backdrop-blur-md border border-stone-800/90 hover:border-amber-500/50 rounded-lg px-2 py-0.5 shadow-md cursor-pointer transition-all text-left"
                      >
                        <span className="text-[10px] font-mono font-semibold text-amber-400/95 tracking-wide whitespace-nowrap">
                          {row.label} {indexText}
                        </span>
                        {row.current?.name && (
                          <span className="text-[10px] text-stone-300 group-hover:text-stone-100 truncate max-w-[115px] sm:max-w-[180px]">
                            • {row.current.name}
                          </span>
                        )}
                        <ChevronDown className="w-3 h-3 text-stone-400 group-hover:text-amber-400 shrink-0" />
                      </button>
                    </div>

                    <div className="pointer-events-auto">
                      <button
                        type="button"
                        onClick={() =>
                          cyclePart(row.list, row.current?.id || '', row.setter, 1)
                        }
                        disabled={row.list.length <= 1}
                        aria-label={`${row.label} suivant`}
                        className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-stone-950/75 hover:bg-stone-900/90 backdrop-blur-md border border-stone-700/80 hover:border-amber-500/60 text-stone-100 flex items-center justify-center disabled:opacity-30 cursor-pointer transition-all shadow-lg"
                      >
                        <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Subtle bottom interaction hint */}
              <div className="hidden sm:flex absolute bottom-2.5 inset-x-0 justify-center pointer-events-none">
                <span className="px-2.5 py-0.5 rounded-full bg-stone-950/70 backdrop-blur-sm border border-stone-800/80 text-[10px] font-mono text-stone-400">
                  Glisser pour tourner • Molette / Pincer pour zoomer
                </span>
              </div>
            </div>
          </KeyViewer3D>
        </div>

        {/* Wood Essence selector (Uniform / Per-part) */}
        <div className="shrink-0 lg:w-48 p-2 lg:p-3 rounded-2xl bg-stone-900/70 border border-stone-800 flex flex-col justify-center gap-1.5 lg:gap-2.5">
          {/* Mode toggle */}
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-stone-950/80 border border-stone-800">
            <button
              type="button"
              onClick={() => handleToggleWoodMode('uniform')}
              className={`py-1 px-2 rounded-lg text-[10px] font-mono font-semibold transition-all cursor-pointer ${
                woodMode === 'uniform'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-400 hover:text-stone-200 border border-transparent'
              }`}
            >
              Uniforme
            </button>
            <button
              type="button"
              onClick={() => handleToggleWoodMode('per_part')}
              className={`py-1 px-2 rounded-lg text-[10px] font-mono font-semibold transition-all cursor-pointer ${
                woodMode === 'per_part'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'text-stone-400 hover:text-stone-200 border border-transparent'
              }`}
            >
              Par pièce
            </button>
          </div>

          {/* Part selector row when in per_part mode */}
          {woodMode === 'per_part' && (
            <div className="grid grid-cols-3 gap-1">
              {(['anneau', 'tige', 'panneton'] as PartCategory[]).map((partKey) => {
                const isActivePart = activeWoodPart === partKey;
                const partTex = activeTextures[partKey];
                return (
                  <button
                    key={partKey}
                    type="button"
                    onClick={() => setActiveWoodPart(partKey)}
                    className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[10px] font-semibold transition-all cursor-pointer ${
                      isActivePart
                        ? 'bg-stone-800 border-amber-500/60 text-amber-300'
                        : 'bg-stone-950/60 border-stone-800 text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-stone-600 bg-cover bg-center"
                      style={{
                        backgroundColor: partTex?.previewColor || '#b88952',
                        backgroundImage: partTex?.url ? `url(${partTex.url})` : undefined,
                      }}
                    />
                    <span className="truncate">{PART_LABELS[partKey]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {textures.length === 0 ? (
            <p className="text-xs text-stone-500 text-center">Aucune texture</p>
          ) : (
            <div className="flex items-center justify-center lg:flex-col gap-1.5 lg:gap-2 w-full">
              {textures.map((tex) => {
                const isSelected = activeSelectedWoodId === tex.id;
                return (
                  <button
                    key={tex.id}
                    type="button"
                    onClick={() => handleSelectWood(tex.id)}
                    className={`flex-1 lg:flex-none lg:w-full flex items-center justify-center lg:justify-start gap-2 px-2.5 lg:px-3 py-1.5 lg:py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-500 text-amber-200 shadow-sm'
                        : 'bg-stone-950/70 border-stone-800 text-stone-300 hover:border-stone-700'
                    }`}
                  >
                    <span
                      className="w-4 h-4 lg:w-5 lg:h-5 rounded-full shrink-0 border border-stone-600 bg-cover bg-center"
                      style={{
                        backgroundColor: tex.previewColor,
                        backgroundImage: `url(${tex.url})`,
                      }}
                    />
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {formatWoodLabel(tex.name)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Validation Bar */}
      <div className="shrink-0 flex flex-col gap-2">
        {showComment && builds.length < MAX_BUILDS && (
          <input
            type="text"
            autoFocus
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ajouter une remarque sur cette clé (optionnel)..."
            className="w-full px-3.5 py-2 rounded-xl bg-stone-900/90 border border-stone-700 focus:border-amber-500/70 outline-none text-xs text-stone-100 placeholder-stone-500"
          />
        )}

        <div className="flex items-center gap-2">
          {builds.length < MAX_BUILDS && (
            <button
              type="button"
              onClick={() => setShowComment((prev) => !prev)}
              title="Ajouter une remarque"
              aria-label="Ajouter une remarque"
              className={`relative w-11 h-11 shrink-0 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                showComment || comment.trim()
                  ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                  : 'bg-stone-900/80 border-stone-800 text-stone-400 hover:text-stone-200 hover:border-stone-700'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              {comment.trim() && (
                <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          )}

          {builds.length >= MAX_BUILDS ? (
            <button
              type="button"
              onClick={onNextStep}
              className="flex-1 h-11 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-950/40 transition-all"
            >
              <span>Continuer vers les questions</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSaveBuild}
              disabled={!currentAnneau || !currentTige || !currentPanneton || isDuplicateBuild}
              className={`flex-1 h-11 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                isDuplicateBuild
                  ? 'bg-stone-800 border border-stone-700 text-stone-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-40 text-stone-950 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-amber-950/40'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>
                {isDuplicateBuild
                  ? 'Combinaison déjà enregistrée'
                  : `Valider cette clé${builds.length > 0 ? ` (${builds.length}/${MAX_BUILDS})` : ''}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Part Picker Modal */}
      {activePickerRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm"
          onClick={() => setPickerCategory(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-stone-900 border border-stone-700 p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-stone-100">
                Choisir : {activePickerRow.label} ({activePickerRow.list.length})
              </h3>
              <button
                type="button"
                onClick={() => setPickerCategory(null)}
                aria-label="Fermer"
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {activePickerRow.list.map((item, idx) => {
                const isActive = item.id === activePickerRow.current?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      activePickerRow.setter(item.id);
                      setPickerCategory(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/15 border-amber-500 text-amber-200 font-semibold'
                        : 'bg-stone-950/70 border-stone-800 text-stone-300 hover:border-stone-700'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[10px] text-stone-500 shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="truncate">{item.name}</span>
                    </span>
                    {isActive && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Guided Confirmation Modal */}
      {savedModalInfo !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-stone-900 border border-amber-500/40 p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-lg font-serif font-bold text-stone-100">
                Clé #{savedModalInfo.index} enregistrée !
              </h3>
              <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
                {builds.length < MAX_BUILDS
                  ? 'Tu peux passer aux dernières questions maintenant ou proposer une autre variante (max 3).'
                  : 'Tu as enregistré tes 3 propositions. Réponds aux dernières questions pour finaliser ton vote !'}
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSavedModalInfo(null);
                  onNextStep();
                }}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-950/40 transition-all"
              >
                <span>Continuer vers les questions</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {savedModalInfo.pngUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (savedModalInfo.pngUrl) {
                      downloadCanvasWithCaption(
                        savedModalInfo.pngUrl,
                        savedModalInfo.caption,
                        `cle-dex-225-config-${savedModalInfo.index}.png`
                      );
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-stone-950 hover:bg-stone-800 border border-stone-700 text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Télécharger ma clé (PNG)</span>
                </button>
              )}

              {builds.length < MAX_BUILDS && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedModalInfo(null);
                    randomize();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Proposer une autre clé ({builds.length}/{MAX_BUILDS})
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
