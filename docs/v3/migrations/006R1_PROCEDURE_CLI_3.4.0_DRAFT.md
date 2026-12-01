# G1-OPS-01 — Procédure 006r1, proposition versionnée (NON AUTORISÉE À EXÉCUTER SUR DEV)

Version proposée par Claude : Supabase CLI 3.4.0, non vérifiée sur le binaire (installation refusée dans sa session). Ne pas considérer le guide comme preuve de comportement du binaire. Étape 0 locale uniquement : répertoire outil séparé sur poste personnel, espace suffisant, installer version exacte, vérifier npm dist.integrity et lockfile, version et aide db push / migration list, options --remote, --yes, --dry-run. Neutraliser les variables héritées PG*, PGRST*, SUPABASE*, DATABASE_URL et POSTGRES_* ; ne pas exposer les valeurs. Si écart, arrêt. Utiliser le chemin absolu du binaire vérifié dans toutes les étapes (éviter résolution npx depuis un autre répertoire). Aucun repli v2 automatique. Aucun accès DEV à l'étape 0.

Étapes distantes ci-dessous exclusivement après autorisations opérationnelles distinctes, G1/G7/G8/G10 et vérifications jour J ; ce document n'autorise aucune commande distante. Contrôles de lecture seule nécessaires à G7/G8 seulement après autorisation dédiée ; aucune écriture tant que toutes portes non remplies.

1. Clone/worktree isolé du SHA #23 16deec8435fa1334482c84d36d50773759f73e97, exactement six migrations, vérification SHA256 :
| Fichier | SHA256 |
|---|---|
| 20261120092413_duo_v3_ledger_foundation.sql | 2755fdd4de69d9e9207ad720a581dd0a1a447d4f77cab462b868b4f66bcda3b8 |
| 20261120092416_duo_v3_ledger_integrity.sql | 438955ec549d01eeb1e5eb0b1f478708170205eada314a83a67515c4a2ada271 |
| 20261120092419_duo_v3_posting_rls.sql | 5d3b1fc059492b2e01cd60322e5a1ed20c9eaed2dab72244a62f45a0115d3e63 |
| 20261120102820_duo_v3_transfer_hardening.sql | 185cb02385461ce0cbbc79d707e999bdc8fa440cf0737f02cb57501a6d3f3e7a |
| 20261121050030_duo_v3_privilege_hardening.sql | be7657f33b849d9a549f9bbfa181f381b34026dac1b0f9a2d69105eeb219485d |
| 20261126120000_duo_v3_financial_model_r1.sql | 836354d51c72168a91fb76311388ab12b81f8450cd317d102195e0c2a5b90b67 |

2. Lecture seule : confirmer identité projet DEV, cinq versions appliquées, une seule locale en attente, aucun objet 006r1/lot3/M2, aucun duo/donnée métier. Export/réplique G8 et empreintes conformes ; arrêt si G8-R4. Préserver secrets hors dépôt et logs.
3. En fenêtre exclusive, vérifier de nouveau état, version CLI, six empreintes, export restaurable. Dry-run proposé : db push --remote --dry-run, sans --yes ; exactement 20261126120000 en attente. Toute divergence arrête.
4. Application uniquement sur G10 écrit et toutes portes remplies : commande proposée db push --remote --yes, après validation effective du binaire. Jamais --include-all, migration repair, ou bascule de version implicite.
5. Vérifier six versions, zéro en attente, dev_state_check 74db7168d8099981c5255203d601521f, domaine minor_units séparément (CAT-01), quatre RPC attendues accessibles au rôle authenticated et absence lot3/M2. En cas d'écart : arrêter, geler, appliquer runbook G8 sous autorisation.
6. Consigner preuves expurgées et manifeste. Fermer fenêtre explicitement.

Sources du dossier Claude 05_PROCEDURE_G1_OPS_01_CLI_3.4.0.md : guide officiel de migration v3 (https://supabase.com/docs/guides/local-development/cli/migrating-to-v3), changelog (https://supabase.com/changelog/supabase-cli-v3). Les options ne sont pas indépendamment vérifiées ici ; procédure non exécutable sans étape 0 validée.
