import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  /**
   * SEC-IMAP-01 (M1) : écran IMAP retiré. Adresses exactes seulement (groupe « (tabs) » compris) ; Gmail, Outlook et « Mails » inchangés.
   * Complété par le script de public/app/index.html (autres formes, navigation interne).
   */
  async redirects() {
    return ["/app/profil/imap/:reste*", "/app/\\(tabs\\)/profil/imap/:reste*", "/app/%28tabs%29/profil/imap/:reste*"].map((source) => ({
      source,
      destination: "/app/profil/emails",
      permanent: false,
    }));
  },
  /**
   * L'appli Paipers (version web de l'appli mobile) est copiée dans public/app.
   * Toute adresse /app/… sans fichier correspondant renvoie à la page de l'appli, qui affiche le bon écran.
   */
  async rewrites() {
    return [
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:path*", destination: "/app/index.html" },
    ];
  },
  async headers() {
    return [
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
