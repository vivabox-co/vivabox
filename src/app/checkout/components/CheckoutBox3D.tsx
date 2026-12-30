"use client"

import dynamic from "next/dynamic"
import Image from "next/image"
import { useCallback, useEffect, useState } from "react"

const Box3DViewer = dynamic(() => import("@/components/Box3DViewer"), { ssr: false })

// The homepage 3D box, shown directly. The front photo holds its place until the
// model is ready, and stays on data-saver or slow connections so the 3D files
// never compete with the order form.
// Also used on the buyer's order page (/pedido), with its own size.
const CHECKOUT_SIZE = "w-[132px] sm:w-[160px] lg:w-full lg:max-w-[360px] lg:self-center"

export default function CheckoutBox3D({ photo, className = CHECKOUT_SIZE }: { photo: string; className?: string }) {
  const [load3D, setLoad3D] = useState(false)
  const [ready, setReady] = useState(false)
  const onLoaded = useCallback(() => setReady(true), [])

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData || (conn?.effectiveType && conn.effectiveType !== "4g")) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- connection info is client-only
    setLoad3D(true)
  }, [])

  return (
    <div className={`shrink-0 ${className}`}>
      <div className="relative w-full aspect-square">
        <Image
          src={photo}
          alt="Caja Vivabox"
          fill
          priority
          sizes="(min-width: 1024px) 360px, 160px"
          className={`object-contain transition-opacity duration-500 ${ready ? "opacity-0" : "opacity-100"}`}
        />
        {load3D && <Box3DViewer onLoaded={onLoaded} disableZoom />}
      </div>
      {/* relative: stays above the viewer's oversized desktop canvas */}
      <p className={`relative hidden lg:block text-center text-[13px] text-ink/55 transition-opacity ${ready ? "opacity-100" : "opacity-0"}`}>
        Arrástrala para girarla.
      </p>
    </div>
  )
}
