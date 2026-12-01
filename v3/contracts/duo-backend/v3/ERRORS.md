# Contrat d'erreurs

`errorFromPostgrest` applique les règles dans l'ordre suivant :

1. l'indice SQL (`hint`) explicite ;
2. le détail (`detail`) ;
3. le SQLSTATE.

Le code n'est jamais déduit d'un montant ni d'un message traduit.
Depuis la 3.2, le **message exposé** est toujours le message public stable du code (`PUBLIC_MESSAGES`) : le message brut du serveur
(tables, contraintes, montants) n'est jamais recopié.

| Indice / détail | SQLSTATE | Code | Action côté interface |
|---|---|---|---|
| `insufficient_real_funds` | 23514 | `INSUFFICIENT_REAL_FUNDS` | Proposer une affectation ou un montant inférieur |
| `release_funds_first` | 23514 | `RELEASE_FUNDS_FIRST` | Ouvrir le parcours `contribution_release_plan` (R-B5) |
| `envelope_protected` | 23514 | `ENVELOPE_PROTECTED` | Expliquer le double accord (R-B6) |
| `second_member_required` | 42501 | `SECOND_MEMBER_REQUIRED` | « Votre partenaire doit accepter » |
| `admin_catch_up_required` | 55000 | `ADMIN_CATCH_UP_REQUIRED` | Message de support (R-A2) ; pas de nouvel essai automatique |
| `choose_active_envelope` | 23503 | `ENVELOPE_ARCHIVED` | Choisir une enveloppe active |
| `HOUSEHOLD_ARCHIVED` | 55000 | `HOUSEHOLD_ARCHIVED` | Duo archivé, lecture impossible (R-C3) |
| `PERSONAL_SPACE` | 23514 | `PERSONAL_SPACE` | Un espace personnel ne se partage pas |
| `DUO_FULL`, `ALREADY_IN_ANOTHER_DUO` | 23514 / 23505 | idem | Message lot 3 |
| — | 42501 + HTTP 401 (aucun JWT) | `UNAUTHENTICATED` | Connexion (ERR-02, candidat C26) |
| — | 42501 + HTTP 403 (JWT valide, accès refusé) | `FORBIDDEN` | Retour à l'accueil |
| — | 42501 sans statut HTTP | `FORBIDDEN` / `UNAUTHENTICATED` | Compatibilité 3.3 (message de l'exception applicative) |
| — | PGRST301 / PGRST303 (401) | `SESSION_EXPIRED` | Reconnexion ; aucune réémission automatique |
| — | PGRST302 (401, aucun Bearer) | `UNAUTHENTICATED` | Connexion |
| — | 23505 | `IDEMPOTENCY_MISMATCH` | Bug client : même clé, charge différente |
| — | 22023 | `VALIDATION` | Afficher l'erreur de saisie |
| — | 22P02 | `VALIDATION` | Texte non convertible en nombre (qualification HTTP du 27/11) ; le contrat n'émet que des chaînes canoniques |

| — (adaptateur) | — | `CONTRACT_VIOLATION` | Réponse non conforme : incident, aucun affichage de montant |
| — (adaptateur) | — | `SPACE_NOT_INITIALIZED` | Parcours d'activation de l'espace (lot G-A) |

Seules les erreurs `NETWORK` et `RATE_LIMITED` sont rejouables automatiquement.

**3.4.0-candidate (ERR-02, R4-05).** L'adaptateur transmet le statut HTTP : `errorFromPostgrest(e, { httpStatus })`. Un échec de transport
**après** l'envoi d'une commande financière est `UNKNOWN_OUTCOME` (`transportFailure(true)`), jamais `NETWORK` : aucune réémission
automatique ; vérifier `getOperationStatus` dans la **même session et pour le même auteur**, puis réémettre la **même** clé.
La file d'envoi est liée à l'auteur : elle est purgée ou bloquée au changement de compte (ERR-02f).

### Réconciliation d'une commande au résultat inconnu (R4-05, 3.4.0-candidate)

`reconcileUncertain(mutation, observation)` décide :
- jamais sous un autre utilisateur que l'auteur (`blocked/other_user`) ;
- opération trouvée → `confirmed` ;
- statut indisponible → `wait` (n'autorise rien) ;
- **absence momentanée** → `wait` tant que `RECONCILE_POLICY.minNotFoundChecks` (3) absences successives ET `minDelayMs` (5 s)
  depuis l'envoi ne sont pas réunis ; ensuite seulement `resend_same_key` : réémission avec la **même clé et le même contenu**
  (idempotente côté serveur), jamais une nouvelle clé ;
- au-delà de `maxResends` (3) ou sur `IDEMPOTENCY_MISMATCH` → décision de l'utilisateur.
- une consultation **indisponible** (`status_unavailable`) n'autorise rien **et interrompt la série** : le compteur d'absences
  repart de zéro (R4-LIM-05) ; seules des consultations effectives successives comptent.

> **R4-INT-01 — activation réelle interdite.** `reconcileUncertain` ne doit pas être activé en environnement réel tant que le
> serveur ne garantit pas (1) la consultation du statut d'une opération par clé, pour le duo et l'auteur, et (2) une idempotence
> durable (clé conservée au-delà de la fenêtre de réconciliation). Le contrat l'impose : `RECONCILE_REAL_ENVIRONMENT.allowed`
> vaut `false`, `assertReconcileEnvironment('real')` et toute politique `environment: 'real'` lèvent `ReconcileForbiddenError`.
> En attendant, une commande au résultat inconnu reste « inconnue » et la décision revient à l'utilisateur. La levée exige une
> preuve serveur, un arbitrage du propriétaire et une nouvelle version du contrat.
