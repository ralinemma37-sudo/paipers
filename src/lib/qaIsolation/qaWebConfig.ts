/**
 * AF-04-B — garde-fous web de la branche QA-A (Next.js). Configuration absente, invalide ou ambiguë = refus.
 * Les variables NEXT_PUBLIC_* sont lues en accès statique (process.env.NEXT_PUBLIC_…) pour être intégrées au build.
 * Configuration publique et configuration privilégiée sont séparées : la clé service_role n'est jamais lue ici
 * pour un client public, et une clé privilégiée présentée comme clé publique est refusée.
 */
import approved from "../../../qa-isolation/qa-a-approved.json";
import {
  checkSupabaseUrl,
  checkWebOrigin,
  createQaGuardedFetch,
  evaluateQaClientConfig,
  isExplicitApproval,
} from "./qaIsolation";

export type QaPublicSupabase = { url: string; anon: string; fetch: typeof fetch };

/** Contrôle de la configuration publique (mode qa-a, QA-A exacte, clé approuvée). */
export function evaluateQaPublicSupabase(url: string | undefined, anon: string | undefined) {
  return evaluateQaClientConfig({ appEnv: process.env.NEXT_PUBLIC_PLAIDOC_ENV, url, key: anon }, approved);
}

/** Client public autorisé, ou exception (aucune initialisation réseau). */
export function requireQaPublicSupabase(url: string | undefined, anon: string | undefined): QaPublicSupabase {
  const status = evaluateQaPublicSupabase(url, anon);
  if (!status.ok) throw new Error(`[Plaidoc QA-A] Configuration Supabase refusée (${status.reason}).`);
  return { url: status.url, anon: status.key, fetch: createQaGuardedFetch(globalThis.fetch.bind(globalThis), [status.origin]) };
}

/** Variante sans exception : null si la configuration est refusée. */
export function qaPublicSupabaseOrNull(url: string | undefined, anon: string | undefined): QaPublicSupabase | null {
  try {
    return requireQaPublicSupabase(url, anon);
  } catch {
    return null;
  }
}

/** Adresse serveur (clé service_role) : uniquement QA-A, en mode qa-a. */
export function requireQaServiceSupabaseUrl(raw: string | undefined): string {
  if ((process.env.NEXT_PUBLIC_PLAIDOC_ENV ?? "").trim() !== "qa-a") throw new Error("[Plaidoc QA-A] Mode QA absent (NEXT_PUBLIC_PLAIDOC_ENV).");
  const target = checkSupabaseUrl((raw ?? "").trim());
  if (!target.ok) throw new Error(`[Plaidoc QA-A] Cible serveur refusée (${target.reason}).`);
  return target.url;
}

/** Origine publique du site QA (approuvée ; boucle locale approuvée admise), ou null. */
export function qaAppOriginOrNull(): string | null {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").trim().replace(/\/$/, "");
  const r = checkWebOrigin(raw, approved, { allowLoopback: true });
  return r.ok ? r.origin : null;
}

/** Adresse de retour OAuth : seulement sous une origine QA approuvée (jamais la boucle locale), sinon "". */
export function qaOAuthRedirectOrEmpty(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  const m = /^(https:\/\/[^/?#]+)(\/[^?#]*)$/.exec(value);
  if (!m) return "";
  const r = checkWebOrigin(m[1], approved, { allowLoopback: false });
  return r.ok ? value : "";
}

/** Service externe activé seulement par une valeur explicite « approved:AUT-… » (jamais 1 / true). */
export function qaServiceApproved(name: "OPENAI" | "EMAIL_SEND"): boolean {
  return isExplicitApproval(name === "OPENAI" ? process.env.QA_A_ALLOW_OPENAI : process.env.QA_A_ALLOW_EMAIL_SEND);
}

/** Envoi d'e-mail : activation explicite ET chaque destinataire dans QA_A_TEST_RECIPIENTS. */
export function qaEmailRecipientsAllowed(recipients: string[]): boolean {
  if (!qaServiceApproved("EMAIL_SEND")) return false;
  const allowed = (process.env.QA_A_TEST_RECIPIENTS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  if (recipients.length === 0) return false;
  return recipients.every((r) => allowed.includes(r.trim().toLowerCase()));
}
