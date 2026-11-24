"use client";

/**
 * Phase 2D (24/11/2026) — page de transition des anciens liens e-mail (?code=…) de l'ancien site.
 * /login?code=… y est redirigé (src/lib/legacyAppRedirects.ts). Règles :
 * - l'adresse est lue UNE fois puis nettoyée immédiatement (aucun code ne reste dans l'historique) ;
 * - échange EXPLICITE et unique (exchangeCodeForSession), détection automatique désactivée ;
 * - formulaire de nouveau mot de passe seulement avec la preuve du parcours de récupération ;
 * - avant tout retour vers l'appli : déconnexion de l'ancien site, vérifiée ; rien n'est transmis à la V2 ;
 * - aucune journalisation du code, du vérificateur ni de la session.
 */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import AuthFormCard from "@/components/auth/AuthFormCard";
import { PAIPERS_COLORS, PAIPERS_PALETTES } from "@/lib/paipersTheme";
import {
  APP_LOGIN,
  APP_LOGIN_AFTER_RESET,
  decideTransition,
  readTransitionInput,
  validateNewPassword,
  type TransitionDecision,
} from "@/lib/recoveryTransition";
import { createRecoveryTransitionClient } from "@/lib/recoveryTransitionClient";

type Screen = "checking" | TransitionDecision["screen"] | "done" | "error";

const inputStyle: CSSProperties = {
  width: "100%",
  background: PAIPERS_PALETTES.light.muted,
  border: `1px solid ${PAIPERS_COLORS.border}`,
  borderRadius: 14,
  padding: 14,
  fontSize: 16,
  color: PAIPERS_COLORS.textPrimary,
  outline: "none",
};

const MESSAGES: Record<Exclude<Screen, "checking" | "new_password">, { title: string; body: string }> = {
  confirmed: {
    title: "Lien validé",
    body: "Ton lien a bien été pris en compte. Connecte-toi maintenant dans Plaidoc avec ton adresse e-mail.",
  },
  other_browser: {
    title: "Lien déjà utilisé ou ouvert ailleurs",
    body: "Ce lien a déjà servi, ou il doit être ouvert dans le navigateur où tu l’as demandé. Demande un nouveau lien depuis l’écran de connexion de Plaidoc.",
  },
  expired: {
    title: "Lien expiré",
    body: "Ce lien n’est plus valable. Demande un nouveau lien depuis l’écran de connexion de Plaidoc.",
  },
  invalid: {
    title: "Lien non valable",
    body: "Ce lien a déjà été utilisé ou n’est pas valable. Demande un nouveau lien depuis l’écran de connexion de Plaidoc.",
  },
  done: {
    title: "Mot de passe modifié",
    body: "Ton nouveau mot de passe est enregistré. Retour à la connexion…",
  },
  error: {
    title: "Une erreur est survenue",
    body: "Réessaie depuis l’écran de connexion de Plaidoc.",
  },
};

