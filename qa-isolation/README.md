# Isolation QA-A (AF-04-B)

`qa-a-approved.json` est la configuration de référence **approuvée par l'opérateur**. Elle est volontairement
bloquante tant qu'elle n'est pas complétée :

| Champ | Valeur initiale | Effet tant qu'il est vide |
|---|---|---|
| `approvedPublicKeySha256` | `[]` | aucune clé Supabase publique acceptée → démarrage bloqué |
| `approvedWebOrigins` | `[]` | OAuth, récupération de compte, liens web et export qa-a refusés |
| `approvedLoopbackOrigins` | localhost / 127.0.0.1 port 3000 | seule boucle locale admise (jamais pour OAuth) |
| `easProjectId` | `null` | OTA désactivée, build et publication bloqués |
| `iosQaIdentifiersApproved` | `false` | build iOS QA bloqué (identifiants et App Group Apple non approuvés) |

Règles (code : `src/lib/qaIsolation/qaIsolation.js`) :
- cible Supabase : exactement `https://ccegqmimjymgonocswsk.supabase.co` ; production, QA-travail et QA-B refusés ;
- clé publique : empreinte SHA-256 dans la liste approuvée **et**, pour un JWT, `ref` = QA-A et `role` = `anon`
  (lecture non vérifiée cryptographiquement : ce n'est pas une authentification) ; clés privilégiées refusées ;
- services externes : activés seulement par une valeur explicite `approved:AUT-…`, service par service.

Aucune clé, empreinte, origine ou identifiant réel n'est inscrit ici sans approbation.
