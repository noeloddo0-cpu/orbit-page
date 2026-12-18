<div align="center">

<img src="docs/media/orbit-hero.svg" alt="Orbit, votre espace personnel de jeux, films et séries" width="100%" />

<p>
  <a href="https://github.com/noeloddo0-cpu/orbit-page/releases"><img src="https://img.shields.io/badge/T%C3%A9l%C3%A9chargements-Releases-7779bd?style=for-the-badge" alt="Téléchargements" /></a>
  <img src="https://img.shields.io/badge/Windows-64%20bits-34394d?style=for-the-badge&logo=windows&logoColor=white" alt="Windows 64 bits" />
  <img src="https://img.shields.io/badge/Version-1.3.0-515985?style=for-the-badge" alt="Version 1.3.0" />
</p>

**[Découvrir](#aperçu) · [Fonctionnalités](#fonctionnalités) · [Installer](#installation) · [Développer](#développement)**

</div>

## Aperçu

<img src="docs/screenshots/accueil.png" alt="Accueil classique d’Orbit avec sélection et reprise des jeux" width="100%" />

<p align="center"><sub>Accueil classique · captures réalisées dans Orbit 1.3.0 avec des données de démonstration.</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/bibliotheque.png" alt="Bibliothèque et activité" width="100%" /><br/><b>Bibliothèque</b><br/><sub>Jaquettes, sélection, filtres et activité.</sub></td>
    <td width="50%"><img src="docs/screenshots/fiche-jeu.png" alt="Fiche détaillée d’un jeu" width="100%" /><br/><b>Fiches de jeu</b><br/><sub>Informations, activité, trophées et notes personnelles.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/statistiques.png" alt="Statistiques interactives de jeu" width="100%" /><br/><b>Statistiques</b><br/><sub>Temps de jeu, périodes, calendrier et récapitulatifs.</sub></td>
  </tr>
</table>

## Fonctionnalités

| Espace | Ce que tu peux faire |
| --- | --- |
| **Accueil** | Reprendre une activité, choisir les éléments à l’affiche et personnaliser les sections. |
| **Bibliothèque** | Organiser les jeux et applications, rechercher, filtrer et suivre les sessions. |
| **Orbit Play** | Parcourir les jaquettes, créer des collections et accéder à Big Screen. |
| **Trophées** | Consulter les succès et rapprocher les progressions Steam et les imports PlayStation. |
| **Films et séries** | Tenir une liste, suivre les épisodes et retrouver les visionnages. |
| **Personnalisation** | Choisir un thème, composer l’accueil et enregistrer ses propres réglages. |
| **Données** | Exporter et restaurer ses sauvegardes depuis les réglages. |

## Installation

1. Consulte les [versions GitHub](https://github.com/noeloddo0-cpu/orbit-page/releases).
2. Si un installateur Windows est disponible, télécharge `Orbit-Setup-X.Y.Z.exe` et lance-le.
3. Ouvre **Orbit** depuis le menu Démarrer. Une nouvelle bibliothèque commence vide. Ajoute des titres ou utilise **Importer Steam**.

Pour construire l’installateur 1.3.0 depuis les sources, suis les étapes ci-dessous. Les fichiers d’installation ne sont pas inclus dans le dépôt.

## Développement

Prérequis de développement sous Windows, Node.js 24 et npm.

```powershell
npm ci
npm run app
```

Pour lancer la version navigateur, utilise `npm start`, puis ouvre l’adresse locale affichée. Pour construire l’installateur Windows x64, lance `npm run dist:installer`. Le résultat se trouve dans `dist/`.

Les intégrations facultatives et les commandes de publication sont détaillées dans [le guide de publication](docs/PUBLICATION.md) et [le guide de livraison](docs/RELEASE.md).

## Services et données

- **Steam** permet d’importer les jeux installés sur le PC.
- **Discord** peut servir au suivi des sessions lorsque le bot et la présence sont configurés.
- **TMDB** fournit des informations sur les films et séries avec un jeton configuré dans les réglages. Orbit utilise l’API TMDB sans approbation ni certification de TMDB.
- Les données de l’application de bureau sont conservées dans `%APPDATA%\orbit`. Les sauvegardes s’exportent depuis les réglages.

## Crédits

Les visuels des jeux présentés dans les captures appartiennent à leurs ayants droit. Les noms et les durées des captures servent à illustrer l’interface. Les attributions des composants et thèmes figurent dans [THIRD_PARTY.md](THIRD_PARTY.md). Le code propre à Orbit reste réservé à son auteur.

<div align="center">

[Signaler un problème](https://github.com/noeloddo0-cpu/orbit-page/issues) · [Documentation de livraison](docs/RELEASE.md)

Projet personnel de **noeloddo0-cpu**

</div>
