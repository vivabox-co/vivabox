# VIVABOX_PRODUCT_PAGE_DECISIONS.md

> Last update: July 2026
> Status: UX Architecture Validated
> Scope: Product page (/regalar)
> Version: MVP

---

# Purpose

This document defines the role, structure and UX principles of the Vivabox product page (`/regalar`).

It serves as the reference for designers, developers and AI assistants.

This page exists between the Homepage and the Checkout.

Its purpose is **not** to repeat the Homepage.

Its purpose is **not** to explain the entire Vivabox concept.

Its purpose is to transform purchase intent into purchase decision.

---

# Position inside the customer journey

Homepage

↓

**/regalar**

↓

Checkout

↓

Confirmation

↓

Activation

The customer already understands what Vivabox is.

The product page now answers one single question:

> **"Is this the product I want to buy?"**

---

# Role of the page

The Homepage sells the idea.

The Product Page sells the product.

The Checkout completes the purchase.

These three pages must never compete with each other.

---

# Main UX Goal

Increase purchase confidence immediately before checkout.

The page should answer every remaining objection while keeping the user emotionally engaged.

It should feel closer to an Apple product page than to a traditional marketing landing page.

---

# Design Principles

## Product first

The physical Vivabox is now the hero.

Not the concept.

Not the experiences.

Not the booking system.

The visitor must clearly understand:

"This is the gift I am buying."

---

## Minimal repetition

The Homepage already explains:

- what Vivabox is;
- how it works;
- examples of experiences;
- social proof.

The Product Page should avoid repeating these sections unless repetition adds reassurance.

Reassurance is acceptable.

Redundancy is not.

---

## Calm and premium

Large white spaces.

Few sections.

Large photography.

Little text.

One idea per section.

Never overload the page.

---

## Buyer-oriented

The page speaks to the buyer.

Not to the recipient.

Every section should answer:

"Why is this a great gift to give?"

---

# Information Architecture

Hero

↓

Why it works as a gift

↓

Simple process

↓

Experience examples

↓

FAQ

↓

Final CTA

---

# HERO

Purpose:

Immediately confirm the purchase.

The visitor should understand everything within a few seconds.

---

Contains:

Large product photography

Product name

Price

Headline

Short supporting sentence

Four reassurance bullets

Primary CTA

---

Recommended structure

Vivabox

El regalo que siempre acierta.

Regalas una Vivabox.

Quien la recibe descubre y elige la experiencia que más le emociona.

$200.000 COP

✓ Caja física incluida

✓ Más de XXX experiencias

✓ La persona elige su favorita

✓ Válida durante 12 meses

CTA

REGALAR UNA VIVABOX

Small reassurance

Compra 100% segura

---

Purpose

The Hero should answer:

What am I buying?

How much is it?

Why is it different?

Why can I trust it?

---

# Section 2

## ¿Por qué funciona tan bien como regalo?

Purpose

Explain why Vivabox solves the biggest gifting problem.

Not by explaining the product.

By explaining the buying benefit.

Three cards.

---

Card 1

Siempre aciertas.

No tienes que adivinar.

La persona descubre todas las posibilidades y elige la que más le emociona.

---

Card 2

El regalo se vive dos veces.

Primero al abrir la caja.

Después al disfrutar la experiencia.

---

Card 3

Ella elige.

No importa si le gusta la gastronomía, el bienestar o la aventura.

Ella decide.

---

Purpose

These cards sell confidence.

Not features.

---

# Section 3

## Así de simple.

Purpose

Show how natural the experience feels.

Only three steps.

Large photography.

Very little text.

---

Step 1

Regalas

Beautiful image of someone offering the Vivabox.

Short copy.

---

Step 2

Descubre

Opening the Vivabox.

Showing the printed catalog.

Very emotional.

---

Step 3

Vive

Beautiful real experience.

Minimal copy.

---

Important

Images carry most of the explanation.

Text remains secondary.

---

# Section 4

## Algunas experiencias que podría elegir

Purpose

Reconnect the visitor with the real value of Vivabox.

This is not a catalog.

Only examples.

---

Display

Same component as the homepage's "Ejemplos de experiencias" (`ExperiencesGrid`), in its dark tone.

One horizontal row of example cards, with tabs: Todas, then one per category.

A filter button: number of people, and Bogotá or outside the city.

No "Y muchas más por descubrir" card here.

The experience modal's button goes straight to checkout: "Regalar una Vivabox · precio".

---

No search.

No marketplace feeling.

Only enough to help visitors imagine the possibilities.

---

# Section 5

## Preguntas frecuentes

Purpose

Remove the last objections before purchase.

This is not a help center.

Only high-impact questions.

---

Recommended questions

¿La persona elige la experiencia después?

Sí.

Solo después de recibir la Vivabox podrá descubrir todas las experiencias disponibles y elegir la que más le emocione.

---

¿La caja está incluida?

Sí.

La Vivabox incluye la caja física lista para regalar.

---

¿Tiene vencimiento?

Sí.

Es válida durante 12 meses desde la compra.

---

¿Hacen envíos a toda Colombia?

Todavía no.

En Bogotá el envío es gratis los martes y viernes. También enviamos a municipios cercanos ($14.900 o $19.900). Pagas un solo envío, lleves las cajas que lleves a la misma dirección.

---

¿Puedo escribir un mensaje personal?

Sí.

Podrás agregarlo después del pago durante el checkout.

---

¿Qué pasa si una experiencia deja de estar disponible?

Siempre podrá elegir entre muchas otras experiencias disponibles dentro de su Vivabox.

---

Purpose

The FAQ should reassure.

Not educate.

---

# Final CTA

Purpose

Capture visitors who finished reading.

Simple.

Calm.

Confident.

---

Suggested structure

¿Listo para regalar?

REGALAR UNA VIVABOX

Compra 100% segura

---

# Content intentionally removed

The following sections from the previous version are removed for the MVP.

❌ Product comparison

Only one Vivabox exists during MVP.

---

❌ Multiple occasion sections

Already covered on Homepage.

---

❌ Long testimonials

Already shown on Homepage.

---

❌ Full "How it works"

Already explained on Homepage.

---

❌ Large experience catalog

Creates marketplace perception.

---

❌ Long footer marketing sections

The page should end with the purchase CTA.

---

# Relationship with the Homepage

Homepage answers:

Why Vivabox?

Product Page answers:

Why this Vivabox?

The Homepage creates desire.

The Product Page creates certainty.

---

# Relationship with Checkout

The Product Page sells.

The Checkout should never sell again.

After clicking:

REGALAR UNA VIVABOX

the visitor enters transaction mode.

The Checkout should therefore:

- ask only necessary information;
- avoid repeating marketing;
- avoid explaining Vivabox again.

---

# UX Principles

Every section should answer one question.

Hero

What am I buying?

↓

Why it works

Why is this a smart gift?

↓

Simple process

How will it happen?

↓

Experience examples

What kind of experiences are included?

↓

FAQ

What doubts remain?

↓

CTA

I'm ready.

---

# Success Criteria

The visitor reaches Checkout with no remaining uncertainty about:

✓ The product.

✓ The price.

✓ What is included.

✓ How gifting works.

✓ Why Vivabox is different.

The Checkout should only have to complete the purchase.

Never convince again.

---

# MVP Status

Architecture

✅ Validated

Sections

✅ Validated

Role inside customer journey

✅ Validated

Microcopy

🔄 Can evolve

Photography

🔄 Can evolve

Visual polish

🔄 Can evolve

UI details

🔄 Can evolve

The architecture itself should remain stable.