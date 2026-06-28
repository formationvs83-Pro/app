# PRD — Atelier · Pilotage de formation

## Problème initial
Formatrice professionnelle pour adultes intervenant sur 3 formations RNCP niveau bac (SAMA, SA, SC).
Particularité : **entrées permanentes** → chaque apprenant est complètement décalé dans les apprentissages.
Besoin : un outil de pilotage **mono-utilisateur (formatrice seule), sans authentification**, combinant suivi de
progression individuelle, gestion des sessions, contenus pédagogiques, et gestion du décalage.

## Personas
- **La formatrice** (utilisatrice unique) : pilote l'ensemble, saisit référentiels, apprenants, valide les compétences.

## Choix utilisateur
- Objectif : tout combiné (suivi + planning + contenus)
- Utilisateur : formatrice seule
- Décalage géré par : modules/compétences validés au rythme de chacun **+** positionnement par date d'entrée
- Référentiels : fournis par l'utilisatrice (donc éditables dans l'app)
- Authentification : aucune pour démarrer

## Architecture
- **Backend** : FastAPI + MongoDB (motor). IDs uuid string. Tous endpoints sous `/api`.
  - Logique clé `compute_metrics()` : pct_reel = compétences acquises / total ; pct_attendu = jours écoulés depuis
    date_entree / (duree_mois×30.4) ; etat = a_jour (écart≥-5) / leger_retard (≥-20) / retard.
- **Frontend** : React + Tailwind + shadcn/ui. Charte « Organic & Earthy » (vert #2D4A22, fond #F9F8F6, fonts Work Sans / IBM Plex Sans).
- Collections Mongo : formations (avec blocs/compétences imbriqués), apprenants (avec progression map), sessions, ressources.

## Implémenté (juin 2026)
- ✅ Tableau de bord : 4 stats (actifs, à jour, léger retard, en retard), répartition par formation, prochaines séances.
- ✅ Apprenants : CRUD complet, recherche + filtres (formation/statut), barre de progression duale (réel vs attendu), badge d'état.
- ✅ Détail apprenant : référentiel par blocs, validation de compétences (non démarré / en cours / acquis), métriques de positionnement.
- ✅ Formations & Référentiels : CRUD formations (onglets), édition blocs + compétences inline, couleur, **objectif en jours de formation (jours_cibles)**.
- ✅ Planning : **vue calendrier mensuelle** (jours fériés/fermetures grisés et marqués) + vue liste ; CRUD séances ; **rattachement d'apprenantes** à chaque séance ; **génération automatique de séances récurrentes** (mardi/jeudi ou autres jours) qui saute les fériés/fermetures sans doublon.
- ✅ **Export PDF du bilan de positionnement** par apprenante (reportlab) : identité, rythme, métriques (réel/attendu/écart, jours suivis/cibles) et référentiel détaillé avec statut par compétence.
- ✅ **Liens Google Drive** : par formation (dossier des supports) et par ressource ; affichés sur la fiche apprenante (carte « Espace de travail ») pour que chacune retrouve quoi travailler.
- ✅ **Absences individuelles** (stage, congés) par apprenante : déduites des jours de cours suivis (en plus des fériés/fermetures).
- ✅ Tableau de bord : section « Apprenantes & dates de formation » (début → fin + état d'avancement).
- ✅ **Données réelles saisies** : 11 apprenantes (SAMA/SA/SC) avec dates/rythmes ; 4 fins de parcours en révision (100 % acquis).
- ✅ Ressources : CRUD supports (cours/exercice/quiz/document/lien), filtres type/formation, **liaison ressource ↔ compétence**.
- ✅ Recommandation automatique : panneau « Supports recommandés à travailler » sur la fiche apprenant (supports liés aux compétences non acquises).
- ✅ **Rythme par apprenante** : jours de présence configurables (Lun→Ven, défaut Mar+Jeu). SAMA = mardi+jeudi ; SA/SC variables selon la direction de l'école. Le positionnement attendu = nombre réel de jours de cours suivis (vrais mardis/jeudis écoulés) ÷ jours_cibles.
- ✅ Formation SC restructurée : un seul bloc **AT1 — « Assurer les travaux administratifs de secrétariat au quotidien »**.
- ✅ Tests : 100 % backend (pytest) + frontend (Playwright) sur 3 itérations, aucun bug ouvert.

## Modèle de calcul du positionnement
- `formation.jours_cibles` : nombre de jours de cours pour valider le titre (SAMA 90, SA 75, SC 90 par défaut, éditable).
- `apprenant.jours_presence` : liste parmi mardi/jeudi (ou autre jour) → 1 ou 2 jours/semaine, propre à chaque apprenante.
- `jours_suivis` = nombre réel de jours de présence (weekdays cibles) entre date_entree et aujourd'hui, **hors jours fériés français (fixes + mobiles : Pâques, Ascension, Pentecôte) et hors fermetures de l'école (17→31 août et 17→31 décembre)**.
- `pct_attendu` = jours_suivis / jours_cibles ; `etat` = a_jour (écart≥-5) / leger_retard (≥-20) / retard.

## Backlog / prochaines étapes
- P1 : Vue calendrier mensuelle pour le planning ; rattacher des apprenants à une séance.
- P1 : Cascade à la suppression d'une formation (réaffecter/avertir pour les apprenants liés).
- P2 : Export PDF/CSV de la progression d'un apprenant (attestation, bilan de positionnement).
- P2 : Lien ressources ↔ compétences (suggestion de supports selon les compétences non acquises).
- P2 : Authentification si ouverture à plusieurs formateurs.
- P2 : Upload de fichiers pour les ressources (object storage).
