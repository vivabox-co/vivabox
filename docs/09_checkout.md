# VIVABOX_CHECKOUT_DECISIONS.md

> Last update: July 2026
> Status: UX Architecture Validated
> Scope: Complete purchase journey after clicking **"REGALAR UNA VIVABOX"**
> Version: MVP

---

# Purpose of this document

This document is the reference for the entire Vivabox checkout experience.

It is intended for AI assistants, designers and developers so that they understand the intended UX, the philosophy behind every decision, and the complete purchase flow.

This is **not** a technical specification.

It is a UX, conversion and product architecture document.

---

# Global Principles

The checkout must respect the Vivabox philosophy.

## Simplicity

The customer should never wonder:

- What happens next?
- Why am I being asked this?
- Did I forget something?

Every screen has one clear purpose.

---

## Reliability

Vivabox should feel trustworthy.

The customer should know before paying:

- exactly what is being purchased;
- the final amount;
- where the Vivabox will be delivered;
- what happens after payment.

No hidden costs.

No surprises.

---

## Warmth

Vivabox is not selling logistics.

It is helping someone prepare a gift.

The checkout should therefore progressively move from:

Transaction

↓

Gift

↓

Emotion

---

## Mobile First

Every decision must first be designed for mobile.

Desktop adapts to the mobile experience.

Never the opposite.

---

## Minimum Friction

The goal is NOT to have the fewest possible screens.

The goal is to have:

- no unnecessary question;
- no duplicated information;
- no question asked at the wrong moment.

---

## Buyer ≠ Recipient

The checkout must always distinguish:

Buyer

↓

Recipient

↓

Delivery recipient

These three people are not necessarily the same.

---

# Global Checkout Structure

Homepage

↓

REGALAR UNA VIVABOX

↓

Checkout

↓

Step 1 — Tu regalo

↓

Step 2 — Pago

↓

Step 3 — Listo

---

# STEP 1 — TU REGALO

Purpose:

Prepare the purchase before payment.

This step contains two screens.

Although two screens exist, they represent a single mental step.

---

# Screen 1A

## Product

Compact horizontal card.

Contains:

- Vivabox image
- Product name
- Price
- Quantity selector
- "Caja física incluida"

No long sales copy.

The homepage already sold the product.

---

## Price

Public price:

$199.000 COP — delivery is charged separately.

The physical box is INCLUDED.

The box is not treated as an optional accessory.

---

## Quantity

Displayed as:

− 1 +

Default:

1

---

## Personal message

The customer is NOT asked to write the message before payment.

Instead, a reassurance is displayed.

Example:

"Podrás agregar tu mensaje personal después del pago."

This avoids anxiety without creating friction.

---

## Delivery Method

Home delivery only (MVP), **in Bogotá and nearby Cundinamarca municipalities**
(rates of Dec 2026). Prices, zones and free-delivery rule come from a single
source of truth, `src/features/checkout/delivery.ts`, imported by both the
checkout UI and `POST /api/checkout/start`.

| Zone | Municipalities | Standard delivery |
|---|---|---|
| Bogotá (`bogota`) | Bogotá D.C. and its localidades | Free, Tuesdays and Fridays |
| Petite ceinture (`cercana`) | Chía, Soacha, Cota, Funza, Mosquera, La Calera | $14.900 |
| Grande ceinture (`alejada`) | Sopó, Cajicá, Tenjo, Madrid, Tabio, Zipaquirá, Tocancipá, Gachancipá, Sibaté, Bojacá, Facatativá | $19.900 |
| Rest of Cundinamarca (`cundinamarca`) | the other 99 municipalities | $19.900, 3–6 días hábiles |
| Rest of the country (`nacional`) | every other department | closed: WhatsApp only |

The last two are the far zones. `src/features/checkout/farDelivery.ts` holds
their prices: `null` means closed (checkout and `start` both refuse the zone);
writing a price opens it, and the area label and messages follow. The rest of
the country is closed until its price is decided. In an open far zone: 3–6 días
hábiles, no exact day, no same day, and WhatsApp from 5 boxes like everywhere
outside Bogotá.

