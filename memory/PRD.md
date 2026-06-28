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
- ✅ Formations & Référentiels : CRUD formations (onglets), édition blocs + compétences inline, couleur/durée.
- ✅ Planning : CRUD séances (cours/évaluation/atelier/accompagnement), vue à venir/passées.
- ✅ Ressources : CRUD supports (cours/exercice/quiz/document/lien), filtres type/formation.
- ✅ Seed des 3 référentiels types SAMA/SA/SC (éditables) via `POST /api/seed`.
- ✅ Tests : 100 % backend (pytest) + 100 % frontend (Playwright), aucun bug.

## Backlog / prochaines étapes
- P1 : Vue calendrier mensuelle pour le planning ; rattacher des apprenants à une séance.
- P1 : Cascade à la suppression d'une formation (réaffecter/avertir pour les apprenants liés).
- P2 : Export PDF/CSV de la progression d'un apprenant (attestation, bilan de positionnement).
- P2 : Lien ressources ↔ compétences (suggestion de supports selon les compétences non acquises).
- P2 : Authentification si ouverture à plusieurs formateurs.
- P2 : Upload de fichiers pour les ressources (object storage).
