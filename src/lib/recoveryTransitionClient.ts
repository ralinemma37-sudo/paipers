/**
 * Phase 2D — client Supabase de la page de transition (navigateur uniquement).
 * createBrowserClient (@supabase/ssr 0.8.0) impose detectSessionInUrl: true et un client unique partagé :
 * chargé par la mise en page (DesktopChromeGate → client partagé), il échangeait le code AVANT la page et
 * perdait l'information « récupération ». createServerClient impose au contraire detectSessionInUrl: false et
 * autoRefreshToken: false, avec le MÊME format de cookies. Sur /connexion/recuperation, ce client est le seul
 * (src/lib/supabase.ts le fournit aussi aux composants de la mise en page) : un seul échange possible.
 */
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { requireQaPublicSupabase } from "@/lib/qaIsolation/qaWebConfig";

export const RECOVERY_TRANSITION_PATH = "/connexion/recuperation";

export function isRecoveryTransitionPath(): boolean {
  return typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "") === RECOVERY_TRANSITION_PATH;
}

let cached: ReturnType<typeof build> | null = null;

function build(url: string, anon: string) {
  return createServerClient(url, anon, {
    cookies: {
      getAll() {
        return parseCookieHeader(document.cookie).map((c) => ({ name: c.name, value: c.value ?? "" }));
      },
      setAll(cookies) {
        for (const { name, value, options } of cookies) {
          document.cookie = serializeCookieHeader(name, value, {
            ...options,
            path: "/",
            sameSite: "lax",
            secure: window.location.protocol === "https:",
            httpOnly: false,
          });
        }
      },
    },
  });
}

/** Instance unique (page et mise en page) : jamais deux clients d'authentification sur cette page. */
export function createRecoveryTransitionClient() {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) throw new Error("Configuration Supabase manquante.");
  // AF-04-B (branche QA-A) : cible et clé contrôlées, sinon exception.
  const qa = requireQaPublicSupabase(url, anon);
  cached = build(qa.url, qa.anon);
  return cached;
}
