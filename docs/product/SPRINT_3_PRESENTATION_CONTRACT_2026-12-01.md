# Sprint 3 Premium Enveloppes — spécification de présentation V3.3, 01/12/2026
Statut : proposition de conception, aucun code RN ni Figma modifié. Sources : #30 98f030a5d8ce4ea8c4fabb777b1cdc9e8293218d (SPRINT_3_EXECUTION_LAB_2026-11-27.md), SPRINT_3_ENVELOPES_UX.md sur main, #26 64a0e0f4ff353c25b2f40ac6844eebb55094b313 (envelopeRead.contract.ts, envelopeMapper.ts, duoBackend.contract.ts). D1–D7 prévalent, maturité 53,81 %. Les réserves C26-01–05 sont en cours de qualification Claude ; ne pas assimiler cette proposition à un correctif validé.
## Parcours E01–E10
| Écran | Contenu et acceptance proposée |
|---|---|
| E01 Commun | Sélecteur scope, période, synthèse fonds réels affectés et sous-totaux protection, liste ordinaire défilante, section protégée, réserve budgétaire séparée des fonds réels non affectés. Bas de navigation fixe, safe areas, dernier élément atteignable à 200%, retour détail conserve position par scope/période. |
| E02 Personnel | Même structure mais lecture autorisée du propriétaire seulement, aucune donnée ou agrégat commun/partenaire ; changement de compte invalide contexte. |
| E03 Détail alimentation/réalisées | Disponible réel prioritaire, cible, affecté, report, dépenses, restant et opérations réalisées séparées. |
| E04 Détail à venir | Opérations futures distinctes ; montant simulé explicitement étiqueté, prévision cloud non disponible sans modèle ; pas de mutation. |
| E05 Vacances protégée | Montant visible aux deux partenaires actifs, protection et lift_pending textuels ; aucune action de levée réelle. |
| E06 Réserve commune | Réserve budgétaire vs fonds non affectés, aucun transfert actif, aucune création de trésorerie. |
| E07 Répartition | Prototype non opérant, objectifs et contributions attendues distincts ; pas de dette automatique. |
| E08 Personnalisation | Aperçu visuel uniquement, aucune persistance ni changement d'icône/couleur réel. |
| E09 Accord | Aperçu demande/attente/deuxième partenaire ; jamais auto-approbation ; aucun CTA actif. Cas duo seul non arbitré. |
| E10 États financiers | États cumulables, montant exact, déficit, non-financé, dépassement, indisponibilité, incident, chargement, erreur, offline, archive. |
## Contrat de présentation réconcilié
Importer conceptuellement CurrencyCode et MINOR_DIGITS (EUR USD GBP XAF XOF JPY) de #26 ; ne pas dupliquer une enum divergente à trois devises. Money = minor string + currency. Les capacités source sont available(value), partial(value,basis,missing), not_available(reason), not_declared. Simulation est une provenance de fixture de présentation distincte, pas un état du contrat serveur. Ne convertir ni null ni liste vide en zéro financier. Garder source/version/asOf/viewer/scope/duo/période et épisode session. Le mapper historique unknown-viewer ne doit pas servir au provider réel. Pas de calcul de solde en JS Number, pas de réconciliation arbitraire côté UI. Ratio exact de consommation issu du contrat ; dénominateur non positif = non applicable, barre bornée visuellement mais dépassement chiffré intact. Contrat source 3.3 candidate, ne pas écrire d'adaptateur cloud.
| État | Présentation proposée |
|---|---|
| available | montant exact, devise et libellé |
| partial | montant avec intitulé « Prévision partielle » et composantes manquantes ; pas de confusion avec complet |
| not_available | tiret et raison intelligible |
| not_declared | « Non renseigné », pas zéro |
| fixture simulation | badge texte « Simulation », provenance démo, jamais confirmé cloud |
| integrity incident | alerte, masquer fonds concernés et actions ; pas de cache ancien présenté comme actuel, C26-01/04 à qualifier |
| stale/offline | dernière synchro explicite si même session autorisée ; aucune donnée en cas de révocation |
| protection lift_pending | protection conservée, « Levée en attente » |
Les états peuvent se cumuler. Contraste, lecteur d'écran, labels indépendants de couleur, 44 pt minimum proposé pour actions.
## Fixtures exactes (historique, EUR, report et mouvements internes nuls)
Objectifs 2000, fonds affectés 1600, dépenses 960, disponible affecté 640, protégé 150, hors protection 490, réserve budgétaire 0, prévision démo 655 (non cloud). Ne pas assimiler fonds affectés à trésorerie totale sans preuve des fonds non affectés. Alimentation 400/300/185 → réel 115, budget restant 215, non financé 100. Lecture personnelle 60/50/15 → 35. Cas distinct 500/300/42,50 → réel 257,50, budget restant 457,50, non financé 200. Objectif seul : zéro réel uniquement si source disponible et confirmé, sinon indisponible. Prévisions complètes non modélisées. Tester négatifs, montants longs, zéro, six devises, report, réserve, séparation des livres.
## Plan de recette S3
ENV-01–20 historiques maintenus ; ENV-01 corrigé sémantiquement par disponibilité explicite. 90 cellules E01–E10 × 360/390/430 pt × 100/135/200% : chacune reste non exécutée pour la version proposée. Les 5 variantes et une vue étendue du 27/11 sont preuves statiques seulement. Vérifier géométrie E01 (ancien contenu jusqu'à 1317), scroll interactif, focus, taille système effective, texte sans troncature, contraste, reduced motion, accès retour et changements de scope. Ajouter cas C26-01–05 après retour Claude ; ne pas prétendre qu'ils sont corrigés. E07–09 prototype seulement. Aucune modification du candidat #28, Figma V3.0.7, du backend ou du contrat métier. Nouvelle implémentation RN et fusion nécessitent arbitrage distinct.
