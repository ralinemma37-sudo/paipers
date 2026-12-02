/**
 * Vérification SEC-IMAP-01 (M1) — à lancer avec : npx tsx src/lib/imapClosure.verify.ts
 * Le script de public/app/index.html est exécuté dans un bac à sable (aucun réseau, aucun secret réel).
 * Un nouvel export de l'appli qui écraserait ce script fait échouer cet essai.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import nextConfig from "../../next.config";

const RACINE = join(__dirname, "..", "..");
const html = readFileSync(join(RACINE, "public/app/index.html"), "utf8");
const bloc = /<script id="plaidoc-sec-imap-01-m1">([\s\S]*?)<\/script>/.exec(html);
assert.ok(bloc, "script M1 absent de public/app/index.html (nouvel export sans réapplication ?)");
const script = bloc[1];
assert.ok(html.indexOf(bloc[0]) < html.indexOf("/app/_expo/static/js/web/"), "le script doit précéder le paquet");
assert.equal(html.split('id="plaidoc-sec-imap-01-m1"').length, 2);
assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|console\.|newValue|oldValue|localStorage\.clear/.test(script), "ni réseau, ni journal, ni valeur lue, ni effacement général");

const P = "paipers_imap_mailboxes_v1_";
type Options = { cles?: Record<string, string>; chemin?: string; inaccessible?: boolean; retraitBloque?: string };

function monter(o: Options = {}) {
  const donnees = new Map<string, string>(Object.entries(o.cles ?? {}));
  const lues: string[] = [];
  let bloque = o.retraitBloque;
  const remplaces: string[] = [];
  const minuteurs: Array<() => void> = [];
  const ecouteurs: Record<string, Array<(e: unknown) => void>> = {};
  class Storage {
    get length() {
      return donnees.size;
    }
    key(i: number) {
      return [...donnees.keys()][i] ?? null;
    }
    getItem(k: string) {
      lues.push(String(k));
      return donnees.get(String(k)) ?? null;
    }
    setItem(k: string, v: string) {
      donnees.set(String(k), String(v));
    }
    removeItem(k: string) {
      if (String(k) === bloque) throw new Error("refus");
      donnees.delete(String(k));
    }
  }
  const stockage = new Storage();
  const location = {
    origin: "https://plaidoc.test",
    href: "https://plaidoc.test" + (o.chemin ?? "/app"),
    get pathname() {
      return new URL(location.href).pathname;
    },
    replace(u: string) {
      remplaces.push(u);
    },
  };
  const aller = (_e: unknown, _t: unknown, u?: string | null) => {
    if (u !== undefined && u !== null) location.href = new URL(u, location.href).href;
  };
  const history = { pushState: aller, replaceState: aller };
  const ecoute = (n: string, f: (e: unknown) => void) => {
    (ecouteurs[n] ??= []).push(f);
  };
  const window: Record<string, unknown> = {
    location,
    history,
    addEventListener: ecoute,
    setTimeout: (f: () => void) => minuteurs.push(f),
    setInterval: () => 1,
    clearInterval: () => undefined,
  };
  Object.defineProperty(window, "localStorage", {
    get() {
      if (o.inaccessible) throw new Error("refus");
      return stockage;
    },
  });
  const document = { readyState: "loading", body: null, addEventListener: ecoute, visibilityState: "visible" };
  vm.runInNewContext(script, { window, document, Storage, URL, DOMException });
  return {
    donnees, lues, remplaces, location, history, stockage,
    liberer: () => { bloque = undefined; },
    emettre: (n: string, e: unknown = {}) => (ecouteurs[n] ?? []).forEach((f) => f(e)),
  };
}

async function main() {
  // 1. Nettoyage : préfixe exact, par nom, sans lecture ; le reste à l'identique
  const autres = { [`x${P}u`]: "a", paipers_imap_mailboxes_v2_u: "b", paipers_imap_mailboxes_v1: "c", session: "d" };
  const CAS: Array<Record<string, string>> = [{}, { [`${P}1`]: "[]" }, { [`${P}1`]: "{illisible", [`${P}2`]: "x", [P]: "y" }];
  for (const imap of CAS) {
    const s = monter({ cles: { ...imap, ...autres } });
    const reste = Object.fromEntries([...s.donnees].filter(([k]) => k !== "plaidoc_avis_imap_v1"));
    assert.deepEqual(reste, autres);
    assert.equal(s.donnees.get("plaidoc_avis_imap_v1"), Object.keys(imap).length ? "a_lire" : undefined);
    assert.ok(!s.lues.some((k) => k.startsWith(P)), "aucune valeur IMAP lue");
  }

  // 2. Écritures IMAP refusées par une erreur ; les autres inchangées
  {
    const s = monter();
    assert.throws(() => s.stockage.setItem(`${P}u`, "x"), { name: "NotAllowedError" });
    assert.equal(s.donnees.has(`${P}u`), false);
    s.stockage.setItem("autre", "1");
    s.stockage.setItem("paipers_imap_mailboxes_v2_u", "2");
    assert.equal(s.donnees.get("autre"), "1");
    assert.equal(s.donnees.get("paipers_imap_mailboxes_v2_u"), "2");
  }

  // 3. Autre onglet : seul le nom est regardé ; la lecture d'une valeur ferait échouer l'essai
  {
    const s = monter();
    s.donnees.set(`${P}u`, "x");
    s.emettre("storage", { key: `${P}u`, get newValue() { throw new Error("valeur lue"); }, get oldValue() { throw new Error("valeur lue"); } });
    assert.equal(s.donnees.has(`${P}u`), false);
  }

  // 4. Stockage inaccessible, retrait impossible : démarrage non bloqué, nouvelle tentative
  monter({ inaccessible: true });
  {
    const s = monter({ cles: { [`${P}u`]: "x", [`${P}v`]: "y" }, retraitBloque: `${P}u` });
    assert.equal(s.donnees.has(`${P}u`), true);
    assert.equal(s.donnees.has(`${P}v`), false, "un échec n'empêche pas les autres retraits");
    s.liberer();
    s.emettre("focus");
    assert.equal(s.donnees.has(`${P}u`), false);
  }

  // 5. Navigation : toutes les formes neutralisées, adresses voisines intactes
  const FORMES = ["/app/profil/imap", "/app/profil/imap/", "/app/profil/imap?provider=yahoo", "/app/(tabs)/profil/imap", "/app/%28tabs%29/profil/imap", "/app/%2528tabs%2529/profil/imap", "/app/profil/%69map", "/app/profil//imap", "/app/profil/IMAP", "/app/profil/imap/x"];
  const VOISINES = ["/app", "/app/profil/emails", "/app/profil/gmail?code=x&state=y", "/app/profil/outlook?code=x", "/app/profil/ajouter-boite-mail", "/app/profil/imapx", "/app/documents?retour=/app/profil/imap", "/auth/gmail/callback", "/profil/imap"];
  for (const f of FORMES) {
    const d = monter({ chemin: f });
    assert.equal(d.location.pathname, "/app/profil/emails", `adresse directe ${f}`);
    for (const nom of ["pushState", "replaceState"] as const) {
      const s = monter();
      s.history[nom](null, "", f);
      s.history[nom](null, "", f);
      assert.equal(s.location.pathname, "/app", `${nom} ${f}`);
      assert.deepEqual(s.remplaces, ["/app/profil/emails"], "un seul renvoi");
    }
    const h = monter();
    h.location.href = "https://plaidoc.test" + f;
    let arret = false;
    h.emettre("popstate", { stopImmediatePropagation: () => { arret = true; } });
    assert.ok(arret && h.remplaces.length === 1, `historique ${f}`);
    const r = monter();
    r.location.href = "https://plaidoc.test" + f;
    r.emettre("pageshow", { persisted: true });
    assert.equal(r.remplaces.length, 1, `restauration ${f}`);
  }
  for (const v of VOISINES) {
    assert.equal(monter({ chemin: v }).location.href, "https://plaidoc.test" + v);
    const s = monter();
    s.history.pushState(null, "", v);
    s.emettre("pageshow");
    s.emettre("focus");
    assert.equal(s.location.href, "https://plaidoc.test" + v);
    assert.deepEqual(s.remplaces, [], v);
  }
  {
    const s = monter();
    s.history.pushState(null, "", "https://ailleurs.test/app/profil/imap");
    assert.deepEqual(s.remplaces, [], "autre site : hors périmètre");
  }

  // 6. Redirections du serveur : trois formes, temporaires, vers « Mails » ; réécriture de l'appli conservée
  const redirections = await nextConfig.redirects!();
  assert.deepEqual(redirections.slice(0, 3).map((r) => r.source), ["/app/profil/imap/:reste*", "/app/\\(tabs\\)/profil/imap/:reste*", "/app/%28tabs%29/profil/imap/:reste*"]);
  assert.ok(redirections.slice(0, 3).every((r) => r.destination === "/app/profil/emails" && "permanent" in r && r.permanent === false));
  assert.ok(redirections.slice(3).every((r) => !r.source.startsWith("/app")), "aucune autre redirection depuis /app");

  // 7. Texte de référence, identique dans l'appli et sur le site
  const TEXTE = "La connexion IMAP n'est plus disponible. Si vous avez précédemment enregistré un mot de passe de messagerie dans Plaidoc via cette méthode, nous vous recommandons de le modifier ou de révoquer le mot de passe d'application auprès de votre fournisseur de messagerie. Vos documents déjà importés restent disponibles. Les connexions Gmail et Outlook ne sont pas concernées par cette désactivation.";
  assert.ok(script.includes(TEXTE));
  const page = readFileSync(join(RACINE, "src/app/profil/emails/page.tsx"), "utf8").replace(/\s+/g, " ").replace(/’/g, "'");
  assert.ok(page.includes(TEXTE));
  assert.ok(!page.includes("disponibles sur mobile"));
  assert.ok(!/fuite|avons révoqué/i.test(script + page));

  console.log("imapClosure.verify : OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
