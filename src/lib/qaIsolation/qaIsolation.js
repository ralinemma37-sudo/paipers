/**
 * AF-04-B (26/11/2026) — garde-fous d'isolation QA-A, communs à l'appli (Expo), au web (Next.js) et aux outils.
 * JavaScript ESM pur, sans dépendance ni accès réseau : le même fichier est importé par l'application et par
 * ses autotests (Node 20). Les types sont dans qaIsolation.d.ts.
 *
 * Règles :
 *  - la seule cible Supabase admise est QA-A (adresse exacte, sans variante) ;
 *  - une clé publique n'est admise que si son empreinte SHA-256 figure dans la configuration approuvée
 *    (qa-isolation/qa-a-approved.json) ; pour un JWT, ref et rôle sont AUSSI contrôlés. Ce décodage n'est pas
 *    vérifié cryptographiquement : il sert seulement à refuser plus tôt une clé manifestement étrangère ;
 *  - toute configuration absente, invalide ou ambiguë bloque (aucun repli, aucune adresse de remplacement).
 */

export const QA_A_ENV = "qa-a";
export const QA_A_REF = "ccegqmimjymgonocswsk";
export const QA_A_SUPABASE_URL = "https://ccegqmimjymgonocswsk.supabase.co";
/** Projets interdits (production, QA-travail, QA-B) : présents ici uniquement pour être refusés. */
export const FORBIDDEN_SUPABASE_REFS = Object.freeze(["niswlabgtaazsotjhnxg","ydoqfakdjbthqifzgcxs","ntjvysqhbqixtmfyjkgg"]);
/** Origines web commerciales réelles : jamais admises comme origine QA, même si elles étaient listées. */
export const FORBIDDEN_WEB_HOSTS = Object.freeze(["plaidoc.fr","www.plaidoc.fr","paipers.vercel.app"]);

const APPROVAL_PATTERN = /^approved:AUT-[A-Z0-9][A-Z0-9-]{2,59}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const HTTPS_ORIGIN_PATTERN = /^https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/;
const LOOPBACK_ORIGIN_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1):([1-9][0-9]{1,4})$/;

function refuse(reason) {
  return { ok: false, reason };
}

/** Texte ASCII imprimable seulement (les clés et adresses attendues le sont toujours). */
function isPrintableAscii(value) {
  if (typeof value !== "string" || value.length === 0) return false;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 0x21 || c > 0x7e) return false;
  }
  return true;
}

function containsForbiddenRef(value) {
  for (const ref of FORBIDDEN_SUPABASE_REFS) if (value.indexOf(ref) !== -1) return true;
  return false;
}

// ---------- SHA-256 (FIPS 180-4), sur texte ASCII ----------
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
];

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

/** Empreinte SHA-256 (hexadécimal minuscule) d'un texte ASCII ; null si le texte n'est pas ASCII. */
export function sha256HexAscii(text) {
  if (typeof text !== "string") return null;
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c > 0x7f) return null;
    bytes.push(c);
  }
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const high = Math.floor(bitLength / 0x100000000);
  const low = bitLength >>> 0;
  bytes.push((high >>> 24) & 0xff, (high >>> 16) & 0xff, (high >>> 8) & 0xff, high & 0xff);
  bytes.push((low >>> 24) & 0xff, (low >>> 16) & 0xff, (low >>> 8) & 0xff, low & 0xff);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t++) {
      const j = off + t * 4;
      w[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  return h.map((x) => x.toString(16).padStart(8, "0")).join("");
}

// ---------- JWT (lecture NON vérifiée des déclarations) ----------
const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64UrlToAscii(part) {
  if (typeof part !== "string" || part.length === 0 || part.length > 4096) return null;
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < part.length; i++) {
    const idx = B64URL.indexOf(part[i]);
    if (idx === -1) return null;
    value = (value << 6) | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      const code = (value >>> bits) & 0xff;
      if (code > 0x7f) return null;
      out += String.fromCharCode(code);
    }
  }
  return out;
}

