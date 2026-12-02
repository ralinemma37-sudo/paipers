"use client";

/**
 * Mails — réf. AddMailboxScreen / emails.tsx (prioritaires Gmail + Outlook branchés).
 */

import Link from "next/link";
import Protected from "@/components/Protected";
import AppShell from "@/components/AppShell";
import ProfilSubpageHeader from "@/components/profil/ProfilSubpageHeader";
import { useNavSpace } from "@/components/NavSpaceProvider";
import { PAIPERS_COLORS, PAIPERS_SPACE } from "@/lib/paipersTheme";

export default function EmailsPage() {
  const { showProTabs, spaceLabel } = useNavSpace();

  return (
    <Protected>
      <AppShell>
        <div
          className="pb-24 md:pb-8"
          style={{ padding: PAIPERS_SPACE.screenPad, maxWidth: 960 }}
        >
          <ProfilSubpageHeader
            title="Mails"
            subtitle={
              showProTabs
                ? `Boîtes connectées pour l’espace ${spaceLabel}. Ajoutez d’autres fournisseurs ci-dessous.`
                : `Plaidoc analyse vos emails administratifs. Choisissez un fournisseur pour l’espace ${spaceLabel}.`
            }
          />

          <p
            style={{
              fontSize: 13,
              fontWeight: 800,
              color: PAIPERS_COLORS.textPrimary,
              marginBottom: 10,
            }}
          >
            Fournisseurs prioritaires
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 22 }}>
            <Link
              href="/profil/gmail"
              className="paipers-elevated-card"
              style={{
                display: "block",
                padding: 16,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <p style={{ fontWeight: 800, margin: 0, fontSize: 15 }}>Gmail</p>
              <p className="paipers-text-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
                Connecter ou gérer ton compte Google
              </p>
            </Link>
            <Link
              href="/profil/outlook"
              className="paipers-elevated-card"
              style={{
                display: "block",
                padding: 16,
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <p style={{ fontWeight: 800, margin: 0, fontSize: 15 }}>Outlook</p>
              <p className="paipers-text-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
                Comptes Microsoft personnels et Microsoft 365
              </p>
            </Link>
          </div>

          <p
            style={{
              fontSize: 13,
              fontWeight: 800,
              color: PAIPERS_COLORS.textPrimary,
              marginBottom: 10,
            }}
          >
            Autres fournisseurs
          </p>
          <div className="paipers-elevated-card" style={{ opacity: 0.7 }}>
            <p className="paipers-text-muted" style={{ margin: 0, fontSize: 13, lineHeight: "18px" }}>
              iCloud Mail, Yahoo, Orange, SFR, La Poste, Free/Zimbra et les autres messageries ne sont pas
              disponibles pour le moment.
            </p>
          </div>

          {/* SEC-IMAP-01 (M1) : information toujours accessible, même après fermeture de l’avis. */}
          <div className="paipers-elevated-card" id="connexion-imap" style={{ padding: 16, marginTop: 10 }}>
            <p style={{ fontWeight: 800, margin: 0, fontSize: 15 }}>Connexion IMAP</p>
            <p className="paipers-text-muted" style={{ margin: "4px 0 0", fontSize: 13, lineHeight: "18px" }}>
              La connexion IMAP n’est plus disponible. Si vous avez précédemment enregistré un mot de passe de
              messagerie dans Plaidoc via cette méthode, nous vous recommandons de le modifier ou de révoquer le
              mot de passe d’application auprès de votre fournisseur de messagerie. Vos documents déjà importés
              restent disponibles. Les connexions Gmail et Outlook ne sont pas concernées par cette
              désactivation.
            </p>
          </div>
        </div>
      </AppShell>
    </Protected>
  );
}
