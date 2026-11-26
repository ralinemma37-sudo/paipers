/**
 * Client Supabase service role — API serveur uniquement.
 * Ne jamais importer depuis un composant client.
 * AF-04-B (branche QA-A) : cible QA-A exacte imposée, requêtes limitées à QA-A ; plus d'origine de repli.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createQaGuardedFetch } from "@/lib/qaIsolation/qaIsolation";
import { qaAppOriginOrNull, requireQaServiceSupabaseUrl } from "@/lib/qaIsolation/qaWebConfig";

export function getServiceSupabase(): SupabaseClient {
  const rawUrl =
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!rawUrl || !key) {
    throw new Error("supabase_service_role_missing");
  }
  const url = requireQaServiceSupabaseUrl(rawUrl);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: createQaGuardedFetch(globalThis.fetch.bind(globalThis), [url]) },
  });
}

/** Origine publique QA approuvée, sinon exception (le paramètre est conservé pour les appels existants). */
export function getAppBaseUrl(_req?: Request): string {
  const origin = qaAppOriginOrNull();
  if (!origin) throw new Error("qa_app_origin_not_approved");
  return origin;
}
