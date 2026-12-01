# Patrimoine financier #7/#11 — archive inerte
Sources exactes, octets d'origine conservés sous extension .js.txt pour empêcher inclusion involontaire dans le code actif. Aucun package.json, workflow ou import. Pour un rejeu, copier dans un répertoire jetable et restaurer les noms .js explicitement. 
- #7 f3e71d3e6019e1db79e11077e786a04ca810a2ba : v3/core/finance.js et finance.test.js.
- #11 22aee4a06eb6a8cbd48d1cf370930cc65a2cd367 : v3/core/finance.edge.test.js.
Blobs Git respectifs e6459c9428f1a79935d5cb00f31a5ae6a37f6c3b, b3468ac3d3ae11c5a79f4c82d1d5e4ae263a216a, e9227812f51295e44781e01c0f5ce166923ad255. Rejeu Claude 6/6 puis 11/11 cumulé aux SHA d'origine, pas de nouvelle exécution ici. Conserver les branches historiques ; aucune fermeture autorisée.
Sprint 4 : portage parseAmount/formatAmount, distinction saisie majeure et unités mineures, six devises EUR/USD/GBP/XAF/XOF/JPY, BigInt et formats canoniques, tests limites et non-régression D-013–D-018. Avertissement de dépassement UX et saisie restent à qualifier. Portage bloque raccordement mobile, pas migration 006r1. HTTP autonome des six devises rapporté acquis localement.
