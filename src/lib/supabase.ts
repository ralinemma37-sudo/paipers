/**
 * Client Supabase navigateur (cookies via @supabase/ssr).
 * Compatible proxy Next.js 16 / protection serveur.
 *
 * Note : les sessions anciennement en localStorage nécessitent une
 * reconnexion après bascule cookies — comportement attendu.
 */

import { createBrowserClient } from "@supabase/ssr";
import { createRecoveryTransitionClient, isRecoveryTransitionPath } from "@/lib/recoveryTransitionClient";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

if (!url) {
  throw new Error(
    "Configuration Supabase manquante : NEXT_PUBLIC_SUPABASE_URL.",
  );
}
if (!anon) {
  throw new Error(
    "Configuration Supabase manquante : NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  );
}

// Phase 2D : sur la page de transition des anciens liens e-mail, client SANS détection automatique du code
// (createBrowserClient l'imposerait et échangerait le code avant la page). Ailleurs : inchangé.
export const supabase = isRecoveryTransitionPath() ? createRecoveryTransitionClient() : createBrowserClient(url, anon);