/** Déclarations d'un JWT, SANS vérification de signature ; null si la forme n'est pas celle d'un JWT. */
export function decodeJwtClaimsUnverified(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0].startsWith("eyJ")) return null;
  const json = base64UrlToAscii(parts[1]);
  if (json === null) return null;
  try {
    const claims = JSON.parse(json);
    return claims && typeof claims === "object" && !Array.isArray(claims) ? claims : null;
  } catch {
    return null;
  }
}

// ---------- configuration approuvée ----------
/** La configuration approuvée doit désigner QA-A et rien d'autre ; sinon tout est refusé. */
export function checkApprovedConfig(approved) {
  if (!approved || typeof approved !== "object") return refuse("approved_config_missing");
  if (approved.schema !== 1) return refuse("approved_config_schema");
  if (approved.supabaseRef !== QA_A_REF || approved.supabaseUrl !== QA_A_SUPABASE_URL) return refuse("approved_config_target");
  const lists = ["approvedPublicKeySha256", "approvedWebOrigins", "approvedLoopbackOrigins"];
  for (const name of lists) if (!Array.isArray(approved[name])) return refuse("approved_config_list_" + name);
  for (const fp of approved.approvedPublicKeySha256) if (typeof fp !== "string" || !SHA256_PATTERN.test(fp)) return refuse("approved_config_fingerprint");
  return { ok: true };
}

// ---------- contrôles ----------
export function checkSupabaseUrl(raw) {
  if (typeof raw !== "string" || raw.length === 0) return refuse("supabase_url_missing");
  if (!isPrintableAscii(raw)) return refuse("supabase_url_malformed");
  if (containsForbiddenRef(raw)) return refuse("supabase_url_forbidden_project");
  if (raw !== QA_A_SUPABASE_URL) return refuse("supabase_url_not_qa_a");
  return { ok: true, url: QA_A_SUPABASE_URL, origin: QA_A_SUPABASE_URL };
}

export function checkPublicKey(raw, approved) {
  const cfg = checkApprovedConfig(approved);
  if (!cfg.ok) return cfg;
  if (typeof raw !== "string" || raw.length === 0) return refuse("public_key_missing");
  if (!isPrintableAscii(raw) || raw.length < 20 || raw.length > 4096) return refuse("public_key_malformed");
  if (raw.startsWith("sb_secret_")) return refuse("public_key_privileged");
  let kind;
  if (raw.split(".").length === 3) {
    const claims = decodeJwtClaimsUnverified(raw);
    if (!claims) return refuse("public_key_jwt_unreadable");
    if (claims.role === "service_role" || claims.role === "supabase_admin") return refuse("public_key_privileged");
    if (typeof claims.ref === "string" && FORBIDDEN_SUPABASE_REFS.indexOf(claims.ref) !== -1) return refuse("public_key_forbidden_project");
    if (claims.ref !== QA_A_REF) return refuse("public_key_other_project");
    if (claims.role !== "anon") return refuse("public_key_role_not_anon");
    kind = "jwt";
  } else if (raw.startsWith("sb_publishable_")) {
    kind = "publishable";
  } else {
    return refuse("public_key_unknown_format");
  }
  const fp = sha256HexAscii(raw);
  if (!fp || approved.approvedPublicKeySha256.indexOf(fp) === -1) return refuse("public_key_not_approved");
  return { ok: true, kind, fingerprint: fp };
}

export function checkWebOrigin(raw, approved, options) {
  const cfg = checkApprovedConfig(approved);
  if (!cfg.ok) return cfg;
  const allowLoopback = Boolean(options && options.allowLoopback === true);
  if (typeof raw !== "string" || raw.length === 0) return refuse("web_origin_missing");
  if (!isPrintableAscii(raw)) return refuse("web_origin_malformed");
  const loop = LOOPBACK_ORIGIN_PATTERN.exec(raw);
  if (loop) {
    if (!allowLoopback) return refuse("web_origin_loopback_not_allowed");
    if (approved.approvedLoopbackOrigins.indexOf(raw) === -1) return refuse("web_origin_loopback_not_approved");
    return { ok: true, origin: raw, loopback: true };
  }
  const m = HTTPS_ORIGIN_PATTERN.exec(raw);
  if (!m) return refuse("web_origin_malformed");
  if (FORBIDDEN_WEB_HOSTS.indexOf(m[1]) !== -1) return refuse("web_origin_commercial");
  if (containsForbiddenRef(raw)) return refuse("web_origin_forbidden_project");
  if (approved.approvedWebOrigins.indexOf(raw) === -1) return refuse("web_origin_not_approved");
  return { ok: true, origin: raw, loopback: false };
}

