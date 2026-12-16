import { Suspense } from "react";
import { getExperiencesPreview } from "@/services/experiences";
import BrandDots from "@/components/ui/BrandDots";
import ExperiencesGrid from "./ExperiencesGrid";

async function ExperiencesGridLoader() {
  return <ExperiencesGrid experiences={await getExperiencesPreview()} />;
}

export default function ExperiencesPreview() {
  return (
    <section id="experiencias" className="scroll-mt-24 bg-[#FAF7F2] py-8 md:py-10">

      <div className="max-w-[1200px] mx-auto px-5 lg:px-6 mb-3">
        <BrandDots />
        <h2 className="h2 mb-1">
          Muchas formas de disfrutar una Vivabox
        </h2>
        <p className="text-muted">
          Ejemplos de experiencias en Bogotá y Cundinamarca.
        </p>
      </div>

      {/* Edge-to-edge on mobile: the horizontal inset lives on each scrollable row, so it scrolls away with the cards. */}
      <div className="max-w-[1200px] mx-auto">
        <Suspense fallback={<div className="text-sm text-muted px-5 lg:px-6">Cargando experiencias...</div>}>
          <ExperiencesGridLoader />
        </Suspense>
      </div>

    </section>
  );
}
