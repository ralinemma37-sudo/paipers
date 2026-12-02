/**
 * Phase 2B (24/11/2026) — contrôle statique des redirections temporaires vers /app (T-SEC, T-UUID).
 * Les essais avec le vrai moteur Next (307, Location, paramètres répétés ou encodés, méthodes, ordre avec le
 * proxy) sont faits sur un build local : voir le rapport phase 2B.
 * Lancer : npx tsx src/lib/legacyAppRedirects.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN_LOGIN_NEXT,
  LEGACY_APP_REDIRECTS,
  UUID_PATTERN,
  V2_DOCUMENT_CATEGORIES,
} from "@/lib/legacyAppRedirects";

let ok = 0;
const pass = () => (ok += 1);

// T-SEC — aucune source protégée, aucune cible externe, rien de permanent (303 temporaire, suivi en GET).
const FORBIDDEN_SOURCE = /^\/(api|auth\/|app|legal|waitlist|admin|_next|brand)(\/|$)/;
for (const rule of LEGACY_APP_REDIRECTS) {
  assert.equal(rule.statusCode, 303, `${rule.source} : 303 attendu (temporaire, suivi en GET)`);
  assert.ok(!("permanent" in rule), `${rule.source} : permanent interdit`);
  assert.ok(rule.source !== "/" && !FORBIDDEN_SOURCE.test(rule.source), `${rule.source} : source protégée`);
  assert.ok(!/^\/:|^\/\(|\*/.test(rule.source), `${rule.source} : joker en tête ou motif trop large`);
  const transition = rule.source === "/login" && rule.destination === "/connexion/recuperation?next=&redirect=";
  assert.ok(transition || rule.destination === "/app" || rule.destination.startsWith("/app/"), `${rule.destination} : cible hors /app`);
  assert.ok(!/^[a-z]+:|^\/\//i.test(rule.destination), `${rule.destination} : cible externe`);
  for (const h of [...(rule.has ?? []), ...(rule.missing ?? [])]) assert.equal(h.type, "query");
  pass();
}
assert.ok(!LEGACY_APP_REDIRECTS.some((r) => r.source.startsWith("/auth/")), "/auth/* ne doit jamais être redirigé");
assert.equal(LEGACY_APP_REDIRECTS.filter((r) => r.source === "/auth").length, 1);
pass();

// Exception admin : valeur EXACTE (Next ajoute ^…$), aucun motif.
// Phase 2D : liens e-mail (?code=, erreurs) vers la page de transition, AVANT l'exception admin et /app/login.
const loginRules = LEGACY_APP_REDIRECTS.filter((r) => r.source === "/login");
assert.deepEqual(loginRules.slice(0, 3).map((r) => r.has?.[0]?.key), ["code", "error_code", "error_description"]);
for (const r of loginRules.slice(0, 3)) assert.equal(r.destination, "/connexion/recuperation?next=&redirect=");
pass();
const login = LEGACY_APP_REDIRECTS.find((r) => r.source === "/login" && r.missing);
assert.ok(login && login.destination === "/app/login?next=&redirect=");
assert.equal(LEGACY_APP_REDIRECTS.find((r) => r.source === "/auth")?.destination, "/app/login?next=&redirect=");
assert.deepEqual(login.missing, [{ type: "query", key: "next", value: ADMIN_LOGIN_NEXT }]);
assert.equal(ADMIN_LOGIN_NEXT, "/admin/waitlist");
assert.ok(!/[.*+?()[\]{}|\\^$]/.test(ADMIN_LOGIN_NEXT), "la valeur admin ne doit contenir aucun métacaractère");
const adminRe = new RegExp(`^${ADMIN_LOGIN_NEXT}$`);
for (const v of ["/admin/waitlist/", "/admin/waitlist?x", "/admin/waitlistx", "/\\evil.example", "//evil.example", "/admin/waitlist/../../x", " /admin/waitlist"]) {
  assert.ok(!adminRe.test(v), `valeur acceptée à tort : ${JSON.stringify(v)}`);
}
assert.ok(adminRe.test("/admin/waitlist"));
pass();

// La page /login lit la même valeur que le moteur de redirection (la dernière).
const page = readFileSync(join(__dirname, "../app/login/page.tsx"), "utf8");
assert.ok(page.includes('const nextValues = searchParams.getAll("next");'));
assert.ok(page.includes("nextValues[nextValues.length - 1]"));
pass();

// T-UUID — structure complète.
const uuid = new RegExp(`^${UUID_PATTERN}$`);
for (const v of ["00000000-0000-4000-8000-000000000001", "6F9619FF-8B86-4011-B42D-00C04FC964FF", "123e4567-e89b-12d3-a456-426614174000"]) {
  assert.ok(uuid.test(v), `UUID refusé à tort : ${v}`);
}
for (const v of [
  "",
  "1",
  "00000000-0000-4000-8000-00000000000",
  "00000000-0000-4000-8000-0000000000001",
  "000000000000-4000-8000-000000000001",
  "00000000-0000-0000-8000-000000000001",
  "00000000-0000-9000-8000-000000000001",
  "00000000-0000-4000-7000-000000000001",
  "00000000-0000-4000-c000-000000000001",
  "g0000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000001/../x",
  "../00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000001%2F..",
  "00000000-0000-4000-8000-000000000001 ",
  "{00000000-0000-4000-8000-000000000001}",
]) {
  assert.ok(!uuid.test(v), `UUID accepté à tort : ${JSON.stringify(v)}`);
}
for (const r of LEGACY_APP_REDIRECTS.filter((x) => x.source === "/documents/view" && x.has)) {
  assert.equal(r.has?.[0].value, `(?<id>${UUID_PATTERN})`);
}
pass();

// Ordre : règles avec conditions avant la règle générale de même source ; catégories avant le joker.
const idx = (pred: (r: (typeof LEGACY_APP_REDIRECTS)[number]) => boolean) => LEGACY_APP_REDIRECTS.findIndex(pred);
assert.ok(idx((r) => r.source === "/factures" && !!r.has) < idx((r) => r.source === "/factures" && !r.has));
const viewSign = idx((r) => r.source === "/documents/view" && (r.has?.length ?? 0) === 2);
const viewId = idx((r) => r.source === "/documents/view" && (r.has?.length ?? 0) === 1);
const viewAny = idx((r) => r.source === "/documents/view" && !r.has);
assert.ok(viewSign < viewId && viewId < viewAny);
assert.ok(viewAny < idx((r) => r.source === "/documents/:rest+"));
assert.ok(idx((r) => r.source.startsWith("/documents/:category(")) < idx((r) => r.source === "/documents/:rest+"));
assert.ok(idx((r) => r.source === "/profil/legal") < idx((r) => r.source.startsWith("/profil/:page(")));
assert.equal(V2_DOCUMENT_CATEGORIES.length, 12);
pass();

// Configuration : redirections branchées, en-têtes et réécritures existants inchangés.
const config = readFileSync(join(__dirname, "../../next.config.ts"), "utf8");
assert.ok(config.includes("return [...IMAP_CLOSED_REDIRECTS, ...LEGACY_APP_REDIRECTS];"));
assert.ok(config.includes('{ source: "/app", destination: "/app/index.html" }'));
assert.ok(config.includes('{ source: "/app/:path*", destination: "/app/index.html" }'));
assert.ok(config.includes('source: "/waitlist/confirm"') && config.includes('value: "no-referrer"') && config.includes('value: "no-store"'));
pass();

console.log(`[verify-legacy-app-redirects] ${ok} contrôles réussis (${LEGACY_APP_REDIRECTS.length} règles)`);
