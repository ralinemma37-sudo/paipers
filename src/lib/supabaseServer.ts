/**
 * Client Supabase serveur (Server Components / Route Handlers).
 * Ne pas importer depuis un composant client.
 */

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireQaPublicSupabase } from "@/lib/qaIsolation/qaWebConfig";

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) {
    throw new Error("Configuration Supabase manquante (URL ou anon key).");
  }
  // AF-04-B (branche QA-A) : cible et clé contrôlées ; requêtes limitées à QA-A.
  const qa = requireQaPublicSupabase(url, anon);

  const cookieStore = await cookies();

  return createServerClient(qa.url, qa.anon, {
    global: { fetch: qa.fetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component : cookies non mutables ; le proxy rafraîchit la session.
        }
      },
    },
  });
}
