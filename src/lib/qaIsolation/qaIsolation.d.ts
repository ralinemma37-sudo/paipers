/** Types de qaIsolation.js (AF-04-B) — garde-fous d'isolation QA-A. */
export type QaRefusal = { ok: false; reason: string };

export type QaApprovedConfig = {
  schema: number;
  supabaseRef: string;
  supabaseUrl: string;
  approvedPublicKeySha256: string[];
  approvedWebOrigins: string[];
  approvedLoopbackOrigins: string[];
  [key: string]: unknown;
};

export const QA_A_ENV: "qa-a";
export const QA_A_REF: string;
export const QA_A_SUPABASE_URL: string;
export const FORBIDDEN_SUPABASE_REFS: readonly string[];
export const FORBIDDEN_WEB_HOSTS: readonly string[];

export function sha256HexAscii(text: string): string | null;
export function decodeJwtClaimsUnverified(token: string): Record<string, unknown> | null;
export function checkApprovedConfig(approved: unknown): { ok: true } | QaRefusal;
export function checkSupabaseUrl(raw: unknown): { ok: true; url: string; origin: string } | QaRefusal;
export function checkPublicKey(
  raw: unknown,
  approved: unknown,
): { ok: true; kind: "jwt" | "publishable"; fingerprint: string } | QaRefusal;
export function checkWebOrigin(
  raw: unknown,
  approved: unknown,
  options?: { allowLoopback?: boolean },
): { ok: true; origin: string; loopback: boolean } | QaRefusal;
export function evaluateQaClientConfig(
  input: { appEnv?: unknown; url?: unknown; key?: unknown },
  approved: unknown,
): { ok: true; url: string; origin: string; key: string; keyKind: "jwt" | "publishable" } | QaRefusal;
export function isExplicitApproval(value: unknown): boolean;

export class QaIsolationError extends Error {
  constructor(reason: string);
  qaReason: string;
}
export function originOfUrl(raw: unknown): string | null;
export function requestUrlOf(input: unknown): string | null;
export function createQaGuardedFetch(baseFetch: typeof fetch, allowedOrigins: string[]): typeof fetch;
export function installQaGlobalFetchGuard(target: { fetch?: unknown }, allowedOrigins: string[]): boolean;
