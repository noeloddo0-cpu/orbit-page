# Interface WPS5 dans Orbit Play

Cette disposition de Big Screen a pour référence les captures et les fonctions de [WPS5 v1.1.2, par angelvc25](https://github.com/angelvc25/WPS5/releases/tag/v1.1.2). Elle est implémentée dans le moteur Electron/HTML d’Orbit. Aucune licence de redistribution n’a été identifiée dans ce tag. Les composants, polices, sons et images du dépôt WPS5 ne sont pas inclus dans l’installeur.

Dans Big Screen, ouvrir **Paramètres → WPS5** pour basculer entre la disposition WPS5 et la disposition classique. Le choix est enregistré localement.

**Importer les titres de WPS5** accepte le fichier local `database.json` de FifthStationUI. Orbit lit les entrées `games[].title`, retire les titres identiques et ouvre l’aperçu d’import habituel. L’utilisateur choisit les jeux à ajouter. Les profils, réglages et chemins de lancement du fichier source ne sont pas transférés. Le lancement continue à utiliser les installations détectées par Orbit.
