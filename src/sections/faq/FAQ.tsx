"use client";

import FaqAccordion from "@/components/FaqAccordion";

export default function FAQ() {

  const faqs = [
    {
      question: "¿Qué incluye una Vivabox?",
      answer:
        "Una Vivabox incluye una caja de regalo, un catálogo de experiencias, un mensaje personal (opcional) y un código de activación único. Quien la recibe activa su Vivabox, descubre las experiencias disponibles, elige una y el equipo Vivabox acompaña la reserva.",
    },
    {
      question: "¿Cómo funciona Vivabox?",
      answer:
        "Compras una Vivabox, en caja física o digital, con un código único y la regalas. La persona que la recibe activa su código, entra a la app Vivabox, explora las experiencias disponibles, elige la que más le guste e inicia su reserva con el acompañamiento del equipo Vivabox.",
    },
    {
      question: "¿La persona puede elegir cualquier experiencia?",
      answer:
        "Sí. Puede elegir libremente entre todas las experiencias disponibles incluidas en la Vivabox que recibió.",
    },
    {
      question: "¿Cómo se reserva una experiencia?",
      answer:
        "Después de activar la Vivabox, la persona elige una experiencia y el equipo Vivabox acompaña todo el proceso de reserva con el prestador.",
    },
    {
      question: "¿Qué pasa si una experiencia no está disponible?",
      answer:
        "Si una experiencia no tiene disponibilidad, podrá elegir otra opción disponible. El equipo Vivabox acompañará el proceso para encontrar la mejor alternativa.",
    },
    {
      question: "¿Cuánto tiempo es válida una Vivabox?",
      answer:
        "Cada Vivabox tiene una vigencia de seis meses desde la fecha de compra.",
    },
    {
      question: "¿Qué es la app Vivabox y quién la usa?",
      answer:
        "La app Vivabox es el espacio donde la persona que recibe el regalo descubre y elige su experiencia. El acceso es para el beneficiario, no para quien compra la Vivabox. Allí verá únicamente las experiencias disponibles para su Vivabox y podrá iniciar su reserva con el acompañamiento del equipo Vivabox.",
    },
    {
      question: "¿Qué pasa si la persona cambia de opinión?",
      answer:
        "Mientras no haya reservado, puede cambiar su elección y seleccionar otra experiencia disponible dentro de su Vivabox.",
    },
  ];

  return (
    <section className="vb-dark bg-ink py-8 md:py-10">

      <div className="max-w-[640px] mx-auto px-6">

        <h2 className="h2 text-white text-center mb-6 md:mb-7">
          Preguntas frecuentes
        </h2>

        <FaqAccordion items={faqs} />

      </div>

    </section>
  );
}