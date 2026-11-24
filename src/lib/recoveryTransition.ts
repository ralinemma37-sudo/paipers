/**
 * Phase 2D (24/11/2026) — transition des anciens liens e-mail de l'ancien site (récupération du mot de passe,
 * confirmation d'inscription) vers l'appli unique /app. Logique pure, testée par recoveryTransition.verify.ts.
 *
 * Faits établis (auth-js 2.93.3, preuve fictive phase 2C) :
 * - l'ancien site demande ces liens en PKCE ; le vérificateur reste dans SES cookies (même origine) ;
 * - resetPasswordForEmail stocke le vérificateur avec le suffixe /PASSWORD_RECOVERY ; l'échange explicite
 *   renvoie alors redirectType = "PASSWORD_RECOVERY" ; une inscription ou une connexion renvoie null ;
 * - la détection automatique dans l'URL perd cette information : elle est donc DÉSACTIVÉE ici ;
 * - sans vérificateur (autre navigateur), l'échange échoue sans appel réseau ; il est à usage unique.
 */

/** Code d'autorisation PKCE émis par Supabase Auth : un UUID. */
const AUTH_CODE_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const ERROR_KEYS = ["error", "error_code", "error_description"];

export type TransitionInput =
  | { kind: "code"; code: string }
  | { kind: "expired" }
  | { kind: "invalid"; reason: "ambiguous" | "malformed" | "missing" | "provider_error" };

/**
 * Lit l'adresse UNE fois : un seul code bien formé, aucun paramètre d'erreur. Toute ambiguïté = refus, sans
 * échange. `search` et `hash` viennent de window.location.
 */
export function readTransitionInput(search: string, hash: string): TransitionInput {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const h = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const errors = ERROR_KEYS.flatMap((k) => [...q.getAll(k), ...h.getAll(k)]);
  const codes = [...q.getAll("code"), ...h.getAll("code")];
  if (errors.length > 0) {
    const all = errors.join(" ").toLowerCase();
    if (codes.length > 0) return { kind: "invalid", reason: "ambiguous" };
    return /otp_expired|expired|flow_state_expired/.test(all) ? { kind: "expired" } : { kind: "invalid", reason: "provider_error" };
  }
  if (codes.length === 0) return { kind: "invalid", reason: "missing" };
  if (codes.length > 1) return { kind: "invalid", reason: "ambiguous" };
  if (h.has("access_token") || h.has("refresh_token") || q.has("access_token")) return { kind: "invalid", reason: "ambiguous" };
  return AUTH_CODE_RE.test(codes[0]!) ? { kind: "code", code: codes[0]! } : { kind: "invalid", reason: "malformed" };
}

export type ExchangeOutcome =
  | { ok: true; redirectType: string | null; userId: string; recoverySentAt: string | null }
  | { ok: false; errorName: string; errorCode: string | null };

export type TransitionDecision =
  /** Nouveau mot de passe : seulement avec la preuve du parcours de récupération. */
  | { screen: "new_password"; otherAccountWasOpen: boolean }
  /** Lien de confirmation ou de connexion : message neutre, aucune saisie de mot de passe. */
  | { screen: "confirmed" }
  | { screen: "other_browser" }
  | { screen: "expired" }
  | { screen: "invalid" };

const RECOVERY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Décision après l'échange. Le formulaire exige : redirectType PASSWORD_RECOVERY (vérificateur créé par une
 * demande de récupération dans CE navigateur) ET une demande de récupération enregistrée côté serveur
 * (recovery_sent_at) de moins de 24 h. redirectType null n'est jamais présenté comme une confirmation certaine :
 * le message reste neutre (« lien validé »).
 */
export function decideTransition(
  outcome: ExchangeOutcome,
  previousUserId: string | null,
  now = Date.now(),
): TransitionDecision {
  if (!outcome.ok) {
    if (outcome.errorName === "AuthPKCECodeVerifierMissingError") return { screen: "other_browser" };
    if (/expired|flow_state_expired|otp_expired/i.test(outcome.errorCode ?? "")) return { screen: "expired" };
    return { screen: "invalid" };
  }
  if (outcome.redirectType === "PASSWORD_RECOVERY") {
    const sent = outcome.recoverySentAt ? Date.parse(outcome.recoverySentAt) : NaN;
    if (!Number.isFinite(sent) || now - sent > RECOVERY_MAX_AGE_MS || sent - now > 5 * 60 * 1000) {
      return { screen: "invalid" };
    }
    return { screen: "new_password", otherAccountWasOpen: previousUserId != null && previousUserId !== outcome.userId };
  }
  return { screen: "confirmed" };
}

export const PASSWORD_MIN = 8;
/** Limite de bcrypt (72 octets) : au-delà, la fin du mot de passe serait ignorée. */
export const PASSWORD_MAX_BYTES = 72;

export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < PASSWORD_MIN) return `Au moins ${PASSWORD_MIN} caractères.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return "Mot de passe trop long.";
  if (password.trim() !== password) return "Pas d’espace au début ni à la fin.";
  if (password !== confirm) return "Les deux mots de passe ne sont pas identiques.";
  return null;
}

/** Adresse de retour vers l'appli : jamais de jeton, de code ni de session. */
export const APP_LOGIN_AFTER_RESET = "/app/login?passwordUpdated=1";
export const APP_LOGIN = "/app/login";