**Bogotá has no paid standard delivery** (`freeDelivery.ts`): the default option
is free on the next Tuesday or Friday run (same day if ordered before 11:00
a. m.; 11:30 tolerance on payment; on 24 and 31 December 2026 only: 12:00, and 12:30
on payment). A holiday Friday moves the run to Thursday; a
holiday Tuesday has no run. $9.900 remains the base of the paid
Bogotá options. An exact day falling on a run date is free; "Hoy mismo" is
closed when the free run already arrives today. The free run is stored as
`delivery_speed = 'free_run'` (written by `start`, `delivery_price` 0). When the
payment is confirmed, `finalizeVentaPayment` writes the run date (computed from
`paid_at`) to `delivery_date`, so the trace is fixed and Raoul can show it.
Orders from before this change have `delivery_speed` null: they are still
recognised (`isFreeRunVenta`).

Estimate outside Bogotá: 2–4 días hábiles. **One standard delivery is charged
per order** (one address per order), whatever the number of boxes. Supplements (mismo día, día exacto) are charged once per order.

The buyer never picks a zone: they type their city in "Ciudad o municipio",
with up to 6 suggestions, and the zone is deduced
(`src/features/checkout/location.ts`, used by the checkout and by `start`, which
ignores any zone sent by the client). Bogotá's localidades (Suba, Usaquén…)
count as Bogotá. A name found in several departments (Mosquera, Granada…) must
be picked from the list. Stored in `ventas.delivery_ciudad` as `"Bogotá"` or
`"Chía, Cundinamarca"`.

Until a city is recognised the first tile shows the free Bogotá run and the
total carries no delivery. Payment is blocked, and `start` answers `OUT_OF_ZONE`, when the
city is:

- outside the zone: "Por ahora solo enviamos en Bogotá y Cundinamarca." plus a
  WhatsApp link, pre-filled with city, department and number of boxes only (no
  name or address). No price is announced: staff confirm it on WhatsApp.
- unrecognised or ambiguous: ask to pick from the list; unrecognised also gets a
  WhatsApp link.

A name split by mistake ("Tibi Rita") is accepted when only one place in the
country fits. With the wrong department ("Tibirita, Boyacá") the right place is
suggested, never assumed.

The municipality list (`src/data/municipios.ts`, 1,121 entries plus Bogotá)
comes from "DIVIPOLA - Códigos municipios" on datos.gov.co
(`https://www.datos.gov.co/resource/gdxc-w37w.json?$limit=2000`, dataset last
modified Nov 2020), grouped by department with names title-cased.

Do not hardcode a delivery amount anywhere else.

---

## "¿Cuándo debe llegar?" card

Three options, **cheapest first**, each titled by when the box arrives:

1. In Bogotá, "El <next run day>", free. Elsewhere "En 2–4 días hábiles", with the real window ("Llega entre sáb 5 y
   mié 9 de diciembre", `deliveryDates.ts`: counted from today before 11:00 a. m.
   on a working day, otherwise from the next one).
2. "Hoy mismo" — same day; greyed out when closed, hidden when the free run
   already arrives today.
3. "Otra fecha" — exact day: unfolds a month calendar (`ExactDayPicker`), free
   run dates in green in Bogotá.

---

## Envío el mismo día (optional, +$6.900)

An option in the delivery card, selectable only once the Bogotá zone is chosen.
$6.900 is added to standard delivery ($16.800 for one box). Rules live in
`src/features/checkout/sameDay.ts` (single source of truth, imported by the UI,
`POST /api/checkout/start` and `finalizeVentaPayment`):

- Monday to Saturday, excluding Colombian holidays, before **11:00 a. m.**
  (Bogotá time). Otherwise the option stays visible but greyed out with
  "Disponible de lunes a sábado, antes de las 11:00 a. m."
