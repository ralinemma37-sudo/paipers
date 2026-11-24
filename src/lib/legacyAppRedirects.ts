/**
 * Phase 2B (24/11/2026) — redirections TEMPORAIRES (303 depuis la phase 2D) des anciennes pages de l'appli web vers l'appli unique
 * /app (export web de la V2). Lues par next.config.ts (redirects()), exécutées AVANT src/proxy.ts.
 *
 * Règles de sécurité (contrôlées par legacyAppRedirects.verify.ts) :
 * - jamais /api, /auth/…, /app, /legal, /waitlist, /admin, /_next, /brand ni « / » en source ;
 * - toutes les cibles sont des chemins internes sous /app ; aucune règle permanente ;
 * - 303 (phase 2D) : le navigateur suit TOUJOURS en GET (HEAD reste HEAD). En 307, un ancien POST, PUT, PATCH,
 *   DELETE ou OPTIONS était relancé tel quel sur /app (fichier statique) → 500. Aucune de ces pages n'offrait
 *   d'écriture (pas de Server Action ; avant les redirections, le proxy renvoyait toute méthode vers /login).
 *   La configuration Next ne peut pas filtrer par méthode : un refus exigerait une modification de src/proxy.ts ;
 * - /login reste servie pour la seule destination ?next=/admin/waitlist (parcours admin de src/proxy.ts, dont la
 *   session est lue dans les cookies, que la V2 n'utilise pas). Next teste la DERNIÈRE valeur d'un paramètre
 *   répété : la page /login lit donc elle aussi la dernière valeur de next (voir src/app/login/page.tsx) ;
 * - identifiants de document : UUID complet uniquement.
 *
 * Next recopie toujours la requête d'origine dans la cible, mais la requête écrite dans la cible PRIME
 * (prepare-destination de Next 16). Les règles de connexion vident donc next et redirect : la V2 lit redirect
 * après connexion, et une ancienne valeur ne doit jamais lui être transmise. Les autres paramètres (code…)
 * passent ; les fragments (#access_token…) sont gardés par le navigateur.
 *
 * NE PAS PUBLIER tant que public/app contient l'ancien bundle du 03/11 (phase 3 : nouveau bundle dans le même
 * déploiement).
 */

export type LegacyRedirect = {
  source: string;
  destination: string;
  statusCode: 303;
  has?: { type: "query"; key: string; value?: string }[];
  missing?: { type: "query"; key: string; value?: string }[];
};

/** UUID complet (8-4-4-4-12, version 1 à 8, variante RFC 4122), comme les identifiants de la table documents. */
export const UUID_PATTERN =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}";

/** Cible des règles de connexion : next et redirect vidés (voir l'en-tête). */
export const APP_LOGIN_TARGET = "/app/login?next=&redirect=";

/** Phase 2D : anciens liens e-mail (?code=… ou erreur du fournisseur) → page de transition du site. */
export const RECOVERY_TRANSITION_TARGET = "/connexion/recuperation?next=&redirect=";

/** Seule destination pour laquelle l'ancienne page /login reste servie. */
export const ADMIN_LOGIN_NEXT = "/admin/waitlist";

/** Catégories que la V2 sait ouvrir (app/(tabs)/documents/by-category/[category].tsx, table MAP). */
export const V2_DOCUMENT_CATEGORIES = [
  "factures",
  "facture",
  "contrats",
  "contrat",
  "travail",
  "banque",
  "assurances",
  "assurance",
  "logement",
  "impots",
  "vehicule",
  "autres",
] as const;

/** Sous-pages de /profil qui existent sous le même nom dans la V2. */
export const V2_PROFILE_PAGES = [
  "abonnement",
  "cloud",
  "emails",
  "gmail",
  "informations",
  "outlook",
  "parametres",
  "support",
] as const;

const GENERATE_PAGES = ["rediger-document", "remplir-document", "select-document"] as const;

const r = (source: string, destination: string, extra: Partial<LegacyRedirect> = {}): LegacyRedirect => ({
  source,
  destination,
  statusCode: 303,
  ...extra,
});

/** Ordre significatif : la première règle qui correspond gagne. */
export const LEGACY_APP_REDIRECTS: LegacyRedirect[] = [
  // Authentification. Liens e-mail de l'ancien site d'abord (le code reste dans l'adresse pour la page).
  r("/login", RECOVERY_TRANSITION_TARGET, { has: [{ type: "query", key: "code" }] }),
  r("/login", RECOVERY_TRANSITION_TARGET, { has: [{ type: "query", key: "error_code" }] }),
  r("/login", RECOVERY_TRANSITION_TARGET, { has: [{ type: "query", key: "error_description" }] }),
  r("/login", APP_LOGIN_TARGET, { missing: [{ type: "query", key: "next", value: ADMIN_LOGIN_NEXT }] }),
  r("/signup", "/app/signup"),
  r("/auth", APP_LOGIN_TARGET),

  // Pages de l'appli.
  r("/dashboard", "/app"),
  r("/assistant", "/app/assistant"),
  r("/agenda", "/app/agenda"),
  r("/demarches", "/app/official-services"),
  r("/onboarding", "/app"),
  r("/factures", "/app/generer", { has: [{ type: "query", key: "section", value: "generer" }] }),
  r("/factures", "/app/factures"),
  r("/generer", "/app/generer"),
  r(`/generer/:page(${GENERATE_PAGES.join("|")})`, "/app/generer/:page"),

  // Documents (du plus précis au plus général).
  r("/documents/view", "/app/sign/signature?documentId=:id", {
    has: [
      { type: "query", key: "id", value: `(?<id>${UUID_PATTERN})` },
      { type: "query", key: "sign", value: "1" },
    ],
  }),
  r("/documents/view", "/app/documents/:id", {
    has: [{ type: "query", key: "id", value: `(?<id>${UUID_PATTERN})` }],
  }),
  r("/documents/view", "/app/documents"),
  r("/documents/favorites", "/app/documents/favorites"),
  r("/documents/fusionner", "/app/documents/merge"),
  r(`/documents/:category(${V2_DOCUMENT_CATEGORIES.join("|")})`, "/app/documents/by-category/:category"),
  r("/documents/:rest+", "/app/documents"),
  r("/documents", "/app/documents"),

  // Profil.
  r("/profil/legal", "/app/legal/confidentialite"),
  r(`/profil/:page(${V2_PROFILE_PAGES.join("|")})`, "/app/profil/:page"),
  r("/profil", "/app/profil"),
];
