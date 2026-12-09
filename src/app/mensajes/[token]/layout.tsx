import type { Metadata } from "next"

// Lien privé : ni indexé, ni suivi.
export const metadata: Metadata = {
  title: "Los mensajes de tus cajas | Vivabox",
  robots: { index: false, follow: false },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
