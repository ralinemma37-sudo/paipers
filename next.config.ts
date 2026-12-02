import type { NextConfig } from "next";
import { LEGACY_APP_REDIRECTS } from "./src/lib/legacyAppRedirects";

/**
 * SEC-IMAP-01 (M1) : écran IMAP retiré. Adresses exactes seulement (groupe « (tabs) » compris) ; Gmail, Outlook et « Mails » inchangés.
 * Complété par le script de public/app/index.html (autres formes, navigation interne). Toujours AVANT les autres redirections.
 */
const IMAP_CLOSED_REDIRECTS = ["/app/profil/imap/:reste*", "/app/\\(tabs\\)/profil/imap/:reste*", "/app/%28tabs%29/profil/imap/:reste*"].map((source) => ({
  source,
  destination: "/app/profil/emails",
  permanent: false,
}));

const nextConfig: NextConfig = {
  reactCompiler: true,
  /**
   * L'appli Paipers (version web de l'appli mobile) est copiée dans public/app.
   * Toute adresse /app/… sans fichier correspondant renvoie à la page de l'appli, qui affiche le bon écran.
   */
  /** Phase 2B : anciennes pages de l’appli → /app (307 temporaires). Voir src/lib/legacyAppRedirects.ts. */
  async redirects() {
    return [...IMAP_CLOSED_REDIRECTS, ...LEGACY_APP_REDIRECTS];
  },
  async rewrites() {
    return [
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:path*", destination: "/app/index.html" },
    ];
  },
  async headers() {
    return [
      {
        // Phase 2D : page de transition des anciens liens e-mail (?code=… lu puis retiré de l'adresse).
        source: "/connexion/recuperation",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        // Réduit la fuite du token via l’en-tête Referer (historique / analytics).
        source: "/waitlist/confirm",
        headers: [
          {
            key: "Referrer-Policy",
            value: "no-referrer",
          },
          {
            key: "Cache-Control",
            value: "no-store",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