/** Mode QA obligatoire, cible QA-A exacte et clé publique approuvée : sinon aucune initialisation réseau. */
export function evaluateQaClientConfig(input, approved) {
  const cfg = checkApprovedConfig(approved);
  if (!cfg.ok) return cfg;
  const env = input && typeof input.appEnv === "string" ? input.appEnv.trim() : "";
  if (env !== QA_A_ENV) return refuse(env ? "app_env_not_qa_a" : "app_env_missing");
  const url = checkSupabaseUrl(input && typeof input.url === "string" ? input.url.trim() : input && input.url);
  if (!url.ok) return url;
  const key = checkPublicKey(input && typeof input.key === "string" ? input.key.trim() : input && input.key, approved);
  if (!key.ok) return key;
  return { ok: true, url: url.url, origin: url.origin, key: input.key.trim(), keyKind: key.kind };
}

/** Activation d'un service externe : valeur explicite « approved:AUT-… » seulement (jamais 1, true, yes…). */
export function isExplicitApproval(value) {
  return typeof value === "string" && APPROVAL_PATTERN.test(value);
}

// ---------- filtrage des requêtes ----------
export class QaIsolationError extends Error {
  constructor(reason) {
    super("[QA-A] Requête refusée : " + reason);
    this.name = "QaIsolationError";
    this.qaReason = reason;
  }
}

/** Origine exacte (protocole + hôte + port explicite) d'une adresse absolue, ou null. */
export function originOfUrl(raw) {
  if (typeof raw !== "string") return null;
  const m = /^(https?):\/\/([^/?#]+)(?:[/?#]|$)/i.exec(raw);
  if (!m) return null;
  const authority = m[2];
  if (authority.indexOf("@") !== -1) return null;
  const hp = /^([a-z0-9.-]+)(?::([0-9]{1,5}))?$/i.exec(authority);
  if (!hp) return null;
  const scheme = m[1].toLowerCase();
  const host = hp[1].toLowerCase();
  if (host.endsWith(".") || host.indexOf("..") !== -1) return null;
  const port = hp[2];
  const defaultPort = scheme === "https" ? "443" : "80";
  return scheme + "://" + host + (port && port !== defaultPort ? ":" + port : "");
}

export function requestUrlOf(input) {
  if (typeof input === "string") return input;
  if (input && typeof input === "object") {
    if (typeof input.href === "string") return input.href;
    if (typeof input.url === "string") return input.url;
  }
  return null;
}

/**
 * fetch limité à une liste d'origines exactes, sans suivi de redirection (redirect: "error").
 * Le refus a lieu AVANT tout appel au fetch sous-jacent.
 */
export function createQaGuardedFetch(baseFetch, allowedOrigins) {
  const allowed = Array.isArray(allowedOrigins) ? allowedOrigins.slice() : [];
  return function qaGuardedFetch(input, init) {
    const url = requestUrlOf(input);
    const origin = originOfUrl(url);
    if (!origin) return Promise.reject(new QaIsolationError("destination_unreadable"));
    if (containsForbiddenRef(String(url))) return Promise.reject(new QaIsolationError("destination_forbidden_project"));
    if (allowed.indexOf(origin) === -1) return Promise.reject(new QaIsolationError("destination_not_allowed"));
    const nextInit = Object.assign({}, init || {}, { redirect: "error" });
    return baseFetch(input, nextInit);
  };
}

/** Remplace le fetch global (une seule fois) ; configuration refusée = liste vide = tout est refusé. */
export function installQaGlobalFetchGuard(target, allowedOrigins) {
  if (!target || typeof target.fetch !== "function") return false;
  if (target.__qaFetchGuardInstalled === true) return false;
  const guarded = createQaGuardedFetch(target.fetch.bind(target), allowedOrigins);
  target.fetch = guarded;
  target.__qaFetchGuardInstalled = true;
  return true;
}
