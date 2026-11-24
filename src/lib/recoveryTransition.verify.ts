/**
 * Phase 2D — logique de la page de transition des anciens liens e-mail. Données fictives, aucun réseau.
 * npx tsx src/lib/recoveryTransition.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decideTransition, readTransitionInput, validateNewPassword } from "@/lib/recoveryTransition";

const C = "8f14e45f-ceea-467a-9b36-1f8a5c2d0e11";
const NOW = Date.parse("2026-11-24T12:00:00Z");
let ok = 0;
const eq = (a: unknown, b: unknown, m?: string) => {
  assert.deepEqual(a, b, m);
  ok += 1;
};

// 1) Lecture de l'adresse : un seul code bien formé, rien d'ambigu.
eq(readTransitionInput(`?code=${C}`, ""), { kind: "code", code: C });
eq(readTransitionInput(`?code=${C}&next=&redirect=`, ""), { kind: "code", code: C }, "paramètres vides tolérés");
eq(readTransitionInput("", ""), { kind: "invalid", reason: "missing" });
eq(readTransitionInput(`?code=${C}&code=${C}`, ""), { kind: "invalid", reason: "ambiguous" }, "code répété");
eq(readTransitionInput(`?code=${C}`, `#code=${C}`), { kind: "invalid", reason: "ambiguous" }, "code dans la requête et le fragment");
eq(readTransitionInput(`?code=${C}`, "#access_token=x&type=recovery"), { kind: "invalid", reason: "ambiguous" }, "mélange PKCE / implicite");
eq(readTransitionInput(`?code=${C}&error=access_denied`, ""), { kind: "invalid", reason: "ambiguous" }, "code + erreur");
eq(readTransitionInput("?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired", ""), { kind: "expired" });
eq(readTransitionInput("", "#error=access_denied&error_code=otp_expired"), { kind: "expired" }, "erreur dans le fragment");
eq(readTransitionInput("?error=server_error", ""), { kind: "invalid", reason: "provider_error" });
for (const bad of ["", "abc", "x".repeat(300), `${C}0`, `${C.slice(0, -1)}`, "../../api", `${C}%00`, "<script>"]) {
  eq(readTransitionInput(`?code=${encodeURIComponent(bad)}`, ""), bad === "" ? { kind: "invalid", reason: "malformed" } : { kind: "invalid", reason: "malformed" }, `code mal formé ${bad.slice(0, 20)}`);
}

// 2) Décision : formulaire SEULEMENT avec redirectType PASSWORD_RECOVERY et une demande serveur récente.
const recovery = (sentAt: string | null, userId = "u-1") => ({ ok: true as const, redirectType: "PASSWORD_RECOVERY", userId, recoverySentAt: sentAt });
eq(decideTransition(recovery("2026-11-24T11:30:00Z"), null, NOW), { screen: "new_password", otherAccountWasOpen: false });
eq(decideTransition(recovery("2026-11-24T11:30:00Z", "u-2"), "u-1", NOW), { screen: "new_password", otherAccountWasOpen: true }, "autre compte ouvert : signalé");
eq(decideTransition(recovery("2026-11-24T11:30:00Z", "u-1"), "u-1", NOW), { screen: "new_password", otherAccountWasOpen: false });
eq(decideTransition(recovery(null), null, NOW), { screen: "invalid" }, "pas de demande serveur : pas de formulaire");
eq(decideTransition(recovery("2026-11-22T11:00:00Z"), null, NOW), { screen: "invalid" }, "demande trop ancienne");
eq(decideTransition(recovery("2026-11-25T11:00:00Z"), null, NOW), { screen: "invalid" }, "date dans le futur");
eq(decideTransition(recovery("pas une date"), null, NOW), { screen: "invalid" });
eq(decideTransition({ ok: true, redirectType: null, userId: "u-1", recoverySentAt: "2026-11-24T11:30:00Z" }, null, NOW), { screen: "confirmed" }, "redirectType null : jamais de formulaire, même avec recovery_sent_at");
eq(decideTransition({ ok: true, redirectType: "recovery", userId: "u-1", recoverySentAt: "2026-11-24T11:30:00Z" }, null, NOW), { screen: "confirmed" }, "valeur inattendue : pas de formulaire");
eq(decideTransition({ ok: false, errorName: "AuthPKCECodeVerifierMissingError", errorCode: null }, null, NOW), { screen: "other_browser" });
eq(decideTransition({ ok: false, errorName: "AuthApiError", errorCode: "flow_state_expired" }, null, NOW), { screen: "expired" });
eq(decideTransition({ ok: false, errorName: "AuthApiError", errorCode: "flow_state_not_found" }, null, NOW), { screen: "invalid" });
eq(decideTransition({ ok: false, errorName: "unknown", errorCode: null }, null, NOW), { screen: "invalid" });

// 3) Mot de passe.
eq(validateNewPassword("court", "court") !== null, true);
eq(validateNewPassword("Mot-de-passe-1", "Mot-de-passe-2") !== null, true);
eq(validateNewPassword(" Mot-de-passe-1", " Mot-de-passe-1") !== null, true);
eq(validateNewPassword("é".repeat(40), "é".repeat(40)) !== null, true, "plus de 72 octets");
eq(validateNewPassword("Mot-de-passe-1", "Mot-de-passe-1"), null);

// 4) Code branché : client sans détection automatique, aucune journalisation, adresse nettoyée.
const root = join(__dirname, "../..");
const read = (f: string) => readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n");
const page = read("src/app/connexion/recuperation/page.tsx");
const client = read("src/lib/recoveryTransitionClient.ts");
assert.ok(client.includes("createServerClient(") && !client.includes("createBrowserClient("), "client sans détection automatique");
assert.ok(!page.includes('from "@/lib/supabase"'), "le client partagé du site n'est jamais importé");
const shared = read("src/lib/supabase.ts");
assert.ok(shared.includes("isRecoveryTransitionPath() ? createRecoveryTransitionClient() : createBrowserClient(url, anon)"), "client partagé sans détection sur la page de transition");
assert.ok(client.includes("if (cached) return cached;"), "une seule instance sur la page");
assert.ok(!/console\.(log|info|warn|error|debug)/.test(page + client), "aucune journalisation");
assert.ok(page.indexOf("window.history.replaceState(null, \"\", window.location.pathname);") < page.indexOf("exchangeCodeForSession("), "adresse nettoyée avant l'échange");
assert.equal((page.match(/exchangeCodeForSession\(/g) || []).length, 1, "un seul échange");
assert.ok(page.includes("if (startedRef.current) return;") && page.includes("if (submittingRef.current"), "doubles exécutions bloquées");
assert.ok(page.includes('decision.screen === "new_password"'), "formulaire seulement sur décision");
assert.ok(!/APP_LOGIN[^"]*\?[^"]*(code|token|session)/.test(read("src/lib/recoveryTransition.ts")), "rien de sensible vers la V2");
ok += 1;

console.log(`[verify-recovery-transition] ${ok} contrôles réussis`);
