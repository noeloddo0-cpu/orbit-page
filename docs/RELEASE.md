# Publier une version d’Orbit

## Copie de référence

La copie de référence est **`Orbit-GitHub`**. Toutes les modifications, les tests et les builds partent de ce dépôt. La copie `discord-bridge` est une archive de lecture seule : elle ne doit plus recevoir de modifications à la main.

## Avant de construire

1. Vérifier que la branche est propre : `git status --short` ne doit rien afficher.
2. Vérifier la version dans `package.json` et `package-lock.json`.
3. Mettre à jour `CHANGELOG.md` avec une entrée datée, en français.
4. Lancer :

   ```powershell
   npm ci
   npm run check
   npm audit --omit=dev
   ```

5. Vérifier que `npm ls express --depth=0` ne montre plus de dépendance directe.
6. Construire depuis un clone propre, pas depuis un dossier de travail modifié :

   ```powershell
   git clone <dépôt> orbit-release
   cd orbit-release
   npm ci
   npm test
   npm run dist:installer
   ```

## Contenu attendu de l’installateur

- `desktop-main.js`, `desktop-preload.cjs`, `bridge.js`, `bibliotheque.html`, `launcher.js`, `launcher.css`.
- `orbit-log.mjs`, `orbit-backup.mjs`, `orbit-secrets.mjs`, `orbit-library.mjs`, `orbit-import.mjs`, `steam-achievements.mjs`, `steam-local.mjs` et les modules cinéma/statistiques.
- Les 13 thèmes enregistrés, leurs polices et licences.
- `THIRD_PARTY.md`, `THIRD-PARTY-NOTICES.md`, `icon.svg`.
- Aucun fichier de données personnel : ni `library.json`, ni `cinema.json`, ni `meta.json`, ni `covers/`, ni `backups/`, ni `.env`, ni `config.json`, ni `tmdb-api-key.txt`, ni `secrets.json`.

## Mises à jour depuis Orbit

À partir de la version 1.0.41, Orbit installé sur Windows vérifie la dernière release stable du dépôt officiel au démarrage, puis toutes les quatre heures. Le fichier attendu est `Orbit-Setup-X.Y.Z.exe` sous le tag `vX.Y.Z`. Le téléchargement est vérifié avec le SHA-256 fourni par GitHub. Une release en brouillon reste invisible pour l’application.

Pour les versions développées sur ce PC, `npm run dist:installer` écrit aussi `dist/orbit-update.json` après la construction. Dans **Réglages → Mises à jour → Source des mises à jour**, choisir une fois le dossier `dist` de cette copie de travail. Orbit vérifie alors ce dossier toutes les minutes. Incrémenter la version pour chaque livraison. **Utiliser GitHub** réactive le canal public.

Le bouton **Redémarrer pour mettre à jour** enregistre les données et vérifie une sauvegarde avant de démarrer la mise à jour Windows en mode silencieux. Le choix du moment du redémarrage appartient à l’utilisateur.

## Après le build

1. Noter la taille de l’installateur et calculer son empreinte :

   ```powershell
   Get-FileHash .\dist\Orbit-Setup-1.0.35.exe -Algorithm SHA256
   ```

2. Installer dans un dossier de test et vérifier :
   - sur une **copie isolée**, ajouter des noms avec un doublon : vérifier l’aperçu, choisir **Fusionner**, appliquer, exporter le rapport en JSON puis en CSV, et annuler dans les 30 secondes ;
   - importer un CSV avec accents, homonymes, doublons exacts et une ligne invalide : vérifier le mapping, l’aperçu, le refus de la ligne invalide et l’annulation exacte ;
   - préparer un aperçu **Steam** et vérifier qu’aucun jeu n’est écrit avant « Appliquer » ;
   - l’icône de la fenêtre et de la zone de notification ;
   - l’ouverture de la bibliothèque et d’Orbit Play ;
   - les 13 thèmes ;
   - `Ctrl+Alt+O` et le mini-mode ;
   - **Réglages → Santé et diagnostic** : prévisualiser une correction, l’annuler, ignorer une anomalie avec justification puis la réactiver ;
   - sur une **copie isolée** des données, sélectionner plusieurs jeux, changer leur statut, annuler, les supprimer puis les restaurer ; enregistrer une vue et la retrouver après redémarrage ;
   - **Créer une sauvegarde** puis **Tester la dernière** ;
   - une session manuelle démarrage/arrêt, puis **Voir toutes les sessions** : modification, découpage, fusion et annulation d’une suppression ;
   - sur une **copie isolée** des données, la migration v2 en dry-run, puis le renommage d’un jeu, la suppression et l’annulation : sessions, favoris et jaquettes conservés ;
   - sur une **copie isolée**, ouvrir une fiche jeu, modifier tous les champs, enregistrer avec **Ctrl+Entrée**, recharger et vérifier **Ma fiche Orbit Play** ; renommer puis revenir au titre d’origine ; vérifier au clavier, le focus piégé, la garde des modifications et trois thèmes ;
   - une requête `POST /api/flush` sans jeton doit répondre 403 ;
   - après le premier lancement, `config.json` ne contient plus `botToken` et `secrets.json` existe dans le dossier de données ;
   - l’absence de données de test dans le dossier utilisateur réel.

3. Publier l’installateur et son SHA-256 dans la version GitHub.
4. Taguer `v1.0.35` et pousser le tag.

## Migration v2 des données réelles

La migration a été appliquée le 23 novembre 2026 après sauvegarde vérifiée. La sauvegarde de référence est `%APPDATA%\orbit\backups\2026-11-23T00-44-14-486Z`.

Contrôle effectué après migration :

- 273 jeux et 198 sessions conservés ;
- aucun champ de jeu modifié, aucun horaire de session modifié ;
- 2 favoris, 619 jaquettes et 277 alias conservés ;
- 19 métadonnées orphelines dans `_orphans` et 4 doublons archivés dans `_archived`, sans suppression ;
- 16 sessions orphelines toujours signalées, jamais supprimées.

Pour revenir en arrière :

```powershell
node scripts\migrate-v2.mjs --rollback latest
```

Le script utilise `%APPDATA%\orbit` par défaut. La commande remplace l’état courant par la sauvegarde vérifiée et conserve l’état remplacé dans un nouveau dossier de sauvegarde.

## Retour arrière

- Conserver l’installateur précédent et son SHA-256.
- Ne jamais supprimer `%APPDATA%\orbit` lors d’une réinstallation.
- En cas de problème de données, restaurer une sauvegarde vérifiée depuis **Réglages → Données et sauvegardes**. Le fichier abîmé est conservé en `.corrupt-<horodatage>`.

## Signature Windows

L’installateur n’est pas signé. La configuration Authenticode pourra être ajoutée quand un certificat sera disponible. Tant que ce n’est pas le cas, SmartScreen peut afficher un avertissement : ne pas promettre le contraire dans les notes de version.
