"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import BrandRibbon from "@/components/ui/BrandRibbon"
import FitLine from "@/components/ui/FitLine"
import { writeSubtitleFontSize } from "@/utils/subtitleFontSize"
import { boxes } from "@/data/boxes"

const DESKTOP_SRC = "/videos/hero/hero.mp4"
const MOBILE_SRC = "/videos/hero/hero-mobile.mp4"
const DESKTOP_POSTER = "/images/hero/hero-poster.webp"
const MOBILE_POSTER = "/images/hero/hero-poster-mobile.webp"
const MOBILE_QUERY = "(max-width: 767px)"

const vivabox = boxes[0]

export default function Hero() {
  const videoRef = useRef<HTMLVideoElement>(null)
  // No source in the server HTML: a default there makes every phone download
  // the desktop video (and poster) before JS can swap it. It is set in the
  // effect below once we can read the viewport. `<source media="...">` looks
  // like the right tool for this but iOS WebKit resolves it inconsistently
  // between Safari and Chrome-for-iOS, so the source is picked in JS instead.
  // Until then the CSS background on the <video> shows the matching poster.
  const [src, setSrc] = useState<string>()
  const poster =
    src === undefined ? undefined : src === MOBILE_SRC ? MOBILE_POSTER : DESKTOP_POSTER
  // True only when the browser refused autoplay -- drives the play button.
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY)
    const update = () => setSrc(mql.matches ? MOBILE_SRC : DESKTOP_SRC)
    update()
    // Listening (not just checking once) protects against the initial read
    // landing before the viewport has actually settled -- without this, a
    // stale first read locks the wrong source in for the page's whole life
    // since there's nothing else to correct it afterward.
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [])

  // Subtitle must always read as a single line (never wrap), so its size is
  // fit live to the available width instead of using a fixed responsive
  // class. The result is broadcast via a CSS var so the bridge steps below
  // (a separate component/file) can match it. 16/18 are the previous fixed
  // sizes, kept as the ceiling this can shrink from.
  const [subtitleMax, setSubtitleMax] = useState(16)

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 768px)")
    const update = () => setSubtitleMax(mql.matches ? 18 : 16)
    update()
    mql.addEventListener("change", update)
    return () => mql.removeEventListener("change", update)
  }, [])

  const handleSubtitleFontSize = useCallback((size: number) => {
    writeSubtitleFontSize(size)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !src) return

    // iOS Safari checks the `muted` attribute at parse time, before React
    // hydration has a chance to set it as a JS property — without this,
    // autoplay can silently fail on iPhone. Retried on loadedmetadata since
    // play() can reject if called before the new source is ready.
    video.muted = true
    // Not in the DOM types for <video> yet, though browsers support it --
    // set imperatively instead of erroring out the JSX prop.
    video.setAttribute("fetchpriority", "high")
    const tryPlay = () =>
      video.play().catch((err) => {
        // iOS refuses autoplay in Low Power Mode (and some in-app browsers).
        // Show the play button; a first touch/scroll below retries for free.
        console.warn("[Hero] video autoplay refused:", err?.name, err?.message)
        setBlocked(true)
      })
    const onPlaying = () => setBlocked(false)
    // A user gesture unlocks play() even in Low Power Mode.
    const onGesture = () => {
      if (video.paused) tryPlay()
    }
    const gestureEvents = ["touchstart", "scroll", "pointerdown"] as const
    gestureEvents.forEach((e) =>
      window.addEventListener(e, onGesture, { passive: true, once: true }),
    )
    tryPlay()
    video.addEventListener("loadedmetadata", tryPlay)
    video.addEventListener("playing", onPlaying)
    return () => {
      video.removeEventListener("loadedmetadata", tryPlay)
      video.removeEventListener("playing", onPlaying)
      gestureEvents.forEach((e) => window.removeEventListener(e, onGesture))
    }
  }, [src])

  const handlePlayClick = () => {
    videoRef.current?.play().catch(() => {})
  }

  return (
    <section className="relative h-[78vh] md:h-[82vh] min-h-[620px] overflow-hidden">

      {/* POSTER PRELOAD — static hints for both variants (media-gated) so the
          browser can start fetching the right one straight from the initial
          HTML, before hydration picks the actual src/poster above. The URLs
          must stay the same as the background classes on the <video>. */}

      <link rel="preload" as="image" href={DESKTOP_POSTER} media="(min-width: 768px)" fetchPriority="high" />
      <link rel="preload" as="image" href={MOBILE_POSTER} media={MOBILE_QUERY} fetchPriority="high" />

      {/* VIDEO */}

      <video
        key={src}
        ref={videoRef}
        src={src}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="Persona recibiendo una Vivabox como regalo"
        className="
          absolute inset-0
          w-full h-full
          object-cover
          object-center
          bg-cover bg-center
          bg-[url(/images/hero/hero-poster-mobile.webp)]
          md:bg-[url(/images/hero/hero-poster.webp)]
        "
      />

      {/* PLAY BUTTON — only if the browser refused autoplay */}

      {blocked && (
        <button
          type="button"
          onClick={handlePlayClick}
          aria-label="Reproducir video"
          className="
            absolute top-24 right-5 md:right-10 z-10
            h-11 w-11 rounded-full
            bg-white/25 backdrop-blur-sm
            border border-white/50
            text-white
            inline-flex items-center justify-center
            transition hover:bg-white/40
          "
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>
      )}

      {/* SUBTLE READABILITY GRADIENT */}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, rgba(0,0,0,.40) 0%, rgba(0,0,0,.15) 30%, rgba(0,0,0,0) 55%)",
        }}
      />

      {/* TOP OVERLAY */}

      <div
        className="
          absolute
          inset-x-0
          top-0
          h-[130px]
          pointer-events-none
          bg-gradient-to-b
          from-ink/25
          via-ink/5
          to-transparent
        "
      />

      {/* CONTENT */}

      <div className="relative h-full max-w-[1200px] mx-auto px-7 md:px-10 flex flex-col pointer-events-none">

        {/* FLEXIBLE SPACE */}

        <div className="flex-1" />

        {/* LOCATION BADGE */}

        <div
          className="
            mb-3 inline-flex items-center gap-1.5 self-start
            h-7 px-3 rounded-full
            bg-white/20 backdrop-blur-sm
            border border-white/40
            text-white text-[13px] font-medium
            [text-shadow:0_1px_8px_rgba(0,0,0,.25)]
          "
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
            <circle cx="12" cy="9.5" r="2.5" />
          </svg>
          Bogotá y Cundinamarca
        </div>

        {/* HEADLINE */}

        <h1
          className="
            h1
            text-white
            [text-shadow:0_2px_16px_rgba(0,0,0,.35)]
          "
        >
          Tú regalas,
          <br />
          ellos eligen.
        </h1>

        {/* SUBTITLE — always a single line, sized to fit rather than wrapping */}

        <div
          className="
            relative z-10
            mt-2
            max-w-[480px]
            text-white/90
            [text-shadow:0_2px_16px_rgba(0,0,0,.35)]
          "
        >
          <FitLine min={12} max={subtitleMax} onFontSize={handleSubtitleFontSize}>
            Vivabox es una caja de regalo de experiencias.
          </FitLine>
        </div>

        {/* CTA */}

        <div className="relative z-10 mt-4 pb-6 md:pb-8 pointer-events-auto">

          <div className="flex items-center gap-3">

            {/* PRIMARY */}

            <a
              href={`/cajas/${vivabox.slug}`}
              className="vb-btn-primary flex-[1.25] md:flex-none h-[54px] md:px-10 text-[17px]"
            >
              Comprar Vivabox
            </a>

            {/* SECONDARY */}

            <a
              href="#incluye"
              className="
                flex-1 md:flex-none
                h-[54px]
                md:px-8
                rounded-[18px]
                border-2
                border-white/70
                bg-white/5
                text-white
                text-[16px]
                font-medium
                inline-flex
                items-center
                justify-center
                transition
                hover:bg-white/15
              "
            >
              Cómo funciona
            </a>

          </div>

        </div>

      </div>

      {/* BRAND RIBBON */}

      <div className="absolute inset-x-0 bottom-0">
        <BrandRibbon />
      </div>

    </section>
  )
}
