import type { NextConfig } from "next";
import { LEGACY_APP_REDIRECTS } from "./src/lib/legacyAppRedirects";

const nextConfig: NextConfig = {
  reactCompiler: true,
  /**
   * L'appli Paipers (version web de l'appli mobile) est copiée dans public/app.
   * Toute adresse /app/… sans fichier correspondant renvoie à la page de l'appli, qui affiche le bon écran.
   */
  /** Phase 2B : anciennes pages de l’appli → /app (307 temporaires). Voir src/lib/legacyAppRedirects.ts. */
  async redirects() {
    return LEGACY_APP_REDIRECTS;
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
