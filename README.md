# Clé d'Ex 225 — Plateforme Unifiée (Sondage Phase 1 + Premier Vote Phase 2)

Application web unifiée pour la promotion **Clun'ss 225**, construite dans la continuité directe du dépôt [Heorty/Cl-d-Ex-CL225](https://github.com/Heorty/Cl-d-Ex-CL225.git). Elle conserve l'intégralité de la **Phase 1 (Sondage)** en lecture seule/verrouillée et ajoute à la suite la **Phase 2 (Premier Vote & Sélectionneur 3D)**, avec un **onglet Bilan unique** donnant accès aux deux bilans séparés.

---

## Configuration des phases (`workflow`)

Toute la bascule entre phases et le verrouillage sont pilotés dans `config/survey-config.json` sous la clé `workflow` (lue à chaud par le serveur, sans recompiler) :

```json
"workflow": {
  "activePhase": "phase2",
  "phases": {
    "phase1": {
      "label": "Phase 1 — Sondage initial",
      "enabled": true,
      "locked": true
    },
    "phase2": {
      "label": "Phase 2 — Premier Vote",
      "enabled": true,
      "locked": false
    }
  },
  "defaultBilan": "phase2"
}
```

### Paramètres disponibles
- **`activePhase`** (`"phase1" | "phase2" | "bilan"`) : phase vers laquelle l'utilisateur est automatiquement dirigé à la connexion.
- **`phases.phase1.enabled` / `locked`** :
  - `enabled: true` affiche les 3 étapes de la Phase 1 dans la barre du haut (`1. Sondage`, `2. Inspirations`, `3. Questions`).
  - `locked: true` grise et bloque la modification (côté interface et API `POST /api/response` / `POST /api/config`).
- **`phases.phase2.enabled` / `locked`** :
  - `enabled: true` affiche les 2 nouvelles étapes (`4. Propositions`, `5. 3D`).
  - `locked: true` clôture le vote Phase 2 et passe le bilan Phase 2 en lecture seule.
- **`defaultBilan`** (`"phase1" | "phase2"`) : bilan affiché par défaut lorsqu'on clique sur l'onglet unique **Bilan**.

### Surcharge rapide par variables d'environnement (optionnel sur le serveur)
Pour modifier les verrous ou la phase active sur le serveur **sans toucher à `config/survey-config.json`** (et éviter tout conflit Git lors d'un `git pull` ultérieur) :
- `WORKFLOW_ACTIVE_PHASE=phase2` (ou `phase1` ou `bilan`)
- `PHASE1_LOCKED=true` (ou `false`)
- `PHASE2_LOCKED=false` (ou `true`)

---

## Démarche de mise à jour sur GitHub et sur le serveur (sans perte de données)

### Précautions importantes
1. **Ne jamais versionner `data/responses/*.json`** : `.gitignore` exclut `data/responses/*.json`, `node_modules/` et `dist/`. Vérifier avant tout `git push` que `data/responses/` ne contient aucun `.json` (uniquement `.gitkeep`).
2. **Sauvegarde serveur avant `git pull`** : copier `data/responses/` dans un dossier de sauvegarde hors dépôt avant toute opération.
3. **Gestion de `bun.lock` / `package-lock.json` et modifications locales sur le serveur** : l'ancien dépôt contenait `bun.lock`. Si `git status` sur le serveur montre des fichiers modifiés localement (ex. `config/survey-config.json` modifié manuellement en prod), les sauvegarder avant de faire `git pull`.
4. **Innocuité des données existantes** : chaque fichier `<buque>_famss<famss>.json` déjà présent dans `data/responses/` sur le serveur est lu tel quel pour le Bilan Phase 1 et enrichi sur place lors du vote Phase 2 (`voteSwipes`, `voteSuperlikeNotes`, `builds`, `voteSubmittedAt`, `voteUpdatedAt`), sans jamais écraser `answers`, `swipes`, `superlikeNotes`, `submittedAt` ni `updatedAt`.

### Étape 1 — Préparer et pousser depuis ton poste (vers `main` ou une branche dédiée)

> Note Windows / Google Drive (`G:\`) : exécuter Git depuis un dossier local sur `C:\` (ex. `C:\dev\Cl-d-Ex-CL225`) pour éviter les lenteurs ou verrous de synchronisation Google Drive.

```bash
# Cloner le dépôt existant dans un dossier local sain
git clone https://github.com/Heorty/Cl-d-Ex-CL225.git C:\dev\Cl-d-Ex-CL225
cd C:\dev\Cl-d-Ex-CL225

# Copier le contenu de Clé d'EX_Complet (SAUF node_modules, dist et data/responses/*.json)
# Puis vérifier qu'aucun fichier de réponses n'est indexé :
git status
# (Aucune entrée data/responses/*.json ne doit apparaître !)

git add -A
git commit -m "feat: ajout Phase 2 (Premier Vote + 3D) avec Phase 1 verrouillée et workflow configurable"
git push origin main
```

### Étape 2 — Mettre à jour le serveur de production

```bash
# 1. Aller dans le dossier du projet sur le serveur
cd /chemin/vers/Cl-d-Ex-CL225

# 2. Sauvegarder les réponses Phase 1 existantes HORS du dossier git
mkdir -p ~/backups_cle_dex
cp -r data/responses ~/backups_cle_dex/responses_$(date +%Y%m%d_%H%M%S)

# 3. Vérifier l'état Git (s'assurer qu'aucun conflit ne bloque)
git status

# 4. Récupérer la mise à jour depuis GitHub
git pull origin main

# 5. Installer les nouvelles dépendances (inclut three pour la prévisualisation 3D)
npm install
# (ou si tu utilises bun : bun install)

# 6. Compiler le frontend et le serveur
npm run build

# 7. Redémarrer le serveur (ex. PM2)
NODE_ENV=production pm2 restart cle-dex-225 --update-env
# (ou si lancement via systemd / docker, relancer le service / rebuild l'image en conservant le volume ./data)

# 8. Vérifier que le serveur répond et que les réponses sont toujours là
curl http://localhost:3000/api/health
ls -la data/responses/ | head
```

---

## Développement & Tests locaux

```bash
npm install
npm run lint     # Vérification TypeScript
npm run dev      # Développement (http://localhost:3000)
npm run build    # Build production (dist/ + dist/server.cjs)
NODE_ENV=production npm start
```

---

## Structure des dossiers dynamiques

- `config/survey-config.json` : configuration des phases (`workflow`), questions et paramètres
- `public/photos/` : photos historiques de la Phase 1
- `propositions/` : images des propositions Phase 2 (Tinder)
- `selectionneur/anneau/`, `selectionneur/tige/`, `selectionneur/panneton/` : pièces 3D (`.glb`, `.gltf`, `.obj`, `.stl`)
- `textures/` : essences de bois pour le sélectionneur 3D
- `data/responses/` : fichiers JSON individuels des camarades (ignorés par Git, conservés entre mises à jour)
