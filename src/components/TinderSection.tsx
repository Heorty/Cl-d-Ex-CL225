import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'motion/react';
import { PropositionItem, SwipeVote, SuperlikeNote, UserAuth } from '../types';
import { normalizeUserSeed, shuffleDeterministic } from '../utils/shuffle';
import {
  Heart,
  X,
  Star,
  RotateCcw,
  ArrowRight,
  Sparkles,
  ImageOff,
  CheckCircle2,
  Loader2,
  ZoomIn,
} from 'lucide-react';

interface TinderSectionProps {
  user: UserAuth;
  propositions: PropositionItem[];
  swipes: Record<string, SwipeVote>;
  superlikeNotes: Record<string, SuperlikeNote>;
  onVote: (propId: string, vote: SwipeVote, comment?: string) => void;
  onUndo: (propId: string) => void;
  onResetAll: () => void;
  onNextStep: () => void;
}

export const TinderSection: React.FC<TinderSectionProps> = ({
  user,
  propositions,
  swipes,
  superlikeNotes,
  onVote,
  onUndo,
  onResetAll,
  onNextStep,
}) => {
  const [history, setHistory] = useState<string[]>([]);
  const [pendingSuperlike, setPendingSuperlike] = useState<PropositionItem | null>(null);
  const [zoomedItem, setZoomedItem] = useState<PropositionItem | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [loadedUrls, setLoadedUrls] = useState<Record<string, true>>({});
  const preloadedImgsRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const isAnimatingRef = useRef(false);

  const orderedPropositions = useMemo(
    () => shuffleDeterministic(propositions, normalizeUserSeed(user.buque, user.famss)),
    [propositions, user.buque, user.famss]
  );

  const markLoaded = useCallback((url: string) => {
    setLoadedUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const unvoted = useMemo(
    () => orderedPropositions.filter((p) => !swipes[p.id]),
    [orderedPropositions, swipes]
  );

  const currentCard = unvoted[0] || null;
  const nextCard = unvoted[1] || null;

  // Preload and decode upcoming images eagerly while retaining image references
  useEffect(() => {
    unvoted.slice(0, 6).forEach((item) => {
      if (preloadedImgsRef.current.has(item.url)) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => markLoaded(item.url);
      img.src = item.url;
      if (img.complete) {
        markLoaded(item.url);
      } else {
        img.decode?.().then(() => markLoaded(item.url)).catch(() => {});
      }
      preloadedImgsRef.current.set(item.url, img);
    });
  }, [unvoted, markLoaded]);

  const isCurrentLoaded = Boolean(
    currentCard &&
      (loadedUrls[currentCard.url] || preloadedImgsRef.current.get(currentCard.url)?.complete)
  );

  const votedCount = orderedPropositions.length - unvoted.length;
  const progressPct =
    orderedPropositions.length > 0
      ? Math.round((votedCount / orderedPropositions.length) * 100)
      : 0;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const likeOpacity = useTransform(x, [40, 140], [0, 1]);
  const dislikeOpacity = useTransform(x, [-140, -40], [1, 0]);
  const superOpacity = useTransform(y, [-140, -40], [1, 0]);

  const triggerVote = useCallback(async (item: PropositionItem, vote: SwipeVote) => {
    if (isAnimatingRef.current) return;
    if (vote === 'superlike') {
      x.set(0);
      y.set(0);
      setNoteInput(superlikeNotes[item.id]?.comment || '');
      setPendingSuperlike(item);
      return;
    }

    isAnimatingRef.current = true;
    try {
      await animate(x, vote === 'like' ? 420 : -420, {
        duration: 0.22,
        ease: [0.32, 0.72, 0, 1],
      });
      x.set(0);
      y.set(0);
      setHistory((prev) => [...prev, item.id]);
      onVote(item.id, vote);
    } finally {
      isAnimatingRef.current = false;
    }
  }, [onVote, superlikeNotes, x, y]);

  const confirmSuperlike = async () => {
    if (!pendingSuperlike || isAnimatingRef.current) return;
    const item = pendingSuperlike;
    const comment = noteInput.trim() || undefined;
    setPendingSuperlike(null);
    setNoteInput('');

    isAnimatingRef.current = true;
    try {
      await animate(y, -420, {
        duration: 0.2,
        ease: [0.32, 0.72, 0, 1],
      });
      x.set(0);
      y.set(0);
      setHistory((prev) => [...prev, item.id]);
      onVote(item.id, 'superlike', comment);
    } finally {
      isAnimatingRef.current = false;
    }
  };

  const handleUndo = useCallback(() => {
    const lastId = history[history.length - 1];
    if (!lastId) return;
    setHistory((prev) => prev.slice(0, -1));
    onUndo(lastId);
  }, [history, onUndo]);

  // Keyboard arrow navigation & lightbox zoom shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (zoomedItem) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setZoomedItem(null);
        }
        return;
      }
      if (pendingSuperlike || !currentCard) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerVote(currentCard, 'like');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerVote(currentCard, 'dislike');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        triggerVote(currentCard, 'superlike');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === ' ' || e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        setZoomedItem(currentCard);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, pendingSuperlike, zoomedItem, triggerVote, handleUndo]);

  if (orderedPropositions.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-8 rounded-2xl bg-stone-900/60 border border-stone-800 text-center">
        <ImageOff className="w-10 h-10 text-stone-500 mx-auto mb-3" />
        <h2 className="text-lg font-serif font-bold text-stone-200 mb-1">
          Aucune proposition dans ./propositions
        </h2>
        <p className="text-sm text-stone-400 mb-5">
          Dépose des images (PNG, JPG, WEBP) dans le dossier <code className="text-amber-400">./propositions</code> pour activer le vote Tinder.
        </p>
        <button
          type="button"
          onClick={onNextStep}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer transition-colors"
        >
          Passer au Sélectionneur 3D
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="h-full max-w-xl mx-auto px-3 sm:px-4 py-2 sm:py-4 flex flex-col overflow-hidden">
      {/* Header & Progress */}
      <div className="shrink-0 mb-2 sm:mb-3">
        <div className="flex items-center justify-between mb-1.5 sm:mb-2">
          <div>
            <span className="hidden sm:block text-[11px] font-mono uppercase tracking-widest text-amber-400 font-semibold">
              Étape 1 • Propositions de design
            </span>
            <h2 className="text-base sm:text-2xl font-serif font-bold text-stone-100">
              Trie les modèles
            </h2>
          </div>
          <div className="text-right">
            <span className="text-xs sm:text-sm font-mono font-bold text-amber-400">
              {votedCount}/{orderedPropositions.length}
            </span>
            <p className="hidden sm:block text-[11px] text-stone-500">évalués</p>
          </div>
        </div>
        <div className="w-full h-1.5 sm:h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-800/80">
          <div
            className="h-full bg-gradient-to-r from-amber-600 to-amber-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Card Deck or Completion */}
      {currentCard ? (
        <div className="flex-1 min-h-0 flex flex-col items-center gap-3 sm:gap-4">
          <div className="relative w-full max-w-md flex-1 min-h-0 select-none">
            {/* Next card preview behind */}
            {nextCard && (
              <div className="absolute inset-0 scale-[0.95] translate-y-3 rounded-3xl bg-stone-900 border border-stone-800/80 overflow-hidden opacity-50 pointer-events-none">
                <img
                  src={nextCard.url}
                  alt={nextCard.name}
                  decoding="async"
                  onLoad={() => markLoaded(nextCard.url)}
                  className="w-full h-full object-contain bg-stone-950/60 p-3"
                />
              </div>
            )}

            {/* Active draggable card */}
            <motion.div
              key={currentCard.id}
              style={{ x, y, rotate }}
              drag
              dragSnapToOrigin
              dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
              dragElastic={0.85}
              onDragEnd={(_e, info) => {
                if (info.offset.x > 85 || info.velocity.x > 350) {
                  triggerVote(currentCard, 'like');
                } else if (info.offset.x < -85 || info.velocity.x < -350) {
                  triggerVote(currentCard, 'dislike');
                } else if (info.offset.y < -85 || info.velocity.y < -350) {
                  triggerVote(currentCard, 'superlike');
                }
              }}
              initial={{ scale: 0.96, opacity: 0.85 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="absolute inset-0 rounded-3xl bg-stone-900/95 border border-stone-700/80 shadow-2xl overflow-hidden cursor-grab active:cursor-grabbing flex flex-col touch-none"
            >
                {/* Swipe Stamps */}
                <motion.div
                  style={{ opacity: likeOpacity }}
                  className="absolute top-6 left-6 z-20 px-4 py-1.5 rounded-xl border-4 border-emerald-400 text-emerald-400 font-extrabold text-xl tracking-wider -rotate-12 bg-stone-950/70 pointer-events-none"
                >
                  J'AIME
                </motion.div>
                <motion.div
                  style={{ opacity: dislikeOpacity }}
                  className="absolute top-6 right-6 z-20 px-4 py-1.5 rounded-xl border-4 border-rose-500 text-rose-500 font-extrabold text-xl tracking-wider rotate-12 bg-stone-950/70 pointer-events-none"
                >
                  ÉCARTER
                </motion.div>
                <motion.div
                  style={{ opacity: superOpacity }}
                  className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-xl border-4 border-amber-400 text-amber-400 font-extrabold text-lg tracking-wider bg-stone-950/80 pointer-events-none whitespace-nowrap"
                >
                  COUP DE CŒUR ★
                </motion.div>

                {/* Image */}
                <div className="relative flex-1 bg-stone-950/70 flex items-center justify-center p-3 overflow-hidden">
                  {!isCurrentLoaded && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                    </div>
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomedItem(currentCard);
                    }}
                    title="Agrandir l'image (Z ou Espace)"
                    aria-label="Agrandir l'image"
                    className="absolute top-3 right-3 z-20 w-9 h-9 rounded-xl bg-stone-950/75 hover:bg-stone-900 border border-stone-700/80 hover:border-amber-500/60 text-stone-200 hover:text-amber-400 flex items-center justify-center cursor-pointer transition-all shadow-lg"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <img
                    src={currentCard.url}
                    alt={currentCard.name}
                    draggable={false}
                    decoding="async"
                    fetchPriority="high"
                    onLoad={() => markLoaded(currentCard.url)}
                    className={`max-w-full max-h-full object-contain rounded-xl transition-opacity duration-150 ${
                      isCurrentLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>

                {/* Footer label */}
                <div className="px-5 py-3 bg-stone-900/95 border-t border-stone-800 flex items-center justify-between">
                  <div>
                    <h3 className="font-serif font-bold text-sm sm:text-base text-stone-100">
                      Modèle {votedCount + 1} / {orderedPropositions.length}
                    </h3>
                    <p className="hidden sm:block text-[11px] text-stone-400">
                      Glisse à gauche, droite ou vers le haut
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>

          {/* Action Buttons */}
          <div className="shrink-0 flex items-center justify-center gap-4 pb-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Annuler le dernier vote"
              className="w-11 h-11 rounded-full bg-stone-900 border border-stone-800 text-stone-400 hover:text-stone-100 hover:border-stone-700 disabled:opacity-30 flex items-center justify-center transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => triggerVote(currentCard, 'dislike')}
              title="Écarter"
              className="w-14 h-14 rounded-full bg-rose-500/10 border-2 border-rose-500/40 text-rose-400 hover:bg-rose-500/20 hover:scale-105 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <X className="w-7 h-7" />
            </button>

            <button
              type="button"
              onClick={() => triggerVote(currentCard, 'superlike')}
              title="Coup de cœur"
              className="w-13 h-13 rounded-full bg-amber-500/15 border-2 border-amber-400/50 text-amber-400 hover:bg-amber-500/25 hover:scale-105 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <Star className="w-6 h-6 fill-amber-400/30" />
            </button>

            <button
              type="button"
              onClick={() => triggerVote(currentCard, 'like')}
              title="J'aime (Flèche droite)"
              className="w-14 h-14 rounded-full bg-emerald-500/10 border-2 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/20 hover:scale-105 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <Heart className="w-7 h-7" />
            </button>
          </div>

          <p className="hidden sm:block text-[11px] text-stone-500 font-mono shrink-0">
            Clavier : ← Écarter • ↑ Coup de cœur • → J'aime • ↓ Annuler
          </p>
        </div>
      ) : (
        /* Completion view */
        <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center">
          <div className="w-full p-6 sm:p-8 rounded-2xl bg-stone-900/70 border border-stone-800 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-serif font-bold text-stone-100">
                Toutes les propositions ont été évaluées !
              </h3>
              <p className="text-sm text-stone-400 mt-1">
                Tes votes sont enregistrés. Tu peux maintenant composer ta clé idéale en 3D.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 max-w-sm mx-auto text-xs">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <div className="text-lg font-bold text-emerald-400 font-mono">
                  {Object.values(swipes).filter((v) => v === 'like').length}
                </div>
                <div className="text-stone-400">J'aime</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <div className="text-lg font-bold text-amber-400 font-mono">
                  {Object.values(swipes).filter((v) => v === 'superlike').length}
                </div>
                <div className="text-stone-400">Coups de cœur</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                <div className="text-lg font-bold text-rose-400 font-mono">
                  {Object.values(swipes).filter((v) => v === 'dislike').length}
                </div>
                <div className="text-stone-400">Écartés</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onResetAll}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revoter les propositions
              </button>
              <button
                type="button"
                onClick={onNextStep}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-950/40 transition-all"
              >
                <Sparkles className="w-4 h-4" />
                Passer au Sélectionneur 3D
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Lightbox Zoom Modal */}
      {zoomedItem && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/92 backdrop-blur-md flex flex-col p-3 sm:p-6"
          onClick={() => setZoomedItem(null)}
        >
          <div
            className="flex items-center justify-between max-w-4xl w-full mx-auto pb-3 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold">
                Aperçu détaillé
              </span>
              <h3 className="font-serif font-bold text-base sm:text-lg text-stone-100">
                Modèle {votedCount + 1} / {orderedPropositions.length}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setZoomedItem(null)}
              aria-label="Fermer l'aperçu"
              className="w-10 h-10 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex-1 min-h-0 max-w-4xl w-full mx-auto flex items-center justify-center rounded-2xl bg-stone-900/50 border border-stone-800/80 p-3 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomedItem.url}
              alt={zoomedItem.name}
              className="max-w-full max-h-full object-contain rounded-xl"
            />
          </div>

          <div
            className="shrink-0 flex items-center justify-center gap-4 pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                const target = zoomedItem;
                setZoomedItem(null);
                triggerVote(target, 'dislike');
              }}
              title="Écarter"
              className="w-14 h-14 rounded-full bg-rose-500/15 border-2 border-rose-500/50 text-rose-400 hover:bg-rose-500/25 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <X className="w-7 h-7" />
            </button>
            <button
              type="button"
              onClick={() => {
                const target = zoomedItem;
                setZoomedItem(null);
                triggerVote(target, 'superlike');
              }}
              title="Coup de cœur"
              className="w-13 h-13 rounded-full bg-amber-500/20 border-2 border-amber-400/60 text-amber-400 hover:bg-amber-500/30 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <Star className="w-6 h-6 fill-amber-400/30" />
            </button>
            <button
              type="button"
              onClick={() => {
                const target = zoomedItem;
                setZoomedItem(null);
                triggerVote(target, 'like');
              }}
              title="J'aime"
              className="w-14 h-14 rounded-full bg-emerald-500/15 border-2 border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/25 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            >
              <Heart className="w-7 h-7" />
            </button>
          </div>
        </div>
      )}

      {/* Superlike Comment Modal */}
      {pendingSuperlike && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-stone-900 border border-amber-500/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-amber-400">
              <Star className="w-5 h-5 fill-amber-400" />
              <h3 className="font-serif font-bold text-lg text-stone-100">
                Coup de cœur — Modèle #{votedCount + 1}
              </h3>
            </div>
            <p className="text-xs text-stone-400">
              Veux-tu préciser ce qui te plaît particulièrement sur ce modèle ? (Optionnel)
            </p>
            <textarea
              rows={3}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Ex: J'adore l'anneau travaillé, la finesse de la tige..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-stone-950/70 border border-stone-800 focus:border-amber-500/70 outline-none text-sm text-stone-100 placeholder-stone-600"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSuperlike(null)}
                className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmSuperlike}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
              >
                Valider le Coup de cœur
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