- Promise shown to the buyer: "Llega hoy antes de las 8:00 p. m."
- Promo codes cover standard delivery only: the supplement
  (`SAME_DAY_EXTRA_COP`) is added afterwards. The order is saved as
  `ventas.delivery_speed = 'same_day'` and included in `delivery_price`.
- `start` re-checks city and time; if the option is no longer available it
  answers `SAME_DAY_UNAVAILABLE` and the UI unchecks it.

Payment time decides what staff must do (`sameDayOutcome`, from `paid_at`):

| Paid | Outcome | Staff alert |
|---|---|---|
| before 11:00 a. m. | `on_time` | "ENVÍO HOY" email |
| 11:00–11:30 a. m. | `grace` — delivered today anyway | "ENVÍO HOY URGENTE" email |
| after 11:30 a. m., Sunday or holiday | `missed` | "NO LLEGA HOY" email: staff decide (deliver anyway, or next free run + refund the delivery paid) |

The alert goes to `contact@vivabox.com.co` (`sendSameDayAlertEmail`), best
effort. The buyer's "paid" email only promises "hoy" for `on_time`/`grace`; for
`missed` it says staff will write to confirm.

vivabox-operativo should show a prominent badge on any venta with
`delivery_speed = 'same_day'` (and flag `missed` ones using `paid_at`).

---

## Envío en día exacto (optional, +$5.900)

Available in all three zones. The buyer picks a date: from **tomorrow**
up to 30 days ahead (Monday to Saturday, no
Colombian holidays). Rules in `src/features/checkout/exactDay.ts`. Saved as
`ventas.delivery_speed = 'exact_day'` + `ventas.delivery_date`; `start` answers
`EXACT_DAY_UNAVAILABLE` for any other date. Staff get an email on payment, and
the buyer's "paid" email repeats the date. If payment arrives on or after that
day, both emails say the date must be agreed again.

vivabox-operativo should display `delivery_date` on these ventas.

---

Second option:

Retiro

Sin costo

---

Digital version

Not displayed as the primary option.

If kept in the MVP, it should appear as a secondary alternative for urgent gifting.

The physical Vivabox remains the reference product.

---

# Promotional Code

Visible on Screen 1A.

Question:

¿Tienes un código promocional?

↓

Input

↓

Aplicar

When valid:

✓ Código aplicado

Promotional codes are used for:

- influencers
- partners
- campaigns
- attribution

Their only built-in benefit is free standard delivery: a valid code removes all
the standard delivery of the order, whatever the quantity. The test-price code
is separate.

Only one promotion per purchase.

---

# First Purchase Benefit

Removed (nov 2026), and not restored now that delivery is charged again.
`WelcomeShippingModal` and `/api/checkout/welcome` were deleted (nov 2026): the
unused route handed out codes and recorded marketing consent for any email,
without rate limit or proof of ownership.

---

# Screen 1B

Purpose:

Collect only the information necessary to execute the order.

---

Delivery destination

Question:

¿Dónde la enviamos?

Choices:

• En mi dirección

or

• Directamente a quien la recibe

---

Delivery Information

Collect only:

- Name
- WhatsApp
- Address
- City

Additional delivery instructions remain optional.

The address form follows the city (`AddressFields.tsx`):