export default function RecoveryTransitionPage() {
  const startedRef = useRef(false);
  const submittingRef = useRef(false);
  const clientRef = useRef<ReturnType<typeof createRecoveryTransitionClient> | null>(null);
  const [screen, setScreen] = useState<Screen>("checking");
  const [otherAccount, setOtherAccount] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  /** Déconnexion de l'ancien site, vérifiée, puis retour vers l'appli (aucun paramètre sensible). */
  const leaveTo = async (target: string, scope: "global" | "local") => {
    const client = clientRef.current;
    try {
      if (client) {
        await client.auth.signOut({ scope });
        const { data } = await client.auth.getSession();
        if (data.session) await client.auth.signOut({ scope: "local" });
      }
    } catch {
      /* la redirection a lieu quand même ; la session restante est retirée au prochain passage */
    }
    window.location.replace(target);
  };

  useEffect(() => {
    if (startedRef.current) return; // double exécution (mode strict, retour arrière)
    startedRef.current = true;
    const input = readTransitionInput(window.location.search, window.location.hash);
    // Nettoyage immédiat : ni code ni erreur ne restent dans l'adresse ou l'historique.
    window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      let client: ReturnType<typeof createRecoveryTransitionClient>;
      try {
        client = createRecoveryTransitionClient();
        clientRef.current = client;
      } catch {
        setScreen("error");
        return;
      }
      if (input.kind !== "code") {
        await client.auth.signOut({ scope: "local" }).catch(() => undefined);
        setScreen(input.kind === "expired" ? "expired" : "invalid");
        return;
      }
      try {
        const { data: pre } = await client.auth.getSession();
        const previousUserId = pre.session?.user?.id ?? null;
        const { data, error } = await client.auth.exchangeCodeForSession(input.code);
        const decision = decideTransition(
          error || !data.user
            ? { ok: false, errorName: error?.name ?? "unknown", errorCode: (error as { code?: string } | null)?.code ?? null }
            : {
                ok: true,
                redirectType: (data as { redirectType?: string | null }).redirectType ?? null,
                userId: data.user.id,
                recoverySentAt: (data.user as { recovery_sent_at?: string | null }).recovery_sent_at ?? null,
              },
          previousUserId,
        );
        if (decision.screen === "new_password") {
          setOtherAccount(decision.otherAccountWasOpen);
          setScreen("new_password");
          return;
        }
        // Aucun formulaire : la session éventuellement ouverte par l'échange est fermée tout de suite.
        await client.auth.signOut({ scope: "local" }).catch(() => undefined);
        setScreen(decision.screen);
      } catch {
        await client.auth.signOut({ scope: "local" }).catch(() => undefined);
        setScreen("error");
      }
    })();
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || screen !== "new_password") return; // double soumission
    const problem = validateNewPassword(password, confirm);
    if (problem) {
      setFormError(problem);
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setFormError("");
    try {
      const { error } = await clientRef.current!.auth.updateUser({ password });
      if (error) {
        setFormError("Le mot de passe n’a pas pu être enregistré. Choisis-en un autre ou demande un nouveau lien.");
        submittingRef.current = false;
        setBusy(false);
        return;
      }
      setPassword("");
      setConfirm("");
      setScreen("done");
      // Toutes les sessions du compte sont fermées après le changement de mot de passe.
      await leaveTo(APP_LOGIN_AFTER_RESET, "global");
    } catch {
      setFormError("Le mot de passe n’a pas pu être enregistré. Réessaie.");
      submittingRef.current = false;
      setBusy(false);
    }
  };

  if (screen === "checking") {
    return (
      <AuthFormCard title="Vérification du lien…">
        <p data-testid="transition-checking" style={{ color: PAIPERS_PALETTES.light.textMuted }}>
          Un instant.
        </p>
      </AuthFormCard>
    );
  }

  if (screen === "new_password") {
    return (
      <AuthFormCard title="Nouveau mot de passe" subtitle="Choisis le mot de passe de ton compte Plaidoc.">
        <form onSubmit={(e) => void onSubmit(e)} data-testid="transition-form" style={{ display: "grid", gap: 12 }}>
          {otherAccount ? (
            <p data-testid="transition-other-account" style={{ fontSize: 14, color: PAIPERS_COLORS.textPrimary }}>
              Ce lien concerne un autre compte que celui qui était ouvert dans ce navigateur. Tu modifies le mot de
              passe du compte qui a reçu l’e-mail ; tous les comptes seront déconnectés ensuite.
            </p>
          ) : null}
          <input
            data-testid="transition-password"
            type="password"
            autoComplete="new-password"
            placeholder="Nouveau mot de passe"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={inputStyle}
          />
          <input
            data-testid="transition-confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Confirme le mot de passe"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            style={inputStyle}
          />
          {formError ? (
            <p data-testid="transition-error" role="alert" style={{ fontSize: 14, color: "#991b1b" }}>
              {formError}
            </p>
          ) : null}
          <button
            data-testid="transition-submit"
            type="submit"
            disabled={busy}
            className="paipers-button w-full"
            style={{ opacity: busy ? 0.45 : 1 }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
          <button
            data-testid="transition-cancel"
            type="button"
            disabled={busy}
            onClick={() => void leaveTo(APP_LOGIN, "local")}
            style={{ background: "none", border: "none", color: PAIPERS_PALETTES.light.textMuted, fontWeight: 700 }}
          >
            Annuler
          </button>
        </form>
      </AuthFormCard>
    );
  }

  const m = MESSAGES[screen];
  return (
    <AuthFormCard title={m.title}>
      <p data-testid={`transition-${screen}`} style={{ color: PAIPERS_COLORS.textPrimary, lineHeight: 1.5 }}>
        {m.body}
      </p>
      {screen !== "done" ? (
        <a data-testid="transition-to-app" href={APP_LOGIN} className="paipers-button w-full" style={{ display: "block", textAlign: "center", marginTop: 16 }}>
          Aller à la connexion
        </a>
      ) : null}
    </AuthFormCard>
  );
}
