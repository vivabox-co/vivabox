import type { NextConfig } from "next";

// CSP complète en mode Report-Only : le navigateur journalise (console) ce
// qu'il bloquerait, sans rien casser (GTM, Wompi, tuiles de carte...). Une
// fois le site parcouru (dont un paiement Wompi de test et le bandeau de
// consentement) sans violation, passer la clé à "Content-Security-Policy" en
// fusionnant avec la CSP minimale enforcée plus bas. 'unsafe-inline' reste
// nécessaire sans nonces (scripts inline Next/GTM) — voir
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md.
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://checkout.wompi.co",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com https://images.pexels.com https://tiles.stadiamaps.com https://www.googletagmanager.com https://*.google-analytics.com https://*.wompi.co",
  "font-src 'self' data:",
  "connect-src 'self' https://*.wompi.co https://tiles.stadiamaps.com https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
  "frame-src 'self' https://checkout.wompi.co https://*.wompi.co https://www.googletagmanager.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")

const nextConfig: NextConfig = {
  // Ne pas annoncer le framework.
  poweredByHeader: false,
  // Plantilla y fuentes del PDF para imprimir, leídas con fs al generarlo.
  outputFileTracingIncludes: {
    "/api/checkout/regalos/pdf": ["./src/features/regalo-pdf/assets/*.{pdf,ttf}"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    return [
      // En-têtes de sécurité sur tout le site. Pas de CSP complète (GTM,
      // Wompi, tuiles de carte... la casseraient vite) : seulement les
      // directives sans risque. frame-ancestors 'self' empêche d'encadrer le
      // site ailleurs (clickjacking) tout en laissant la page de retour Wompi
      // s'afficher dans notre propre iframe de paiement.
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), usb=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicyReportOnly },
        ],
      },
      // 3D box files (not fingerprinted): cache for a day so the prefetch is reused on click and on return visits.
      {
        source: "/3d/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ]
  },
  async redirects() {
    return [
      // El paso "entrega" del checkout se fusionó dentro de CheckoutStep
      // (commit 050e14c) — conserva cualquier enlace o marcador antiguo.
      {
        source: "/checkout/:slug/entrega",
        destination: "/checkout/:slug",
        permanent: true,
      },
      // Pas de liste de box : les boutons de repli du paiement (« Volver a las
      // Vivabox », panier vide) pointent vers /cajas. Temporaire, au cas où une
      // liste existerait un jour.
      {
        source: "/cajas",
        destination: "/cajas/vivabox",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;