- **Bogotá** (or no recognised city yet): Colombian format in four fields
  (Calle/Carrera… # -), with a link to a free field; barrio, apartment and
  delivery notes are optional.
- **Everywhere else**: one free field, "Dirección" (street, vereda, finca…), and
  "¿Cómo llegar? (opcional)" for a landmark. Barrio and apartment only show when
  they already hold something. No mention of the carrier's office: buyers in
  small towns already know the carrier calls them.

---

Buyer Information

Collect only what is necessary.

Typically:

- email

The email is asked once, here.

Never request information twice.

---

Order Summary

Displayed on the same screen.

Not on a separate screen.

Contains:

Vivabox

Box included

Delivery

Final total

Example (1 box):

Vivabox

$199.000

Caja física

Incluida

Envío (Bogotá)

$9.900

Total

$208.900

With 2 boxes delivery is still charged once: the total is $407.900. The summary and the sticky bottom bar
share one calculation (`useDisplayPricing`), so they always show the same total.

CTA

IR A PAGAR

---

# Validated Principle

Delivery information is collected BEFORE payment.

Reason:

The customer should know before paying:

- where the Vivabox goes;
- delivery price;
- final total.

The personal message is intentionally postponed.

---

# STEP 2 — PAGO

Purpose

Complete payment.

Nothing else.

No delivery.

No message.

No personalization.

---

Payment Provider

Wompi

Used as the single payment provider for the MVP.

---

Supported Methods

Primary:

Nequi

PSE

Credit / Debit Card

Bancolombia

Optional:

Daviplata

Other methods supported by Wompi.

---

Architecture

Vivabox remains responsible for the purchase flow.

Wompi handles the payment flow.

Avoid rebuilding payment forms if Wompi widgets already provide them.

---

Payment Screen

The Wompi widget opens **automatically** on arrival at `/checkout/[slug]/pago`.
No intermediate screen, no method list, no "Pagar" button to press first:
the customer goes straight from "IR A PAGAR" to Wompi's own method selection
(Tarjeta, Nequi, PSE...).

Behind the widget, only the step indicator and the Vivabox loader are shown.
The widget already displays the amount, so no summary card is rendered behind
it (it would duplicate what the customer sees).

---

If the customer closes the widget without paying (or an error occurs), a
card appears (compact order summary + retry):

"Tu pago no se completó. Tu pedido sigue reservado."

Primary CTA: Reintentar el pago

Secondary: WhatsApp help link

The widget is auto-opened only once per visit; reopening is always the
customer's choice. The reservation (`ventaId`) stays alive.

No long summary.

The customer already validated everything before entering payment.

---

## Pago por QR / llave Bre-B (sin Wompi)

Alternativa al widget: el cliente escanea el QR de Bancolombia, paga el monto
exacto y toca **"Ya hice el pago"**. El equipo verifica a mano en Bancolombia.

**El cliente no espera en una pantalla muerta.** Al tocar "Ya hice el pago":

1. `POST /api/checkout/manual-payment` (`report`) marca la venta
   `payment_method = 'transfer'`, guarda `transfer_reported_at`, alerta al equipo
   (email "💸 Verificar pago VB-XXXXXX" + push de vivabox-operativo) y envía al
   comprador el email **"Estamos verificando tu pago"** (`kind: verifying`).
2. El cliente pasa directo a `/checkout/success?ventaId=…&pending=1`, en modo
   *verificando*: banner "Ya casi está tu Vivabox" + referencia, y puede escribir
   su mensaje personal enseguida (`/api/checkout/message` acepta ventas
   `reserved/expired` con `payment_method = 'transfer'`).
3. La página consulta `action: "status"` cada 5 s. Tres estados:
   - `paid` — el equipo confirmó ("Confirmar pago"): el banner pasa a "Pago
     confirmado", se llama a `/api/checkout/complete` y se limpia el store.
     Llega el email "Pago confirmado" de siempre.
   - `rejected` — el equipo pulsó "No llegó": `payment_method` vuelve a NULL pero
     `transfer_reported_at` se conserva. La página muestra "Aún no vemos tu pago"
     (WhatsApp con el comprobante + "Volver al pago") y el cliente recibe el
     email `not_found`. El mensaje ya escrito se conserva. Si vuelve a avisar,
     la venta reaparece en "Por verificar".
   - `pending` — sigue en verificación.
4. `/checkout/pago/pendiente?ventaId=…` ya no es una pantalla: redirige a
   `/checkout/success?…&pending=1` (el enlace que el back-office manda por
   WhatsApp sigue funcionando).

**Vivabox digital, en `/checkout/success`:** mientras el comprador escribe ve la
carta tal como la recibirá (a la derecha en desktop, debajo del formulario en
móvil, nunca fija en móvil). Los links de regalo aparecen solo después de
"Guardar mensaje" o "Continuar sin mensaje" (o al reabrir la página con el
mensaje ya guardado), y van encima de la carta. Con varios regalos: "El mismo
mensaje para los N" (por defecto, nombres opcionales) o "Un mensaje distinto para
cada uno" (nombre obligatorio, se cambia de persona con botones).

**Vivabox digital para imprimir:** el correo "Pago confirmado" y la página de
los links (`/checkout/success`) traen un botón "Imprimir" por regalo → `/api/checkout/regalos/pdf?ventaId=…&n=1` (sin `n`, todos
los regalos, una hoja Carta cada uno). El PDF se genera al abrirlo, con el nombre
y el mensaje guardados en ese momento; por eso es un enlace y no un adjunto: el
correo sale antes de que exista el mensaje. La parte fija de la hoja se regenera
con `scripts/regalo-pdf/plantilla.py`.

`/api/checkout/complete` solo se llama con la venta pagada: una venta en
verificación se queda `reserved`.

---

# STEP 3 — LISTO

Purpose

Transition from transaction

↓

to emotion.

This step contains two screens.

---

# Screen 3A

Payment Confirmation

Large success state.

Example:

✓ Pago confirmado

Tu compra está confirmada.

---

Personal Message

Now the customer is invited to personalize the gift.

Title

Ahora dale tu toque personal

Fields

Para

De

Mensaje

The message remains optional.

Primary CTA

Guardar mensaje

Secondary CTA

Continuar sin mensaje

---

Reason

Writing a personal message requires emotional effort.

It should never block payment.

---

Several boxes in one order

By default, one message goes on every card ("Este mensaje irá en las N tarjetas").

Below the form, "Personalizar cada caja" opens one block per box on the same page:

- Para (required): who the box is for. The team marks each box with this name.
- Mensaje: pre-filled with the common message, tagged "Mensaje común" until edited ("Personalizado", with "Volver al mensaje común").
- De parte de + heart: one signature per box, pre-filled with the common one.
- A box left without message ships without a card.

"Volver a un solo mensaje para todas" returns to the common message; what was typed per box is kept if the buyer comes back.

The preview shows one card at a time, with a chip per box to switch.

Storage: `ventas.message_cajas` (jsonb, one `{ para, mensaje, de }` per box, in order). `message_mensaje` also gets a readable text of every box, so team tools that only read that column (Raoul) still show everything; `message_de` stays empty. Same write-once lock as the single message. The number of boxes comes from `GET /api/checkout/message?ventaId=` (the cart is empty after payment).

---

# Screen 3B

Final Confirmation

Large illustration.

Example:

¡Tu Vivabox está lista!

Very little text.

Focus on reassurance.

---

Information displayed

✓ Payment confirmed

✓ Confirmation email sent

✓ Vivabox preparation

✓ Delivery updates

Order summary

Total paid

CTA

Ver mi pedido

Secondary

Seguir comprando

---

Footer

Warm brand message.

Example:

Gracias por elegir Vivabox.

Ahora empieza la mejor parte.

---

# Buyer emails

Two automatic emails go to the **buyer** (never to the recipient), from
`Vivabox <notificaciones@notify.vivabox.com.co>` with Reply-To
`contact@vivabox.com.co`. Content lives in `src/services/buyerEmail.ts`.

| Moment | Trigger | Subject |
|---|---|---|
| Payment confirmed | Wompi webhook / `/verify` (`finalizeVentaPayment`) | Pago confirmado — gracias por regalar una Vivabox |
| Box shipped | staff marks it shipped in vivabox-operativo | Tu Vivabox ya salió |

- The "shipped" email is requested by vivabox-operativo through
  `POST /api/internal/buyer-email` (header `x-internal-secret`,
  `INTERNAL_API_SECRET` in both projects; `VIVABOX_SITE_URL` in operativo).
- Best-effort: a Resend failure never blocks checkout or back-office.
- No duplicates: Resend idempotency key `buyer-<kind>-<ventaId>` (24 h) on top
  of the atomic status transitions that trigger them.
- The send only happens if the venta's real state matches the email (a "paid"
  email never leaves for an unpaid venta).
