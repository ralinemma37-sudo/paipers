# Garde opérateur QA-A (AF-04-B)

Protection locale contre les erreurs d'opérateur dans les branches QA-A. Elle **complète** — sans les remplacer —
des comptes, droits et identifiants séparés pour QA-A (Supabase, EAS, Vercel).

- `bin/supabase`, `bin/eas`, `bin/vercel` (+ `.cmd`) : refusent toute commande, rien n'est transmis.
- `Enter-QaGuard.ps1` : à charger dans une session PowerShell (`. .\.qa-guard\Enter-QaGuard.ps1`). Met `bin` en tête
  du PATH **de la session** et filtre `npx`, `npm`, `pnpm`, `yarn` (refus si un outil gardé est invoqué).
- `qa-guard.mjs` : logique commune (testée hors réseau). Les scripts npm `build:*` passent aussi par ce garde.
- `approved-target.json` : approbation locale future, **jamais versionnée** (.gitignore). Même présente, la version
  AF-04-B ne transmet aucune commande.

Limites : un chemin absolu vers l'outil réel, un autre terminal, `--project-ref` ou un jeton d'accès global
contournent ce garde. `--project-ref` ne protège pas toutes les commandes Supabase (le lien `supabase/.temp` et
`--db-url` peuvent viser un autre projet).
