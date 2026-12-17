import { Suspense } from "react"
import { getExperiencesPreview } from "@/services/experiences"
import ExperiencesGrid from "@/sections/experiences-preview/ExperiencesGrid"

type Props = {
  slug: string
  price: number
}

async function BoxExperienceExamplesLoader({ slug, price }: Props) {
  return (
    <ExperiencesGrid
      experiences={await getExperiencesPreview()}
      tone="dark"
      cta={{
        href: `/checkout/${slug}`,
        label: `Regalar una Vivabox · $${price.toLocaleString("es-CO")}`,
      }}
    />
  )
}

export default function BoxExperienceExamples(props: Props) {
  return (
    <section className="vb-dark bg-ink py-10 md:py-14">

      <div className="max-w-[1000px] mx-auto px-5 lg:px-6">

        <p className="text-primary text-[13px] font-semibold tracking-[0.08em] uppercase mb-2">
          Ejemplos de experiencias
        </p>

        <h2 className="h2 text-white mb-3 md:mb-5">
          Algunas experiencias que podría elegir
        </h2>

      </div>

      {/* Edge-to-edge on mobile: the horizontal inset lives on each scrollable row, so it scrolls away with the cards. */}
      <div className="max-w-[1000px] mx-auto">
        <Suspense fallback={<div className="text-sm text-white/60 px-5 lg:px-6">Cargando experiencias...</div>}>
          <BoxExperienceExamplesLoader {...props} />
        </Suspense>
      </div>

    </section>
  )
}