- The activation code is never put in an email (bearer key, see `email.ts`).
- The root domain `vivabox.com.co` is **not** verified in Resend; only the
  `notify.` subdomain is. Override the sender with `BUYER_EMAIL_FROM`.

---

# Checkout Header

Simplified.

Contains only:

Back

Vivabox

Compra segura

Removed:

Hamburger menu

Activation button

Shopping cart

General navigation

Reason:

The customer should not leave the checkout once engaged.

---

# Promotional Rules

Only one promotion per purchase (a promotional code).

---

# Reuse of Data

Vivabox never requests information twice.

Examples:

Email entered in Screen 1B

↓

Reused for the payment, the receipt and the buyer emails.

---

# UX Principles Validated

The checkout should never feel like filling forms.

Each screen answers one question.

Step 1

What am I buying?

How will I receive it?

Where should it go?

How much will I pay?

↓

Step 2

How do I pay?

↓

Step 3

How do I make the gift personal?

↓

Finished.

---

# Important Decisions

Validated

✓ Three checkout steps

✓ Two screens inside Step 1

✓ Wompi as payment provider

✓ Delivery before payment

✓ Personal message after payment

✓ Promotional codes

✓ Delivery charged by zone, Bogotá and nearby municipalities only, one delivery per pair of boxes (Dec 2026)

