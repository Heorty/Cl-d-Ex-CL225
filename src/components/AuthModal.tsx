import React, { useState } from 'react';
import { UserAuth, WorkflowConfig } from '../types';
import { KeyRound, ArrowRight, Loader2, Shield, Lock, Sparkles, Eye } from 'lucide-react';

interface AuthModalProps {
  onLogin: (auth: UserAuth) => Promise<void>;
  isLoading?: boolean;
  workflow?: WorkflowConfig;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onLogin,
  isLoading = false,
  workflow,
}) => {
  const [buque, setBuque] = useState('');
  const [famss, setFamss] = useState('');
  const [error, setError] = useState<string | null>(null);

  const p1Locked = workflow?.phases.phase1.locked ?? true;
  const p2Locked = workflow?.phases.phase2.locked ?? false;
  const activePhase = workflow?.activePhase ?? 'phase2';

  let heading = 'Premier Vote Design';
  let statusPill = 'Phase 1 (Sondage) clôturée';
  let statusLocked = true;
  let subtitle =
    "Identifie-toi avec ta même Buque et Fam'ss pour passer au Premier Vote (Propositions + Sélectionneur 3D) et consulter les 2 bilans.";
  let buttonLabel = 'Accéder au Premier Vote';

  if (p1Locked && p2Locked) {
    heading = 'Consultation des Bilans';
    statusPill = 'Phases 1 & 2 clôturées — Lecture seule';
    statusLocked = true;
    subtitle =
      "Identifie-toi avec ta Buque et ta Fam'ss pour consulter les résultats et bilans de la promotion 225.";
    buttonLabel = 'Consulter les Bilans';
  } else if (activePhase === 'phase1' && !p1Locked) {
    heading = 'Consultation & Idéation';
    statusPill = 'Phase 1 — Sondage en cours';
    statusLocked = false;
    subtitle =
      "Identifie-toi avec ta Buque et ta Fam'ss pour répondre au sondage initial et découvrir les inspirations.";
    buttonLabel = 'Accéder au sondage';
  } else if (activePhase === 'bilan') {
    heading = 'Bilans de la Promo 225';
    statusPill = p1Locked && !p2Locked ? 'Phase 1 clôturée • Phase 2 ouverte' : 'Bilans disponibles';
    statusLocked = p1Locked;
    subtitle =
      "Identifie-toi avec ta Buque et ta Fam'ss pour consulter les résultats collectifs.";
    buttonLabel = 'Accéder aux Bilans';
  }

  const normalizeBuque = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed === trimmed.toLowerCase() || trimmed === trimmed.toUpperCase()) {
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
    }
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buque.trim()) {
      setError('Veuillez entrer votre buque');
      return;
    }
    if (!famss.trim()) {
      setError("Veuillez indiquer votre numéro de Fam'ss");
      return;
    }
    setError(null);
    try {
      await onLogin({
        buque: normalizeBuque(buque),
        famss: famss.trim(),
      });
    } catch {
      setError("Une erreur est survenue lors de l'identification.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-md">
      <div className="w-full max-w-md bg-stone-900/70 backdrop-blur-xl border border-stone-800/80 rounded-2xl shadow-2xl p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-stone-700/15 rounded-full blur-3xl pointer-events-none" />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 pointer-events-none opacity-[0.05] select-none"
          aria-hidden="true"
        >
          <img src="/AM_TRADS_Arrondi.svg" alt="" className="w-full h-full object-contain" />
        </div>

        <div className="text-center mb-6 relative z-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 mb-4 shadow-inner">
            <KeyRound className="w-7 h-7" />
          </div>
          <p className="text-xs font-mono uppercase tracking-widest text-amber-400 font-semibold mb-1">
            Clun'ss 225 • Clé d'Ex
          </p>
          <h2 className="text-2xl font-bold text-stone-100 font-serif">{heading}</h2>
          <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full bg-stone-950/80 border border-stone-800 text-[11px] font-mono text-stone-300">
            {statusLocked ? (
              <Lock className="w-3 h-3 text-amber-400" />
            ) : (
              <Sparkles className="w-3 h-3 text-emerald-400" />
            )}
            <span>{statusPill}</span>
          </div>
          <p className="text-xs sm:text-sm text-stone-400 mt-2.5 max-w-sm mx-auto leading-relaxed">
            {subtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
          <div>
            <label
              htmlFor="buque-input"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-300 mb-1.5"
            >
              Ta Buque <span className="text-amber-400">*</span>
            </label>
            <input
              id="buque-input"
              type="text"
              required
              autoFocus
              placeholder="Ex: Rapido, Geox..."
              value={buque}
              onChange={(e) => setBuque(e.target.value)}
              className="w-full px-4 py-3 bg-stone-950/60 border border-stone-800/80 focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-stone-100 placeholder-stone-600 transition-all outline-none text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="famss-input"
              className="block text-xs font-semibold uppercase tracking-wider text-stone-300 mb-1.5"
            >
              Ta Fam'ss <span className="text-amber-400">*</span>
            </label>
            <input
              id="famss-input"
              type="text"
              required
              placeholder="Ex: 25, 112, 7..."
              value={famss}
              onChange={(e) => setFamss(e.target.value)}
              className="w-full px-4 py-3 bg-stone-950/60 border border-stone-800/80 focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-stone-100 placeholder-stone-600 transition-all outline-none text-sm font-mono"
            />
            <p className="text-[11px] text-stone-500 mt-1">
              Aucun mot de passe requis. La casse (majuscules / minuscules) n'a pas d'importance.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-950/40 border border-red-900/50 rounded-xl text-red-300 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 flex items-center justify-center gap-2 py-3.5 px-4 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-stone-950 font-bold rounded-xl shadow-lg shadow-amber-950/40 transition-all disabled:opacity-50 cursor-pointer text-sm"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Chargement...
              </>
            ) : (
              <>
                {buttonLabel}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-stone-500">
            <Shield className="w-3.5 h-3.5 text-amber-500/60" />
            <span>Réservé à la promo Clun'ss 225</span>
          </div>
        </form>

        {workflow?.guestModeEnabled && (
          <div className="mt-4 pt-4 border-t border-stone-800/80 relative z-10 space-y-2.5 text-center">
            <div className="text-[10px] font-mono uppercase tracking-widest text-stone-500">
              ou
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onLogin({ buque: 'Invité', famss: 'Démo', isGuest: true })}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/40 text-sky-300 font-semibold rounded-xl transition-all disabled:opacity-50 cursor-pointer text-xs"
            >
              <Eye className="w-4 h-4" />
              <span>Accéder en Mode Invité (Démo)</span>
            </button>
            <p className="text-[11px] text-stone-500 leading-snug">
              Mode démonstration : tes réponses ne sont pas enregistrées dans les statistiques de la
              promo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