✓ No account creation

✓ Mobile first

✓ Compact product card

✓ Physical box included in product

✓ Checkout-specific header

✓ No duplicated information

✓ Warm emotional confirmation

---

# Pending Decisions

Still to validate in future work:

- Intermediate "/regalar" page:
  - keep,
  - simplify,
  - or remove completely.

- Exact visual UI.

- Microcopy.

- Delivery outside the three zones.

- Tracking page after purchase.

- Logistics integration.

- Order status notifications.

- Digital version final strategy.

---

End of document.
## Logo de l'entreprise (commandes de plusieurs box)

- Case « Con el logo de tu empresa » au checkout, dès 5 box. Prix : `unitPriceWithLogo` (`data/volumePricing.ts`), recalculé par `start`.
- Lien prérempli à envoyer à un client : `/checkout/vivabox?cantidad=13&logo=1`.
- Pas de colonne dans `ventas` : `delivery_detalles` commence par `[CON LOGO]`.
- Ni ruta de martes/viernes, ni « Hoy mismo », ni « Otra fecha » ; délai annoncé : « máximo 10 días ».
- Le logo n'est pas téléversé : le client l'envoie par WhatsApp.

## Página del pedido (`/pedido/[id]`)

Lo que ve el comprador entre el pago y la entrega. Link privado: `/pedido/<id completo de la venta>`, nunca la referencia corta. Está en los correos « pago confirmado » y « ya salió » y en la confirmación del pago. Solo cajas físicas pagadas ; lo demás va a `/checkout/success`.

- **Etapas**: pago (`paid_at`), preparación (`prepared_at`), en camino (`shipped_at`), entregada (`received_status = received`). Nada que escribir a mano: es lo que el equipo ya marca.
- **Fecha**: siempre un día o una ventana, nunca una hora (salvo « hoy, antes de las 8:00 p. m. »). Mismas reglas que el checkout y los correos ; todo el cálculo está en `src/features/order-tracking/orderTracking.ts`.
- **« Todavía no ha llegado »**: aparece al día siguiente de la fecha prometida. Envía un correo al equipo y no escribe nada en la base ; el estado « En revisión » queda en el navegador del comprador durante 3 días.
- **Nunca mostrar** la dirección, los teléfonos ni el código.
